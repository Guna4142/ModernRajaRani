// Pass-and-Play: the whole game lives on this phone. Same rules as online play, no server.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { CharacterDef, Settings } from '../../../shared/src/types';
import * as game from '../../../shared/src/engine/game';
import type { RoomState } from '../../../shared/src/engine/state';
import { play } from '../feedback';
import { AVATARS } from '../theme';

/** deal: each player sees their first card. swap: the old King sees the new one. */
export type Stage = { kind: 'deal'; index: number } | { kind: 'swap'; playerId: string } | { kind: 'table' };
type Swap = { from: string; to: string; correct: boolean; message: string; n: number };

interface State {
  open: boolean;
  room: RoomState | null;
  stage: Stage;
  swap: Swap | null;
  error: string | null;
  enter(): Promise<void>;
  leave(): void;
  start(names: string[], settings: Settings, characters: CharacterDef[] | null): void;
  nextViewer(): void;
  guess(targetId: string): void;
  clearSwap(): void;
  endRound(): void;
  deal(): void;
  playAgain(): void;
  quit(): void;
}

const KEY = 'raja-rani-local-v1';

export const useLocal = create<State>((set, get) => {
  // Saved after every change, so closing the app does not lose the game.
  const commit = (patch: Partial<State>) => {
    set({ error: null, ...patch });
    const { room, stage } = get();
    AsyncStorage.setItem(KEY, JSON.stringify({ room, stage })).catch(() => {});
  };
  /** Runs a rule on a copy, so a rejected action changes nothing. */
  const change = (action: (draft: RoomState) => Partial<State> | void) => {
    const current = get().room;
    if (!current) return;
    const draft = JSON.parse(JSON.stringify(current)) as RoomState;
    try { commit({ ...action(draft), room: draft }); } catch (e) { set({ error: (e as Error).message }); }
  };

  return {
    open: false, room: null, stage: { kind: 'table' }, swap: null, error: null,

    async enter() {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
        if (saved.room) set({ room: saved.room, stage: saved.stage });
      } catch { /* nothing saved */ }
      set({ open: true, error: null });
    },
    leave: () => set({ open: false, swap: null, error: null }),

    start(names, settings, characters) {
      try {
        const people = names.map((name, i) => ({ id: `p${i + 1}`, name: name.trim(), avatar: i % AVATARS.length }));
        const room = game.createRoom('LOCAL1', people[0], { ...settings, maxPlayers: people.length }, characters);
        people.slice(1).forEach((p) => game.joinRoom(room, p));
        game.distributeCharacters(room, room.hostId);
        play('deal');
        commit({ room, stage: { kind: 'deal', index: 0 }, swap: null });
      } catch (e) { set({ error: (e as Error).message }); }
    },
    nextViewer() {
      const { stage, room } = get();
      if (stage.kind === 'deal' && stage.index + 1 < room!.players.length) commit({ stage: { kind: 'deal', index: stage.index + 1 } });
      else commit({ stage: { kind: 'table' } });
    },
    guess: (targetId) => change((d) => {
      const out = game.submitGuess(d, d.round!.kingId, targetId);
      const e = out.events[0];
      if (e.type !== 'guess') return;
      if (out.completed) play('win');
      return {
        swap: { from: e.guess.kingName, to: e.guess.targetName, correct: e.guess.correct, message: e.message, n: e.guess.n },
        stage: out.completed ? { kind: 'table' as const } : { kind: 'swap' as const, playerId: e.guess.kingId },
      };
    }),
    clearSwap: () => set({ swap: null }),
    endRound: () => change((d) => { game.endRound(d, d.hostId); return { stage: { kind: 'table' as const } }; }),
    deal: () => change((d) => {
      if (d.status === 'in_round') game.restartRound(d, d.hostId);
      else game.distributeCharacters(d, d.hostId);
      play('deal');
      return { stage: { kind: 'deal' as const, index: 0 } };
    }),
    playAgain: () => change((d) => {
      game.playAgain(d, d.hostId);
      game.distributeCharacters(d, d.hostId);
      return { stage: { kind: 'deal' as const, index: 0 } };
    }),
    quit: () => commit({ room: null, stage: { kind: 'table' }, swap: null, open: false }),
  };
});
