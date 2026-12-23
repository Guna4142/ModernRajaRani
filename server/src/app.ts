import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { authenticate, createGuest } from './auth/auth';
import type { Store } from './db/store';
import { GameError } from '../../shared/src/engine/errors';
import { cleanName } from '../../shared/src/engine/game';
import { RoomService } from './rooms/roomService';
import { registerSockets } from './socket/handlers';

export function createApp(store: Store, opts: { webDir?: string; corsOrigin?: string; hostGraceMs?: number } = {}) {
  const app = express();
  const origin = opts.corsOrigin ?? '*'; // tokens travel in headers, not cookies
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4kb' }));
  app.use((req, res, next) => {
    res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type' });
    if (req.method === 'OPTIONS') return void res.sendStatus(204);
    next();
  });

  app.get('/health', (_req, res) => void res.json({ ok: true }));

  const signups = new Map<string, number[]>();
  app.post('/auth/guest', async (req, res) => {
    const now = Date.now();
    const recent = (signups.get(req.ip ?? '') ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 30) return void res.status(429).json({ error: 'Too many new players from this network.' });
    signups.set(req.ip ?? '', [...recent, now]);
    try {
      const avatar = Number.isInteger(req.body?.avatar) ? Math.abs(req.body.avatar) % 64 : 0;
      res.json(await createGuest(store, cleanName(req.body?.name), avatar));
    } catch (e) {
      if (e instanceof GameError) return void res.status(400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Server error.' });
    }
  });

  const signedIn = async (req: express.Request, res: express.Response) => {
    const user = await authenticate(store, req.headers.authorization?.replace(/^Bearer /, ''));
    if (!user) res.status(401).json({ error: 'Sign in again.' });
    return user;
  };
  app.get('/leaderboard', async (req, res) => {
    if (await signedIn(req, res)) res.json(await store.leaderboard(50));
  });
  app.get('/history', async (req, res) => {
    const user = await signedIn(req, res);
    if (user) res.json(await store.history(user.id, 50));
  });

  if (opts.webDir && existsSync(join(opts.webDir, 'index.html'))) app.use(express.static(opts.webDir));

  const http = createServer(app);
  const io = new Server(http, { cors: { origin }, maxHttpBufferSize: 20_000, pingInterval: 10_000, pingTimeout: 8_000 });
  registerSockets(io, store, new RoomService(store), opts.hostGraceMs);
  return { app, http, io };
}
