import { describe, expect, it } from 'vitest';
import { defaultCharacters } from '../../shared/src/characters';
import * as game from '../../shared/src/engine/game';
import type { RoomState } from '../../shared/src/engine/state';
import { privateHand, publicRoom } from '../../shared/src/engine/views';

const NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const who = (n: string) => ({ id: n, name: n, avatar: 0 });

function lobby(players = 4, settings: object = {}): RoomState {
  const room = game.createRoom('ABC234', who('A'), { maxPlayers: 8, ...settings });
  NAMES.slice(1, players).forEach((n) => game.joinRoom(room, who(n)));
  return room;
}
/** Start a round, then force a known deal. */
function playing(cards = ['king', 'queen', 'police', 'thief'], settings: object = {}) {
  const room = lobby(cards.length, settings);
  game.distributeCharacters(room, 'A');
  const hands = Object.fromEntries(cards.map((c, i) => [NAMES[i], c]));
  Object.assign(room.round!, { hands: { ...hands }, initialHands: { ...hands } });
  game.updateCurrentKing(room.round!);
  return room;
}

describe('dealing', () => {
  it('uses the specified default cards for 4 to 8 players, each exactly once', () => {
    const counts: Record<number, string[]> = {
      4: ['king', 'police', 'queen', 'thief'], 5: ['king', 'minister', 'police', 'queen', 'thief'],
    };
    for (let n = 4; n <= 8; n++) {
      const room = lobby(n);
      game.distributeCharacters(room, 'A');
      const dealt = Object.values(room.round!.hands).sort();
      expect(dealt).toEqual(defaultCharacters(n).map((c) => c.id).sort());
      expect(new Set(dealt).size).toBe(n);
      if (counts[n]) expect(dealt).toEqual(counts[n]);
      expect(room.round!.hands[room.round!.kingId]).toBe('king');
    }
  });
  it('shuffles between rounds', () => {
    const room = lobby(8);
    const seen = new Set<string>();
    game.distributeCharacters(room, 'A');
    for (let i = 0; i < 20; i++) { game.restartRound(room, 'A'); seen.add(JSON.stringify(room.round!.hands)); }
    expect(seen.size).toBeGreaterThan(15);
  });
  it('needs 4 players and the host', () => {
    expect(() => game.distributeCharacters(lobby(3), 'A')).toThrow(/At least 4/);
    expect(() => game.distributeCharacters(lobby(4), 'B')).toThrow(/host/);
  });
});

describe('guessing and swapping', () => {
  it('wrong guess swaps cards and passes the crown (spec example)', () => {
    const room = playing();
    const out = game.submitGuess(room, 'A', 'C');
    expect(room.round!.hands).toEqual({ A: 'police', B: 'queen', C: 'king', D: 'thief' });
    expect(room.round!.kingId).toBe('C');
    expect(out.affected).toEqual(['A', 'C']);
  });
  it('correct guess makes the Queen the King (spec example)', () => {
    const room = playing(['police', 'queen', 'king', 'thief']);
    const out = game.submitGuess(room, 'C', 'B');
    expect(room.round!.hands).toEqual({ A: 'police', B: 'king', C: 'queen', D: 'thief' });
    expect(room.round!.kingId).toBe('B');
    expect(out.events[0]).toMatchObject({ type: 'guess', guess: { correct: true } });
  });
  it('rejects guesses that break the rules and changes nothing', () => {
    const room = playing();
    const before = JSON.stringify(room);
    expect(() => game.submitGuess(room, 'B', 'C')).toThrow(/current King/);
    expect(() => game.submitGuess(room, 'A', 'A')).toThrow(/yourself/);
    expect(() => game.submitGuess(room, 'A', 'Z')).toThrow(/not in this round/);
    expect(() => game.submitGuess(room, 'Z', 'C')).toThrow();
    expect(() => game.submitGuess(room, 'A', 'C', 5)).toThrow(/out of date/);
    expect(JSON.stringify(room)).toBe(before);
    expect(() => game.submitGuess(lobby(), 'A', 'B')).toThrow(/No round/);
  });
  it('ends the round on a correct guess, so the Queen cannot be guessed straight back', () => {
    const room = playing();
    const out = game.submitGuess(room, 'A', 'B');
    expect(out.completed).not.toBeNull();
    expect(() => game.submitGuess(room, 'B', 'A')).toThrow(/No round/);
  });
});

