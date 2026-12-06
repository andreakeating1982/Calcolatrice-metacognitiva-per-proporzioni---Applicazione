/**
 * Generatore vettoriale del PDF reale (`application/pdf`) per la condivisione via email
 * della Calcolatrice metacognitiva per proporzioni.
 *
 * Rispetta esattamente le stesse regole contenutistiche di `equationPdf.ts`:
 * - intestazione con nome studente, classe, data e statistiche (escluse se completato automaticamente);
 * - testo del problema in riquadro crema OPPURE proporzione iniziale (mai sistema estratto sotto il problema);
 * - tutti i passaggi confermati (pillole blu) con frazioni impilate, radici con barra, apici, pedici e sistemi;
 * - risultato finale in marrone grassetto (e soluzione di riferimento in modalità senza feedback);
 * - MAI conteggio box IA, MAI proprietà applicata, MAI riquadro spiegazione IA;
 * - margini 2 cm su tutti i 4 lati, OpenDyslexic incorporato (+ fallback KaTeX_Main per Δ e ⇒).
 */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { equationToLatex } from '@/lib/equationNotationLatex';
import { schoolMonomialNotation } from '@/lib/schoolMonomialNotation';
import { buildProportion, buildProportionBluePills, type ProportionExercise } from '@/lib/proporzioni';
import type { PdfAnswer, PdfStudent } from '@/lib/equationPdf';

export type ProportionPdfInput = {
  student: PdfStudent;
  exercise: ProportionExercise;
  answers: PdfAnswer[];
};

export type ProportionPdfFontBuffers = {
  regular: Uint8Array;
  bold: Uint8Array;
  mathRegular: Uint8Array;
  mathBold: Uint8Array;
};

type KitFont = {
  hasGlyphForCodePoint(cp: number): boolean;
  unitsPerEm: number;
  glyphForCodePoint(cp: number): { bbox: { maxX: number } | null } | undefined;
};

type LoadedFonts = {
  regular: PDFFont;
  bold: PDFFont;
  mathRegular: PDFFont;
  mathBold: PDFFont;
  kitRegular: KitFont;
  kitBold: KitFont;
  kitMathRegular: KitFont;
  kitMathBold: KitFont;
};

const PAGE_W = 595.28; // A4 width (pt)
const PAGE_H = 841.89; // A4 height (pt)
const MARGIN = 56.69; // 2 cm su tutti e 4 i lati
const CONTENT_W = PAGE_W - 2 * MARGIN;

const COLOR_INK = rgb(0.102, 0.102, 0.102); // #1A1A1A
const COLOR_BROWN = rgb(0.545, 0.271, 0.075); // #8B4513
const COLOR_BORDER = rgb(0.898, 0.878, 0.847); // #E5E0D8
const COLOR_PROBLEM_BG = rgb(0.98, 0.973, 0.961); // #FAF8F5
const COLOR_PROBLEM_BORDER = rgb(0.898, 0.847, 0.788); // #E5D8C9
const COLOR_MUTED = rgb(0.38, 0.33, 0.29);

let cachedFontBuffersPromise: Promise<ProportionPdfFontBuffers> | null = null;

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font PDF non disponibile (${url}): ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function loadBrowserFontBuffers(): Promise<ProportionPdfFontBuffers> {
  if (!cachedFontBuffersPromise) {
    cachedFontBuffersPromise = Promise.all([
      fetchFontBytes('/fonts/OpenDyslexic-Regular.ttf'),
      fetchFontBytes('/fonts/OpenDyslexic-Bold.ttf'),
      fetchFontBytes('/katex/fonts/KaTeX_Main-Regular.ttf'),
      fetchFontBytes('/katex/fonts/KaTeX_Main-Bold.ttf'),
    ]).then(([regular, bold, mathRegular, mathBold]) => ({
      regular,
      bold,
      mathRegular,
      mathBold,
    }));
  }
  return cachedFontBuffersPromise;
}

