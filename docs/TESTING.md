# Testing

## Automated
    cd server && npm install && npm test && npm run typecheck
    TEST_DATABASE_URL=postgres://rr:rr@localhost:5432/rr npm test    # also against PostgreSQL (use a throwaway database)

- `tests/engine.test.ts`: dealing for 4 to 8 players, both spec swap examples, invalid guesses, scoring modes,
  once-only scoring, character rules, hidden information.
- `tests/multiplayer.test.ts`: real sockets: join, private cards, double-tap guess, reconnect,
  server restart (PostgreSQL only), leaderboard, kick, leave, close.

## With real phones (4 or more; browser tabs in private windows also count as players)
| Phase | Do | Expect |
|---|---|---|
| Create and join | One creates, others enter the code | All names appear on every phone |
| Lobby | Remove a player, change settings and characters | Everyone updates; Start needs 4+ and matching card count |
| Dealing | Start | Each phone shows one different card |
| Guessing | King picks a player, confirms | Everyone sees the pick, the swap, and the new King |
| Cheating | Try tapping players when not King | Nothing happens |
| Reconnect | Airplane mode on and off; close and reopen the app | Same seat and card |
| Scoring | Play to the last round | Totals match on all phones; leaderboard updates |
| Feedback | Toggle sound and vibration in Settings | Effects follow the setting |
