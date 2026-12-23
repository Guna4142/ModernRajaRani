# Architecture

    Phone (Expo app)  --- Socket.IO (WebSocket) --->  socket/handlers  -->  rooms/roomService --> engine/game
      zustand mirror  <-- room:state (public)                                   |  one change          |  pure rules
                      <-- hand:private (own card)                               |  at a time           +- scoring/, characters/
                      --- HTTPS: guest sign-in, leaderboard --->                +--> db/ (PostgreSQL or memory)

- The server is the only source of truth. The app never computes outcomes.
- `shared/src/engine/views.ts` is the only code that turns state into client data; it omits all cards.
- Each room change runs under a per-room queue, on a copy, and is saved with a version check in one transaction.
  If anything fails the room is unchanged.
- `shared/src/engine` holds the rules. It has no I/O, so the server and Pass-and-Play mode run the same code.

## Folders

    shared/src/  engine/ (rules) types and default characters
    server/src/  rooms/ socket/ db/ (migrations/) auth/ app.ts index.ts
    mobile/src/  screens/ components/ state/store.ts (connection + state) feedback.ts theme.ts Root.tsx

## Database (`server/src/db/migrations/001_init.sql`, applied automatically at start)

| Table | Holds |
|---|---|
| users | guest id, name, avatar, hash of the access token |
| rooms | live room state as JSONB (includes hidden cards), version |
| rounds | one row per completed round |
| round_scores | points per player per round; primary key prevents double awards |
| guesses | every guess of a completed round |

## Game flow

    lobby --start--> in_round --(Queen found | guess limit | host ends)--> round_over --next--> in_round
                                                                 \--(last round)--> game_over --play again--> lobby

A guess (right or wrong) swaps the King's card with the target's, so the target always becomes King.
If the Queen was picked, the old King ends up as the Queen and the round
ends, since everyone now knows where she is. `getCurrentKing` reads the cards, never a turn list.

## Server engine functions
createRoom, joinRoom, leaveRoom, removePlayer, configureCharacters, distributeCharacters, getCurrentKing,
validateGuess, selectPlayer, submitGuess, swapCharacters, updateCurrentKing, calculateRoundScore,
completeRound, updateLeaderboard, restartRound, endRound, playAgain.

## Decisions made where the brief was open
- "Game mode": Classic (up to 10 guesses), Showdown (no guess limit), Custom.
- Someone leaving mid-round cancels the round without points, because cards must match players.
- A disconnected player keeps their seat. A host away for 45 seconds hands the host role to a connected player.
- Scoring mode "initial" uses the first deal, so guesses then do not change points.
- The leaderboard's round winner is whoever earned the most points that round (shared on a tie).
