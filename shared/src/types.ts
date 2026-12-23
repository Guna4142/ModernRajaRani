// Types shared by server and mobile app. No runtime dependencies.
export type CharacterKind = 'king' | 'queen' | 'other';
export type ArtKey =
  | 'king' | 'queen' | 'prince' | 'princess' | 'minister'
  | 'police' | 'thief' | 'commander' | 'custom';

export interface CharacterDef {
  id: string;
  name: string;
  points: number;
  kind: CharacterKind;
  art: ArtKey;
}

export type ScoringMode = 'final' | 'initial';
/** A round always ends when the Queen is found. guesses: also ends after N guesses. first_correct: no guess limit. */
export type EndCondition = 'guesses' | 'first_correct';
export type GameMode = 'classic' | 'showdown' | 'custom';

export interface Settings {
  maxPlayers: number;
  totalRounds: number;
  gameMode: GameMode;
  scoringMode: ScoringMode;
  endCondition: EndCondition;
  guessLimit: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: number;
  connected: boolean;
  totalScore: number;
  isHost: boolean;
}

export interface GuessRecord {
  n: number;
  kingId: string;
  kingName: string;
  targetId: string;
  targetName: string;
  correct: boolean;
}

export interface ScoreRow {
  playerId: string;
  playerName: string;
  avatar: number;
  character: CharacterDef;
  initialCharacter: CharacterDef;
  points: number;
  total: number;
  rank: number;
}

export interface RoundResult {
  roundId: string;
  number: number;
  scoringMode: ScoringMode;
  rows: ScoreRow[];
  guesses: GuessRecord[];
  winnerIds: string[];
}

export interface PublicRound {
  roundId: string;
  number: number;
  kingId: string;
  selectedId: string | null;
  /** Sequence number of the next guess. Sent back with a guess so duplicates are rejected. */
  turn: number;
  guesses: GuessRecord[];
  characterList: CharacterDef[];
}

export type RoomStatus = 'lobby' | 'in_round' | 'round_over' | 'game_over' | 'closed';

export interface PublicRoom {
  code: string;
  hostId: string;
  status: RoomStatus;
  settings: Settings;
  /** null = use the defaults for however many players have joined */
  customCharacters: CharacterDef[] | null;
  players: PublicPlayer[];
  round: PublicRound | null;
  results: RoundResult[];
  /** true when the latest round was thrown away because a player left */
  roundCancelled: boolean;
  version: number;
}

export interface PrivateHand {
  roomCode: string;
  roundId: string;
  character: CharacterDef;
  /** number of guesses made when this hand was sent */
  turn: number;
}

export type GameEvent =
  | { type: 'round_started'; roundId: string; kingId: string; message: string }
  | { type: 'selected'; kingId: string; targetId: string; message: string }
  | { type: 'guess'; guess: GuessRecord; newKingId: string; message: string }
  | { type: 'round_completed'; roundId: string; message: string }
  | { type: 'notice'; message: string };

export type Ack<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export interface LeaderboardEntry { playerId: string; name: string; points: number; rounds: number; wins: number }
export interface HistoryEntry { roomCode: string; round: number; character: string; points: number; won: boolean; playedAt: string }
