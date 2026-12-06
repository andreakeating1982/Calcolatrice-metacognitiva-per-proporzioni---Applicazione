/** Costruzione esatta della pillola pre-calcolo di ciascun box (terza pagina):
 * mostra ogni volta tutta l'equazione aggiornata ai soli box precedenti già
 * confermati, evidenziando in rosso ({\color{#C81E1E}...}) esclusivamente il
 * conto richiesto subito sotto nel box corrente, senza mai anticipare il
 * risultato del box né dei passaggi futuri. */
import type { Exercise, Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { buildEquationPills, type EquationPill } from './equationProgress';
import { schoolMonomialNotation } from './schoolMonomialNotation';

export const PRE_BOX_HIGHLIGHT_COLOR = '#C81E1E';
export type PreBoxHighlightPill = {
  /** Equazione/contesto in LaTeX senza colore (per aria-label / lettura vocale). */
  plain: string;
  /** Stessa equazione/contesto con il solo calcolo corrente evidenziato in rosso. */
  highlighted: string;
};

const CALC_TOKEN = '@@CALCOLO@@';

export function wrapRedLatex(latex: string): string {
  const trimmed = latex.trim();
  if (!trimmed) return latex;
  return `{\\color{${PRE_BOX_HIGHLIGHT_COLOR}}${trimmed}}`;
}

export function stripRedHighlightLatex(latex: string): string {
  const prefix = `{\\color{${PRE_BOX_HIGHLIGHT_COLOR}}`;
  let out = latex;
  for (let guard = 0; guard < 32; guard++) {
    const idx = out.indexOf(prefix);
    if (idx < 0) break;
    let depth = 1;
    let cursor = idx + prefix.length;
    while (cursor < out.length && depth > 0) {
      if (out[cursor] === '\\') {
        cursor += 2;
        continue;
      }
      if (out[cursor] === '{') depth++;
      else if (out[cursor] === '}') depth--;
      cursor++;
    }
    if (depth !== 0) break;
    const inner = out.slice(idx + prefix.length, cursor - 1);
    out = out.slice(0, idx) + inner + out.slice(cursor);
  }
  return out;
}

function splitGatheredLines(latex: string): string[] {
  const trimmed = latex.trim();
  const m = /^\\begin\{gathered\}([\s\S]*?)\\end\{gathered\}$/.exec(trimmed);
  if (!m) return [trimmed];
  return m[1].split('\\\\').map(s => s.trim()).filter(Boolean);
}

function compactCompareKey(latex: string): string {
  return schoolMonomialNotation(latex)
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\left/g, '')
    .replace(/\\right/g, '')
    .replace(/\\,|\\;|\\!|\\quad|\\qquad/g, '')
    .replace(/[XYZT]/g, m => m.toLowerCase())
    .replace(/\s+/g, '');
}

/** Tokenizzazione canonica di una stringa LaTeX conservando gli offset esatti
 * nella stringa originale, per trovare sotto-espressioni bilanciate. */
type NormChar = { ch: string; origStart: number; origEnd: number };

function buildNormalizedStream(latex: string): NormChar[] {
  const out: NormChar[] = [];
  let i = 0;
  const pushStr = (s: string, start: number, end: number) => {
    const isCommand = s.startsWith('\\');
    for (let k = 0; k < s.length; k++) {
      const ch = !isCommand && /[XYZT]/.test(s[k]) ? s[k].toLowerCase() : s[k];
      out.push({ ch, origStart: start, origEnd: end });
    }
  };
  while (i < latex.length) {
    if (/\s/.test(latex[i])) { i++; continue; }
    const leftSimple = /^\\left\(\s*(\d*(?:\\cdot\s*)?[a-zA-Z](?:\^(?:\{\d+\}|\d+))?|\d+)\s*\\right\)/.exec(latex.slice(i));
    if (leftSimple) {
      pushStr(leftSimple[1].replace(/\\cdot\s*|\s+/g, ''), i, i + leftSimple[0].length);
      i += leftSimple[0].length;
      continue;
    }
    if (latex[i] === '\\') {
      const cmdMatch = /^\\([a-zA-Z]+|[,;!])/.exec(latex.slice(i));
      if (cmdMatch) {
        const full = cmdMatch[0];
        const name = cmdMatch[1];
        const end = i + full.length;
        if (name === 'left' || name === 'right' || name === ',' || name === ';' || name === '!') {
          i = end;
          continue;
        }
        if (name === 'dfrac' || name === 'tfrac') {
          pushStr('\\frac', i, end);
          i = end;
          continue;
        }
        if (name === 'cdot') {
          // Omettiamo \cdot opzionale nelle moltiplicazioni implicite per il confronto
          i = end;
          continue;
        }
        if (name === 'div') {
          pushStr(':', i, end);
          i = end;
          continue;
        }
        pushStr(full, i, end);
        i = end;
        continue;
      }
    }
    if (latex[i] === '÷') {
      pushStr(':', i, i + 1);
      i++;
      continue;
    }
    // Rimuove parentesi tonde attorno a un singolo atomo/monomio positivo, es. (t) -> t, (2) -> 2, (9x) -> 9x
    if (latex[i] === '(') {
      const simple = /^\((\d*[a-zA-Z](?:\^(?:\{\d+\}|\d+))?|\d+)\)/.exec(latex.slice(i));
      if (simple) {
        pushStr(simple[1], i, i + simple[0].length);
        i += simple[0].length;
        continue;
      }
    }
    pushStr(latex[i], i, i + 1);
    i++;
  }
  return out;
}

