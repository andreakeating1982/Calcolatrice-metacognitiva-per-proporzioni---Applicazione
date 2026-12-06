import { createFileRoute } from '@tanstack/react-router';
import {
  enterRateLimit,
  parseSpoken,
  reviewSteps,
  suggestProportionExplanation,
  transcribeAudio,
  transcribeImage,
  wavIsSilent,
  type SafeStep,
} from '@/lib/equationAI.server';
import { requireUser } from '@/lib/session.server';
import { consumeLimit, requestRateKey } from '@/lib/aiRateLimit.server';

const MAX_JSON = 6_000_000;
function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export const Route = createFileRoute('/api/ai/$action')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!['audio', 'transcribe', 'parse-spoken', 'prepara', 'proponi-proprieta'].includes(params.action)) {
          return reply({ error: 'Operazione non disponibile.' }, 404);
        }
        if (Number(request.headers.get('content-length') || '0') > MAX_JSON) {
          return reply({ error: 'File troppo grande.' }, 413);
        }
        if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
          return reply({ error: 'Formato della richiesta non valido.' }, 415);
        }
        // Anche una sessione tecnica senza registrazione è verificata dal server.
        // Gli ospiti non hanno automaticamente accesso alle altre route protette.
        let user: Awaited<ReturnType<typeof requireUser>>;
        try {
          user = await requireUser({ allowAnonymous: true });
        } catch {
          return reply({ error: 'Sessione IA scaduta. Riprova.' }, 401);
        }
        let allowed: boolean;
        try {
          const limits = await Promise.all([
            consumeLimit(`ai:user:${user.id}`, { window: 60, max: 30 }),
            consumeLimit(`ai:${requestRateKey(request)}`, { window: 60, max: 140 }),
            consumeLimit('ai:global', { window: 60, max: 600 }),
          ]);
          allowed = limits.every(l => l.allowed);
        } catch {
          return reply({ error: 'Il servizio IA non è disponibile in questo momento. Riprova.' }, 503);
        }
        if (!allowed) return reply({ error: 'Troppe richieste insieme. Attendi un momento e riprova.' }, 429);
        const leave = enterRateLimit(user.id);
        if (!leave) return reply({ error: 'Troppe richieste insieme. Attendi un momento e riprova.' }, 429);
        try {
          const body = (await request.json()) as Record<string, unknown>;
          if (params.action === 'proponi-proprieta') {
            const text = typeof body.text === 'string' ? body.text.trim() : '';
            const notes = typeof body.notes === 'string' ? body.notes.trim() : undefined;
            if (!text || text.length > 3500) {
              return reply({ error: 'Inserisci un testo o una proporzione fino a 3500 caratteri.' }, 400);
            }
            return reply(await suggestProportionExplanation(text, notes));
          }
          if (params.action === 'parse-spoken') {
            const spoken = typeof body.spoken === 'string' ? body.spoken.trim() : '';
            if (!spoken || spoken.length > 2500) {
              return reply({ error: 'Scrivi un testo da interpretare, fino a 2500 caratteri.' }, 400);
            }
            return reply({ notation: await parseSpoken(spoken) });
          }
          if (params.action === 'transcribe') {
            const image = typeof body.image === 'string' ? body.image : '';
            if (image.length > 5_500_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) {
              return reply({ error: 'Immagine non valida o troppo grande.' }, 400);
            }
            const kind =
              body.kind === undefined || body.kind === 'photo' ? 'photo' : body.kind === 'ink' ? 'ink' : null;
            if (
              !kind ||
              (body.bias !== undefined &&
                body.bias !== 'cifra' &&
                body.bias !== 'lettera' &&
                body.bias !== 'equazione' &&
                body.bias !== 'monomio' &&
                body.bias !== 'polinomio')
            ) {
              return reply({ error: 'Tipo di immagine non valido.' }, 400);
            }
            const bias =
              body.bias === 'lettera' || body.bias === 'equazione' || body.bias === 'monomio' || body.bias === 'polinomio'
                ? body.bias
                : 'cifra';
            return reply({ text: await transcribeImage(image, kind, bias) });
          }
          if (params.action === 'audio') {
            const audio = typeof body.audio === 'string' ? body.audio : '';
            const match = /^data:audio\/(?:wav|wave|x-wav);base64,([A-Za-z0-9+/=]+)$/.exec(audio);
            if (!match || match[1].length > 2_050_000) {
              return reply({ error: 'Audio non valido o troppo lungo. Registra fino a 20 secondi.' }, 400);
            }
            if (wavIsSilent(match[1])) {
              return reply({ error: 'Non ho sentito nulla: parla vicino al microfono e riprova.' }, 400);
            }
            return reply(await transcribeAudio(match[1]));
          }
          const equation = typeof body.equation === 'string' ? body.equation.trim() : '';
          const raw = Array.isArray(body.steps) ? body.steps : [];
          if (!equation || equation.length > 1200 || raw.length === 0 || raw.length > 100) {
            return reply({ error: 'Dati dell’esercizio non validi.' }, 400);
          }
          const steps: SafeStep[] = raw.map((s: unknown) => {
            const v = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
            return {
              title: typeof v.title === 'string' ? v.title.slice(0, 200) : '',
              prompt: typeof v.prompt === 'string' ? v.prompt.slice(0, 400) : '',
              formula: typeof v.formula === 'string' ? v.formula.slice(0, 300) : undefined,
              kind: v.kind === 'choice' ? 'choice' : 'number',
            };
          });
          return reply({ tags: await reviewSteps(equation, steps) });
        } catch (err) {
          const message =
            err instanceof Error && err.message && err.message.length < 220
              ? err.message
              : 'Il servizio IA non è disponibile in questo momento. Puoi riprovare o usare la tastiera.';
          return reply({ error: message }, 503);
        } finally {
          leave();
        }
      },
    },
  },
});
