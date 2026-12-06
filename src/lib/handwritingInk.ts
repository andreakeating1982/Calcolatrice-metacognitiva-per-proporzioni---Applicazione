/* Rendering pulito e veloce dei tratti scritti a mano: sfondo bianco, curve
 * Bézier morbide, spessore adattivo e cache in memoria + prefetch su hover/tap.
 * La griglia, il nome dello studente, l'equazione e la risposta attesa non
 * vengono mai acquisiti. */
import type { Stroke } from '@/components/MathDrawCanvas';
import { aiRequest } from '@/lib/aiRequest';
import type { InkBias } from '@/lib/handwritingPrompt';
import { numericAnswer, complexAnswer } from '@/lib/equazioni';
import { monomialAnswer } from '@/lib/monomialAnswer';
import { polynomialAnswer } from '@/lib/polynomialAnswer';
import { normalizeKeyboardNotation, sanitizeLatexNotation } from '@/lib/keyboardNotation';
import { normalizePhotoTranscription } from '@/lib/photoTranscription';

function targetSizeForBias(bias: InkBias | number): number {
  if (typeof bias === 'number') return bias;
  if (bias === 'cifra' || bias === 'lettera') return 288;
  if (bias === 'monomio' || bias === 'polinomio') return 448;
  return 600;
}

/** Firma veloce e deterministica dei tratti correnti per cache e deduplicazione. */
function strokeSignature(strokes: Stroke[], bias: InkBias): string {
  let hash = 2166136261;
  const mix = (n: number) => {
    hash ^= n | 0;
    hash = Math.imul(hash, 16777619);
  };
  mix(strokes.length);
  for (const s of strokes) {
    mix(s.points.length);
    const step = Math.max(1, Math.floor(s.points.length / 24));
    for (let i = 0; i < s.points.length; i += step) {
      mix(Math.round(s.points[i].x * 2));
      mix(Math.round(s.points[i].y * 2));
    }
    const last = s.points[s.points.length - 1];
    if (last) {
      mix(Math.round(last.x * 2));
      mix(Math.round(last.y * 2));
    }
  }
  return `${bias}:${strokes.length}:${hash >>> 0}`;
}

