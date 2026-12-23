import type { HistoryEntry, LeaderboardEntry, RoundResult } from '../../../shared/src/types';
import type { RoomState } from '../../../shared/src/engine/state';

export interface User { id: string; tokenHash: string; name: string; avatar: number }

export interface Store {
  createUser(u: User): Promise<void>;
  findUserByTokenHash(hash: string): Promise<User | null>;
  updateUser(id: string, name: string, avatar: number): Promise<void>;
  loadRoom(code: string): Promise<RoomState | null>;
  /** Atomically writes the room (only if the stored version is state.version - 1) and any finished round. */
  saveRoom(state: RoomState, finished?: RoundResult | null): Promise<void>;
  leaderboard(limit: number): Promise<LeaderboardEntry[]>;
  history(playerId: string, limit: number): Promise<HistoryEntry[]>;
  close(): Promise<void>;
}
