// The authoritative rules. Pure functions that mutate a RoomState: no I/O, no sockets, no UI.
import type { CharacterDef, GameEvent, GuessRecord, RoundResult, Settings } from '../types';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, MODE_PRESETS, defaultCharacters } from '../characters';
import { validateCharacters } from './validate';
import { randomInt, randomUUID } from './random';
import { characterOf, updateLeaderboard } from './scoring';
import { GameError } from './errors';
import type { Player, Rng, RoomState, RoundState } from './state';

export { calculateRoundScore, updateLeaderboard } from './scoring';

const secureRng: Rng = (n) => randomInt(n);
type Profile = { id: string; name: string; avatar: number };

export function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  if (!n || n.length > 16) throw new GameError('Enter a name of 1 to 16 characters.');
  return n;
}

function requirePlayer(room: RoomState, id: string): Player {
  const p = room.players.find((x) => x.id === id);
  if (!p) throw new GameError('You are not in this room.');
  return p;
}

export function requireHost(room: RoomState, id: string) {
  requirePlayer(room, id);
  if (room.hostId !== id) throw new GameError('Only the host can do that.');
}

function requireBetweenRounds(room: RoomState) {
  if (room.status === 'in_round') throw new GameError('Not possible while a round is being played.');
}

export function sanitizeSettings(base: Settings, patch: unknown): Settings {
  const p = (patch ?? {}) as Partial<Settings>;
  const int = (v: unknown, lo: number, hi: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
  const next: Settings = {
    maxPlayers: int(p.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, base.maxPlayers),
    totalRounds: int(p.totalRounds, 1, 20, base.totalRounds),
    gameMode: ['classic', 'showdown', 'custom'].includes(p.gameMode as string) ? p.gameMode! : base.gameMode,
    scoringMode: p.scoringMode === 'final' || p.scoringMode === 'initial' ? p.scoringMode : base.scoringMode,
    endCondition: ['guesses', 'first_correct'].includes(p.endCondition as string) ? p.endCondition! : base.endCondition,
    guessLimit: int(p.guessLimit, 1, 100, base.guessLimit),
  };
  // Choosing a preset applies it; editing an individual rule turns the mode into "custom".
  if (p.gameMode && p.gameMode !== 'custom' && p.gameMode !== base.gameMode) {
    Object.assign(next, MODE_PRESETS[next.gameMode as 'classic' | 'showdown']);
  } else if (next.endCondition !== base.endCondition) {
    next.gameMode = 'custom';
  }
  return next;
}

export function createRoom(code: string, host: Profile, settings: unknown, characters?: unknown): RoomState {
  const room: RoomState = {
    code, hostId: host.id, status: 'lobby', settings: sanitizeSettings(DEFAULT_SETTINGS, settings),
    customCharacters: null, players: [], round: null, roundsPlayed: 0, results: [], version: 0,
  };
  room.players.push({ id: host.id, name: cleanName(host.name), avatar: host.avatar, connected: true, totalScore: 0 });
  if (characters != null) configureCharacters(room, host.id, characters);
  return room;
}

export function joinRoom(room: RoomState, who: Profile) {
  const existing = room.players.find((p) => p.id === who.id);
  if (existing) { existing.connected = true; return; }
  if (room.status === 'closed') throw new GameError('This room is closed.');
  if (room.status !== 'lobby') throw new GameError('This game has already started.');
  if (room.players.length >= room.settings.maxPlayers) throw new GameError('This room is full.');
  const name = cleanName(who.name);
  if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new GameError(`Someone called ${name} is already here. Pick another name.`);
  }
  room.players.push({ id: who.id, name, avatar: who.avatar, connected: true, totalScore: 0 });
}

/** Leaving mid-round cancels that round (no points), because cards must match players. */
export function leaveRoom(room: RoomState, playerId: string): GameEvent[] {
  const p = requirePlayer(room, playerId);
  const events: GameEvent[] = [{ type: 'notice', message: `${p.name} left the room.` }];
  room.players = room.players.filter((x) => x.id !== playerId);
  if (room.status === 'in_round') {
    room.round = null;
    room.status = 'round_over';
    room.roundCancelled = true;
    events.push({ type: 'notice', message: 'The round was cancelled. No points were awarded.' });
  }
  if (!room.players.length) room.status = 'closed';
  else if (room.hostId === playerId) {
    const next = room.players.find((x) => x.connected) ?? room.players[0];
    room.hostId = next.id;
    events.push({ type: 'notice', message: `${next.name} is now the host.` });
  }
  return events;
}

