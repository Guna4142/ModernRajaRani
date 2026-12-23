import type { ArtKey, CharacterDef, GameMode, Settings } from './types';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;

const c = (id: ArtKey, name: string, points: number): CharacterDef => ({
  id, name, points, art: id,
  kind: id === 'king' || id === 'queen' ? id : 'other',
});

export const PREDEFINED: CharacterDef[] = [
  c('king', 'King', 10000), c('queen', 'Queen', 8000), c('prince', 'Prince', 6000),
  c('princess', 'Princess', 5000), c('minister', 'Minister', 4000), c('police', 'Police', 3000),
  c('thief', 'Thief', 0), c('commander', 'Commander', 2000),
];

const DEFAULT_SETS: Record<number, ArtKey[]> = {
  4: ['king', 'queen', 'police', 'thief'],
  5: ['king', 'queen', 'minister', 'police', 'thief'],
  6: ['king', 'queen', 'prince', 'minister', 'police', 'thief'],
  7: ['king', 'queen', 'prince', 'princess', 'minister', 'police', 'thief'],
  8: ['king', 'queen', 'prince', 'princess', 'minister', 'police', 'thief', 'commander'],
};

export function defaultCharacters(players: number): CharacterDef[] {
  const n = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, players));
  return DEFAULT_SETS[n].map((id) => ({ ...PREDEFINED.find((p) => p.id === id)! }));
}

export const MODE_PRESETS: Record<Exclude<GameMode, 'custom'>, Partial<Settings>> = {
  classic: { endCondition: 'guesses', guessLimit: 10 },
  showdown: { endCondition: 'first_correct' },
};

export const DEFAULT_SETTINGS: Settings = {
  maxPlayers: 4, totalRounds: 3, gameMode: 'classic', scoringMode: 'final',
  endCondition: 'guesses', guessLimit: 10,
};