function isBalancedLatexSlice(latex: string, start: number, end: number): boolean {
  if (start < 0 || end <= start || end > latex.length) return false;
  // Non tagliare mai a metà un comando LaTeX \nome
  if (start > 0 && /[a-zA-Z]/.test(latex[start]) && /[\\a-zA-Z]/.test(latex[start - 1])) return false;
  if (end < latex.length && /[a-zA-Z]/.test(latex[end - 1]) && /[a-zA-Z]/.test(latex[end])) return false;
  const sub = latex.slice(start, end);
  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let leftRight = 0;
  for (let i = 0; i < sub.length; i++) {
    if (sub[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(sub.slice(i));
      if (m) {
        if (m[1] === 'left') leftRight++;
        else if (m[1] === 'right') { leftRight--; if (leftRight < 0) return false; }
        i += m[0].length - 1;
        continue;
      }
    }
    if (sub[i] === '{') braces++;
    else if (sub[i] === '}') { braces--; if (braces < 0) return false; }
    else if (sub[i] === '(') parens++;
    else if (sub[i] === ')') { parens--; if (parens < 0) return false; }
    else if (sub[i] === '[') brackets++;
    else if (sub[i] === ']') { brackets--; if (brackets < 0) return false; }
  }
  return braces === 0 && parens === 0 && brackets === 0 && leftRight === 0;
}

/** Espande [start, end] per includere \left( ... \right) o ( ... ) immediatamente
 * adiacenti se racchiudono esattamente la sotto-espressione trovata. */
function expandEnclosingDelims(latex: string, start: number, end: number, wantOuterParens = false): [number, number] {
  let s = start;
  let e = end;
  // Se inizia subito dopo \left( e finisce subito prima di \right), includi entrambi per non spezzare \left/\right
  const before = latex.slice(0, s);
  const after = latex.slice(e);
  const leftM = /\\left\s*[\(\[\|]\s*$/.exec(before);
  const rightM = /^\s*\\right\s*[\)\]\|\.]/.exec(after);
  if (leftM && rightM) {
    s -= leftM[0].length;
    e += rightM[0].length;
  } else if (wantOuterParens && s > 0 && e < latex.length && latex[s - 1] === '(' && latex[e] === ')') {
    s -= 1;
    e += 1;
  }
  return [s, e];
}

function findBalancedSubexpression(haystack: string, needle: string, wantOuterParens = false): [number, number] | null {
  const hStream = buildNormalizedStream(haystack);
  const nStream = buildNormalizedStream(needle);
  if (!hStream.length || !nStream.length || nStream.length > hStream.length) return null;
  const nStr = nStream.map(x => x.ch).join('');
  const hStr = hStream.map(x => x.ch).join('');
  let pos = 0;
  while (pos <= hStr.length - nStr.length) {
    const idx = hStr.indexOf(nStr, pos);
    if (idx < 0) break;
    let origStart = hStream[idx].origStart;
    let origEnd = hStream[idx + nStr.length - 1].origEnd;
    // Se un comando \left precede immediatamente origStart e si chiude a origEnd, bilancialo
    const [es, ee] = expandEnclosingDelims(haystack, origStart, origEnd, wantOuterParens);
    if (isBalancedLatexSlice(haystack, es, ee)) return [es, ee];
    if (isBalancedLatexSlice(haystack, origStart, origEnd)) return [origStart, origEnd];
    pos = idx + 1;
  }
  return null;
}

/** Ripulisce doppie parentesi ridondanti generate dalle sostituzioni interne,
 * es. (((x))+...) -> x+..., (15x+30)-((\frac{3}{2}))=0 -> 15x+30-\frac{3}{2}=0,
 * senza mai rimuovere parentesi necessarie dopo -, \cdot, /, ^ o funzioni. */
export function tidyEquationDisplayLatex(input: string): string {
  let s = schoolMonomialNotation(input.trim());
  for (let pass = 0; pass < 6; pass++) {
    const prev = s;
    // ((...)) -> (...)
    s = replaceDoubleParens(s);
    // (\frac{a}{b}) -> \frac{a}{b} quando non è base di potenza ^
    s = unwrapSafeAtomicParens(s);
    // (A+B) all'inizio di un membro o dopo = o + (e seguito da +, -, = o fine)
    s = unwrapTopLevelAdditiveGroup(s);
    if (s === prev) break;
  }
  return s;
}

function findMatchingParen(s: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '(') depth++;
    else if (s[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function replaceDoubleParens(s: string): string {
  for (let i = 0; i < s.length - 3; i++) {
    if (s[i] === '(' && s[i + 1] === '(') {
      const innerClose = findMatchingParen(s, i + 1);
      const outerClose = findMatchingParen(s, i);
      if (innerClose > 0 && outerClose === innerClose + 1) {
        return s.slice(0, i) + '(' + s.slice(i + 2, innerClose) + ')' + s.slice(outerClose + 1);
      }
    }
  }
  return s;
}

function unwrapSafeAtomicParens(s: string): string {
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '(') continue;
    // Non toccare \left(
    if (i >= 5 && s.slice(i - 5, i) === '\\left') continue;
    // Non toccare argomenti di funzioni come \ln(...), \sin(...), \cos(...)
    const before = s.slice(0, i);
    if (/\\(?:ln|log(?:_\{[^}]+\})?|sin|cos|tan|cot|arcsin|arccos|arctan)\s*$/.test(before)) continue;
    const close = findMatchingParen(s, i);
    if (close < 0) continue;
    const afterChar = s[close + 1] || '';
    if (afterChar === '^') continue;
    const inner = s.slice(i + 1, close).trim();
    // Singolo monomio/numero/frazione POSITIVO senza + o - al livello 0
    if (!inner || inner.startsWith('-') || inner.startsWith('+')) continue;
    if (hasTopLevelAddSubOrMul(inner)) continue;
    // Non rimuovere le parentesi se preceduto da cifra o lettera (es. 5(3) diventerebbe 53!)
    const prevNonSpace = before.trimEnd().slice(-1);
    if (/[0-9a-zA-Z}]/.test(prevNonSpace)) continue;
    return s.slice(0, i) + inner + s.slice(close + 1);
  }
  return s;
}

function hasTopLevelAddSubOrMul(inner: string): boolean {
  let braces = 0;
  let parens = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(inner.slice(i));
      if (m) {
        if (braces === 0 && parens === 0 && (m[1] === 'cdot' || m[1] === 'div' || m[1] === 'pm')) return true;
        i += m[0].length - 1;
        continue;
      }
    }
    if (inner[i] === '{') braces++;
    else if (inner[i] === '}') braces--;
    else if (inner[i] === '(') parens++;
    else if (inner[i] === ')') parens--;
    else if (braces === 0 && parens === 0 && (inner[i] === '+' || inner[i] === '-' || inner[i] === '=' || inner[i] === ':')) return true;
  }
  return false;
}

