import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { anonymous, bearer } from "better-auth/plugins";
import { consumeLimit } from "@/lib/aiRateLimit.server";
import { env } from "cloudflare:workers";
import * as schema from "@/db/schema";
import { db, hasDatabase } from "./db.server";
import { siteOrigins } from "./origin";

/**
 * Server-only. Email and password sign-in, plus Google through
 * Easy-Peasy.AI's shared sign-in at auth.easy-peasy.site.
 */
function createAuth() {
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    secret: env.BETTER_AUTH_SECRET,
    // Each request trusts the address it was sent to, so sign-in works on
    // the preview, the published address and custom domains alike.
    trustedOrigins: request => (request ? siteOrigins(request) : []),
    emailAndPassword: { enabled: true, autoSignIn: true },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          }
        : {},
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "user", input: false },
      },
    },
    // Gli ospiti ottengono una vera sessione limitata, senza registrazione o
    // dati scolastici. L'autenticazione normale resta invariata e separata.
    rateLimit: {
      enabled: true,
      window: 10,
      max: 100,
      customRules: { "/sign-in/anonymous": { window: 60, max: 40 } },
      customStorage: { consume: (key, rule) => consumeLimit(`auth:${key}`, rule) },
    },
    databaseHooks: {
      session: {
        create: { before: async (session, context) => context?.path === "/sign-in/anonymous"
          ? { data: { ...session, ipAddress: null, userAgent: null } } : undefined },
      },
    },
    // Visitors always reach the app over HTTPS. Without this, Better Auth
    // decides from NODE_ENV, which the Workers runtime doesn't set.
    advanced: { useSecureCookies: true, ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    logger: {
      log(level, message, ...args) {
        // There's deliberately no fixed base URL (see trustedOrigins), so
        // drop the startup warning that asks for one.
        if (message.includes("Base URL is not set")) return;
        const write = level === "error" || level === "warn" ? level : "log";
        console[write](`[Better Auth] ${message}`, ...args);
      },
    },
    // Must stay last: it writes Better Auth's cookies through TanStack Start.
    // Impedisce anche la cancellazione implicita dell'utente anonimo durante
    // il collegamento di un account: il database condiviso non viene ripulito.
    plugins: [anonymous({ disableDeleteAnonymousUser: true }), bearer({ requireSignature: true }), tanstackStartCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Null when the app has no database or no BETTER_AUTH_SECRET: sign-in is off. */
export const auth: Auth | null =
  hasDatabase && env.BETTER_AUTH_SECRET ? createAuth() : null;
