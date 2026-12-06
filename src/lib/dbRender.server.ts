/* Database solo per la build Node/Render. La build Cloudflare continua a
 * usare db.server.ts e il driver HTTP Neon. Su Render questo driver TCP
 * PostgreSQL supporta un database dedicato Render o un database Neon esterno.
 * Le migrazioni non partono in automatico; vedere RENDER.md. */
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '@/db/schema';

function connect(url: string) {
  const client = postgres(url, {
    max: 5,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return drizzle(client, { schema });
}

export const hasDatabase = Boolean(process.env.DATABASE_URL);
export const db: ReturnType<typeof connect> = hasDatabase
  ? connect(process.env.DATABASE_URL!)
  : new Proxy({} as ReturnType<typeof connect>, {
      get(_target, property) {
        if (property === 'then' || typeof property === 'symbol') return;
        throw new Error('Database non configurato: DATABASE_URL è assente.');
      },
    });

