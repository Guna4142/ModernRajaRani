import type { ArtKey, CharacterDef } from '../types';
import { MAX_PLAYERS, MIN_PLAYERS } from '../characters';
import { GameError } from './errors';

const ART: ArtKey[] = ['king', 'queen', 'prince', 'princess', 'minister', 'police', 'thief', 'commander', 'custom'];

/** Validates an untrusted character list and returns a clean copy. Order is preserved. */
export function validateCharacters(input: unknown, expectedCount?: number): CharacterDef[] {
  if (!Array.isArray(input)) throw new GameError('Character list must be an array.');
  if (input.length < MIN_PLAYERS || input.length > MAX_PLAYERS) {
    throw new GameError(`Choose between ${MIN_PLAYERS} and ${MAX_PLAYERS} characters.`);
  }
  if (expectedCount !== undefined && input.length !== expectedCount) {
    throw new GameError(`You need exactly ${expectedCount} characters, one per player (you have ${input.length}).`);
  }
  const names = new Set<string>();
  const ids = new Set<string>();
  const list = input.map((raw): CharacterDef => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    const id = typeof r.id === 'string' ? r.id : '';
    const points = r.points;
    if (!name || name.length > 20) throw new GameError('Each character needs a name of 1 to 20 characters.');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new GameError('Invalid character id.');
    if (typeof points !== 'number' || !Number.isInteger(points) || points < 0 || points > 1_000_000) {
      throw new GameError(`Points for ${name} must be a whole number from 0 to 1,000,000.`);
    }
    if (names.has(name.toLowerCase())) throw new GameError(`Duplicate character name: ${name}.`);
    if (ids.has(id)) throw new GameError('Duplicate character id.');
    names.add(name.toLowerCase());
    ids.add(id);
    const kind = r.kind === 'king' || r.kind === 'queen' ? r.kind : 'other';
    const art = ART.includes(r.art as ArtKey) ? (r.art as ArtKey) : 'custom';
    return { id, name, points, kind, art: kind === 'other' ? art : kind };
  });
  if (list.filter((x) => x.kind === 'king').length !== 1) throw new GameError('There must be exactly one King.');
  if (list.filter((x) => x.kind === 'queen').length !== 1) throw new GameError('There must be exactly one Queen.');
  return list;
}
