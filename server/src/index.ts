import { join } from 'node:path';
import pg from 'pg';
import { createApp } from './app';
import { MemoryStore } from './db/memory';
import { PgStore, migrate } from './db/postgres';
import type { Store } from './db/store';

async function main() {
  const root = process.cwd(); // run from the server/ folder
  let store: Store;
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    // An idle connection dropping emits 'error'; unhandled, it would stop the server.
    pool.on('error', (e) => console.error('database pool', e));
    await migrate(pool, join(root, 'src/db/migrations'));
    store = new PgStore(pool);
  } else {
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is required in production.');
    console.warn('No DATABASE_URL: using in-memory storage (data is lost on restart).');
    store = new MemoryStore();
  }
  const port = Number(process.env.PORT ?? 4000);
  const { http } = createApp(store, { webDir: join(root, '../mobile/dist'), corsOrigin: process.env.CORS_ORIGIN });
  http.listen(port, '0.0.0.0', () => console.log(`Modern Raja Rani server on port ${port}`));
}

main().catch((e) => { console.error(e); process.exit(1); });