function unwrapTopLevelAdditiveGroup(s: string): string {
  let braces = 0;
  let parens = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
      if (m) { i += m[0].length - 1; continue; }
    }
    if (s[i] === '{') { braces++; continue; }
    if (s[i] === '}') { braces--; continue; }
    if (s[i] === '(') {
      if (braces === 0 && parens === 0 && !(i >= 5 && s.slice(i - 5, i) === '\\left')) {
        const close = findMatchingParen(s, i);
        if (close > i) {
          const prevSlice = s.slice(0, i).trimEnd();
          const prevCh = prevSlice.slice(-1);
          const nextSlice = s.slice(close + 1).trimStart();
          const nextCh = nextSlice[0] || '';
          const okBefore = prevSlice === '' || prevCh === '=' || prevCh === '+';
          const okAfter = nextSlice === '' || nextCh === '+' || nextCh === '-' || nextCh === '=';
          const inner = s.slice(i + 1, close).trim();
          const startsNegAfterPlus = prevCh === '+' && inner.startsWith('-');
          if (okBefore && okAfter && inner && !startsNegAfterPlus && isBalancedLatexSlice(s, i + 1, close)) {
            return s.slice(0, i) + inner + s.slice(close + 1);
          }
        }
      }
      parens++;
      continue;
    }
    if (s[i] === ')') parens--;
  }
  return s;
}

function isPreStepEquationCandidate(line: string, step: Step): boolean {
  const t = line.trim();
  if (!t) return false;
  if (t.startsWith('\\begin{cases}')) return true;
  if (!t.includes('=')) return false;
  if (/\\ne|\\ge|\\le|<|>|\\text\{(?:da )?esclu/i.test(t)) return false;
  // Evita elenchi di coefficienti come "a=1,\quad b=-5,\quad c=6" o "\rho=4,\qquad \theta=0"
  if (/\\q?quad/.test(t) && (t.match(/=/g) || []).length >= 2) return false;
  if (/^(?:a|b|c|\\rho|\\theta)\s*=/.test(t)) return false;
  // Anti-spoiler: se una guida contiene già "solvedLeft = expected" (es. x² = 1/3 nel box Isolo x²), non usarla!
  if (step.solvedLeftLatex && step.expected) {
    const eqIdx = topLevelEqualsIndex(t);
    if (eqIdx > 0) {
      const lhs = t.slice(0, eqIdx);
      const rhs = t.slice(eqIdx + 1);
      const expTex = equationToLatex(step.expected);
      if (compactCompareKey(lhs) === compactCompareKey(step.solvedLeftLatex) &&
          compactCompareKey(rhs) === compactCompareKey(expTex) &&
          compactCompareKey(step.operationLatex || '') !== compactCompareKey(t)) {
        return false;
      }
    }
  }
  return true;
}

function topLevelEqualsIndex(latex: string): number {
  let braces = 0;
  let parens = 0;
  for (let i = 0; i < latex.length; i++) {
    if (latex[i] === '\\') { i++; continue; }
    if (latex[i] === '{') braces++;
    else if (latex[i] === '}') braces--;
    else if (latex[i] === '(') parens++;
    else if (latex[i] === ')') parens--;
    else if (braces === 0 && parens === 0 && latex[i] === '=') return i;
  }
  return -1;
}

function reduceChainedDetailEquation(line: string): string | null {
  const t = line.trim();
  if (!t || /\\(?:ne|ge|le|quad)(?![a-zA-Z])/.test(t)) return null;
  if (/^(?:\\Delta|r|[xt]_\{\d+\})\s*=/.test(t)) return null;
  // Es. "x^{2}=\sqrt{4}=2" -> dopo quel box vale "x^{2}=2"
  const parts: string[] = [];
  let braces = 0;
  let parens = 0;
  let start = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\') { i++; continue; }
    if (t[i] === '{') braces++;
    else if (t[i] === '}') braces--;
    else if (t[i] === '(') parens++;
    else if (t[i] === ')') parens--;
    else if (braces === 0 && parens === 0 && t[i] === '=') {
      parts.push(t.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(t.slice(start).trim());
  if (parts.length === 2) return `${parts[0]}=${parts[1]}`;
  if (parts.length >= 3 && /^[a-zA-Z](?:\^\{[^}]+\})?$/.test(parts[0])) {
    return `${parts[0]}=${parts[parts.length - 1]}`;
  }
  return null;
}

function resolveCurrentEquationBeforeStep(
  exercise: Exercise,
  pills: EquationPill[],
  stepIndex: number,
  previousResolvedEq: string | null,
): string {
  const step = exercise.steps[stepIndex];
  const rawPrevPillEq = stepIndex === 0
    ? equationToLatex(exercise.original)
    : (pills[stepIndex - 1]?.equation || equationToLatex(exercise.original));
  const rawBeforePrevPillEq = stepIndex <= 1
    ? equationToLatex(exercise.original)
    : (pills[stepIndex - 2]?.equation || equationToLatex(exercise.original));
  // Se il passo precedente non ha cambiato l'equazione base (es. C.E., calcolo del delta o di x₁),
  // conserva l'eventuale forma normale/sostituzione già introdotta dalla guida del passo precedente!
  let current = (previousResolvedEq && stepIndex > 0 && compactCompareKey(rawPrevPillEq) === compactCompareKey(rawBeforePrevPillEq))
    ? previousResolvedEq
    : rawPrevPillEq;

  // Se il passo lavora su una sotto-equazione ridotta già registrata nei dettagli del passo precedente
  if (stepIndex > 0 && pills[stepIndex - 1]?.details.length) {
    const prevDetails = pills[stepIndex - 1].details.flatMap(splitGatheredLines);
    const prevWasIsolatePower = /Isolo\s+[xtz][²³⁴⁵⁶⁷⁸⁹¹⁰\d^]/i.test(exercise.steps[stepIndex - 1].title);
    const wantsSubEquation = prevWasIsolatePower || /Risultante|Equazione in [xtz]|Ritorno a(?:lla)? x|Fattore in parentesi|Calcolo di [yz]/i.test(step.title);
    if (wantsSubEquation) {
      for (const d of prevDetails) {
        const reduced = reduceChainedDetailEquation(d);
        if (reduced && isPreStepEquationCandidate(reduced, step)) {
          current = reduced;
        }
      }
    }
  }

  // Applica eventuali riscritture algebriche preliminari dichiarate in guideBefore
  const guideLines = (step.guideBefore || [])
    .flatMap(g => g.latex ? splitGatheredLines(g.latex) : []);
  const candidates = guideLines.filter(line => isPreStepEquationCandidate(line, step));
  if (candidates.length && !/^(?:denominatore originale|argomento|membro numerico|esponente)\s*·/i.test(step.title)) {
    // Se ci sono sia una definizione di sostituzione (t = x^4, y = \sqrt{...}) sia l'equazione riscritta, scegli l'equazione riscritta
    const nonSubstitutionDef = candidates.filter(line => {
      const m = /^([ty])\s*=\s*(.+)$/.exec(line);
      if (!m) return true;
      return !/[x]/.test(m[2]);
    });
    const chosen = (nonSubstitutionDef.length ? nonSubstitutionDef : candidates);
    current = chosen[chosen.length - 1];
  }

  return tidyEquationDisplayLatex(current);
}

type AdditiveSpan = {
  start: number;
  end: number;
  termStart: number; // escludendo il + iniziale se non è il primo termine o se preceduto da =
  sign: '+' | '-';
  body: string;
  literalKey: string | null; // '' per costante numerica, 'x', 'x^2', 't', ecc.; null se non classificabile
};

function splitTopLevelAdditiveSpans(expr: string, baseOffset = 0): AdditiveSpan[] {
  const spans: AdditiveSpan[] = [];
  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let segStart = 0;
  const cutPoints: number[] = [0];
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(expr.slice(i));
      if (m) {
        if (m[1] === 'left') {
          i += m[0].length;
          // Il delimitatore successivo conta come parentesi
          if (i < expr.length) parens++;
          continue;
        }
        if (m[1] === 'right') {
          i += m[0].length;
          if (i < expr.length) parens = Math.max(0, parens - 1);
          continue;
        }
        i += m[0].length - 1;
        continue;
      }
    }
    if (expr[i] === '{') braces++;
    else if (expr[i] === '}') braces = Math.max(0, braces - 1);
    else if (expr[i] === '(') parens++;
    else if (expr[i] === ')') parens = Math.max(0, parens - 1);
    else if (expr[i] === '[') brackets++;
    else if (expr[i] === ']') brackets = Math.max(0, brackets - 1);
    else if (braces === 0 && parens === 0 && brackets === 0 && (expr[i] === '+' || expr[i] === '-')) {
      const prev = expr.slice(segStart, i).trim();
      // Non spezzare se è un segno unario iniziale o dopo operatore (: o \cdot)
      if (prev && !/[:=·]$|\\cdot$|\\div$/.test(prev)) {
        cutPoints.push(i);
        segStart = i;
      }
    }
  }
  cutPoints.push(expr.length);
  for (let idx = 0; idx < cutPoints.length - 1; idx++) {
    let s = cutPoints[idx];
    let e = cutPoints[idx + 1];
    while (s < e && /\s/.test(expr[s])) s++;
    while (e > s && /\s/.test(expr[e - 1])) e--;
    if (s >= e) continue;
    const raw = expr.slice(s, e);
    let sign: '+' | '-' = '+';
    let bodyOffset = 0;
    if (raw[0] === '+' || raw[0] === '-') {
      sign = raw[0] as '+' | '-';
      bodyOffset = 1;
      while (bodyOffset < raw.length && /\s/.test(raw[bodyOffset])) bodyOffset++;
    }
    const body = raw.slice(bodyOffset);
    spans.push({
      start: baseOffset + s,
      end: baseOffset + e,
      termStart: baseOffset + s + (idx === 0 && sign === '+' ? bodyOffset : 0),
      sign,
      body,
      literalKey: classifyAdditiveTermLiteral(body),
    });
  }
  return spans;
}

