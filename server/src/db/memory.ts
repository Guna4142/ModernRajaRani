// For tests and quick local play. Data is lost when the server stops.
import type { HistoryEntry, RoundResult } from '../../../shared/src/types';
import type { RoomState } from '../../../shared/src/engine/state';
import type { Store, User } from './store';

export class MemoryStore implements Store {
  private users = new Map<string, User>();
  private rooms = new Map<string, string>();
  private scores: (HistoryEntry & { playerId: string; name: string; roundId: string })[] = [];

  async createUser(u: User) { this.users.set(u.id, { ...u }); }
  async findUserByTokenHash(hash: string) { return [...this.users.values()].find((u) => u.tokenHash === hash) ?? null; }
  async updateUser(id: string, name: string, avatar: number) {
    const u = this.users.get(id);
    if (u) Object.assign(u, { name, avatar });
  }
  async loadRoom(code: string) {
    const raw = this.rooms.get(code);
    return raw ? (JSON.parse(raw) as RoomState) : null;
  }
  async saveRoom(state: RoomState, finished?: RoundResult | null) {
    const old = await this.loadRoom(state.code);
    if (old && old.version !== state.version - 1) throw new Error('Version conflict');
    this.rooms.set(state.code, JSON.stringify(state));
    if (finished && !this.scores.some((s) => s.roundId === finished.roundId)) {
      for (const r of finished.rows) {
        this.scores.push({
          roundId: finished.roundId, playerId: r.playerId, name: r.playerName, roomCode: state.code,
          round: finished.number, character: r.character.name, points: r.points,
          won: finished.winnerIds.includes(r.playerId), playedAt: new Date().toISOString(),
        });
      }
    }
  }
  async leaderboard(limit: number) {
    const by = new Map<string, { playerId: string; name: string; points: number; rounds: number; wins: number }>();
    for (const s of this.scores) {
      const e = by.get(s.playerId) ?? { playerId: s.playerId, name: s.name, points: 0, rounds: 0, wins: 0 };
      e.name = this.users.get(s.playerId)?.name ?? s.name;
      e.points += s.points; e.rounds++; e.wins += s.won ? 1 : 0;
      by.set(s.playerId, e);
    }
    return [...by.values()].sort((a, b) => b.points - a.points).slice(0, limit);
  }
  async history(playerId: string, limit: number) {
    return this.scores.filter((s) => s.playerId === playerId).reverse().slice(0, limit)
      .map(({ roomCode, round, character, points, won, playedAt }) => ({ roomCode, round, character, points, won, playedAt }));
  }
  async close() {}
}
