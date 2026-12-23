# HTTP API

Errors are `{ "error": "message" }`.

| Method and path | Auth | Body | Returns |
|---|---|---|---|
| GET /health | none | | `{ ok: true }` |
| POST /auth/guest | none (30 per minute per IP) | `{ name, avatar }` | `{ playerId, token }` |
| GET /leaderboard | `Authorization: Bearer <token>` | | top 50 `{ playerId, name, points, rounds, wins }` |
| GET /history | Bearer | | your last 50 `{ roomCode, round, character, points, won, playedAt }` |

Server environment: `PORT` (4000), `DATABASE_URL` (required when `NODE_ENV=production`), `CORS_ORIGIN` (`*`).
