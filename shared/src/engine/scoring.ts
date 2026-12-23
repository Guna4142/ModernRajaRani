import type { ScoreRow, ScoringMode } from '../types';
import type { Player, RoundState } from './state';

export function characterOf(round: RoundState, characterId: string) {
  return round.characterList.find((c) => c.id === characterId)!;
}

export function calculateRoundScore(round: RoundState, mode: ScoringMode): Record<string, number> {
  const hands = mode === 'initial' ? round.initialHands : round.hands;
  return Object.fromEntries(Object.entries(hands).map(([pid, cid]) => [pid, characterOf(round, cid).points]));
}

/** Adds this round's points to player totals and returns ranked rows. Equal totals share a rank. */
export function updateLeaderboard(players: Player[], round: RoundState, mode: ScoringMode): ScoreRow[] {
  const scores = calculateRoundScore(round, mode);
  for (const p of players) p.totalScore += scores[p.id] ?? 0;
  const rows = players
    .filter((p) => p.id in round.hands)
    .map((p) => ({
      playerId: p.id, playerName: p.name, avatar: p.avatar,
      character: characterOf(round, round.hands[p.id]),
      initialCharacter: characterOf(round, round.initialHands[p.id]),
      points: scores[p.id], total: p.totalScore, rank: 0,
    }))
    .sort((a, b) => b.total - a.total || b.points - a.points);
  rows.forEach((r, i) => { r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1; });
  return rows;
}
