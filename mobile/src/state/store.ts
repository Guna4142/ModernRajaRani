// App state plus the single server connection. The server is the source of truth; this only mirrors it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { create } from 'zustand';
import type { Ack, GameEvent, PrivateHand, PublicRoom } from '../../../shared/src/types';
import { play, prefs } from '../feedback';
import { AVATARS } from '../theme';

export type MenuScreen = 'welcome' | 'create' | 'join' | 'leaderboard' | 'howto' | 'settings';
type GuessEvent = Extract<GameEvent, { type: 'guess' }>;

const DEFAULT_URL = process.env.EXPO_PUBLIC_SERVER_URL
  || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '');

interface Saved {
  name: string; avatar: number; sound: boolean; vibration: boolean; serverUrl: string;
  accounts: Record<string, { token: string; playerId: string }>; lastRoom: string | null;
}

interface State extends Saved {
  ready: boolean;
  screen: MenuScreen;
  connected: boolean;
  busy: boolean;
  error: string | null;
  room: PublicRoom | null;
  hand: PrivateHand | null;
  log: string[];
  swap: GuessEvent | null;
  seenRoundId: string | null;
  load(): Promise<void>;
  set(patch: Partial<State>): void;
  save(patch: Partial<Saved>): void;
  go(screen: MenuScreen): void;
  send(event: string, payload?: object): Promise<boolean>;
  api<T>(path: string): Promise<T>;
  resume(): Promise<void>;
  reset(message?: string): void;
}

const KEY = 'raja-rani-v1';
const SAVED: (keyof Saved)[] = ['name', 'avatar', 'sound', 'vibration', 'serverUrl', 'accounts', 'lastRoom'];
let socket: Socket | null = null;
let connecting: Promise<Socket> | null = null;

const baseUrl = (): string => {
  const url = useApp.getState().serverUrl.trim().replace(/\/+$/, '');
  if (!url) throw new Error('Set the server address in Settings first.');
  return /^https?:\/\//.test(url) ? url : `https://${url}`;
};

