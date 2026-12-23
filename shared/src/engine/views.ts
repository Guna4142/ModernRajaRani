// The only place server state is turned into client data. Cards are never included here.
import type { PrivateHand, PublicRoom } from '../types';
import { characterOf } from './scoring';
import type { RoomState } from './state';

export function publicRoom(room: RoomState): PublicRoom {
  const r = room.round;
  return {
    code: room.code, hostId: room.hostId, status: room.status, settings: room.settings,
    customCharacters: room.customCharacters, version: room.version, results: room.results,
    roundCancelled: !!room.roundCancelled,
    players: room.players.map((p) => ({ ...p, isHost: p.id === room.hostId })),
    round: r && !r.completed
      ? {
          roundId: r.roundId, number: r.number, kingId: r.kingId, selectedId: r.selectedId,
          turn: r.guesses.length, guesses: r.guesses,
          characterList: r.characterList,
        }
      : null,
  };
}

export function privateHand(room: RoomState, playerId: string): PrivateHand | null {
  const r = room.round;
  if (!r || r.completed || !(playerId in r.hands)) return null;
  return { roomCode: room.code, roundId: r.roundId, turn: r.guesses.length, character: characterOf(r, r.hands[playerId]) };
}
