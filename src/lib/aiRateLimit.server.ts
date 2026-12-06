import { sql } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import { db, hasDatabase } from '@/lib/db.server';

/** Limiti atomici e distribuiti, anche tra istanze Worker. Nel database
 * resta solo un digest HMAC, non l'indirizzo IP, e non si cancellano righe.
 * Se il database non risponde, il servizio IA resta chiuso (fail-closed). */
async function digestKey(key: string): Promise<string> {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error('Protezione IA non disponibile.');
  const enc = new TextEncoder();
  const hmac = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, enc.encode(key)));
  return Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
}

export async function consumeLimit(key: string, rule: {window: number; max: number}): Promise<{allowed: boolean; retryAfter: number | null}> {
  if (!hasDatabase || !Number.isFinite(rule.window) || !Number.isFinite(rule.max) || rule.window < 1 || rule.max < 1) throw new Error('Protezione IA non disponibile.');
  const hashed = await digestKey(key);
  const now = Date.now();
  const cutoff = now - rule.window * 1000;
  const rows = await db.execute(sql`
    INSERT INTO ai_rate_limit (key, count, window_started_at)
    VALUES (${hashed}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN ai_rate_limit.window_started_at <= ${cutoff} THEN 1 ELSE ai_rate_limit.count + 1 END,
      window_started_at = CASE WHEN ai_rate_limit.window_started_at <= ${cutoff} THEN ${now} ELSE ai_rate_limit.window_started_at END
    WHERE ai_rate_limit.window_started_at <= ${cutoff} OR ai_rate_limit.count < ${rule.max}
    RETURNING count
  `);
  // Neon HTTP restituisce { rows }, postgres-js un array: in entrambi i
  // runtime l'INSERT ... RETURNING consente solo se torna esattamente una riga.
  const allowed = Array.isArray(rows) ? rows.length === 1 : rows.rows.length === 1;
  return { allowed, retryAfter: allowed ? null : rule.window };
}

/** Il valore della singola intestazione è usato solo per un HMAC temporaneo. */
export function requestRateKey(request: Request): string {
  const ip = request.headers.get('cf-connecting-ip')?.trim();
  // Senza IP affidabile si usa una sola quota condivisa, non si sblocca il limite.
  return ip && ip.length <= 80 ? `ip:${ip}` : 'ip:non-disponibile';
}

