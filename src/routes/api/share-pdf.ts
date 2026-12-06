import { createFileRoute } from '@tanstack/react-router';
import { requireUser } from '@/lib/session.server';
import { consumeLimit, requestRateKey } from '@/lib/aiRateLimit.server';
import { saveFile } from '@/lib/storage.server';

const MAX_JSON_BYTES = 3_000_000;
const MAX_PDF_BYTES = 2_000_000;

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function decodeBase64(b64: string): Uint8Array | null {
  try {
    const clean = b64.replace(/\s+/g, '');
    if (!clean || clean.length > 2_800_000 || !/^[A-Za-z0-9+/=]+$/.test(clean)) return null;
    const binary = atob(clean);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  // "%PDF-"
  return (
    bytes.length >= 100 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function sanitizePdfFileName(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = str.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+/, '').slice(0, 72);
  if (!cleaned) return 'Proporzione-svolta.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

/**
 * POST /api/share-pdf
 * Salva su storage cloud un PDF generato dall'app per ottenere un link diretto
 * da inserire nella composizione email (modello Mappe Matematica e Fisica).
 * Accetta anche sessioni anonime verificate (compatibile con iframe Blogger)
 * con rate-limit rigido, limite 2 MB e controllo magic bytes %PDF-.
 */
export const Route = createFileRoute('/api/share-pdf')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (Number(request.headers.get('content-length') || '0') > MAX_JSON_BYTES) {
          return reply({ error: 'Il file PDF supera la dimensione massima consentita (2 MB).' }, 413);
        }
        if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
          return reply({ error: 'Formato della richiesta non valido.' }, 415);
        }

        let user: Awaited<ReturnType<typeof requireUser>>;
        try {
          user = await requireUser({ allowAnonymous: true });
        } catch {
          return reply({ error: 'Sessione scaduta. Riprova.' }, 401);
        }

        try {
          const limits = await Promise.all([
            consumeLimit(`pdf-share:user:${user.id}`, { window: 60, max: 12 }),
            consumeLimit(`pdf-share:${requestRateKey(request)}`, { window: 60, max: 45 }),
            consumeLimit('pdf-share:global', { window: 60, max: 250 }),
          ]);
          if (!limits.every(l => l.allowed)) {
            return reply({ error: 'Troppe richieste di condivisione PDF. Attendi un momento e riprova.' }, 429);
          }
        } catch {
          return reply({ error: 'Servizio temporaneamente non disponibile. Riprova.' }, 503);
        }

        const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
        if (!body || typeof body.pdfBase64 !== 'string') {
          return reply({ error: 'Contenuto PDF mancante.' }, 400);
        }

        const bytes = decodeBase64(body.pdfBase64);
        if (!bytes || bytes.length > MAX_PDF_BYTES || !hasPdfMagicHeader(bytes)) {
          return reply({ error: 'Il file inviato non è un PDF valido.' }, 400);
        }

        const fileName = sanitizePdfFileName(body.fileName);
        try {
          const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
          const saved = await saveFile(blob, { name: fileName, folder: 'pdf-condivisi' });
          return reply({ url: saved.url, fileName });
        } catch (err) {
          console.error('Upload PDF per email non riuscito:', err);
          return reply({ error: 'Non riesco a creare il link diretto del PDF in questo momento.' }, 503);
        }
      },
    },
  },
});
