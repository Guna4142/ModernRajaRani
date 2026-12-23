import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import type { RoundResult } from '../../../shared/src/types';
import type { RoomState } from '../../../shared/src/engine/state';
import type { Store, User } from './store';

export async function migrate(pool: pg.Pool, dir: string) {
  const db = await pool.connect();
  try {
    await db.query('SELECT pg_advisory_lock(727001)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      const done = await db.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
      if (done.rowCount) continue;
      await db.query('BEGIN');
      try {
        await db.query(readFileSync(join(dir, file), 'utf8'));
        await db.query('INSERT INTO schema_migrations VALUES ($1)', [file]);
        await db.query('COMMIT');
      } catch (e) { await db.query('ROLLBACK'); throw e; }
    }
  } finally {
    await db.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    db.release();
  }
}

export class PgStore implements Store {
  constructor(private pool: pg.Pool) {}

  async createUser(u: User) {
    await this.pool.query('INSERT INTO users (id, token_hash, name, avatar) VALUES ($1,$2,$3,$4)', [u.id, u.tokenHash, u.name, u.avatar]);
  }
  async findUserByTokenHash(hash: string) {
    const r = await this.pool.query('SELECT id, token_hash AS "tokenHash", name, avatar FROM users WHERE token_hash=$1', [hash]);
    return (r.rows[0] as User) ?? null;
  }
  async updateUser(id: string, name: string, avatar: number) {
    await this.pool.query('UPDATE users SET name=$2, avatar=$3 WHERE id=$1', [id, name, avatar]);
  }
  async loadRoom(code: string) {
    const r = await this.pool.query('SELECT state FROM rooms WHERE code=$1', [code]);
    return (r.rows[0]?.state as RoomState) ?? null;
  }
  async saveRoom(state: RoomState, finished?: RoundResult | null) {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const saved = await db.query(
        `INSERT INTO rooms (code, status, version, state) VALUES ($1,$2,$3,$4)
         ON CONFLICT (code) DO UPDATE SET status=$2, version=$3, state=$4, updated_at=now()
         WHERE rooms.version = $3 - 1`,
        [state.code, state.status, state.version, JSON.stringify(state)],
      );
      if (saved.rowCount !== 1) throw new Error('Version conflict');
      if (finished) {
        const ins = await db.query(
          'INSERT INTO rounds (id, room_code, number, scoring_mode) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          [finished.roundId, state.code, finished.number, finished.scoringMode],
        );
        if (ins.rowCount === 1) {
          for (const r of finished.rows) {
            await db.query('INSERT INTO round_scores VALUES ($1,$2,$3,$4,$5,$6)',
              [finished.roundId, r.playerId, r.playerName, r.character.name, r.points, finished.winnerIds.includes(r.playerId)]);
          }
          for (const g of finished.guesses) {
            await db.query('INSERT INTO guesses VALUES ($1,$2,$3,$4,$5)', [finished.roundId, g.n, g.kingId, g.targetId, g.correct]);
          }
        }
      }
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {});
      throw e;
    } finally { db.release(); }
  }
  async leaderboard(limit: number) {
    const r = await this.pool.query(
      `SELECT s.player_id AS "playerId", u.name, SUM(s.points)::int AS points, COUNT(*)::int AS rounds,
              COUNT(*) FILTER (WHERE s.won)::int AS wins
       FROM round_scores s JOIN users u ON u.id = s.player_id
       GROUP BY s.player_id, u.name ORDER BY points DESC LIMIT $1`, [limit]);
    return r.rows;
  }
  async history(playerId: string, limit: number) {
    const r = await this.pool.query(
      `SELECT r.room_code AS "roomCode", r.number AS round, s.character_name AS character, s.points, s.won,
              r.completed_at AS "playedAt"
       FROM round_scores s JOIN rounds r ON r.id = s.round_id
       WHERE s.player_id = $1 ORDER BY r.completed_at DESC LIMIT $2`, [playerId, limit]);
    return r.rows;
  }
  async close() { await this.pool.end(); }
}