describe('round end and scoring', () => {
  it('ends at the guess limit and scores final cards once', () => {
    const room = playing(undefined, { guessLimit: 1, totalRounds: 2 });
    const out = game.submitGuess(room, 'A', 'C');
    expect(out.completed!.rows.map((r) => [r.playerId, r.points])).toEqual([['C', 10000], ['B', 8000], ['A', 3000], ['D', 0]]);
    expect(room.status).toBe('round_over');
    expect(game.completeRound(room)).toBeNull();
    expect(room.players.find((p) => p.id === 'C')!.totalScore).toBe(10000);
    expect(() => game.submitGuess(room, 'C', 'B')).toThrow(/No round/);
  });
  it('can score the originally dealt cards', () => {
    const room = playing(undefined, { guessLimit: 1, scoringMode: 'initial' });
    game.submitGuess(room, 'A', 'C');
    expect(room.players.map((p) => p.totalScore)).toEqual([10000, 8000, 3000, 0]);
  });
  it('accumulates over rounds, then ends the game', () => {
    const room = playing(undefined, { totalRounds: 2 });
    game.endRound(room, 'A');
    game.distributeCharacters(room, 'A');
    game.endRound(room, 'A');
    expect(room.status).toBe('game_over');
    expect(room.players.reduce((s, p) => s + p.totalScore, 0)).toBe(42000);
    game.playAgain(room, 'A');
    expect(room.players.every((p) => p.totalScore === 0)).toBe(true);
  });
  it('showdown mode ends when the Queen is found', () => {
    const room = playing(undefined, { gameMode: 'showdown' });
    expect(game.submitGuess(room, 'A', 'C').completed).toBeNull();
    expect(game.submitGuess(room, 'C', 'B').completed).not.toBeNull();
  });
});

describe('characters and rooms', () => {
  const list = () => defaultCharacters(4);
  it('accepts renamed, custom and reordered characters', () => {
    const room = lobby();
    const custom = list().reverse();
    custom[0] = { id: 'jester', name: 'Jester', points: 100, kind: 'other', art: 'custom' };
    game.configureCharacters(room, 'A', custom);
    game.distributeCharacters(room, 'A');
    expect(Object.values(room.round!.hands).sort()).toEqual(['jester', 'king', 'police', 'queen']);
  });
  it('rejects invalid configurations', () => {
    const room = lobby();
    const set = (l: unknown) => () => game.configureCharacters(room, 'A', l);
    expect(set(list().map((c) => (c.kind === 'queen' ? { ...c, kind: 'other' } : c)))).toThrow(/one Queen/);
    expect(set(list().map((c) => (c.kind === 'other' ? { ...c, kind: 'king' } : c)))).toThrow(/one King/);
    expect(set(list().map((c) => ({ ...c, name: 'Same' })))).toThrow(/Duplicate/);
    expect(set(list().map((c) => ({ ...c, points: -1 })))).toThrow(/Points/);
    game.configureCharacters(room, 'A', defaultCharacters(5));
    expect(() => game.distributeCharacters(room, 'A')).toThrow(/exactly 4/);
  });
  it('marks a cancelled round until the next deal', () => {
    const room = lobby(5);
    game.distributeCharacters(room, 'A');
    game.endRound(room, 'A');
    game.distributeCharacters(room, 'A');
    game.leaveRoom(room, 'E');
    expect(publicRoom(room).roundCancelled).toBe(true);
    game.distributeCharacters(room, 'A');
    expect(publicRoom(room).roundCancelled).toBe(false);
  });
  it('enforces capacity, unique names and no late joins', () => {
    const room = lobby(4, { maxPlayers: 4 });
    expect(() => game.joinRoom(room, who('E'))).toThrow(/full/);
    game.removePlayer(room, 'A', 'D');
    expect(() => game.joinRoom(room, { id: 'x', name: 'b', avatar: 0 })).toThrow(/already here/);
    const started = playing();
    expect(() => game.joinRoom(started, who('E'))).toThrow(/started/);
  });
  it('cancels the round and moves the host when the host leaves mid-round', () => {
    const room = playing();
    game.leaveRoom(room, 'A');
    expect(room.status).toBe('round_over');
    expect(room.hostId).toBe('B');
    expect(room.players.every((p) => p.totalScore === 0)).toBe(true);
  });
});

describe('hidden information', () => {
  it('public state has no cards; a private hand has only your own', () => {
    const room = playing();
    const pub = JSON.stringify(publicRoom(room));
    expect(pub).not.toContain('hands');
    expect(pub).not.toContain('initialHands');
    expect(privateHand(room, 'B')!.character.id).toBe('queen');
    expect(privateHand(room, 'Z')).toBeNull();
  });
});
