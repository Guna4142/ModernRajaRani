// Real sockets against the real server. Uses PostgreSQL if TEST_DATABASE_URL is set.
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { MemoryStore } from '../src/db/memory';
import { PgStore, migrate } from '../src/db/postgres';
import type { Store } from '../src/db/store';

let store: Store;
let url = '';
let server: ReturnType<typeof createApp>;
const clients: Client[] = [];

async function boot() {
  server = createApp(store);
  await new Promise<void>((r) => server.http.listen(0, r));
  url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
}
const stop = async () => { clients.forEach((c) => c.socket?.disconnect()); await new Promise<void>((r) => server.io.close(() => r())); await wait(200); };
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));

class Client {
  socket!: Socket;
  token = '';
  id = '';
  state: any;
  hand: any;
  log: string[] = []; // everything this device ever received
  removed = '';
  constructor(public name: string) {}
  async signIn() {
    const res = await fetch(`${url}/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: this.name }) });
    const data = await res.json();
    this.token = data.token; this.id = data.playerId;
    clients.push(this);
    await this.connect();
    return this;
  }
  async connect() {
    this.socket = io(url, { auth: { token: this.token }, transports: ['websocket'], forceNew: true });
    this.socket.on('room:state', (s) => { this.state = s; });
    this.socket.on('hand:private', (h) => { this.hand = h; });
    this.socket.on('room:removed', (m) => { this.removed = m; });
    this.socket.onAny((e, p) => this.log.push(JSON.stringify([e, p])));
    await new Promise<void>((ok, no) => { this.socket.once('connect', () => ok()); this.socket.once('connect_error', no); });
  }
  async send(event: string, payload: object = {}) {
    const r = await this.socket.timeout(3000).emitWithAck(event, payload);
    if (r.ok && r.data?.room) { this.state = r.data.room; this.hand = r.data.hand; }
    await wait(30);
    return r;
  }
  guess(targetId: string) { return this.send('game:guess', { targetId, turn: this.state.round.turn, roundId: this.state.round.roundId }); }
}

beforeAll(async () => {
  const db = process.env.TEST_DATABASE_URL;
  if (db) {
    const pool = new pg.Pool({ connectionString: db });
    await migrate(pool, join(__dirname, '../src/db/migrations'));
    store = new PgStore(pool);
  } else store = new MemoryStore();
  await boot();
});
afterAll(async () => { await stop(); await store.close(); });

describe(`multiplayer (${process.env.TEST_DATABASE_URL ? 'PostgreSQL' : 'memory'})`, () => {
  let players: Client[];
  let code = '';
  const king = () => players.find((p) => p.id === players[0].state.round.kingId)!;
  const holder = (kind: string) => players.find((p) => p.hand.character.kind === kind)!;

  it('rejects unauthenticated sockets', async () => {
    const s = io(url, { auth: { token: 'x'.repeat(40) }, transports: ['websocket'], forceNew: true });
    await new Promise<void>((r) => s.once('connect_error', (e) => { expect(e.message).toBe('unauthorized'); r(); }));
    s.close();
  });

  it('creates a room, joins four players and deals one private card each', async () => {
    players = await Promise.all(['Asha', 'Bala', 'Chitra', 'Dev'].map((n) => new Client(n).signIn()));
    const [host, ...others] = players;
    const made = await host.send('room:create', { name: host.name, settings: { maxPlayers: 4, totalRounds: 2, guessLimit: 3 } });
    code = made.data.room.code;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    for (const p of others) expect((await p.send('room:join', { code: code.toLowerCase(), name: p.name })).ok).toBe(true);
    expect((await others[0].send('game:start')).error).toMatch(/host/);
    const late = await new Client('Esha').signIn();
    expect((await late.send('room:join', { code, name: 'Esha' })).error).toMatch(/full/);
    expect((await host.send('game:start')).ok).toBe(true);
    await wait();
    expect(players.map((p) => p.hand.character.id).sort()).toEqual(['king', 'police', 'queen', 'thief']);
    expect(holder('king')).toBe(king());
    expect((await late.send('room:join', { code, name: 'Esha' })).error).toMatch(/started/);
    expect((await late.send('room:resume', { code })).error).toBeTruthy();
    expect((await late.send('game:endRound')).error).toMatch(/not in a room/);
  });

  it('never sends a device another player’s card', () => {
    for (const p of players) {
      const all = p.log.join('\n');
      expect(all).not.toContain('"hands"');
      expect(p.log.filter((l) => l.startsWith('["hand:private"')).length).toBe(1);
    }
  });

  it('lets only the King guess, and accepts a double tap only once', async () => {
    const k = king();
    const other = players.find((p) => p !== k)!;
    expect((await other.guess(k.id)).error).toMatch(/current King/);
    const wrong = players.find((p) => p !== k && p.hand.character.kind !== 'queen')!;
    await k.send('game:select', { targetId: wrong.id });
    expect(players.every((p) => p.state.round.selectedId === wrong.id)).toBe(true);
    const payload = { targetId: wrong.id, turn: 0, roundId: k.state.round.roundId };
    const [a, b] = await Promise.all([k.send('game:guess', payload), k.send('game:guess', payload)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    await wait();
    expect(king()).toBe(wrong);
    expect(wrong.hand.character.kind).toBe('king');
    expect(players.every((p) => p.state.round.guesses.length === 1)).toBe(true);
    // Only the two players who swapped were sent a new card.
    expect(players.map((p) => p.log.filter((l) => l.startsWith('["hand:private"')).length).sort()).toEqual([1, 1, 2, 2]);
  });

  it('restores a player after a disconnect, even across a server restart', async () => {
    const lost = players[2];
    const card = lost.hand.character.id;
    lost.socket.disconnect();
    await wait(150);
    expect(players[0].state.players.find((p: any) => p.id === lost.id).connected).toBe(false);
    await lost.connect();
    expect((await lost.send('room:resume', { code })).data.hand.character.id).toBe(card);
    if (!process.env.TEST_DATABASE_URL) return;
    const cards = players.map((p) => p.hand.character.id);
    await stop();
    await boot();
    for (const p of players) { await p.connect(); await p.send('room:resume', { code }); }
    expect(players.map((p) => p.hand.character.id)).toEqual(cards);
  });

  it('finishes two rounds, records each score once and builds the leaderboard', async () => {
    for (let round = 1; round <= 2; round++) {
      if (round === 2) { await players[0].send('game:start'); await wait(); }
      while (players[0].state.status === 'in_round') {
        const k = king();
        expect((await k.guess(holder('queen').id)).ok).toBe(true);
        await wait();
      }
    }
    const state = players[0].state;
    expect(state.status).toBe('game_over');
    expect(state.results).toHaveLength(2);
    const total = state.players.reduce((s: number, p: any) => s + p.totalScore, 0);
    expect(total).toBe(2 * 21000);
    const auth = { headers: { Authorization: `Bearer ${players[0].token}` } };
    const board = await (await fetch(`${url}/leaderboard`, auth)).json();
    const mine = players.map((p) => board.find((e: any) => e.playerId === p.id));
    expect(mine.reduce((s, e) => s + e.points, 0)).toBe(42000);
    expect(await (await fetch(`${url}/history`, auth)).json()).toHaveLength(2);
    expect((await fetch(`${url}/leaderboard`)).status).toBe(401);
  });

  it('keeps your seat when joining another room fails', async () => {
    const a = await new Client('Asha2').signIn();
    const b = await new Client('Same').signIn();
    await a.send('room:create', { name: 'Asha2' });
    const mine = a.state.code;
    await b.send('room:create', { name: 'Same' });
    expect((await a.send('room:join', { code: b.state.code, name: 'Same' })).error).toMatch(/already here/);
    expect((await a.send('room:resume', { code: mine })).ok).toBe(true);
    expect((await a.send('room:join', { code: b.state.code, name: 'Other' })).ok).toBe(true);
    expect((await b.send('room:resume', { code: mine })).error).toMatch(/not exist/);
  });

  it('passes on the host role when the host never returns after a restart', async () => {
    const memory = new MemoryStore();
    const first = createApp(memory, { hostGraceMs: 100 });
    const second = createApp(memory, { hostGraceMs: 100 });
    const main = url;
    const listen = async (s: typeof first) => {
      await new Promise<void>((r) => s.http.listen(0, r));
      url = `http://127.0.0.1:${(s.http.address() as AddressInfo).port}`;
    };
    await listen(first);
    const host = await new Client('Host').signIn();
    const guest = await new Client('Guest').signIn();
    await host.send('room:create', { name: 'Host' });
    const room = host.state.code;
    await guest.send('room:join', { code: room, name: 'Guest' });
    host.socket.disconnect(); guest.socket.disconnect();
    await new Promise<void>((r) => first.io.close(() => r()));
    await listen(second);
    await guest.connect();
    await guest.send('room:resume', { code: room });
    await wait(300);
    expect(guest.state.hostId).toBe(guest.id);
    guest.socket.disconnect();
    await new Promise<void>((r) => second.io.close(() => r()));
    url = main;
  });

  it('handles kick, leave and close', async () => {
    const [host, a, b] = players;
    await host.send('game:playAgain');
    await host.send('room:kick', { playerId: a.id });
    expect(a.removed).toMatch(/removed/);
    await b.send('room:leave');
    expect(host.state.players).toHaveLength(2);
    await host.send('room:close');
    expect(players[3].removed).toMatch(/closed/);
    expect((await a.send('room:join', { code, name: 'Bala' })).error).toMatch(/No room/);
  });
});