function classifyAdditiveTermLiteral(body: string): string | null {
  let cleaned = body
    .replace(/\\left|\\right/g, '')
    .replace(/\\,|\\;|\\!/g, '')
    .trim();
  if (!cleaned) return null;
  // Rimuove comandi LaTeX noti per vedere quali variabili compaiono e dove
  // Se contiene radici di variabili, log, sin, cos con variabili, non è un monomio semplice salvo casi chiari
  // Controlla se ci sono lettere al denominatore di una frazione: in tal caso non è un monomio polinomiale
  const fracDenominators = extractFracDenominators(cleaned);
  for (const den of fracDenominators) {
    const denVars = den.replace(/\\[a-zA-Z]+/g, '').replace(/mathrm\{i\}/g, '').match(/[a-zA-Z]/g);
    if (denVars && denVars.some(v => v !== 'i')) return null;
  }
  // Rimuove tutti i denominatori numerici per leggere le variabili del numeratore/fattore
  const withoutCommands = cleaned
    .replace(/\\mathrm\{i\}/g, '')
    .replace(/\\[a-zA-Z]+/g, ' ');
  const varMatches = [...withoutCommands.matchAll(/([xyzwt])(?:\s*\^\s*(?:\{([^}]+)\}|(\d+)))?/gi)];
  if (varMatches.length === 0) return '';
  // Se ha una somma interna tra parentesi con variabili (es. 5(3x+6)), non è ancora un singolo monomio raccolto
  if (hasUnexpandedVariableGroup(cleaned)) return null;
  const counts = new Map<string, number>();
  for (const m of varMatches) {
    const v = m[1].toLowerCase();
    const expStr = (m[2] ?? m[3] ?? '1').trim();
    const exp = Number(expStr);
    if (!Number.isInteger(exp)) return `${v}^${expStr}`;
    counts.set(v, (counts.get(v) || 0) + exp);
  }
  return [...counts.entries()]
    .filter(([, n]) => n !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, n]) => (n === 1 ? v : `${v}^${n}`))
    .join('*');
}