async function account(url: string): Promise<{ token: string; playerId: string }> {
  const s = useApp.getState();
  if (s.accounts[url]) return s.accounts[url];
  const res = await fetch(`${url}/auth/guest`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: s.name.trim() || 'Guest', avatar: s.avatar }),
  }).catch(() => { throw new Error('Cannot reach the server. Check your internet and the server address.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new Error(data.error ?? 'Could not sign in to the server.');
  s.save({ accounts: { ...useApp.getState().accounts, [url]: data } });
  return data as { token: string; playerId: string };
}

function listen(sock: Socket) {
  sock.on('room:state', (room: PublicRoom) => {
    const cur = useApp.getState().room;
    if (cur && cur.code === room.code && room.version < cur.version) return;
    if (cur && room.status === 'round_over' && cur.status === 'in_round' && !room.roundCancelled) play('win');
    if (cur && room.status === 'game_over' && cur.status !== 'game_over') play('win');
    useApp.setState({ room });
  });
  sock.on('hand:private', (hand: PrivateHand) => {
    const cur = useApp.getState().hand;
    if (cur && cur.roundId === hand.roundId && hand.turn < cur.turn) return;
    useApp.setState({ hand });
  });
  sock.on('game:event', (e: GameEvent) => {
    const log = e.type === 'round_started' ? [e.message] : [...useApp.getState().log, e.message].slice(-60);
    useApp.setState({ log });
    if (e.type === 'selected') play('select');
    if (e.type === 'guess') useApp.setState({ swap: e });
  });
  sock.on('room:removed', (message: string) => useApp.getState().reset(message));
  sock.on('disconnect', (reason) => {
    useApp.setState({ connected: false });
    if (reason === 'io server disconnect') sock.connect();
  });
  sock.on('connect', () => {
    useApp.setState({ connected: true });
    // Fires again after every network drop: take our seat back.
    if (useApp.getState().room) useApp.getState().resume();
  });
}

function connect(): Promise<Socket> {
  if (socket) return Promise.resolve(socket);
  connecting ??= (async () => {
    const url = baseUrl();
    for (let attempt = 0; ; attempt++) {
      const { token } = await account(url);
      const sock = io(url, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 4000 });
      listen(sock);
      try {
        await new Promise<void>((ok, fail) => {
          sock.once('connect', () => { sock.off('connect_error'); ok(); });
          sock.once('connect_error', fail);
        });
        return (socket = sock);
      } catch (e) {
        sock.close();
        const stale = (e as Error).message === 'unauthorized' && attempt === 0;
        if (!stale) throw new Error('Cannot reach the server. Check your internet and the server address.');
        const { [url]: _old, ...rest } = useApp.getState().accounts;
        useApp.getState().save({ accounts: rest });
      }
    }
  })().finally(() => { connecting = null; });
  return connecting;
}

async function emit(event: string, payload: object): Promise<Ack<any>> {
  const sock = await connect();
  return sock.timeout(8000).emitWithAck(event, payload).catch(() => ({ ok: false, error: 'The server did not answer. Try again.' }));
}

export const useApp = create<State>((set, get) => ({
  name: '', avatar: Math.floor(Math.random() * AVATARS.length), sound: true, vibration: true,
  serverUrl: DEFAULT_URL, accounts: {}, lastRoom: null,
  ready: false, screen: 'welcome', connected: false, busy: false, error: null,
  room: null, hand: null, log: [], swap: null, seenRoundId: null,

  set: (patch) => set(patch),
  save(patch) {
    set(patch);
    const s = get();
    prefs.sound = s.sound;
    prefs.vibration = s.vibration;
    if (patch.serverUrl !== undefined && socket) { socket.close(); socket = null; set({ connected: false }); }
    AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(SAVED.map((k) => [k, s[k]])))).catch(() => {});
  },
  async load() {
    try {
      const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Partial<Saved>;
      if (!saved.serverUrl) delete saved.serverUrl;
      set(saved);
    } catch { /* first run */ }
    prefs.sound = get().sound;
    prefs.vibration = get().vibration;
    set({ ready: true });
    if (get().lastRoom) get().resume();
  },
  go: (screen) => set({ screen, error: null }),

  async send(event, payload = {}) {
    set({ busy: true, error: null });
    try {
      const res = await emit(event, payload);
      if (!res.ok) { set({ error: res.error }); return false; }
      if (res.data?.room) {
        set({ room: res.data.room, hand: res.data.hand, log: [] });
        get().save({ lastRoom: res.data.room.code });
      }
      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    } finally { set({ busy: false }); }
  },
  async resume() {
    const code = get().room?.code ?? get().lastRoom;
    if (!code) return;
    try {
      const res = await emit('room:resume', { code });
      if (res.ok) set({ room: res.data.room, hand: res.data.hand, error: null });
      else if (/no longer|not exist/.test(res.error)) get().reset(get().room ? res.error : undefined);
      else set({ error: res.error });
    } catch (e) { set({ error: (e as Error).message }); }
  },
  reset(message) {
    get().save({ lastRoom: null });
    set({ room: null, hand: null, log: [], swap: null, seenRoundId: null, screen: 'welcome', error: message ?? null });
  },
  async api<T>(path: string) {
    const url = baseUrl();
    const { token } = await account(url);
    const res = await fetch(url + path, { headers: { Authorization: `Bearer ${token}` } })
      .catch(() => { throw new Error('Cannot reach the server.'); });
    if (!res.ok) throw new Error('Could not load. Try again.');
    return (await res.json()) as T;
  },
}));

export const myId = () => {
  const s = useApp.getState();
  try { return s.accounts[baseUrl()]?.playerId ?? ''; } catch { return ''; }
};

export async function leaveRoom() {
  await useApp.getState().send('room:leave');
  useApp.getState().reset();
}