async function embedFonts(doc: PDFDocument, buffers: ProportionPdfFontBuffers): Promise<LoadedFonts> {
  doc.registerFontkit(fontkit as never);
  const [regular, bold, mathRegular, mathBold] = await Promise.all([
    doc.embedFont(buffers.regular, { subset: true }),
    doc.embedFont(buffers.bold, { subset: true }),
    doc.embedFont(buffers.mathRegular, { subset: true }),
    doc.embedFont(buffers.mathBold, { subset: true }),
  ]);
  const fk = fontkit as unknown as { create(buf: Uint8Array): KitFont };
  return {
    regular,
    bold,
    mathRegular,
    mathBold,
    kitRegular: fk.create(buffers.regular),
    kitBold: fk.create(buffers.bold),
    kitMathRegular: fk.create(buffers.mathRegular),
    kitMathBold: fk.create(buffers.mathBold),
  };
}

// ============================================================================
// 1. Segmentazione testo per copertura glifi (OpenDyslexic → fallback KaTeX)
// ============================================================================
type GlyphRun = { text: string; font: PDFFont; width: number };

function segmentText(text: string, size: number, bold: boolean, fonts: LoadedFonts): GlyphRun[] {
  const primary = bold ? fonts.bold : fonts.regular;
  const fallback = bold ? fonts.mathBold : fonts.mathRegular;
  const kitPrimary = bold ? fonts.kitBold : fonts.kitRegular;
  const kitFallback = bold ? fonts.kitMathBold : fonts.kitMathRegular;

  const runs: GlyphRun[] = [];
  let current = '';
  let currentPrimary: boolean | null = null;

  const flush = () => {
    if (!current || currentPrimary === null) return;
    const font = currentPrimary ? primary : fallback;
    runs.push({ text: current, font, width: font.widthOfTextAtSize(current, size) });
    current = '';
  };

  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || cp === 10 || cp === 13) continue;
    const hasPrimary = kitPrimary.hasGlyphForCodePoint(cp);
    const hasFallback = kitFallback.hasGlyphForCodePoint(cp);
    if (!hasPrimary && !hasFallback) continue;
    const usePrimary = hasPrimary;
    if (currentPrimary === null || currentPrimary === usePrimary) {
      current += ch;
      currentPrimary = usePrimary;
    } else {
      flush();
      current = ch;
      currentPrimary = usePrimary;
    }
  }
  flush();
  return runs;
}

function measureText(text: string, size: number, bold: boolean, fonts: LoadedFonts): number {
  return segmentText(text, size, bold, fonts).reduce((sum, r) => sum + r.width, 0);
}

function drawSegmentedText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  bold: boolean,
  color: ReturnType<typeof rgb>,
  fonts: LoadedFonts,
): number {
  let cursor = x;
  for (const run of segmentText(text, size, bold, fonts)) {
    page.drawText(run.text, { x: cursor, y, size, font: run.font, color });
    cursor += run.width;
  }
  return cursor;
}

function wrapPlainLines(text: string, maxW: number, size: number, bold: boolean, fonts: LoadedFonts): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measureText(candidate, size, bold, fonts) <= maxW || !line) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

// ============================================================================
// 2. Parser LaTeX leggero per le espressioni delle proporzioni
// ============================================================================
type MathNode =
  | { kind: 'row'; items: MathNode[] }
  | { kind: 'text'; value: string }
  | { kind: 'space'; em: number }
  | { kind: 'frac'; num: MathNode; den: MathNode }
  | { kind: 'sqrt'; body: MathNode }
  | { kind: 'overline'; body: MathNode }
  | { kind: 'script'; base: MathNode; sup?: MathNode; sub?: MathNode }
  | { kind: 'cases'; rows: MathNode[] }
  | { kind: 'gathered'; rows: MathNode[] };

const SYMBOL_MAP: Record<string, string> = {
  cdot: ' · ',
  times: ' × ',
  div: ' : ',
  pm: ' ± ',
  mp: ' ± ',
  neq: ' ≠ ',
  ne: ' ≠ ',
  le: ' ≤ ',
  leq: ' ≤ ',
  ge: ' ≥ ',
  geq: ' ≥ ',
  Longrightarrow: ' ⇒ ',
  Rightarrow: ' ⇒ ',
  implies: ' ⇒ ',
  to: ' → ',
  Delta: 'Δ',
  pi: 'π',
  infty: '∞',
  ln: 'ln',
  log: 'log',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  cot: 'cot',
  '{': '{',
  '}': '}',
  '%': '%',
};