function extractFracDenominators(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const m = /^\\d?frac\s*\{/.exec(s.slice(i));
    if (!m) continue;
    const numOpen = i + m[0].length - 1;
    const numClose = findMatchingBrace(s, numOpen);
    if (numClose < 0) continue;
    let denOpen = numClose + 1;
    while (denOpen < s.length && /\s/.test(s[denOpen])) denOpen++;
    if (s[denOpen] !== '{') continue;
    const denClose = findMatchingBrace(s, denOpen);
    if (denClose < 0) continue;
    out.push(s.slice(denOpen + 1, denClose));
    i = denClose;
  }
  return out;
}

function findMatchingBrace(s: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function hasUnexpandedVariableGroup(s: string): boolean {
  let braces = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') braces++;
    else if (s[i] === '}') braces = Math.max(0, braces - 1);
    else if (braces === 0 && s[i] === '(') {
      const close = findMatchingParen(s, i);
      if (close > i) {
        const inside = s.slice(i + 1, close);
        const stripped = inside.replace(/\\[a-zA-Z]+/g, '');
        if (/[xyzwt]/i.test(stripped) && /[+-]/.test(stripped.slice(1))) return true;
        i = close;
      }
    }
  }
  return false;
}

function applyNonOverlappingRedRanges(latex: string, ranges: [number, number][]): string | null {
  const valid = ranges
    .filter(([s, e]) => isBalancedLatexSlice(latex, s, e))
    .sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  if (!valid.length) return null;
  // Unisci range contigui separati solo da spazi (così "+ 30 - 3/2" diventa un unico blocco rosso!)
  const merged: [number, number][] = [];
  for (const [s, e] of valid) {
    if (!merged.length) {
      merged.push([s, e]);
      continue;
    }
    const last = merged[merged.length - 1];
    if (s < last[1]) continue; // ignora sovrapposti
    if (latex.slice(last[1], s).trim() === '' && isBalancedLatexSlice(latex, last[0], e)) {
      last[1] = e;
    } else {
      merged.push([s, e]);
    }
  }
  let out = '';
  let cursor = 0;
  for (const [s, e] of merged) {
    out += latex.slice(cursor, s) + wrapRedLatex(latex.slice(s, e));
    cursor = e;
  }
  out += latex.slice(cursor);
  return out;
}

function targetLiteralKeyForStep(step: Step): string | null {
  const title = step.title.trim();
  if (/(?:Termini noti|raccolgo termine noto|termine noto · raccolgo gli addendi)$/i.test(title)) return '';
  if (/Termini con la x$/i.test(title)) return 'x';
  const m = /raccolgo termine\s+([a-zA-Z])(?:([²³⁴⁵⁶⁷⁸])|\^\{?(\d+)\}?)?$/i.exec(title)
    || /coefficiente di\s+([a-zA-Z])(?:([²³⁴⁵⁶⁷⁸])|\^\{?(\d+)\}?)?\s*·\s*raccolgo gli addendi$/i.exec(title);
  if (m) {
    const v = m[1].toLowerCase();
    const supMap: Record<string, string> = { '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8' };
    const exp = m[2] ? supMap[m[2]] : (m[3] || '1');
    return exp === '1' ? v : `${v}^${exp}`;
  }
  if (step.fractionSum && step.operationLatex) {
    const tailVar = /([xyzwt])(?:\^\{(\d+)\})?\s*$/.exec(step.operationLatex.trim());
    if (tailVar) {
      const v = tailVar[1].toLowerCase();
      const exp = tailVar[2] || '1';
      return exp === '1' ? v : `${v}^${exp}`;
    }
    return '';
  }
  return null;
}

function highlightAdditiveTermsByKey(equationLatex: string, targetKey: string): string | null {
  if (equationLatex.startsWith('\\begin{cases}') && equationLatex.endsWith('\\end{cases}')) {
    const inner = equationLatex.slice('\\begin{cases}'.length, -'\\end{cases}'.length);
    const rows = inner.split('\\\\');
    let any = false;
    const coloredRows = rows.map(row => {
      const h = highlightAdditiveTermsInSingleEquation(row, targetKey);
      if (h) { any = true; return h; }
      return row;
    });
    return any ? `\\begin{cases}${coloredRows.join('\\\\')}\\end{cases}` : null;
  }
  return highlightAdditiveTermsInSingleEquation(equationLatex, targetKey);
}

function highlightAdditiveTermsInSingleEquation(eq: string, targetKey: string): string | null {
  const eqIdx = topLevelEqualsIndex(eq);
  const ranges: [number, number][] = [];
  if (eqIdx < 0) {
    for (const sp of splitTopLevelAdditiveSpans(eq, 0)) {
      if (sp.literalKey === targetKey) ranges.push([sp.termStart, sp.end]);
    }
  } else {
    const lhs = eq.slice(0, eqIdx);
    const rhs = eq.slice(eqIdx + 1);
    const lhsIsZeroOnly = targetKey === '' && compactCompareKey(lhs) === '0';
    const rhsIsZeroOnly = targetKey === '' && compactCompareKey(rhs) === '0';
    if (!lhsIsZeroOnly) {
      for (const sp of splitTopLevelAdditiveSpans(lhs, 0)) {
        if (sp.literalKey === targetKey) ranges.push([sp.termStart, sp.end]);
      }
    }
    if (!rhsIsZeroOnly) {
      for (const sp of splitTopLevelAdditiveSpans(rhs, eqIdx + 1)) {
        if (sp.literalKey === targetKey) ranges.push([sp.termStart, sp.end]);
      }
    }
  }
  return applyNonOverlappingRedRanges(eq, ranges);
}

/** Evidenzia i due pezzi di un prodotto parziale tra polinomi: es. in (3x+1)(2x-2)=3
 * quando op è (3x)\cdot(2x-2) oppure -((2t)\cdot(t-3)) in (-2t+10)(t-3),
 * evidenzia il monomio corrente nel primo fattore e l'intero secondo fattore! */
