import { neon } from "@neondatabase/serverless";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";

/**
 * Server-only: the `.server.ts` name makes the build refuse this file in
 * browser code. Import it from server functions, server routes and other
 * `.server.ts` files, never from a component.
 *
 * Neon's HTTP driver sends one HTTPS request per query, which suits the
 * Workers runtime. It has no interactive transactions: use
 * `db.batch([...])` for several writes that must succeed together.
 */
function connect(url: string) {
  return drizzle(neon(url), { schema });
}

/** False when DATABASE_URL isn't set: the site still renders without one. */
export const hasDatabase = Boolean(env.DATABASE_URL);

export const db: ReturnType<typeof connect> = hasDatabase
  ? connect(env.DATABASE_URL)
  : new Proxy({} as ReturnType<typeof connect>, {
      get(_, property) {
        if (property === "then" || typeof property === "symbol") return;
        throw new Error(
          "This app has no database yet: DATABASE_URL is not set."
        );
      },
    });