export function strokesToInkImage(strokes: Stroke[], targetOrBias: number | InkBias = 448): string {
  const points = strokes.flatMap(stroke => stroke.points);
  if (!points.length || points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return '';

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  const target = targetSizeForBias(targetOrBias);
  const outPad = 20;
  const rawW = Math.max(12, maxX - minX);
  const rawH = Math.max(12, maxY - minY);
  const maxRaw = Math.max(rawW, rawH);
  // Ridimensiona in entrambe le direzioni (ingrandisce segni piccoli senza gonfiarli,
  // riduce disegni molto larghi per trasferimento e lettura ultra-rapidi).
  const usable = Math.max(64, target - outPad * 2);
  const scale = Math.min(5, Math.max(0.35, usable / maxRaw));

  const outW = Math.max(64, Math.round(rawW * scale + outPad * 2));
  const outH = Math.max(64, Math.round(rawH * scale + outPad * 2));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Lavagna non disponibile');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  // Spessore tratto adattivo e leggibile: non si gonfia mai in macchie sui numeri piccoli
  // e mantiene ben visibili puntini (:) e barre (-) sui tratti larghi.
  const strokeW = Math.max(3.5, Math.min(7.5, Math.round(Math.max(outW, outH) * 0.018 * 10) / 10));
  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const mapPt = (p: { x: number; y: number }) => ({
    x: (p.x - minX) * scale + outPad,
    y: (p.y - minY) * scale + outPad,
  });

  for (const stroke of strokes) {
    const pts = stroke.points;
    if (!pts.length) continue;
    const first = mapPt(pts[0]);
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(first.x, first.y, Math.max(2.6, strokeW * 0.6), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(first.x, first.y);
    if (pts.length === 2) {
      const second = mapPt(pts[1]);
      ctx.lineTo(second.x, second.y);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const cur = mapPt(pts[i]);
        const next = mapPt(pts[i + 1]);
        ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) / 2, (cur.y + next.y) / 2);
      }
      const last = mapPt(pts[pts.length - 1]);
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

export type InkReading = { status: 'ok'; text: string } | { status: 'uncertain' } | { status: 'unavailable' };

const MAX_CACHE = 32;
const inkCache = new Map<string, InkReading>();
const inkInFlight = new Map<string, Promise<InkReading>>();

function cachePut(key: string, value: InkReading): void {
  if (value.status !== 'ok') return;
  if (inkCache.has(key)) inkCache.delete(key);
  inkCache.set(key, value);
  if (inkCache.size > MAX_CACHE) {
    const oldest = inkCache.keys().next().value;
    if (oldest !== undefined) inkCache.delete(oldest);
  }
}

async function fetchHandwritingWithAi(strokes: Stroke[], bias: InkBias): Promise<InkReading> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const controller = new AbortController();
  try {
    const image = strokesToInkImage(strokes, bias);
    if (!image) return { status: 'uncertain' };
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Tempo di attesa scaduto'));
      }, 15_000);
    });
    const response = await Promise.race([
      aiRequest('/api/ai/transcribe', { image, kind: 'ink', bias }, controller.signal),
      timeout,
    ]);
    if (!response.ok) return { status: 'unavailable' };
    const json = (await response.json()) as { text?: unknown };
    const text = typeof json.text === 'string' ? json.text.trim() : '';
    if (!text || text.length > 300 || text.includes('?')) return { status: 'uncertain' };
    return { status: 'ok', text };
  } catch {
    return { status: 'unavailable' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Avvia in anticipo la lettura dei tratti correnti (es. al passaggio o tocco
 * del pulsante RICONOSCI): completamente deduplicato, nessuna chiamata extra
 * mentre lo studente sta ancora disegnando. */
export function prefetchHandwritingWithAi(strokes: Stroke[], bias: InkBias): void {
  if (!strokes.length) return;
  const key = strokeSignature(strokes, bias);
  if (inkCache.has(key) || inkInFlight.has(key)) return;
  const p = fetchHandwritingWithAi(strokes, bias)
    .then(result => {
      cachePut(key, result);
      return result;
    })
    .finally(() => {
      inkInFlight.delete(key);
    });
  inkInFlight.set(key, p);
}

/** Il timeout include anche l'avvio della sessione IA; nessun dato personale
 * o risposta attesa entra nel corpo della richiesta. Se il servizio non è
 * disponibile il chiamante usa il modello ONNX locale. */
export async function readHandwritingWithAi(strokes: Stroke[], bias: InkBias): Promise<InkReading> {
  if (!strokes.length) return { status: 'uncertain' };
  const key = strokeSignature(strokes, bias);
  const cached = inkCache.get(key);
  if (cached) return cached;
  const existing = inkInFlight.get(key);
  if (existing) return existing;

  const promise = fetchHandwritingWithAi(strokes, bias)
    .then(result => {
      cachePut(key, result);
      return result;
    })
    .finally(() => {
      inkInFlight.delete(key);
    });
  inkInFlight.set(key, promise);
  return promise;
}

/* Correzioni della sorgente, esclusivamente per glifi omonimi in un box
 * numerico. Non correggere i→1 nei complessi: i è una risposta possibile. */
const DIGIT_HOMONYMS: Record<string, string> = {
  g: '9', q: '9', G: '9', Q: '9', '\\gamma': '9', '\\Gamma': '9', '\\operatorname{g}': '9', '\\operatorname{q}': '9',
  o: '0', O: '0', '\\theta': '0', '\\Theta': '0', '\\circ': '0',
  l: '1', I: '1', i: '1', '|': '1', '\\ell': '1',
  s: '5', S: '5', z: '2', Z: '2', b: '6', B: '8', '\\infty': '8',
};

export function normalizeInkValue(value: string, complex: boolean): string {
  let text = sanitizeLatexNotation(value.trim())
    .replace(/[−–—]/g, '-')
    .replace(/[：÷]/g, ':')
    .replace(/＝/g, '=')
    .replace(/⁄/g, '/')
    .replace(/×/g, '*')
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/\s+/g, '');
  if (complex) return text;
  if (text in DIGIT_HOMONYMS) return DIGIT_HOMONYMS[text];
  // Nei box puramente numerici (senza lettere ammesse), ripara omonimi singoli
  // adiacenti a cifre o segni (es. "-o" -> "-0", "1O" -> "10", "3/l" -> "3/1")
  // preservando funzioni valide come "sqrt(...)".
  if (!/sqrt|rad/i.test(text)) {
    text = text
      .replace(/[oO]/g, '0')
      .replace(/[lI|]/g, '1');
  }
  return text;
}

/** Trascrizione della seconda pagina nella stessa notazione della tastiera.
 * Gli apici Unicode di una potenza diventano ^, così KaTeX e lo screen reader
 * ricevono la stessa struttura usata dall'editor; un indice prima di √ non è
 * una potenza e resta intatto. Non risolve né completa il pezzo scritto. */
export function normalizeHandwritingEquation(value: string): string {
  const supers: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+', 'ⁿ': 'n' };
  const text = normalizePhotoTranscription(value)
    .replace(/[−–—]/g, '-')
    .replace(/[：÷]/g, ':')
    .replace(/＝/g, '=')
    .replace(/X/g, 'x');
  const powers = text.replace(/([a-zA-Z0-9)\]}])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ]+)/g, (full, base: string, exp: string, offset: number, source: string) => {
    if (source[offset + full.length] === '√') return full;
    const plain = [...exp].map(c => supers[c]).join('');
    return `${base}^(${plain})`;
  });
  return normalizeKeyboardNotation(powers);
}

/** Anche per il monomio si controlla solo che il testo sia interpretabile,
 * mai che corrisponda alla risposta effettiva del box. */
export function canCheckInkMonomial(value: string): boolean {
  const text = value.trim();
  return !!text && text.length <= 300 && !text.includes('?') && monomialAnswer(text, text) !== 'unverifiable';
}

/** Interpreta una trascrizione polinomiale senza confrontarla con la risposta. */
export function canCheckInkPolynomial(value: string): boolean {
  const text = value.trim();
  return !!text && text.length <= 300 && !text.includes('?') && polynomialAnswer(text, text) !== 'unverifiable';
}

/** Controlla solo che la trascrizione sia interpretabile, MAI che coincida
 * con la risposta del box: il riferimento è lo zero, non la soluzione. */
export function canCheckInkValue(value: string, complex: boolean): boolean {
  const text = value.trim();
  if (!text || text.length > 300 || text.includes('?')) return false;
  return (complex ? complexAnswer(text, '0') : numericAnswer(text, '0')) !== 'unverifiable';
}
