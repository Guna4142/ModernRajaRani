# Socket.IO events

Connect with `auth: { token }`. Invalid tokens get `connect_error: unauthorized`.
Every client event is acknowledged with `{ ok: true, data }` or `{ ok: false, error }`. Limit: 40 events per 5 s.
Types are in `shared/src/types.ts`.

## Client to server
| Event | Payload | Who |
|---|---|---|
| room:create | `{ name, settings, characters }` | anyone; returns `{ room, hand }` |
| room:join | `{ code, name }` | anyone, lobby only; returns `{ room, hand }` |
| room:resume | `{ code }` | existing player, after reconnecting; returns `{ room, hand }` |
| room:leave | | player |
| room:close | | host |
| room:kick | `{ playerId }` | host, between rounds |
| room:settings | `{ settings }` | host, between rounds |
| room:characters | `{ characters \| null }` | host, between rounds (null = defaults) |
| profile:update | `{ name, avatar }` | self |
| game:start | | host (also starts the next round) |
| game:select | `{ targetId \| null }` | King |
| game:guess | `{ targetId, turn, roundId }` | King; `turn` and `roundId` reject duplicates and stale guesses |
| game:endRound | | host |
| game:restartRound | | host |
| game:playAgain | | host, between rounds |

## Server to client
| Event | Sent to | Payload |
|---|---|---|
| room:state | room | `PublicRoom` (no cards). Ignore if `version` is older than what you have |
| hand:private | one player | `{ roomCode, roundId, turn, character }`: at the deal, and to the two players who swap |
| game:event | room | `round_started`, `selected`, `guess`, `round_completed`, `notice` |
| room:removed | affected player(s) | message: kicked, closed, or opened on another device |