export function removePlayer(room: RoomState, hostId: string, targetId: string) {
  requireHost(room, hostId);
  if (room.status === 'in_round') throw new GameError('Players cannot be removed during a round.');
  if (targetId === hostId) throw new GameError('The host cannot remove themselves.');
  requirePlayer(room, targetId);
  room.players = room.players.filter((p) => p.id !== targetId);
}

export function updateSettings(room: RoomState, hostId: string, patch: unknown) {
  requireHost(room, hostId);
  requireBetweenRounds(room);
  const next = sanitizeSettings(room.settings, patch);
  if (next.maxPlayers < room.players.length) throw new GameError(`${room.players.length} players are already here.`);
  room.settings = next;
}

/** `null` restores the default character set. */
export function configureCharacters(room: RoomState, hostId: string, list: unknown) {
  requireHost(room, hostId);
  requireBetweenRounds(room);
  room.customCharacters = list == null ? null : validateCharacters(list);
}

export function charactersForGame(room: RoomState): CharacterDef[] {
  return room.customCharacters
    ? validateCharacters(room.customCharacters, room.players.length)
    : defaultCharacters(room.players.length);
}

export function shuffle<T>(items: T[], rng: Rng = secureRng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function getCurrentKing(round: RoundState): string {
  const kingCard = round.characterList.find((c) => c.kind === 'king')!.id;
  return Object.keys(round.hands).find((pid) => round.hands[pid] === kingCard)!;
}

export function updateCurrentKing(round: RoundState) {
  round.kingId = getCurrentKing(round);
}

export function distributeCharacters(room: RoomState, hostId: string, rng: Rng = secureRng): GameEvent[] {
  requireHost(room, hostId);
  requireBetweenRounds(room);
  if (room.status === 'game_over') throw new GameError('The game is over. Choose Play Again first.');
  if (room.players.length < MIN_PLAYERS) throw new GameError(`At least ${MIN_PLAYERS} players are needed.`);
  if (room.players.some((p) => !p.connected)) throw new GameError('Wait for everyone to reconnect, or remove them.');
  const list = charactersForGame(room);
  const deck = shuffle(list.map((c) => c.id), rng);
  const hands = Object.fromEntries(room.players.map((p, i) => [p.id, deck[i]]));
  const round: RoundState = {
    roundId: randomUUID(), number: room.roundsPlayed + 1, characterList: list,
    hands, initialHands: { ...hands }, kingId: '', selectedId: null,
    guesses: [], completed: false,
  };
  updateCurrentKing(round);
  room.round = round;
  room.status = 'in_round';
  room.roundCancelled = false;
  const king = requirePlayer(room, round.kingId);
  return [{
    type: 'round_started', roundId: round.roundId, kingId: king.id,
    message: `${king.name} is the ${characterOf(round, round.hands[king.id]).name}. The game begins!`,
  }];
}

function activeRound(room: RoomState): RoundState {
  if (room.status !== 'in_round' || !room.round || room.round.completed) throw new GameError('No round is being played.');
  return room.round;
}

export function validateGuess(room: RoomState, playerId: string, targetId: unknown): asserts targetId is string {
  const round = activeRound(room);
  requirePlayer(room, playerId);
  if (round.kingId !== playerId) throw new GameError('Only the current King can guess.');
  if (typeof targetId !== 'string' || !room.players.some((p) => p.id === targetId) || !(targetId in round.hands)) {
    throw new GameError('That player is not in this round.');
  }
  if (targetId === playerId) throw new GameError('You cannot select yourself.');
}

/** The King highlights someone for everyone to see, before confirming. */
export function selectPlayer(room: RoomState, playerId: string, targetId: unknown): GameEvent[] {
  if (targetId === null) {
    const r = activeRound(room);
    if (r.kingId !== playerId) throw new GameError('Only the current King can guess.');
    r.selectedId = null;
    return [];
  }
  validateGuess(room, playerId, targetId);
  const round = room.round!;
  round.selectedId = targetId;
  const king = requirePlayer(room, playerId);
  const target = requirePlayer(room, targetId);
  return [{
    type: 'selected', kingId: playerId, targetId,
    message: `${king.name} (${characterOf(round, round.hands[playerId]).name}) has selected ${target.name}.`,
  }];
}

export function swapCharacters(round: RoundState, a: string, b: string) {
  if (a === b || !(a in round.hands) || !(b in round.hands)) throw new GameError('Invalid card swap.');
  [round.hands[a], round.hands[b]] = [round.hands[b], round.hands[a]];
}

export interface GuessOutcome { events: GameEvent[]; affected: [string, string]; completed: RoundResult | null }

/**
 * Right or wrong, the two players swap cards, so the target becomes King.
 * A wrong guess gives the old King the target's card; a correct one makes them the Queen.
 * `turn` must equal the number of guesses already made, which rejects double taps and replays.
 */
export function submitGuess(room: RoomState, playerId: string, targetId: unknown, turn?: unknown): GuessOutcome {
  validateGuess(room, playerId, targetId);
  const round = room.round!;
  if (turn !== undefined && turn !== round.guesses.length) throw new GameError('That guess is out of date.');
  const king = requirePlayer(room, playerId);
  const target = requirePlayer(room, targetId);
  const correct = characterOf(round, round.hands[targetId]).kind === 'queen';
  swapCharacters(round, playerId, targetId);
  updateCurrentKing(round);
  round.selectedId = null;
  const guess: GuessRecord = {
    n: round.guesses.length + 1, kingId: king.id, kingName: king.name,
    targetId: target.id, targetName: target.name, correct,
  };
  round.guesses.push(guess);
  const kingName = characterOf(round, round.hands[targetId]).name;
  const queenName = round.characterList.find((c) => c.kind === 'queen')!.name;
  const events: GameEvent[] = [{
    type: 'guess', guess, newKingId: target.id,
    message: correct
      ? `Correct! ${target.name} was the ${queenName} and is now the ${kingName}.`
      : `Wrong guess. Cards swapped: ${target.name} is now the ${kingName}.`,
  }];
  const { endCondition, guessLimit } = room.settings;
  // A correct guess reveals who the new Queen is, so play cannot continue with these cards.
  const over = correct || (endCondition === 'guesses' && round.guesses.length >= guessLimit);
  const completed = over ? completeRound(room) : null;
  if (completed) events.push({ type: 'round_completed', roundId: round.roundId, message: `Round ${round.number} is over!` });
  return { events, affected: [playerId, targetId], completed };
}

/** Scores the round. Returns null if it was already scored, so points are awarded once only. */
export function completeRound(room: RoomState): RoundResult | null {
  const round = room.round;
  if (!round || round.completed || room.status !== 'in_round') return null;
  round.completed = true;
  round.selectedId = null;
  const mode = room.settings.scoringMode;
  const rows = updateLeaderboard(room.players, round, mode);
  const best = Math.max(...rows.map((r) => r.points));
  const result: RoundResult = {
    roundId: round.roundId, number: round.number, scoringMode: mode, rows, guesses: [...round.guesses],
    winnerIds: rows.filter((r) => r.points === best).map((r) => r.playerId),
  };
  room.results.push(result);
  if (room.results.length > 20) room.results.shift();
  room.roundsPlayed++;
  room.status = room.roundsPlayed >= room.settings.totalRounds ? 'game_over' : 'round_over';
  return result;
}

export function endRound(room: RoomState, hostId: string) {
  requireHost(room, hostId);
  const round = activeRound(room);
  return { result: completeRound(room)!, events: [{ type: 'round_completed', roundId: round.roundId, message: `The host ended round ${round.number}.` } as GameEvent] };
}

/** Throws away the current round without scoring it and deals again. */
export function restartRound(room: RoomState, hostId: string, rng: Rng = secureRng): GameEvent[] {
  requireHost(room, hostId);
  activeRound(room);
  room.round = null;
  room.status = 'round_over';
  return distributeCharacters(room, hostId, rng);
}

/** Back to the lobby with fresh totals. */
export function playAgain(room: RoomState, hostId: string) {
  requireHost(room, hostId);
  requireBetweenRounds(room);
  room.status = 'lobby';
  room.round = null;
  room.roundsPlayed = 0;
  room.results = [];
  room.roundCancelled = false;
  for (const p of room.players) p.totalScore = 0;
}
