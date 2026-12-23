// Socket.IO transport. Authenticates, calls the engine, and sends each player only what they may see.
import type { Server, Socket } from 'socket.io';
import type { Ack, GameEvent, PrivateHand, PublicRoom, RoundResult } from '../../../shared/src/types';
import { authenticate } from '../auth/auth';
import type { Store, User } from '../db/store';
import { GameError } from '../../../shared/src/engine/errors';
import * as game from '../../../shared/src/engine/game';
import type { RoomState } from '../../../shared/src/engine/state';
import { privateHand, publicRoom } from '../../../shared/src/engine/views';
import { RoomService } from '../rooms/roomService';

const HOST_GRACE_MS = 45_000;
type Reply = (r: Ack<unknown>) => void;
type Joined = { room: PublicRoom; hand: PrivateHand | null };

export function registerSockets(io: Server, store: Store, rooms: RoomService, hostGraceMs = HOST_GRACE_MS) {
  const channel = (code: string) => `room:${code}`;
  const personal = (code: string, playerId: string) => `room:${code}:${playerId}`;

  const sendState = (room: RoomState) => io.to(channel(room.code)).emit('room:state', publicRoom(room));
  const sendEvents = (code: string, events: GameEvent[]) => events.forEach((e) => io.to(channel(code)).emit('game:event', e));
  const sendHands = (room: RoomState, ids: string[] = room.players.map((p) => p.id)) => {
    for (const id of ids) {
      const hand = privateHand(room, id);
      if (hand) io.to(personal(room.code, id)).emit('hand:private', hand);
    }
  };

  /** If the host stays away, pass the role to a connected player so the game is not stuck. */
  const watching = new Set<string>();
  function watchHost(room: RoomState) {
    const { code, hostId } = room;
    if (watching.has(code) || room.players.find((p) => p.id === hostId)?.connected !== false) return;
    watching.add(code);
    setTimeout(async () => {
      watching.delete(code);
      try {
        const { room: r, value } = await rooms.update(code, (d) => {
          const host = d.players.find((x) => x.id === d.hostId);
          const next = d.players.find((x) => x.connected);
          if (host?.connected || !next) return { value: null };
          d.hostId = next.id;
          return { value: next.name };
        });
        if (value) { sendState(r); sendEvents(code, [{ type: 'notice', message: `${value} is now the host.` }]); }
      } catch { /* room closed meanwhile */ }
    }, hostGraceMs).unref();
  }

  io.use(async (socket, next) => {
    try {
      const user = await authenticate(store, socket.handshake.auth?.token);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      next();
    } catch { next(new Error('server_error')); }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as User;
    let hits: number[] = [];

    const inRoom = (): string => {
      const code = socket.data.code as string | undefined;
      if (!code) throw new GameError('You are not in a room.');
      return code;
    };

    const on = (event: string, handler: (payload: any) => Promise<unknown>) => {
      socket.on(event, async (payload: unknown, reply?: Reply) => {
        const respond: Reply = typeof reply === 'function' ? reply : () => {};
        const now = Date.now();
        hits = hits.filter((t) => now - t < 5000);
        if (hits.push(now) > 40) return respond({ ok: false, error: 'Slow down a little.' });
        try {
          respond({ ok: true, data: await handler(payload ?? {}) });
        } catch (e) {
          if (!(e instanceof GameError)) console.error(event, e);
          respond({ ok: false, error: e instanceof GameError ? e.message : 'Something went wrong. Try again.' });
        }
      });
    };

    /** Binds this socket to a room. A second device for the same player replaces the first. */
    async function attach(code: string) {
      for (const other of await io.in(personal(code, user.id)).fetchSockets()) {
        if (other.id === socket.id) continue;
        other.data.code = undefined;
        other.leave(channel(code));
        other.leave(personal(code, user.id));
        other.emit('room:removed', 'You opened this game on another device.');
      }
      socket.data.code = code;
      await socket.join([channel(code), personal(code, user.id)]);
    }

    async function leaveCurrent() {
      const code = socket.data.code as string | undefined;
      if (!code) return;
      socket.data.code = undefined;
      await socket.leave(channel(code));
      await socket.leave(personal(code, user.id));
      const { room, value } = await rooms.update(code, (d) => ({ value: game.leaveRoom(d, user.id) }));
      sendState(room);
      sendEvents(code, value);
    }

    const joined = (room: RoomState): Joined => ({ room: publicRoom(room), hand: privateHand(room, user.id) });

    async function enter(code: string, change: (d: RoomState) => void): Promise<Joined> {
      await rooms.update(code, (d) => { change(d); return { value: null }; });
      // Give up the old seat only once the new room has accepted us.
      if (socket.data.code && socket.data.code !== code) await leaveCurrent();
      await attach(code);
      const room = (await rooms.get(code))!; // re-read: it may have changed while we were leaving
      sendState(room);
      watchHost(room);
      return joined(room);
    }

    const profile = (p: any) => ({ id: user.id, name: p.name ?? user.name, avatar: user.avatar });

    on('room:create', async (p) => {
      const room = await rooms.create((code) => game.createRoom(code, profile(p), p.settings, p.characters));
      await leaveCurrent();
      await attach(room.code);
      return joined(room);
    });

    on('room:join', async (p) => {
      const code = RoomService.normalizeCode(p.code);
      const target = await rooms.get(code);
      if (!target || target.status === 'closed') throw new GameError('No room with that code.');
      return enter(code, (d) => game.joinRoom(d, profile(p)));
    });

    on('room:resume', async (p) => {
      const code = RoomService.normalizeCode(p.code);
      return enter(code, (d) => {
        const me = d.players.find((x) => x.id === user.id);
        if (!me) throw new GameError('You are no longer in that room.');
        me.connected = true;
      });
    });

    on('room:leave', async () => { await leaveCurrent(); });

    /** Run an engine action on the current room, then publish the outcome. */
    async function act(
      change: (d: RoomState) => { events?: GameEvent[]; hands?: string[] | 'all'; finished?: RoundResult | null },
    ) {
      const code = inRoom();
      const { room, value } = await rooms.update(code, (d) => {
        const out = change(d);
        return { value: out, finished: out.finished };
      });
      if (value.hands) sendHands(room, value.hands === 'all' ? undefined : value.hands);
      sendState(room);
      sendEvents(code, value.events ?? []);
    }

    on('room:settings', (p) => act((d) => { game.updateSettings(d, user.id, p.settings); return {}; }));
    on('room:characters', (p) => act((d) => { game.configureCharacters(d, user.id, p.characters); return {}; }));

    on('room:kick', async (p) => {
      const code = inRoom();
      await act((d) => { game.removePlayer(d, user.id, String(p.playerId)); return {}; });
      for (const s of await io.in(personal(code, String(p.playerId))).fetchSockets()) {
        s.data.code = undefined;
        s.leave(channel(code));
        s.leave(personal(code, String(p.playerId)));
        s.emit('room:removed', 'The host removed you from the room.');
      }
    });

    on('room:close', async () => {
      const code = inRoom();
      await rooms.update(code, (d) => { game.requireHost(d, user.id); d.status = 'closed'; d.round = null; return { value: null }; });
      socket.to(channel(code)).emit('room:removed', 'The host closed the room.');
      for (const s of await io.in(channel(code)).fetchSockets()) {
        const id = (s.data.user as User).id;
        s.data.code = undefined;
        s.leave(channel(code));
        s.leave(personal(code, id));
      }
    });

    on('profile:update', async (p) => {
      const name = game.cleanName(p.name);
      const avatar = Number.isInteger(p.avatar) && p.avatar >= 0 && p.avatar < 64 ? p.avatar : user.avatar;
      await store.updateUser(user.id, name, avatar);
      Object.assign(user, { name, avatar });
    });

    on('game:start', () => act((d) => ({ events: game.distributeCharacters(d, user.id), hands: 'all' })));
    on('game:select', (p) => act((d) => ({ events: game.selectPlayer(d, user.id, p.targetId) })));
    on('game:guess', (p) => act((d) => {
      if (typeof p.turn !== 'number' || p.roundId !== d.round?.roundId) throw new GameError('That guess is out of date.');
      const out = game.submitGuess(d, user.id, p.targetId, p.turn);
      return { events: out.events, hands: out.completed ? undefined : out.affected, finished: out.completed };
    }));
    on('game:endRound', () => act((d) => {
      const out = game.endRound(d, user.id);
      return { events: out.events, finished: out.result };
    }));
    on('game:restartRound', () => act((d) => ({ events: game.restartRound(d, user.id), hands: 'all' })));
    on('game:playAgain', () => act((d) => { game.playAgain(d, user.id); return {}; }));

    socket.on('disconnect', async () => {
      const code = socket.data.code as string | undefined;
      if (!code) return;
      try {
        if ((await io.in(personal(code, user.id)).fetchSockets()).length) return;
        const { room } = await rooms.update(code, (d) => {
          const me = d.players.find((x) => x.id === user.id);
          if (me) me.connected = false;
          return { value: null };
        });
        sendState(room);
        watchHost(room);
      } catch (e) {
        if (!(e instanceof GameError)) console.error('disconnect', e);
      }
    });
  });
}
