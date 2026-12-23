// Owns live rooms. Every change to a room runs one at a time and is persisted before it takes effect.
import { randomInt } from 'node:crypto';
import type { RoundResult } from '../../../shared/src/types';
import type { Store } from '../db/store';
import { GameError } from '../../../shared/src/engine/errors';
import type { RoomState } from '../../../shared/src/engine/state';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alike characters

export class RoomService {
  private rooms = new Map<string, RoomState>();
  private queues = new Map<string, Promise<unknown>>();

  constructor(private store: Store) {}

  static normalizeCode(code: unknown): string {
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{6}$/.test(c)) throw new GameError('Room codes are 6 letters and numbers.');
    return c;
  }

  private lock<T>(code: string, job: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(code) ?? Promise.resolve()).then(job, job);
    const tail = run.catch(() => {}).then(() => { if (this.queues.get(code) === tail) this.queues.delete(code); });
    this.queues.set(code, tail);
    return run;
  }

  async get(code: string): Promise<RoomState | null> {
    let room = this.rooms.get(code);
    if (!room) {
      const stored = await this.store.loadRoom(code);
      if (!stored) return null;
      // After a server restart nobody is connected until they resume.
      stored.players.forEach((p) => (p.connected = false));
      room = this.rooms.get(code) ?? stored;
      this.rooms.set(code, room);
    }
    return room;
  }

  async create(build: (code: string) => RoomState): Promise<RoomState> {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
      if (await this.get(code)) continue;
      const room = build(code);
      room.version = 1;
      await this.store.saveRoom(room);
      this.rooms.set(code, room);
      return room;
    }
    throw new GameError('Could not create a room. Try again.');
  }

  /** Runs `change` on a copy. If it throws, or saving fails, the room is untouched. */
  update<T>(code: string, change: (draft: RoomState) => { value: T; finished?: RoundResult | null }) {
    return this.lock(code, async () => {
      const current = await this.get(code);
      if (!current || current.status === 'closed') throw new GameError('That room does not exist.');
      const draft = structuredClone(current);
      const { value, finished } = change(draft);
      draft.version = current.version + 1;
      await this.store.saveRoom(draft, finished);
      if (draft.status === 'closed') this.rooms.delete(code);
      else this.rooms.set(code, draft);
      return { room: draft, value };
    });
  }
}