function highlightPartialPolynomialProduct(eq: string, op: string): string | null {
  let cleanOp = op.trim();
  let negated = false;
  if (/^-\s*\(/.test(cleanOp) && findMatchingParen(cleanOp, cleanOp.indexOf('(')) === cleanOp.length - 1) {
    negated = true;
    cleanOp = cleanOp.slice(cleanOp.indexOf('(') + 1, -1).trim();
  }
  const cdotIdx = cleanOp.indexOf('\\cdot');
  if (cdotIdx < 0) return null;
  let mono = cleanOp.slice(0, cdotIdx).trim();
  let poly = cleanOp.slice(cdotIdx + '\\cdot'.length).trim();
  if (mono.startsWith('(') && findMatchingParen(mono, 0) === mono.length - 1) {
    mono = mono.slice(1, -1).trim();
  }
  if (negated && !mono.startsWith('-')) mono = `-${mono}`;

  // Caso quadrato di binomio: es. (x-1)^{2} o (x+1)^{2} quando poly è (x-1) o (x+1)
  const sqRange = findBalancedSubexpression(eq, `${poly}^{2}`);
  if (sqRange) return applyNonOverlappingRedRanges(eq, [sqRange]);

  const polyRange = findBalancedSubexpression(eq, poly, true);
  if (!polyRange) return null;
  // Cerchiamo il fattore polinomiale immediatamente prima di polyRange
  const beforePoly = eq.slice(0, polyRange[0]);
  const monoRange = findBalancedSubexpression(beforePoly, mono);
  if (monoRange) {
    return applyNonOverlappingRedRanges(eq, [monoRange, polyRange]);
  }
  return applyNonOverlappingRedRanges(eq, [polyRange]);
}

/** Evidenzia denominatore (o divisore) corrispondente a un passo di Condizioni di esistenza (D = 0). */
function highlightDenominatorCondition(eq: string, op: string): string | null {
  const eqIdx = topLevelEqualsIndex(op);
  const target = (eqIdx > 0 && compactCompareKey(op.slice(eqIdx + 1)) === '0')
    ? op.slice(0, eqIdx).trim()
    : op.trim();

  // Prima cerca sempre nei denominatori delle frazioni \frac{...}{denom}
  const targetTerms = splitTopLevelAdditiveSpans(target).map(t => `${t.sign}${compactCompareKey(t.body)}`).sort().join('|');
  const oppTerms = splitTopLevelAdditiveSpans(target).map(t => `${t.sign === '+' ? '-' : '+'}${compactCompareKey(t.body)}`).sort().join('|');
  for (let i = 0; i < eq.length; i++) {
    const m = /^\\d?frac\s*\{/.exec(eq.slice(i));
    if (!m) continue;
    const numOpen = i + m[0].length - 1;
    const numClose = findMatchingBrace(eq, numOpen);
    if (numClose < 0) continue;
    let denOpen = numClose + 1;
    while (denOpen < eq.length && /\s/.test(eq[denOpen])) denOpen++;
    if (eq[denOpen] !== '{') continue;
    const denClose = findMatchingBrace(eq, denOpen);
    if (denClose < 0) continue;
    const denContent = eq.slice(denOpen + 1, denClose);
    const denSig = splitTopLevelAdditiveSpans(denContent).map(t => `${t.sign}${compactCompareKey(t.body)}`).sort().join('|');
    if (denSig && (denSig === targetTerms || denSig === oppTerms)) {
      return applyNonOverlappingRedRanges(eq, [[denOpen + 1, denClose]]);
    }
    const subInDen = findBalancedSubexpression(denContent, target);
    if (subInDen) {
      return applyNonOverlappingRedRanges(eq, [[denOpen + 1 + subInDen[0], denOpen + 1 + subInDen[1]]]);
    }
    i = denClose;
  }

  // Poi cerca dopo un operatore di divisione ÷ o :
  const divIdx = Math.max(eq.lastIndexOf('÷'), eq.lastIndexOf(':'));
  if (divIdx >= 0) {
    const afterDiv = eq.slice(divIdx + 1);
    const inDiv = findBalancedSubexpression(afterDiv, target, true);
    if (inDiv) return applyNonOverlappingRedRanges(eq, [[divIdx + 1 + inDiv[0], divIdx + 1 + inDiv[1]]]);
  }

  const direct = findBalancedSubexpression(eq, target);
  if (direct) return applyNonOverlappingRedRanges(eq, [direct]);
  return null;
}

/** Evidenzia i termini direttori nella divisione tra polinomi (quoziente #): \frac{leadN}{leadD}. */
function highlightPolynomialDivisionLeads(eq: string, op: string): string | null {
  const m = /^\\d?frac\{([\s\S]+)\}\{([\s\S]+)\}$/.exec(op.trim());
  if (!m) return null;
  const [, leadN, leadD] = m;
  const rN = findBalancedSubexpression(eq, leadN);
  if (!rN) return null;
  const afterN = eq.slice(rN[1]);
  const rDRel = findBalancedSubexpression(afterN, leadD);
  if (rDRel) {
    return applyNonOverlappingRedRanges(eq, [rN, [rN[1] + rDRel[0], rN[1] + rDRel[1]]]);
  }
  return applyNonOverlappingRedRanges(eq, [rN]);
}

/** Evidenziazione per isolamento lineare/potenza (es. 15x + 57/2 = 0 con op = (-57/2)/15,
 * oppure x^2 = 9 con op = \sqrt{9}, oppure t(2t-1)=0 con op = 2t-1=0). */
function highlightIsolationOrRootStep(eq: string, step: Step): string | null {
  const op = (step.operationLatex || '').trim();
  if (!op) return null;

  // Se op è "fattore = 0" dentro un prodotto fattorizzato t(2t-1)=0 (oppure da ax²+bx=0 spuria -> x(ax+b)=0)
  const opEqIdx = topLevelEqualsIndex(op);
  if (opEqIdx > 0 && compactCompareKey(op.slice(opEqIdx + 1)) === '0') {
    const lhsFactor = op.slice(0, opEqIdx).trim();
    const factorRange = findBalancedSubexpression(eq, lhsFactor, true);
    if (factorRange) {
      return applyNonOverlappingRedRanges(eq, [factorRange]);
    }
    // Caso spuria non ancora fattorizzata nella stringa: es. eq = "90x^2+171x=0" e op = "90x+171=0"
    const eqZeroIdx = topLevelEqualsIndex(eq);
    if (eqZeroIdx > 0 && compactCompareKey(eq.slice(eqZeroIdx + 1)) === '0') {
      return applyNonOverlappingRedRanges(eq, [[0, eqZeroIdx]]);
    }
  }

  // Se op è \sqrt{K}, -\sqrt{K}, \sqrt[n]{K} o (K)^2 dentro x^2 = K o \sqrt{x} = K
  const rootArg = /^-?\\sqrt(?:\[\d+\])?\{([\s\S]+)\}$/.exec(op)
    || /^\\left\(([\s\S]+)\\right\)\^\{\d+\}$/.exec(op)
    || /^\(([\s\S]+)\)\^\{\d+\}$/.exec(op);
  if (rootArg) {
    const eqSign = topLevelEqualsIndex(eq);
    if (eqSign > 0) {
      const rhs = eq.slice(eqSign + 1);
      const argRange = findBalancedSubexpression(rhs, rootArg[1]);
      if (argRange) {
        return applyNonOverlappingRedRanges(eq, [[eqSign + 1 + argRange[0], eqSign + 1 + argRange[1]]]);
      }
    }
  }

  // Se op è \frac{num}{den} per isolare x o x² da un'equazione lineare/pura ax + b = 0 o ax = c
  if (/Isolo/i.test(step.title) && !eq.startsWith('\\begin{cases}') && topLevelEqualsIndex(eq) > 0) {
    const eqSign = topLevelEqualsIndex(eq);
    const lhs = eq.slice(0, eqSign);
    const rhs = eq.slice(eqSign + 1);
    const ranges: [number, number][] = [];
    // Evidenzia il termine noto (su LHS o RHS, se diverso da 0) e il coefficiente del termine con l'incognita
    for (const sp of splitTopLevelAdditiveSpans(lhs, 0)) {
      if (sp.literalKey === '') {
        if (compactCompareKey(sp.body) !== '0') ranges.push([sp.termStart, sp.end]);
      } else {
        const coeffRange = findCoefficientSpanInMonomial(eq, sp.termStart, sp.end);
        if (coeffRange) ranges.push(coeffRange);
      }
    }
    for (const sp of splitTopLevelAdditiveSpans(rhs, eqSign + 1)) {
      if (compactCompareKey(sp.body) !== '0') ranges.push([sp.termStart, sp.end]);
    }
    const applied = applyNonOverlappingRedRanges(eq, ranges);
    if (applied) return applied;
  }

  return null;
}

function findCoefficientSpanInMonomial(eq: string, start: number, end: number): [number, number] | null {
  const slice = eq.slice(start, end);
  // Cerca dove inizia la variabile principale (x, t, y, z) fuori da \frac{...}{...}
  let braces = 0;
  for (let i = 0; i < slice.length; i++) {
    if (slice[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(slice.slice(i));
      if (m) { i += m[0].length - 1; continue; }
    }
    if (slice[i] === '{') braces++;
    else if (slice[i] === '}') braces = Math.max(0, braces - 1);
    else if (braces === 0 && /[xyzwt]/i.test(slice[i])) {
      // Se la variabile è l'esponente di una base (es. 3\cdot 2^x), arretra
      // prima della base della potenza invece di tagliare dopo «^».
      let rawBefore = slice.slice(0, i).trimEnd();
      if (rawBefore.endsWith('^')) {
        rawBefore = rawBefore.slice(0, -1).trimEnd().replace(/(?:\d+(?:\.\d+)?|\([^()]+\)|\\left\([^()]+\\right\))$/, '').trimEnd();
      }
      const beforeVar = rawBefore.replace(/\s*\\cdot\s*$/, '').trimEnd();
      const coeffEnd = beforeVar.length;
      if (coeffEnd > 0 && !beforeVar.endsWith('^') && isBalancedLatexSlice(eq, start, start + coeffEnd)) {
        return [start, start + coeffEnd];
      }
      // Coefficiente implicito 1 o -1 (es. -x): evidenzia l'intero termine monomiale
      return [start, end];
    }
  }
  return null;
}

function buildStepPreBoxPill(currentEq: string, step: Step): PreBoxHighlightPill {
  const op = schoolMonomialNotation((step.operationLatex || step.formula || '').trim());

  // 1. Sagoma esplicita dell'equazione/sistema con segnaposto @@CALCOLO@@
  if (step.equationCalculationTemplateLatex && step.equationCalculationTemplateLatex.includes(CALC_TOKEN) && op) {
    const tpl = tidyEquationDisplayLatex(step.equationCalculationTemplateLatex);
    return {
      plain: tpl.split(CALC_TOKEN).join(op),
      highlighted: tpl.split(CALC_TOKEN).join(wrapRedLatex(op)),
    };
  }

  // 2. Sagoma di sotto-calcolo in una formula (es. numeratore di x₁)
  if (step.calculationTemplateLatex && step.calculationTemplateLatex.includes(CALC_TOKEN) && op) {
    const calcPlain = schoolMonomialNotation(step.calculationTemplateLatex.split(CALC_TOKEN).join(op));
    const calcRed = schoolMonomialNotation(step.calculationTemplateLatex.split(CALC_TOKEN).join(wrapRedLatex(op)));
    return {
      plain: `\\begin{gathered}${currentEq}\\\\${calcPlain}\\end{gathered}`,
      highlighted: `\\begin{gathered}${currentEq}\\\\${calcRed}\\end{gathered}`,
    };
  }

  if (!op) {
    return { plain: currentEq, highlighted: wrapRedLatex(currentEq) };
  }

  // 3. Ricerca diretta di op come sotto-espressione bilanciata nell'equazione corrente
  // (incluse varianti equivalenti come (2)\cdot(2) per (2)^2, \frac{A}{B} per A:B, e forma ripulita da parentesi doppie)
  const tidiedOp = tidyEquationDisplayLatex(op);
  const directCandidates = [op, ...(tidiedOp !== op ? [tidiedOp] : [])];
  const fracAsDiv = /^\\d?frac\{([\s\S]+)\}\{([\s\S]+)\}$/.exec(op);
  if (fracAsDiv && !/Raccoglimento a fattor comune|divisione tra polinomi · quoziente/i.test(step.title)) {
    directCandidates.push(`${fracAsDiv[1]}:${fracAsDiv[2]}`, `(${fracAsDiv[1]}):(${fracAsDiv[2]})`);
  }
  const squareMatch = /^\\?left?\(?(-?\d+)\\?right?\)?\\cdot\\?left?\(?\1\\?right?\)?$/.exec(op.replace(/\s+/g, ''));
  if (squareMatch) directCandidates.push(`(${squareMatch[1]})^{2}`, `${squareMatch[1]}^{2}`);
  // Per Raccoglimento a fattor comune (\frac{P}{x^k}), l'espressione su cui si opera nell'equazione è P
  if (/Raccoglimento a fattor comune/i.test(step.title)) {
    const numM = /^\\d?frac\{([\s\S]+)\}\{[^{}]+\}$/.exec(op);
    if (numM) directCandidates.push(numM[1]);
  }
  for (const cand of directCandidates) {
    const wantParens = !cand.startsWith('(') && /[+-]/.test(cand.slice(1));
    const found = findBalancedSubexpression(currentEq, cand, wantParens);
    if (found) {
      let [s, e] = found;
      // Come in Esempio_pillola.docx P8 ("15X + 30 – 9X : 6X = 0"), se op è una divisione
      // preceduta al livello 0 da un segno meno di addendo, includi il segno meno se bilanciato.
      const beforeTrim = currentEq.slice(0, s).trimEnd();
      const isDiv = /^\\d?frac/.test(op) && !/Raccoglimento a fattor comune/i.test(step.title);
      if (isDiv && beforeTrim.endsWith('-') && beforeTrim.length >= 2) {
        const minusPos = currentEq.lastIndexOf('-', s - 1);
        const beforeMinus = currentEq.slice(0, minusPos).trimEnd();
        if (beforeMinus && !/[=(+\-:÷]$/.test(beforeMinus) && isBalancedLatexSlice(currentEq, minusPos, e)) {
          s = minusPos;
        }
      }
      const highlighted = applyNonOverlappingRedRanges(currentEq, [[s, e]]);
      if (highlighted) return { plain: currentEq, highlighted };
    }
  }

  // 4. Prodotto parziale tra polinomi (es. (3x+1)(2x-2) con op = (3x)\cdot(2x-2))
  if (/prodotto tra polinomi/i.test(step.title)) {
    const h = highlightPartialPolynomialProduct(currentEq, op);
    if (h) return { plain: currentEq, highlighted: h };
  }

  // 5. Divisione tra polinomi · quoziente #
  if (/divisione tra polinomi · quoziente/i.test(step.title)) {
    const h = highlightPolynomialDivisionLeads(currentEq, op);
    if (h) return { plain: currentEq, highlighted: h };
  }

  // 6. Condizioni di esistenza (evidenzia il denominatore controllato nell'equazione)
  if (/^Condizioni di esistenza/i.test(step.title)) {
    const h = highlightDenominatorCondition(currentEq, op);
    if (h) return { plain: currentEq, highlighted: h };
    return {
      plain: `\\begin{gathered}${currentEq}\\\\${op}\\end{gathered}`,
      highlighted: `\\begin{gathered}${currentEq}\\\\${wrapRedLatex(op)}\\end{gathered}`,
    };
  }

  // 7. Raccolta di termini simili / somme di frazioni / eliminazione nei sistemi
  const targetKey = targetLiteralKeyForStep(step);
  if (targetKey !== null) {
    const h = highlightAdditiveTermsByKey(currentEq, targetKey);
    if (h) return { plain: currentEq, highlighted: h };
  }

  // 8. Isolamento dell'incognita, fattori = 0 o estrazione di radice da equazione pura
  const iso = highlightIsolationOrRootStep(currentEq, step);
  if (iso) return { plain: currentEq, highlighted: iso };

  // 9. Equazione con esponente incognito (es. 2^x = 2 con op = (2)^{\square} = 2) o op che coincide con l'equazione
  if (op.includes('\\square') || compactCompareKey(op) === compactCompareKey(currentEq)) {
    return { plain: currentEq, highlighted: wrapRedLatex(currentEq) };
  }

  // 10. Calcoli con formula risolutiva / ausiliaria (\Delta, x₁, x₂, t₁, modulo r, De Moivre, ecc.):
  // mostra l'equazione corrente in nero e sotto la formula del passaggio con il solo calcolo in rosso!
  const cleanSolvedLeft = step.solvedLeftLatex ? schoolMonomialNotation(step.solvedLeftLatex) : '';
  const hasLeftLabel = !!cleanSolvedLeft
    && !/^\\text\{/i.test(cleanSolvedLeft)
    && !op.includes('=')
    && compactCompareKey(cleanSolvedLeft) !== compactCompareKey(op);
  const leftLabel = hasLeftLabel ? `${cleanSolvedLeft}=` : '';
  return {
    plain: `\\begin{gathered}${currentEq}\\\\${leftLabel}${op}\\end{gathered}`,
    highlighted: `\\begin{gathered}${currentEq}\\\\${leftLabel}${wrapRedLatex(op)}\\end{gathered}`,
  };
}

export function buildPreBoxHighlightPills(
  exercise: Exercise,
  answers: Array<{ value: string }> = [],
): PreBoxHighlightPill[] {
  if (!exercise.steps.length) return [];
  const pills = buildEquationPills(exercise, answers);
  let prevResolved: string | null = null;
  return exercise.steps.map((step, i) => {
    const currentEq = resolveCurrentEquationBeforeStep(exercise, pills, i, prevResolved);
    prevResolved = currentEq;
    return buildStepPreBoxPill(currentEq, step);
  });
}
