import type { CharacterDef, GuessRecord, RoomStatus, RoundResult, Settings } from '../types';

export interface Player {
  id: string;
  name: string;
  avatar: number;
  connected: boolean;
  totalScore: number;
}

/** SERVER ONLY. `hands` must never be sent to clients; use views.ts. */
export interface RoundState {
  roundId: string;
  number: number;
  characterList: CharacterDef[];
  hands: Record<string, string>;
  initialHands: Record<string, string>;
  kingId: string;
  selectedId: string | null;
  guesses: GuessRecord[];
  completed: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  status: RoomStatus;
  settings: Settings;
  customCharacters: CharacterDef[] | null;
  players: Player[];
  round: RoundState | null;
  roundsPlayed: number;
  results: RoundResult[];
  roundCancelled?: boolean; // optional: rooms saved by older versions lack it
  version: number;
}

export type Rng = (maxExclusive: number) => number;