function parseLatexToAst(raw: string): MathNode {
  const s = schoolMonomialNotation(raw.trim());
  let pos = 0;

  function skipWs() {
    while (pos < s.length && /\s/.test(s[pos])) pos++;
  }

  function readBraced(): string {
    skipWs();
    if (pos >= s.length) return '';
    if (s[pos] !== '{') {
      if (s[pos] === '\\') {
        const start = pos;
        pos++;
        while (pos < s.length && /[a-zA-Z]/.test(s[pos])) pos++;
        if (pos === start + 1 && pos < s.length) pos++;
        return s.slice(start, pos);
      }
      return s[pos++];
    }
    pos++; // skip {
    let depth = 1;
    const start = pos;
    while (pos < s.length && depth > 0) {
      if (s[pos] === '\\') {
        pos += 2;
        continue;
      }
      if (s[pos] === '{') depth++;
      else if (s[pos] === '}') depth--;
      pos++;
    }
    return s.slice(start, depth === 0 ? pos - 1 : pos);
  }

  function readEnvironment(envName: string): string {
    const endTag = `\\end{${envName}}`;
    const endIdx = s.indexOf(endTag, pos);
    if (endIdx < 0) {
      const rest = s.slice(pos);
      pos = s.length;
      return rest;
    }
    const content = s.slice(pos, endIdx);
    pos = endIdx + endTag.length;
    return content;
  }

  function splitEnvRows(content: string): MathNode[] {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < content.length; i++) {
      if (content[i] === '{') depth++;
      else if (content[i] === '}') depth = Math.max(0, depth - 1);
      else if (depth === 0 && content[i] === '\\' && content[i + 1] === '\\') {
        parts.push(content.slice(start, i));
        start = i + 2;
        i++;
      }
    }
    parts.push(content.slice(start));
    return parts.map(p => p.trim()).filter(Boolean).map(p => parseLatexToAst(p));
  }

  function readAtom(): MathNode | null {
    skipWs();
    if (pos >= s.length) return null;
    const ch = s[pos];

    if (ch === '{') {
      const inner = readBraced();
      return parseLatexToAst(inner);
    }

    if (ch === '\\') {
      pos++;
      if (pos >= s.length) return null;
      const next = s[pos];
      if (!/[a-zA-Z]/.test(next)) {
        pos++;
        if (next === ',' || next === ';') return { kind: 'space', em: next === ';' ? 0.28 : 0.16 };
        if (next === '!' || next === ' ') return { kind: 'space', em: next === ' ' ? 0.22 : 0 };
        if (SYMBOL_MAP[next]) return { kind: 'text', value: SYMBOL_MAP[next] };
        return { kind: 'text', value: next };
      }
      const start = pos;
      while (pos < s.length && /[a-zA-Z]/.test(s[pos])) pos++;
      const cmd = s.slice(start, pos);

      if (cmd === 'left' || cmd === 'right') {
        skipWs();
        if (pos < s.length) {
          if (s[pos] === '.') {
            pos++;
            return { kind: 'space', em: 0 };
          }
          if (s[pos] === '\\' && pos + 1 < s.length) {
            pos++;
            const sym = s[pos++];
            return { kind: 'text', value: sym };
          }
          return { kind: 'text', value: s[pos++] };
        }
        return { kind: 'space', em: 0 };
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = parseLatexToAst(readBraced());
        const den = parseLatexToAst(readBraced());
        return { kind: 'frac', num, den };
      }
      if (cmd === 'sqrt') {
        skipWs();
        if (s[pos] === '[') {
          const close = s.indexOf(']', pos);
          if (close > pos) pos = close + 1;
        }
        const body = parseLatexToAst(readBraced());
        return { kind: 'sqrt', body };
      }
      if (cmd === 'overline') {
        return { kind: 'overline', body: parseLatexToAst(readBraced()) };
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'textbf') {
        return { kind: 'text', value: readBraced() };
      }
      if (cmd === 'color') {
        readBraced(); // salta colore
        return { kind: 'space', em: 0 };
      }
      if (cmd === 'quad') return { kind: 'space', em: 0.9 };
      if (cmd === 'qquad') return { kind: 'space', em: 1.5 };
      if (cmd === 'begin') {
        const envName = readBraced().trim();
        const body = readEnvironment(envName);
        const rows = splitEnvRows(body);
        if (envName === 'cases') return { kind: 'cases', rows };
        return { kind: 'gathered', rows };
      }
      if (SYMBOL_MAP[cmd]) return { kind: 'text', value: SYMBOL_MAP[cmd] };
      return { kind: 'text', value: cmd };
    }

    // Operatori spaziati in modo leggibile per DSA
    if (ch === '=' || ch === ':' || ch === '+' || ch === '-') {
      pos++;
      if (ch === '=') return { kind: 'text', value: ' = ' };
      if (ch === ':') return { kind: 'text', value: ' : ' };
      if (ch === '+') return { kind: 'text', value: ' + ' };
      return { kind: 'text', value: ' − ' };
    }

    pos++;
    return { kind: 'text', value: ch };
  }

  const items: MathNode[] = [];
  while (pos < s.length) {
    skipWs();
    if (pos >= s.length) break;
    if (s[pos] === '^' || s[pos] === '_') {
      const isSup = s[pos] === '^';
      pos++;
      const arg = parseLatexToAst(readBraced());
      const prev = items.pop() ?? { kind: 'text', value: '' };
      if (prev.kind === 'script') {
        if (isSup) prev.sup = arg;
        else prev.sub = arg;
        items.push(prev);
      } else {
        items.push({ kind: 'script', base: prev, ...(isSup ? { sup: arg } : { sub: arg }) });
      }
      continue;
    }
    const atom = readAtom();
    if (!atom) break;
    // Compatta '-' unario iniziale o dopo '(', '=', ':', '·', '+' senza spazio prima del numero
    if (atom.kind === 'text' && atom.value === ' − ') {
      const prev = items[items.length - 1];
      const unary =
        !prev ||
        (prev.kind === 'text' && /[(=\[:·+−,]\s*$/.test(prev.value)) ||
        (prev.kind === 'space' && items.length === 1);
      if (unary) {
        items.push({ kind: 'text', value: '−' });
        continue;
      }
    }
    items.push(atom);
  }
  return items.length === 1 ? items[0] : { kind: 'row', items };
}

// ============================================================================
// 3. Misura e disegno vettoriale dei nodi matematici su pdf-lib
// ============================================================================
type BoxMetrics = { width: number; ascent: number; descent: number };

function measureMath(node: MathNode, size: number, bold: boolean, fonts: LoadedFonts): BoxMetrics {
  switch (node.kind) {
    case 'text':
      return {
        width: measureText(node.value, size, bold, fonts),
        ascent: size * 0.85,
        descent: size * 0.25,
      };
    case 'space':
      return { width: size * node.em, ascent: size * 0.5, descent: 0 };
    case 'row': {
      let width = 0;
      let ascent = size * 0.8;
      let descent = size * 0.22;
      for (const item of node.items) {
        const m = measureMath(item, size, bold, fonts);
        width += m.width;
        ascent = Math.max(ascent, m.ascent);
        descent = Math.max(descent, m.descent);
      }
      return { width, ascent, descent };
    }
    case 'frac': {
      const subSize = Math.max(8, size * 0.82);
      const nm = measureMath(node.num, subSize, bold, fonts);
      const dm = measureMath(node.den, subSize, bold, fonts);
      const padX = Math.max(2.5, size * 0.2);
      const gap = Math.max(2, size * 0.16);
      const axis = size * 0.3;
      const barW = Math.max(nm.width, dm.width) + padX * 2;
      const ascent = axis + gap + nm.descent + nm.ascent;
      const descent = Math.max(size * 0.25, gap + dm.ascent + dm.descent - axis);
      return { width: barW + size * 0.22, ascent, descent };
    }
    case 'sqrt': {
      const bm = measureMath(node.body, size, bold, fonts);
      const tickW = size * 0.62;
      const padRight = size * 0.16;
      return {
        width: tickW + bm.width + padRight,
        ascent: bm.ascent + size * 0.22,
        descent: bm.descent,
      };
    }
    case 'overline': {
      const bm = measureMath(node.body, size, bold, fonts);
      return { width: bm.width, ascent: bm.ascent + size * 0.18, descent: bm.descent };
    }
    case 'script': {
      const bm = measureMath(node.base, size, bold, fonts);
      const scriptSize = Math.max(7.5, size * 0.68);
      const supM = node.sup ? measureMath(node.sup, scriptSize, bold, fonts) : null;
      const subM = node.sub ? measureMath(node.sub, scriptSize, bold, fonts) : null;
      const extraW = Math.max(supM?.width ?? 0, subM?.width ?? 0);
      const ascent = Math.max(bm.ascent, supM ? size * 0.42 + supM.ascent : 0);
      const descent = Math.max(bm.descent, subM ? size * 0.22 + subM.descent : 0);
      return { width: bm.width + extraW + size * 0.04, ascent, descent };
    }
    case 'cases':
    case 'gathered': {
      const gap = size * 0.42;
      const metrics = node.rows.map(r => measureMath(r, size, bold, fonts));
      const maxW = metrics.reduce((acc, m) => Math.max(acc, m.width), 0);
      const totalH =
        metrics.reduce((acc, m) => acc + m.ascent + m.descent, 0) +
        Math.max(0, metrics.length - 1) * gap;
      const braceW = node.kind === 'cases' ? size * 0.85 : 0;
      const midAxis = size * 0.3;
      return {
        width: braceW + maxW,
        ascent: totalH / 2 + midAxis,
        descent: Math.max(0, totalH / 2 - midAxis),
      };
    }
  }
}

function drawMath(
  page: PDFPage,
  node: MathNode,
  x: number,
  yBaseline: number,
  size: number,
  bold: boolean,
  color: ReturnType<typeof rgb>,
  fonts: LoadedFonts,
): BoxMetrics {
  const m = measureMath(node, size, bold, fonts);
  switch (node.kind) {
    case 'text':
      drawSegmentedText(page, node.value, x, yBaseline, size, bold, color, fonts);
      return m;
    case 'space':
      return m;
    case 'row': {
      let cx = x;
      for (const item of node.items) {
        const im = drawMath(page, item, cx, yBaseline, size, bold, color, fonts);
        cx += im.width;
      }
      return m;
    }
    case 'frac': {
      const subSize = Math.max(8, size * 0.82);
      const nm = measureMath(node.num, subSize, bold, fonts);
      const dm = measureMath(node.den, subSize, bold, fonts);
      const padX = Math.max(2.5, size * 0.2);
      const gap = Math.max(2, size * 0.16);
      const axis = size * 0.3;
      const sideMargin = size * 0.11;
      const barW = Math.max(nm.width, dm.width) + padX * 2;
      const barX = x + sideMargin;
      const barY = yBaseline + axis;

      page.drawLine({
        start: { x: barX, y: barY },
        end: { x: barX + barW, y: barY },
        thickness: Math.max(0.85, size * 0.065),
        color,
      });

      const numX = barX + (barW - nm.width) / 2;
      const numY = barY + gap + nm.descent;
      drawMath(page, node.num, numX, numY, subSize, bold, color, fonts);

      const denX = barX + (barW - dm.width) / 2;
      const denY = barY - gap - dm.ascent;
      drawMath(page, node.den, denX, denY, subSize, bold, color, fonts);
      return m;
    }
    case 'sqrt': {
      const bm = measureMath(node.body, size, bold, fonts);
      const tickW = size * 0.62;
      const topY = yBaseline + bm.ascent + size * 0.14;
      const botY = yBaseline - bm.descent * 0.4;
      const midY = yBaseline + bm.ascent * 0.38;
      const thick = Math.max(0.9, size * 0.07);

      // Segno vettoriale √ + barra vinculum nitida
      page.drawLine({ start: { x: x + tickW * 0.06, y: midY }, end: { x: x + tickW * 0.26, y: midY + size * 0.05 }, thickness: thick, color });
      page.drawLine({ start: { x: x + tickW * 0.24, y: midY + size * 0.04 }, end: { x: x + tickW * 0.5, y: botY }, thickness: thick * 1.15, color });
      page.drawLine({ start: { x: x + tickW * 0.5, y: botY }, end: { x: x + tickW, y: topY }, thickness: thick, color });
      page.drawLine({ start: { x: x + tickW, y: topY }, end: { x: x + tickW + bm.width + size * 0.1, y: topY }, thickness: thick, color });

      drawMath(page, node.body, x + tickW + size * 0.03, yBaseline, size, bold, color, fonts);
      return m;
    }
    case 'overline': {
      const bm = drawMath(page, node.body, x, yBaseline, size, bold, color, fonts);
      const barY = yBaseline + bm.ascent + size * 0.1;
      page.drawLine({
        start: { x, y: barY },
        end: { x: x + bm.width, y: barY },
        thickness: Math.max(0.8, size * 0.06),
        color,
      });
      return m;
    }
    case 'script': {
      const bm = drawMath(page, node.base, x, yBaseline, size, bold, color, fonts);
      const scriptSize = Math.max(7.5, size * 0.68);
      if (node.sup) {
        drawMath(page, node.sup, x + bm.width + size * 0.02, yBaseline + size * 0.42, scriptSize, bold, color, fonts);
      }
      if (node.sub) {
        drawMath(page, node.sub, x + bm.width + size * 0.02, yBaseline - size * 0.22, scriptSize, bold, color, fonts);
      }
      return m;
    }
    case 'cases':
    case 'gathered': {
      const gap = size * 0.42;
      const metrics = node.rows.map(r => measureMath(r, size, bold, fonts));
      const maxW = metrics.reduce((acc, rm) => Math.max(acc, rm.width), 0);
      const totalH =
        metrics.reduce((acc, rm) => acc + rm.ascent + rm.descent, 0) +
        Math.max(0, metrics.length - 1) * gap;
      const braceW = node.kind === 'cases' ? size * 0.85 : 0;
      const topY = yBaseline + m.ascent;
      const botY = topY - totalH;

      if (node.kind === 'cases') {
        const bx = x + braceW * 0.62;
        const midY = (topY + botY) / 2;
        const r = Math.min(6, totalH * 0.15);
        const thick = Math.max(1.0, size * 0.075);
        // Graffa sinistra { pulita in 3 tratti
        page.drawLine({ start: { x: bx + r * 0.55, y: topY - 1 }, end: { x: bx, y: topY - r }, thickness: thick, color });
        page.drawLine({ start: { x: bx, y: topY - r }, end: { x: bx, y: midY + r * 0.7 }, thickness: thick, color });
        page.drawLine({ start: { x: bx, y: midY + r * 0.7 }, end: { x: bx - r * 0.65, y: midY }, thickness: thick, color });
        page.drawLine({ start: { x: bx - r * 0.65, y: midY }, end: { x: bx, y: midY - r * 0.7 }, thickness: thick, color });
        page.drawLine({ start: { x: bx, y: midY - r * 0.7 }, end: { x: bx, y: botY + r }, thickness: thick, color });
        page.drawLine({ start: { x: bx, y: botY + r }, end: { x: bx + r * 0.55, y: botY + 1 }, thickness: thick, color });
      }

      let curTop = topY;
      for (let i = 0; i < node.rows.length; i++) {
        const rm = metrics[i];
        const rowY = curTop - rm.ascent;
        const rowX = node.kind === 'cases' ? x + braceW : x + (maxW - rm.width) / 2;
        drawMath(page, node.rows[i], rowX, rowY, size, bold, color, fonts);
        curTop -= rm.ascent + rm.descent + gap;
      }
      return m;
    }
  }
}

// ============================================================================
// 4. Costruzione del documento PDF completo
// ============================================================================
function initialProportionPdfLatex(original: string): string {
  const parts = original
    .split(';')
    .map(p => p.trim())
    .filter(Boolean);
  if (parts.length === 2) {
    return `${equationToLatex(parts[0])} \\quad \\text{con} \\quad ${equationToLatex(parts[1])}`;
  }
  return equationToLatex(original);
}

export function buildProportionPdfFileName(student: PdfStudent): string {
  const tag = [student.cognome.trim(), student.nome.trim()]
    .filter(Boolean)
    .join('-')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return tag ? `Proporzione-${tag}.pdf` : 'Proporzione-svolta.pdf';
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function buildProportionPdfBytes(
  { student, exercise, answers }: ProportionPdfInput,
  customFonts?: ProportionPdfFontBuffers,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Proporzione svolta — Calcolatrice metacognitiva per proporzioni');
  doc.setProducer('Calcolatrice metacognitiva per proporzioni');
  doc.setCreator('Calcolatrice metacognitiva per proporzioni');

  const buffers = customFonts ?? (await loadBrowserFontBuffers());
  const fonts = await embedFonts(doc, buffers);

  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN;
  };

  const ensure = (neededH: number) => {
    if (y - neededH < MARGIN + 16) newPage();
  };

  const drawCenteredTextLine = (
    text: string,
    size: number,
    bold: boolean,
    color: ReturnType<typeof rgb>,
    lineHeightRatio = 1.5,
  ) => {
    const lines = wrapPlainLines(text, CONTENT_W, size, bold, fonts);
    const stepH = size * lineHeightRatio;
    for (const line of lines) {
      ensure(stepH);
      const w = measureText(line, size, bold, fonts);
      drawSegmentedText(page, line, MARGIN + (CONTENT_W - w) / 2, y - size * 0.85, size, bold, color, fonts);
      y -= stepH;
    }
  };

  const drawCenteredFormula = (latex: string, baseSize: number, bold: boolean, color: ReturnType<typeof rgb>) => {
    const ast = parseLatexToAst(latex);
    let size = baseSize;
    let m = measureMath(ast, size, bold, fonts);
    if (m.width > CONTENT_W - 4 && m.width > 0) {
      size = Math.max(8.5, baseSize * ((CONTENT_W - 4) / m.width));
      m = measureMath(ast, size, bold, fonts);
    }
    const totalH = m.ascent + m.descent;
    ensure(totalH + 12);
    const x = MARGIN + Math.max(0, (CONTENT_W - m.width) / 2);
    const baseline = y - m.ascent;
    drawMath(page, ast, x, baseline, size, bold, color, fonts);
    y -= totalH + 14;
  };

  // --- Intestazione studente e statistiche (identica a equationPdf.ts) ---
  const completedAnswers = answers.slice(0, exercise.steps.length);
  const complete = completedAnswers.length === exercise.steps.length;
  const first = completedAnswers.filter(a => a.attempts === 1 && !a.revealed).length;
  const hasAutoCompleted = completedAnswers.some(a => a.autoCompleted);

  const studentParts: string[] = [];
  const fullName = [student.cognome.trim(), student.nome.trim()].filter(Boolean).join(' ');
  if (fullName) studentParts.push(fullName);
  if (student.classe.trim()) studentParts.push(`Classe ${student.classe.trim()}`);
  if (student.data.trim()) studentParts.push(student.data.trim());

  const statsLine = exercise.allowWrongAnswers
    ? `Modalità senza feedback immediato · Box svolti: ${completedAnswers.length}`
    : complete && completedAnswers.length && !hasAutoCompleted
      ? `Risposte giuste al primo colpo: ${first} su ${completedAnswers.length}`
      : '';

  if (studentParts.length || statsLine) {
    if (studentParts.length) {
      drawCenteredTextLine(studentParts.join('   ·   '), 14, true, COLOR_INK, 1.5);
    }
    if (statsLine) {
      drawCenteredTextLine(statsLine, 12.5, false, COLOR_INK, 1.5);
    }
    y -= 4;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 1,
      color: COLOR_BORDER,
    });
    y -= 18;
  }

  // --- Testo del problema OPPURE proporzione iniziale (MAI entrambi) ---
  if (exercise.problemText) {
    const padX = 14;
    const padY = 10;
    const labelSize = 11.5;
    const bodySize = 11.5;
    const lineH = bodySize * 1.55;
    const bodyLines = wrapPlainLines(exercise.problemText, CONTENT_W - padX * 2, bodySize, false, fonts);
    const boxH = padY * 2 + labelSize * 1.5 + bodyLines.length * lineH;
    ensure(boxH + 14);
    const boxBottom = y - boxH;
    page.drawRectangle({
      x: MARGIN,
      y: boxBottom,
      width: CONTENT_W,
      height: boxH,
      color: COLOR_PROBLEM_BG,
      borderColor: COLOR_PROBLEM_BORDER,
      borderWidth: 1,
    });
    let ty = y - padY - labelSize * 0.85;
    drawSegmentedText(page, 'TESTO DELL’ESERCIZIO:', MARGIN + padX, ty, labelSize, true, COLOR_INK, fonts);
    ty -= labelSize * 1.5;
    for (const line of bodyLines) {
      drawSegmentedText(page, line, MARGIN + padX, ty, bodySize, false, COLOR_INK, fonts);
      ty -= lineH;
    }
    y = boxBottom - 16;
  } else {
    drawCenteredFormula(initialProportionPdfLatex(exercise.original), 15, false, COLOR_INK);
  }

  // --- Passaggi svolti (pillole blu confermate) ---
  const pills = buildProportionBluePills(exercise, completedAnswers);
  exercise.steps.slice(0, completedAnswers.length).forEach((_step, index) => {
    if (!completedAnswers[index]) return;
    const latex = pills[index];
    if (latex) {
      drawCenteredFormula(latex, 15, false, COLOR_INK);
    }
  });

  // --- Risultato finale (stesse regole di equationPdf.ts) ---
  const drawSolutionBlock = (ex: ProportionExercise) => {
    if (ex.note) {
      drawCenteredTextLine(ex.note, 13.5, true, COLOR_BROWN, 1.5);
      return;
    }
    if (ex.solutionRows?.length) {
      for (const row of ex.solutionRows) {
        drawCenteredFormula(row, 15.5, true, COLOR_BROWN);
      }
      return;
    }
    const solution = ex.solutionLatex || ex.answerLatex.map((s, i) => `x_${i + 1}=${s}`).join('\\qquad ');
    drawCenteredFormula(solution, 15.5, true, COLOR_BROWN);
  };

  if (complete) {
    y -= 6;
    if (exercise.allowWrongAnswers) {
      drawCenteredTextLine('RISULTATO FINALE OTTENUTO DAI CALCOLI INSERITI', 13, true, COLOR_BROWN, 1.5);
      drawSolutionBlock(exercise);
      try {
        const refEx = buildProportion(exercise.original, exercise.selectedProperty);
        y -= 6;
        drawCenteredTextLine('SOLUZIONE MATEMATICA DI RIFERIMENTO', 13, true, COLOR_BROWN, 1.5);
        drawSolutionBlock(refEx);
      } catch {
        /* nessun riferimento alternativo */
      }
    } else {
      drawCenteredTextLine('RISULTATO FINALE', 13, true, COLOR_BROWN, 1.5);
      drawSolutionBlock(exercise);
    }
  }

  // --- Numeri di pagina solo su documenti multi-pagina ---
  if (pages.length > 1) {
    const footerSize = 9;
    pages.forEach((p, idx) => {
      const label = `pagina ${idx + 1} di ${pages.length}`;
      const w = measureText(label, footerSize, false, fonts);
      drawSegmentedText(p, label, (PAGE_W - w) / 2, MARGIN - 22, footerSize, false, COLOR_MUTED, fonts);
    });
  }

  return doc.save();
}
