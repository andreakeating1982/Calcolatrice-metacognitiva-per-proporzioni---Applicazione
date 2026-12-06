/** AST algebrico-numerico e riduzione guidata passo-passo in forma normale
 * per i termini di una proporzione (e della seconda condizione a due incognite),
 * con supporto nativo ai risultati personalizzati (anche errati) forniti dall'utente. */

import { calculateNumber, type StepGuidance } from './equazioni';
import type { ProportionRuleSpec } from './proportionPropertySteps';
import { equationToLatex } from './equationNotationLatex';
import {
  FRACTION_PROMPT,
  FRACTION_RESULT_TOKEN,
  fractionOperationLatex,
  type WrittenFraction,
} from './guidedFractionSums';
import { normalizeKeyboardNotation } from './keyboardNotation';
import { periodicToFractionNotation } from './periodicNotation';
import { stripRedHighlightLatex, wrapRedLatex, type PreBoxHighlightPill } from './equationPreBoxPill';
import type { Step } from './equazioni';

// ============================================================================
// 1. Aritmetica razionale esatta (BigInt)
// ============================================================================
export type Rat = { n: bigint; d: bigint };

export const bigAbs = (x: bigint): bigint => (x < 0n ? -x : x);
export const bigGcd = (a: bigint, b: bigint): bigint => {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a === 0n ? 1n : a;
};

export function rat(n: bigint | number, d: bigint | number = 1n): Rat {
  let nn = typeof n === 'number' ? BigInt(n) : n;
  let dd = typeof d === 'number' ? BigInt(d) : d;
  if (dd === 0n) throw new Error('Divisione per zero non ammessa.');
  if (dd < 0n) {
    nn = -nn;
    dd = -dd;
  }
  if (nn === 0n) return { n: 0n, d: 1n };
  const g = bigGcd(nn, dd);
  return { n: nn / g, d: dd / g };
}

export const R0: Rat = { n: 0n, d: 1n };
export const R1: Rat = { n: 1n, d: 1n };
export const RM1: Rat = { n: -1n, d: 1n };

export const rIsZero = (a: Rat): boolean => a.n === 0n;
export const rEq = (a: Rat, b: Rat): boolean => a.n === b.n && a.d === b.d;
export const rNeg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export const rAbs = (a: Rat): Rat => ({ n: bigAbs(a.n), d: a.d });
export const rAdd = (a: Rat, b: Rat): Rat => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const rSub = (a: Rat, b: Rat): Rat => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const rMul = (a: Rat, b: Rat): Rat => rat(a.n * b.n, a.d * b.d);
export const rDiv = (a: Rat, b: Rat): Rat => {
  if (b.n === 0n) throw new Error('Divisione per zero non ammessa.');
  return rat(a.n * b.d, a.d * b.n);
};
export const rPow = (a: Rat, exp: number): Rat => {
  if (!Number.isInteger(exp) || Math.abs(exp) > 60) {
    throw new Error('Esponente non supportato nella proporzione.');
  }
  if (exp === 0) {
    if (rIsZero(a)) throw new Error('La potenza 0^0 non è definita.');
    return R1;
  }
  let acc = R1;
  for (let i = 0; i < Math.abs(exp); i++) acc = rMul(acc, a);
  return exp < 0 ? rDiv(R1, acc) : acc;
};

export function bigIntRoot(value: bigint, k: number): bigint | null {
  if (value < 0n) return null;
  if (value === 0n || value === 1n) return value;
  let low = 1n;
  let high = value;
  const bk = BigInt(k);
  while (low <= high) {
    const mid = (low + high) >> 1n;
    const p = mid ** bk;
    if (p === value) return mid;
    if (p < value) low = mid + 1n;
    else high = mid - 1n;
  }
  return null;
}

export function rExactRoot(a: Rat, k: number): Rat | null {
  if (k <= 0 || k > 99) return null;
  if (a.n < 0n && k % 2 === 0) return null;
  const sign = a.n < 0n ? -1n : 1n;
  const rn = bigIntRoot(bigAbs(a.n), k);
  const rd = bigIntRoot(a.d, k);
  if (rn === null || rd === null) return null;
  return rat(sign * rn, rd);
}

export function rText(a: Rat): string {
  return a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`;
}

export function rLatex(a: Rat): string {
  if (a.d === 1n) return `${a.n}`;
  const sign = a.n < 0n ? '-' : '';
  return `${sign}\\dfrac{${bigAbs(a.n)}}{${a.d}}`;
}

export function rAtomLatex(a: Rat): string {
  if (a.n < 0n) return `\\left(${rLatex(a)}\\right)`;
  return rLatex(a);
}

export function rFactorLatex(a: Rat): string {
  if (a.n < 0n || a.d > 1n) return `\\left(${rLatex(a)}\\right)`;
  return rLatex(a);
}

export function rRatioTermLatexFromRat(v: Rat): string {
  return v.n < 0n ? `\\left(${rLatex(v)}\\right)` : rLatex(v);
}

function toWrittenFraction(a: Rat): WrittenFraction {
  return { n: a.n, d: a.d, key: '', fractional: a.d > 1n };
}

export function sumOperationLatex(a: Rat, b: Rat, subtract = false): { opLatex: string; isFracSum: boolean } {
  const second = subtract ? rNeg(b) : b;
  if (a.d > 1n || second.d > 1n) {
    return {
      opLatex: fractionOperationLatex(toWrittenFraction(a), toWrittenFraction(second)),
      isFracSum: true,
    };
  }
  if (subtract) {
    return {
      opLatex: b.n < 0n ? `${rLatex(a)} - \\left(${rLatex(b)}\\right)` : `${rLatex(a)} - ${rLatex(b)}`,
      isFracSum: false,
    };
  }
  return {
    opLatex: b.n < 0n ? `${rLatex(a)} + \\left(${rLatex(b)}\\right)` : `${rLatex(a)} + ${rLatex(b)}`,
    isFracSum: false,
  };
}

export function mulOperationLatex(a: Rat, b: Rat): string {
  return `${rAtomLatex(a)} \\cdot ${rAtomLatex(b)}`;
}

export function divOperationLatex(num: Rat, den: Rat): { opLatex: string; requireReduced: boolean } {
  if (num.d === 1n && den.d === 1n && den.n !== 0n) {
    const g = bigGcd(num.n, den.n);
    const dividesEvenly = num.n % bigAbs(den.n) === 0n;
    return {
      opLatex: `\\dfrac{${num.n}}{${den.n}}`,
      requireReduced: !dividesEvenly && g > 1n,
    };
  }
  return {
    opLatex: `${rAtomLatex(num)} : ${rAtomLatex(den)}`,
    requireReduced: true,
  };
}

// ============================================================================
// 2. StepRecorder: emissione dei box e ricalcolo dinamico con valori utente
// ============================================================================
export type ProportionStep = Step & {
  preBoxPill?: PreBoxHighlightPill;
  bluePillLatex?: string;
  ruleSpec?: ProportionRuleSpec;
  inputPlaceholder?: string;
};

export function makePill(contextWithToken: string, highlightedPart: string): PreBoxHighlightPill {
  const highlighted = contextWithToken.replace('@@RED@@', wrapRedLatex(highlightedPart));
  return {
    plain: stripRedHighlightLatex(highlighted),
    highlighted,
  };
}

/** Tenta di interpretare come numero razionale esatto qualsiasi risposta scritta dall'utente
 * (intero, decimale con virgola o punto, periodico, frazione a/b, potenza o radice esatta). */
export function parseUserRatValue(raw: string): Rat | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const ast = parseTermAst(trimmed);
    const poly = evaluateAstExact(ast);
    if (poly.terms.size === 0) return poly.c0;
    return null;
  } catch {
    return null;
  }
}

/** Controlla se il valore scritto dall'utente in modalità senza feedback immediato è un valore
 * matematicamente leggibile (razionale oppure espressione numerica reale come sqrt(5)). */
export function canAcceptFreeNumericInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (parseUserRatValue(trimmed) !== null) return true;
  try {
    const normalized = periodicToFractionNotation(normalizeKeyboardNotation(trimmed))
      .replace(/,/g, '.')
      .replace(/÷/g, '/');
    if (/[a-zA-Z]/.test(normalized.replace(/sqrt|root/gi, ''))) return false;
    const calc = calculateNumber(normalized);
    return typeof calc === 'string' && calc.length > 0 && !calc.includes('NaN');
  } catch {
    return false;
  }
}

export class StepRecorder {
  readonly steps: ProportionStep[] = [];
  readonly allowWrongAnswers: boolean;
  readonly userValues: string[];

  constructor(allowWrongAnswers = false, userValues: string[] = []) {
    this.allowWrongAnswers = allowWrongAnswers;
    this.userValues = userValues;
  }

  hasUserOverrideForNext(): boolean {
    return this.allowWrongAnswers && this.steps.length < this.userValues.length;
  }

  /** Emette un box con risultato razionale atteso `expectedRat`.
   * Se `allowWrongAnswers` è attivo e l'utente ha già risposto a questo box,
   * usa e restituisce il valore `Rat` inserito dall'utente (anche se errato!),
   * aggiornando anche la pillola blu di questo box con il risultato dell'utente. */
  emitRatBox(params: {
    title: string;
    prompt: string;
    operationLatex: string;
    expectedRat: Rat;
    contextTemplateLatex: string; // contiene @@RED@@
    buildBluePillLatex: (actualRat: Rat, rawUserText?: string) => string;
    solvedLeftLatex?: string;
    formula?: string;
    formulaLabel?: string;
    guideBefore?: StepGuidance[];
    requireReduced?: boolean;
    fractionSum?: boolean;
    fractionProgressTemplateLatex?: string;
  }): Rat {
    const idx = this.steps.length;
    const rawUser = this.allowWrongAnswers && idx < this.userValues.length ? this.userValues[idx] : undefined;
    let actualRat = params.expectedRat;
    if (rawUser !== undefined) {
      const parsedUser = parseUserRatValue(rawUser);
      if (parsedUser !== null) {
        actualRat = parsedUser;
      }
    }

    const expectedStr = rText(params.expectedRat);
    const bluePill = params.buildBluePillLatex(actualRat, rawUser);

    const step: ProportionStep = {
      title: params.title,
      prompt: params.prompt,
      expected: expectedStr,
      kind: 'number',
      operationLatex: params.operationLatex,
      solvedLeftLatex: params.solvedLeftLatex ?? params.operationLatex,
      progressLatex: bluePill,
      equationProgressLatex: bluePill,
      preBoxPill: makePill(params.contextTemplateLatex, params.operationLatex),
      bluePillLatex: bluePill,
      noSegment: true,
      ...(params.formula ? { formula: params.formula } : {}),
      ...(params.formulaLabel ? { formulaLabel: params.formulaLabel } : {}),
      ...(params.guideBefore?.length ? { guideBefore: params.guideBefore } : {}),
      ...(params.requireReduced ? { requireReduced: true } : {}),
      ...(params.fractionSum ? { fractionSum: true } : {}),
      ...(params.fractionProgressTemplateLatex
        ? { fractionProgressTemplateLatex: params.fractionProgressTemplateLatex }
        : {}),
    };
    this.steps.push(step);
    return actualRat;
  }

  /** Per l'eventuale ultimo passo di estrazione di radice quadrata non razionale (es. √5). */
  emitGeneralLastBox(params: {
    title: string;
    prompt: string;
    operationLatex: string;
    expectedText: string;
    contextTemplateLatex: string;
    buildBluePillLatex: (actualLatex: string) => string;
    solvedLeftLatex?: string;
    guideBefore?: StepGuidance[];
  }): { actualText: string; actualLatex: string; actualRat: Rat | null } {
    const idx = this.steps.length;
    const rawUser = this.allowWrongAnswers && idx < this.userValues.length ? this.userValues[idx] : undefined;
    let actualText = params.expectedText;
    let actualLatex = equationToLatex(params.expectedText);
    let actualRat = parseUserRatValue(params.expectedText);
    if (actualRat) actualLatex = rLatex(actualRat);

    if (rawUser !== undefined && rawUser.trim()) {
      actualText = rawUser.trim();
      const ur = parseUserRatValue(actualText);
      actualRat = ur;
      actualLatex = ur ? rLatex(ur) : equationToLatex(actualText);
    }

    const bluePill = params.buildBluePillLatex(actualLatex);
    this.steps.push({
      title: params.title,
      prompt: params.prompt,
      expected: params.expectedText,
      kind: 'number',
      operationLatex: params.operationLatex,
      solvedLeftLatex: params.solvedLeftLatex ?? params.operationLatex,
      progressLatex: bluePill,
      equationProgressLatex: bluePill,
      preBoxPill: makePill(params.contextTemplateLatex, params.operationLatex),
      bluePillLatex: bluePill,
      noSegment: true,
      ...(params.guideBefore?.length ? { guideBefore: params.guideBefore } : {}),
    });

    return { actualText, actualLatex, actualRat };
  }

  /** Emette un box guidato per l'applicazione di una proprietà delle proporzioni
   * o per una sostituzione algebrica intermedia (validata deterministicamente tramite `ruleSpec`). */
  emitRuleBox(params: {
    title: string;
    prompt: string;
    operationLatex: string;
    expectedText: string;
    ruleSpec: ProportionRuleSpec;
    contextTemplateLatex: string;
    buildBluePillLatex: (actualUserText?: string) => string;
    acceptUserText?: (raw: string) => boolean;
    solvedLeftLatex?: string;
    formula?: string;
    formulaLabel?: string;
    guideBefore?: StepGuidance[];
    inputPlaceholder?: string;
  }): string | undefined {
    const idx = this.steps.length;
    const candidate = idx < this.userValues.length ? this.userValues[idx]?.trim() : undefined;
    const acceptedUser =
      candidate && (params.acceptUserText ? params.acceptUserText(candidate) : true)
        ? candidate
        : undefined;

    const bluePill = params.buildBluePillLatex(acceptedUser);
    const step: ProportionStep = {
      title: params.title,
      prompt: params.prompt,
      expected: params.expectedText,
      kind: 'number',
      operationLatex: params.operationLatex,
      solvedLeftLatex: params.solvedLeftLatex ?? '',
      progressLatex: bluePill,
      equationProgressLatex: bluePill,
      preBoxPill: makePill(params.contextTemplateLatex, params.operationLatex),
      bluePillLatex: bluePill,
      ruleSpec: params.ruleSpec,
      noSegment: true,
      ...(params.formula ? { formula: params.formula } : {}),
      ...(params.formulaLabel ? { formulaLabel: params.formulaLabel } : {}),
      ...(params.guideBefore?.length ? { guideBefore: params.guideBefore } : {}),
      ...(params.inputPlaceholder ? { inputPlaceholder: params.inputPlaceholder } : {}),
    };
    this.steps.push(step);
    return acceptedUser;
  }
}

// ============================================================================
// 3. Polinomio multivariato ridotto (PolyForm) per riduzioni intermedie
// ============================================================================
/** Chiave monomiale canonica: es. "" per costante, "x", "x^2", "xy", "y". */
export type PolyForm = {
  c0: Rat;
  terms: Map<string, Rat>; // chiave != "" -> coeff != 0
};

function normalizeMonomialKey(vars: string[]): string {
  if (!vars.length) return '';
  const counts = new Map<string, number>();
  for (const v of vars) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.keys()]
    .sort()
    .map(v => {
      const c = counts.get(v)!;
      return c === 1 ? v : `${v}^${c}`;
    })
    .join('*');
}

function splitMonomialKeyVars(key: string): string[] {
  if (!key) return [];
  const out: string[] = [];
  for (const part of key.split('*')) {
    const [v, expStr] = part.split('^');
    const exp = expStr ? Number(expStr) : 1;
    for (let i = 0; i < exp; i++) out.push(v);
  }
  return out;
}

export function monomialDegree(key: string): number {
  return splitMonomialKeyVars(key).length;
}

function monomialKeyLatex(key: string): string {
  if (!key) return '';
  return key
    .split('*')
    .map(part => {
      const [v, expStr] = part.split('^');
      return expStr ? `${v}^{${expStr}}` : v;
    })
    .join('');
}

export function polyConst(v: Rat): PolyForm {
  return { c0: v, terms: new Map() };
}

export function polyVar(name: string, coeff: Rat = R1): PolyForm {
  const m = new Map<string, Rat>();
  if (!rIsZero(coeff)) m.set(name, coeff);
  return { c0: R0, terms: m };
}

export function polyAdd(a: PolyForm, b: PolyForm): PolyForm {
  const m = new Map<string, Rat>(a.terms);
  for (const [k, v] of b.terms) {
    const s = rAdd(m.get(k) ?? R0, v);
    if (rIsZero(s)) m.delete(k);
    else m.set(k, s);
  }
  return { c0: rAdd(a.c0, b.c0), terms: m };
}

export function polyNeg(a: PolyForm): PolyForm {
  const m = new Map<string, Rat>();
  for (const [k, v] of a.terms) m.set(k, rNeg(v));
  return { c0: rNeg(a.c0), terms: m };
}

export function polySub(a: PolyForm, b: PolyForm): PolyForm {
  return polyAdd(a, polyNeg(b));
}

export function polyScale(a: PolyForm, k: Rat): PolyForm {
  if (rIsZero(k)) return polyConst(R0);
  const m = new Map<string, Rat>();
  for (const [key, c] of a.terms) {
    const p = rMul(c, k);
    if (!rIsZero(p)) m.set(key, p);
  }
  return { c0: rMul(a.c0, k), terms: m };
}

export function polyMul(a: PolyForm, b: PolyForm): PolyForm {
  let acc = polyScale(b, a.c0);
  for (const [k1, c1] of a.terms) {
    const v1 = splitMonomialKeyVars(k1);
    // k1 * b.c0
    if (!rIsZero(b.c0)) {
      const m0 = new Map<string, Rat>([[k1, rMul(c1, b.c0)]]);
      acc = polyAdd(acc, { c0: R0, terms: m0 });
    }
    for (const [k2, c2] of b.terms) {
      const v2 = splitMonomialKeyVars(k2);
      if (v1.length + v2.length > 3) {
        throw new Error('Grado algebrico troppo elevato all’interno di un singolo termine della proporzione.');
      }
      const combined = normalizeMonomialKey([...v1, ...v2]);
      const prod = rMul(c1, c2);
      if (!rIsZero(prod)) {
        acc = polyAdd(acc, { c0: R0, terms: new Map([[combined, prod]]) });
      }
    }
  }
  return acc;
}

export function polyLatex(p: PolyForm, varOrder?: string[]): string {
  const keys = [...p.terms.keys()].sort((a, b) => {
    const da = monomialDegree(a);
    const db = monomialDegree(b);
    if (da !== db) return db - da;
    if (varOrder) {
      const ia = varOrder.indexOf(a);
      const ib = varOrder.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
    return a.localeCompare(b);
  });

  const constantFirst =
    !rIsZero(p.c0) && p.c0.n > 0n && keys.length === 1 && p.terms.get(keys[0])!.n < 0n;

  const parts: { sign: '+' | '-'; body: string }[] = [];
  const pushConst = () => {
    if (rIsZero(p.c0)) return;
    parts.push({ sign: p.c0.n < 0n ? '-' : '+', body: rLatex(rAbs(p.c0)) });
  };
  const pushTerms = () => {
    for (const k of keys) {
      const c = p.terms.get(k)!;
      if (rIsZero(c)) continue;
      const absC = rAbs(c);
      const kLat = monomialKeyLatex(k);
      const body = rEq(absC, R1) ? kLat : `${rLatex(absC)}${kLat}`;
      parts.push({ sign: c.n < 0n ? '-' : '+', body });
    }
  };

  if (constantFirst) {
    pushConst();
    pushTerms();
  } else {
    pushTerms();
    pushConst();
  }

  if (!parts.length) return '0';
  return parts
    .map((pt, i) => (i === 0 ? (pt.sign === '-' ? `-${pt.body}` : pt.body) : `${pt.sign === '-' ? ' - ' : ' + '}${pt.body}`))
    .join('');
}

export function polyRatioTermLatex(p: PolyForm, varOrder?: string[]): string {
  const raw = polyLatex(p, varOrder);
  const count = p.terms.size + (rIsZero(p.c0) ? 0 : 1);
  if (count >= 2 || raw.startsWith('-')) return `\\left(${raw}\\right)`;
  return raw;
}

// ============================================================================
// 4. AST Fedele alla Scrittura Iniziale dell'Utente
// ============================================================================
export type TermAst =
  | {
      kind: 'num';
      val: Rat;
      displayLatex: string; // es. "0,75", "0,\\overline{3}", "6"
      needsGeneratorBox?: boolean; // true per decimali o periodici es. 0,75 -> 3/4
    }
  | { kind: 'var'; name: string }
  | { kind: 'neg'; child: TermAst }
  | { kind: 'paren'; child: TermAst }
  | { kind: 'add'; items: { sign: '+' | '-'; node: TermAst }[] }
  | { kind: 'mul'; factors: { op: '*' | '/' | ':'; node: TermAst; implicit?: boolean }[] }
  | { kind: 'pow'; base: TermAst; exp: number }
  | { kind: 'root'; index: number; arg: TermAst };

function makeRatNode(v: Rat): TermAst {
  return { kind: 'num', val: v, displayLatex: rLatex(v) };
}

function isSimpleAtomRat(node: TermAst): node is { kind: 'num'; val: Rat; displayLatex: string } {
  return node.kind === 'num' && !node.needsGeneratorBox;
}

function unwrapParen(node: TermAst): TermAst {
  let cur = node;
  while (cur.kind === 'paren') cur = cur.child;
  return cur;
}

/** Converte un nodo AST in LaTeX fedele; se `highlightTarget` coincide per riferimento con un sotto-nodo,
 * avvolge quel sotto-nodo nel token `@@RED@@` per la pillola rossa! */
export function astToLatex(node: TermAst, highlightTarget?: TermAst, isRatioSlotTop = false): string {
  if (highlightTarget && node === highlightTarget) {
    return '@@RED@@';
  }
  switch (node.kind) {
    case 'num': {
      const s = node.displayLatex;
      if (isRatioSlotTop && s.startsWith('-')) return `\\left(${s}\\right)`;
      return s;
    }
    case 'var':
      return node.name;
    case 'paren': {
      const inner = unwrapParen(node.child);
      if (inner.kind === 'num' && !inner.displayLatex.startsWith('-')) {
        return astToLatex(inner, highlightTarget, isRatioSlotTop);
      }
      if (inner.kind === 'var') {
        return astToLatex(inner, highlightTarget, isRatioSlotTop);
      }
      return `\\left(${astToLatex(node.child, highlightTarget, false)}\\right)`;
    }
    case 'neg': {
      const inner = node.child;
      if (inner.kind === 'num' && !inner.needsGeneratorBox && inner.val.n >= 0n) {
        const negS = `-${inner.displayLatex}`;
        return isRatioSlotTop ? `\\left(${negS}\\right)` : negS;
      }
      const body =
        inner.kind === 'add'
          ? `\\left(${astToLatex(inner, highlightTarget, false)}\\right)`
          : astToLatex(inner, highlightTarget, false);
      const full = `-${body}`;
      return isRatioSlotTop ? `\\left(${full}\\right)` : full;
    }
    case 'add': {
      const out = node.items
        .map((it, idx) => {
          const sub = astToLatex(it.node, highlightTarget, false);
          if (idx === 0) {
            return it.sign === '-'
              ? sub.startsWith('-')
                ? `-\\left(${sub}\\right)`
                : `-${sub}`
              : sub;
          }
          if (sub.startsWith('-') && it.node !== highlightTarget) {
            return `${it.sign === '-' ? ' - ' : ' + '}\\left(${sub}\\right)`;
          }
          return `${it.sign === '-' ? ' - ' : ' + '}${sub}`;
        })
        .join('');
      return isRatioSlotTop && node.items.length >= 2 ? `\\left(${out}\\right)` : out;
    }
    case 'mul': {
      if (node.factors.length === 1) return astToLatex(node.factors[0].node, highlightTarget, isRatioSlotTop);
      // Caso speciale frazione a 2 fattori A / B
      if (
        node.factors.length === 2 &&
        node.factors[0].op === '*' &&
        node.factors[1].op === '/' &&
        node !== highlightTarget
      ) {
        const numLat = astToLatex(unwrapParen(node.factors[0].node), highlightTarget, false);
        const denLat = astToLatex(unwrapParen(node.factors[1].node), highlightTarget, false);
        return `\\dfrac{${numLat}}{${denLat}}`;
      }
      let acc = '';
      for (let i = 0; i < node.factors.length; i++) {
        const f = node.factors[i];
        const rawSub = astToLatex(f.node, highlightTarget, false);
        const u = unwrapParen(f.node);
        const needsWrap =
          f.node !== highlightTarget &&
          (u.kind === 'add' || (rawSub.startsWith('-') && i > 0));
        const sub = needsWrap ? `\\left(${astToLatex(u, highlightTarget, false)}\\right)` : rawSub;
        if (i === 0) {
          acc = sub;
        } else if (f.op === '*') {
          const prevU = unwrapParen(node.factors[i - 1].node);
          const canJuxtapose =
            f.implicit &&
            (u.kind === 'var' || f.node.kind === 'paren') &&
            prevU.kind === 'num' &&
            f.node !== highlightTarget &&
            node.factors[i - 1].node !== highlightTarget;
          acc += canJuxtapose ? sub : ` \\cdot ${sub}`;
        } else if (f.op === ':') {
          acc += ` : ${sub}`;
        } else {
          acc += ` / ${sub}`;
        }
      }
      return acc;
    }
    case 'pow': {
      const u = unwrapParen(node.base);
      const baseLat = astToLatex(u, highlightTarget, false);
      const wrap =
        node.base !== highlightTarget &&
        (u.kind === 'add' || u.kind === 'mul' || u.kind === 'neg' || (u.kind === 'num' && (u.val.d > 1n || u.val.n < 0n)));
      return wrap ? `\\left(${baseLat}\\right)^{${node.exp}}` : `${baseLat}^{${node.exp}}`;
    }
    case 'root': {
      const argLat = astToLatex(unwrapParen(node.arg), highlightTarget, false);
      return node.index === 2 ? `\\sqrt{${argLat}}` : `\\sqrt[${node.index}]{${argLat}}`;
    }
  }
}

// ============================================================================
// 5. Parser fedele da stringa a TermAst
// ============================================================================
function preprocessRawForAst(raw: string): string {
  let s = normalizeKeyboardNotation(raw);
  s = s
    .replace(/[−–—]/g, '-')
    .replace(/⁄/g, '/')
    .replace(/[·⋅×]/g, '*')
    .replace(/÷/g, ':')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\s+/g, '');

  const supDigits: Record<string, string> = {
    '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3',
    '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '⁷' === '⁷' ? '7' : '7', '⁸': '8', '⁹': '9',
  };
  s = s.replace(/(⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)√/g, (_m, idx: string) => {
    const n = [...idx].map(c => supDigits[c] ?? '').join('');
    return `root${n}`;
  });
  s = s.replace(/∛/g, 'root3').replace(/∜/g, 'root4').replace(/√/g, 'sqrt');
  s = s.replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => {
    const exp = [...m].map(c => supDigits[c] ?? '').join('');
    return `^(${exp})`;
  });
  return s;
}

export function parseTermAst(rawInput: string): TermAst {
  const src = preprocessRawForAst(rawInput);
  if (!src) throw new Error('Uno dei termini della proporzione è vuoto.');
  let pos = 0;
  const peek = () => src[pos] ?? '';

  function parseAdd(): TermAst {
    const items: { sign: '+' | '-'; node: TermAst }[] = [];
    let firstSign: '+' | '-' = '+';
    if (peek() === '+' || peek() === '-') {
      firstSign = src[pos++] as '+' | '-';
    }
    const firstNode = parseMul();
    if (firstSign === '-' && firstNode.kind === 'num' && !firstNode.needsGeneratorBox) {
      items.push({
        sign: '+',
        node: { kind: 'num', val: rNeg(firstNode.val), displayLatex: rLatex(rNeg(firstNode.val)) },
      });
    } else {
      items.push({ sign: firstSign, node: firstNode });
    }

    while (pos < src.length && (peek() === '+' || peek() === '-')) {
      const sign = src[pos++] as '+' | '-';
      const right = parseMul();
      items.push({ sign, node: right });
    }
    if (items.length === 1 && items[0].sign === '+') return items[0].node;
    if (items.length === 1 && items[0].sign === '-') return { kind: 'neg', child: items[0].node };
    return { kind: 'add', items };
  }

  function startsImplicitFactor(): boolean {
    const c = peek();
    if (!c) return false;
    return c === '(' || /[a-zA-Z]/.test(c);
  }

  function parseMul(): TermAst {
    const factors: { op: '*' | '/' | ':'; node: TermAst; implicit?: boolean }[] = [
      { op: '*', node: parseUnary() },
    ];
    while (pos < src.length) {
      const c = peek();
      if (c === '*' || c === '/' || c === ':') {
        pos++;
        factors.push({ op: c, node: parseUnary() });
      } else if (startsImplicitFactor()) {
        factors.push({ op: '*', node: parseUnary(), implicit: true });
      } else {
        break;
      }
    }
    if (factors.length === 1) return factors[0].node;
    // Se è una frazione semplice già ridotta tra due interi (es. 3/4), trasformiamola direttamente in nodo 'num'
    // mentre se è riducibile (es. 6/8 o 4/2) lasciamo il nodo 'mul' così la riduzione in forma normale crea un box!
    if (
      factors.length === 2 &&
      factors[1].op === '/' &&
      isSimpleAtomRat(factors[0].node) &&
      isSimpleAtomRat(factors[1].node) &&
      factors[0].node.val.d === 1n &&
      factors[1].node.val.d === 1n &&
      factors[1].node.val.n > 1n &&
      bigGcd(factors[0].node.val.n, factors[1].node.val.n) === 1n
    ) {
      const fracVal = rat(factors[0].node.val.n, factors[1].node.val.n);
      return { kind: 'num', val: fracVal, displayLatex: rLatex(fracVal) };
    }
    return { kind: 'mul', factors };
  }

  function parseUnary(): TermAst {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      const child = parseUnary();
      if (child.kind === 'num' && !child.needsGeneratorBox) {
        return { kind: 'num', val: rNeg(child.val), displayLatex: rLatex(rNeg(child.val)) };
      }
      return { kind: 'neg', child };
    }
    return parsePow();
  }

  function parsePow(): TermAst {
    let base = parseAtom();
    while (peek() === '^') {
      pos++;
      const expAst = parseUnary();
      const expPoly = evaluateAstExact(expAst);
      if (expPoly.terms.size > 0 || expPoly.c0.d !== 1n) {
        throw new Error('Sono supportati esponenti interi nei termini della proporzione.');
      }
      const expNum = Number(expPoly.c0.n);
      if (!Number.isInteger(expNum) || Math.abs(expNum) > 30) {
        throw new Error('Esponente fuori intervallo.');
      }
      base = { kind: 'pow', base, exp: expNum };
    }
    return base;
  }

  function parseAtom(): TermAst {
    const c = peek();
    // Controllo numero periodico es. 0,(3) o 1,2(5)
    const periodicMatch = /^(\d+[,.]\d*\(\d+\))/.exec(src.slice(pos));
    if (periodicMatch) {
      const rawPer = periodicMatch[1];
      pos += rawPer.length;
      const fracExpr = periodicToFractionNotation(rawPer.replace('.', ','));
      const fracAst = parseTermAst(fracExpr);
      const fracPoly = evaluateAstExact(fracAst);
      return {
        kind: 'num',
        val: fracPoly.c0,
        displayLatex: equationToLatex(rawPer.replace('.', ',')),
        needsGeneratorBox: true,
      };
    }

    if (c === '(') {
      pos++;
      const inner = parseAdd();
      if (peek() !== ')') throw new Error('Controlla che tutte le parentesi siano chiuse correttamente.');
      pos++;
      return { kind: 'paren', child: inner };
    }

    if (/\d/.test(c)) {
      let intStr = '';
      while (pos < src.length && /\d/.test(src[pos])) intStr += src[pos++];
      if (src[pos] === ',' || src[pos] === '.') {
        pos++;
        let decStr = '';
        while (pos < src.length && /\d/.test(src[pos])) decStr += src[pos++];
        if (!decStr) throw new Error('Numero decimale incompleto.');
        const scale = 10n ** BigInt(decStr.length);
        const v = rat(BigInt(intStr + decStr), scale);
        return {
          kind: 'num',
          val: v,
          displayLatex: `${intStr},${decStr}`,
          needsGeneratorBox: true,
        };
      }
      const v = rat(BigInt(intStr), 1n);
      return { kind: 'num', val: v, displayLatex: intStr };
    }

    if (/[a-zA-Z]/.test(c)) {
      const rest = src.slice(pos);
      const rootMatch = /^(?:sqrt|root(-?\d+))/i.exec(rest);
      if (rootMatch) {
        const idx = rootMatch[1] ? Number(rootMatch[1]) : 2;
        pos += rootMatch[0].length;
        const arg = parseAtom();
        if (idx < 0) {
          return {
            kind: 'pow',
            base: { kind: 'root', index: Math.abs(idx), arg },
            exp: -1,
          };
        }
        return { kind: 'root', index: idx, arg };
      }
      const varName = src[pos++].toLowerCase();
      return { kind: 'var', name: varName };
    }

    throw new Error(`Simbolo non riconosciuto nel termine: «${c}».`);
  }

  const ast = parseAdd();
  if (pos < src.length) {
    throw new Error(`Controlla la scrittura vicino a «${src.slice(pos, pos + 8)}».`);
  }
  return ast;
}

/** Valuta esattamente un TermAst senza emettere box (usato per validazione strutturale e C.E.). */
export function evaluateAstExact(node: TermAst): PolyForm {
  switch (node.kind) {
    case 'num':
      return polyConst(node.val);
    case 'var':
      return polyVar(node.name);
    case 'paren':
      return evaluateAstExact(node.child);
    case 'neg':
      return polyNeg(evaluateAstExact(node.child));
    case 'add': {
      let acc = polyConst(R0);
      for (const it of node.items) {
        const p = evaluateAstExact(it.node);
        acc = it.sign === '+' ? polyAdd(acc, p) : polySub(acc, p);
      }
      return acc;
    }
    case 'mul': {
      let acc = evaluateAstExact(node.factors[0].node);
      for (let i = 1; i < node.factors.length; i++) {
        const f = node.factors[i];
        const rhs = evaluateAstExact(f.node);
        if (f.op === '*') {
          acc = polyMul(acc, rhs);
        } else {
          if (rhs.terms.size > 0) {
            throw new Error(
              'Un singolo termine della proporzione contiene l’incognita in un divisore interno: usa «:» per separare i termini della proporzione (es. 3 : x = 6 : 8).',
            );
          }
          if (rIsZero(rhs.c0)) throw new Error('Divisione per zero in un termine della proporzione.');
          acc = polyScale(acc, rDiv(R1, rhs.c0));
        }
      }
      return acc;
    }
    case 'pow': {
      const base = evaluateAstExact(node.base);
      if (base.terms.size === 0) {
        return polyConst(rPow(base.c0, node.exp));
      }
      if (node.exp < 0) {
        throw new Error('Esponente negativo su un termine contenente l’incognita non supportato.');
      }
      if (node.exp === 0) return polyConst(R1);
      let acc = polyConst(R1);
      for (let i = 0; i < node.exp; i++) acc = polyMul(acc, base);
      return acc;
    }
    case 'root': {
      const arg = evaluateAstExact(node.arg);
      if (arg.terms.size > 0) {
        throw new Error('La radice con l’incognita sotto il segno di radice non fa parte delle proporzioni supportate.');
      }
      const r = rExactRoot(arg.c0, node.index);
      if (!r) {
        throw new Error(
          'Uno dei termini contiene una radice non razionale esatta: inserisci termini razionali o radici esatte (es. √(9/16)).',
        );
      }
      return polyConst(r);
    }
  }
}

// ============================================================================
// 6. Riduzione guidata passo-passo di un TermAst in Forma Normale (PolyForm)
// ============================================================================
type SignedMonomial = {
  key: string; // "" per costante, "x", "x^2", "y", ...
  coeff: Rat;
};

function signedMonomialsLatex(list: SignedMonomial[], highlightIndices?: number[]): string {
  if (!list.length) return '0';
  if (highlightIndices && highlightIndices.length > 0) {
    // Mostriamo in evidenza @@RED@@ il gruppo che si sta sommando e lasciamo gli altri termini visibili!
    const rest = list.filter((_, idx) => !highlightIndices.includes(idx));
    if (!rest.length) return '@@RED@@';
    const restParts = rest.map((m, idx) => {
      const absC = rAbs(m.coeff);
      const kLat = monomialKeyLatex(m.key);
      const body = !m.key ? rLatex(absC) : rEq(absC, R1) ? kLat : `${rLatex(absC)}${kLat}`;
      return idx === 0
        ? m.coeff.n < 0n
          ? ` - ${body}`
          : ` + ${body}`
        : m.coeff.n < 0n
          ? ` - ${body}`
          : ` + ${body}`;
    });
    const key = list[highlightIndices[0]].key;
    const redPart = key ? `\\left(@@RED@@\\right)${monomialKeyLatex(key)}` : `\\left(@@RED@@\\right)`;
    return `${redPart}${restParts.join('')}`;
  }
  return list
    .map((m, idx) => {
      const absC = rAbs(m.coeff);
      const kLat = monomialKeyLatex(m.key);
      const body = !m.key ? rLatex(absC) : rEq(absC, R1) ? kLat : `${rLatex(absC)}${kLat}`;
      if (idx === 0) return m.coeff.n < 0n ? `-${body}` : body;
      return m.coeff.n < 0n ? ` - ${body}` : ` + ${body}`;
    })
    .join('');
}

function polyToSignedMonomials(p: PolyForm, varOrder?: string[]): SignedMonomial[] {
  const out: SignedMonomial[] = [];
  const keys = [...p.terms.keys()].sort((a, b) => {
    const da = monomialDegree(a);
    const db = monomialDegree(b);
    if (da !== db) return db - da;
    if (varOrder) {
      const ia = varOrder.indexOf(a);
      const ib = varOrder.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
    return a.localeCompare(b);
  });
  for (const k of keys) {
    const c = p.terms.get(k)!;
    if (!rIsZero(c)) out.push({ key: k, coeff: c });
  }
  if (!rIsZero(p.c0)) out.push({ key: '', coeff: p.c0 });
  return out;
}

function signedMonomialsToPoly(list: SignedMonomial[]): PolyForm {
  let acc = polyConst(R0);
  for (const m of list) {
    if (rIsZero(m.coeff)) continue;
    if (!m.key) acc = polyAdd(acc, polyConst(m.coeff));
    else acc = polyAdd(acc, { c0: R0, terms: new Map([[m.key, m.coeff]]) });
  }
  return acc;
}

export function polyIsConst(p: PolyForm): boolean {
  return p.terms.size === 0;
}

export function polyIsZero(p: PolyForm): boolean {
  return p.terms.size === 0 && rIsZero(p.c0);
}

export function polyCoeff(p: PolyForm, key: string): Rat {
  if (!key) return p.c0;
  return p.terms.get(key) ?? R0;
}

export function polyMaxDegree(p: PolyForm): number {
  let max = 0;
  for (const k of p.terms.keys()) {
    const d = monomialDegree(k);
    if (d > max) max = d;
  }
  return max;
}

export function polyVars(p: PolyForm): Set<string> {
  const s = new Set<string>();
  for (const k of p.terms.keys()) {
    for (const v of splitMonomialKeyVars(k)) s.add(v);
  }
  return s;
}

function signedMonomialsToAst(list: SignedMonomial[]): TermAst {
  if (!list.length) return makeRatNode(R0);
  if (list.length === 1) {
    const m = list[0];
    if (!m.key) return makeRatNode(m.coeff);
    const vars = splitMonomialKeyVars(m.key);
    const varFactors = vars.map(v => ({ op: '*' as const, node: { kind: 'var', name: v } as TermAst, implicit: true }));
    if (rEq(m.coeff, R1)) {
      return varFactors.length === 1 ? varFactors[0].node : { kind: 'mul', factors: varFactors };
    }
    if (rEq(m.coeff, RM1)) {
      const inner: TermAst = varFactors.length === 1 ? varFactors[0].node : { kind: 'mul', factors: varFactors };
      return { kind: 'neg', child: inner };
    }
    return {
      kind: 'mul',
      factors: [{ op: '*', node: makeRatNode(m.coeff) }, ...varFactors],
    };
  }
  return {
    kind: 'add',
    items: list.map((m, idx) => {
      if (idx === 0) {
        return { sign: '+', node: signedMonomialsToAst([m]) };
      }
      if (m.coeff.n < 0n) {
        return { sign: '-', node: signedMonomialsToAst([{ key: m.key, coeff: rAbs(m.coeff) }]) };
      }
      return { sign: '+', node: signedMonomialsToAst([m]) };
    }),
  };
}

export function polyFormToAst(p: PolyForm, varOrder?: string[]): TermAst {
  return signedMonomialsToAst(polyToSignedMonomials(p, varOrder));
}

export function cloneTermAst(node: TermAst): TermAst {
  switch (node.kind) {
    case 'num':
      return {
        kind: 'num',
        val: { n: node.val.n, d: node.val.d },
        displayLatex: node.displayLatex,
        ...(node.needsGeneratorBox ? { needsGeneratorBox: true } : {}),
      };
    case 'var':
      return { kind: 'var', name: node.name };
    case 'paren':
      return { kind: 'paren', child: cloneTermAst(node.child) };
    case 'neg':
      return { kind: 'neg', child: cloneTermAst(node.child) };
    case 'pow':
      return { kind: 'pow', base: cloneTermAst(node.base), exp: node.exp };
    case 'root':
      return { kind: 'root', index: node.index, arg: cloneTermAst(node.arg) };
    case 'add':
      return {
        kind: 'add',
        items: node.items.map(it => ({ sign: it.sign, node: cloneTermAst(it.node) })),
      };
    case 'mul':
      return {
        kind: 'mul',
        factors: node.factors.map(f => ({
          op: f.op,
          node: cloneTermAst(f.node),
          ...(f.implicit ? { implicit: true } : {}),
        })),
      };
  }
}

/** Riduce un intero TermAst nella sua forma normale PolyForm emettendo tutti i box
 * intermedi necessari (decimali/periodici, radici, potenze, parentesi, prodotti, divisioni,
 * riduzione dei monomi simili e dei termini noti) e aggiornando lo slot nella proporzione! */
export function reduceTermAstToNormalForm(params: {
  ast: TermAst;
  termLabel: string;
  renderSlotContext: (slotLatex: string) => string;
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  varOrder?: string[];
  isRatioSlotTop?: boolean;
}): { poly: PolyForm; finalSlotLatex: string; zeroDivError?: string } {
  const { termLabel, renderSlotContext, recorder, pendingGuides, varOrder, isRatioSlotTop = true } = params;
  let rootAst: TermAst = cloneTermAst(params.ast);
  let zeroDivError: string | undefined;

  const renderCurrentRoot = (highlightTarget?: TermAst): string =>
    renderSlotContext(astToLatex(rootAst, highlightTarget, isRatioSlotTop));

  function replaceChildInRoot(target: TermAst, replacement: TermAst): void {
    if (rootAst === target) {
      rootAst = replacement;
      return;
    }
    function walk(n: TermAst): TermAst {
      if (n === target) return replacement;
      switch (n.kind) {
        case 'num':
        case 'var':
          return n;
        case 'paren':
          n.child = walk(n.child);
          return n;
        case 'neg':
          n.child = walk(n.child);
          return n;
        case 'pow':
          n.base = walk(n.base);
          return n;
        case 'root':
          n.arg = walk(n.arg);
          return n;
        case 'add':
          for (const it of n.items) it.node = walk(it.node);
          return n;
        case 'mul':
          for (const f of n.factors) f.node = walk(f.node);
          return n;
      }
    }
    rootAst = walk(rootAst);
  }

  function polyToAst(list: SignedMonomial[]): TermAst {
    if (!list.length) return makeRatNode(R0);
    if (list.length === 1) {
      const m = list[0];
      if (!m.key) return makeRatNode(m.coeff);
      const vars = splitMonomialKeyVars(m.key);
      const varFactors = vars.map(v => ({ op: '*' as const, node: { kind: 'var', name: v } as TermAst, implicit: true }));
      if (rEq(m.coeff, R1)) {
        return varFactors.length === 1 ? varFactors[0].node : { kind: 'mul', factors: varFactors };
      }
      if (rEq(m.coeff, RM1)) {
        const inner: TermAst = varFactors.length === 1 ? varFactors[0].node : { kind: 'mul', factors: varFactors };
        return { kind: 'neg', child: inner };
      }
      return {
        kind: 'mul',
        factors: [{ op: '*', node: makeRatNode(m.coeff) }, ...varFactors],
      };
    }
    return {
      kind: 'add',
      items: list.map((m, idx) => {
        if (idx === 0) {
          return { sign: '+', node: polyToAst([m]) };
        }
        if (m.coeff.n < 0n) {
          return { sign: '-', node: polyToAst([{ key: m.key, coeff: rAbs(m.coeff) }]) };
        }
        return { sign: '+', node: polyToAst([m]) };
      }),
    };
  }

  function reduceNode(node: TermAst): SignedMonomial[] {
    if (zeroDivError) return [{ key: '', coeff: R0 }];

    switch (node.kind) {
      case 'num': {
        if (node.needsGeneratorBox) {
          const opLatex = node.displayLatex;
          const ctxBefore = renderCurrentRoot(node);
          const actual = recorder.emitRatBox({
            title: `Frazione generatrice · ${termLabel}`,
            prompt: 'Trasformo il numero decimale nella frazione ridotta ai minimi termini.',
            operationLatex: opLatex,
            expectedRat: node.val,
            contextTemplateLatex: ctxBefore,
            buildBluePillLatex: r => {
              replaceChildInRoot(node, makeRatNode(r));
              return renderCurrentRoot();
            },
            guideBefore: pendingGuides.splice(0, pendingGuides.length),
            requireReduced: true,
          });
          return rIsZero(actual) ? [] : [{ key: '', coeff: actual }];
        }
        return rIsZero(node.val) ? [] : [{ key: '', coeff: node.val }];
      }

      case 'var':
        return [{ key: node.name, coeff: R1 }];

      case 'paren': {
        const innerList = reduceNode(node.child);
        const unwrapped = polyToAst(innerList);
        replaceChildInRoot(node, unwrapped);
        return innerList;
      }

      case 'neg': {
        const innerList = reduceNode(node.child);
        if (innerList.length >= 2) {
          const negated = innerList.map(m => ({ key: m.key, coeff: rNeg(m.coeff) }));
          const replacement = polyToAst(negated);
          replaceChildInRoot(node, replacement);
          pendingGuides.push({
            text: `Tolgo la parentesi preceduta dal segno meno nel ${termLabel} cambiando i segni dei termini interni:`,
            latex: renderCurrentRoot(),
          });
          return negated;
        }
        const negated = innerList.map(m => ({ key: m.key, coeff: rNeg(m.coeff) }));
        replaceChildInRoot(node, polyToAst(negated));
        return negated;
      }

      case 'root': {
        const argList = reduceNode(node.arg);
        const argPoly = signedMonomialsToPoly(argList);
        if (argPoly.terms.size > 0) {
          throw new Error('La radice con l’incognita sotto il segno di radice non è supportata.');
        }
        const exact = rExactRoot(argPoly.c0, node.index);
        if (!exact) {
          zeroDivError = `Con i valori inseriti nel ${termLabel}, il radicando (${rText(argPoly.c0)}) non ha una radice razionale esatta.`;
          return [{ key: '', coeff: R0 }];
        }
        const opLatex = node.index === 2 ? `\\sqrt{${rLatex(argPoly.c0)}}` : `\\sqrt[${node.index}]{${rLatex(argPoly.c0)}}`;
        const ctxBefore = renderCurrentRoot(node);
        const actual = recorder.emitRatBox({
          title: `Calcolo della radice · ${termLabel}`,
          prompt: `Estraggo la radice nel ${termLabel}.`,
          operationLatex: opLatex,
          expectedRat: exact,
          contextTemplateLatex: ctxBefore,
          buildBluePillLatex: r => {
            replaceChildInRoot(node, makeRatNode(r));
            return renderCurrentRoot();
          },
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
        });
        return rIsZero(actual) ? [] : [{ key: '', coeff: actual }];
      }

      case 'pow': {
        const baseList = reduceNode(node.base);
        const basePoly = signedMonomialsToPoly(baseList);
        if (basePoly.terms.size === 0) {
          if (node.exp === 1) {
            replaceChildInRoot(node, makeRatNode(basePoly.c0));
            return rIsZero(basePoly.c0) ? [] : [{ key: '', coeff: basePoly.c0 }];
          }
          if (node.exp <= 0 && rIsZero(basePoly.c0)) {
            zeroDivError = `Con il valore 0 ottenuto nel ${termLabel}, la potenza con esponente ${node.exp} non è definita.`;
            return [];
          }
          const expected = rPow(basePoly.c0, node.exp);
          const opLatex = `${rFactorLatex(basePoly.c0)}^{${node.exp}}`;
          const ctxBefore = renderCurrentRoot(node);
          const actual = recorder.emitRatBox({
            title: `Calcolo della potenza · ${termLabel}`,
            prompt: `Calcolo la potenza nel ${termLabel}.`,
            operationLatex: opLatex,
            expectedRat: expected,
            contextTemplateLatex: ctxBefore,
            buildBluePillLatex: r => {
              replaceChildInRoot(node, makeRatNode(r));
              return renderCurrentRoot();
            },
            guideBefore: pendingGuides.splice(0, pendingGuides.length),
          });
          return rIsZero(actual) ? [] : [{ key: '', coeff: actual }];
        }
        // Potenza intera positiva di un polinomio (es. (x + 2)^2)
        if (node.exp === 0) {
          replaceChildInRoot(node, makeRatNode(R1));
          return [{ key: '', coeff: R1 }];
        }
        if (node.exp === 1) {
          replaceChildInRoot(node, polyToAst(baseList));
          return baseList;
        }
        const factors = Array.from({ length: node.exp }, () => ({
          op: '*' as const,
          node: { kind: 'paren', child: polyToAst(baseList) } as TermAst,
        }));
        const expandedMul: TermAst = { kind: 'mul', factors };
        replaceChildInRoot(node, expandedMul);
        pendingGuides.push({
          text: `Riscrivo la potenza nel ${termLabel} come prodotto di fattori uguali:`,
          latex: renderCurrentRoot(),
        });
        return reduceNode(expandedMul);
      }

      case 'mul': {
        let mulNode: Extract<TermAst, { kind: 'mul' }> = node;
        // Riduciamo prima ciascun fattore internamente
        const reducedFactors: SignedMonomial[][] = [];
        for (const f of mulNode.factors) {
          const fl = reduceNode(f.node);
          if (zeroDivError) return [];
          reducedFactors.push(fl);
        }

        // Moltiplichiamo / dividiamo da sinistra a destra!
        let curList = reducedFactors[0];
        for (let i = 1; i < mulNode.factors.length; i++) {
          const op: '*' | '/' | ':' = mulNode.factors[i].op;
          const rhsList = reducedFactors[i];
          const curPoly = signedMonomialsToPoly(curList);
          const rhsPoly = signedMonomialsToPoly(rhsList);

          // Caso 1: Entrambi i fattori sono costanti numeriche!
          if (curPoly.terms.size === 0 && rhsPoly.terms.size === 0) {
            if (op !== '*' && rIsZero(rhsPoly.c0)) {
              zeroDivError = `Con il valore 0 ottenuto nel ${termLabel}, non è possibile eseguire la divisione per zero.`;
              return [];
            }
            const expected = op === '*' ? rMul(curPoly.c0, rhsPoly.c0) : rDiv(curPoly.c0, rhsPoly.c0);
            // Costruiamo il sotto-nodo per i primi i+1 fattori se ce ne sono altri dopo
            const isWholeMul = i === mulNode.factors.length - 1;
            const opInfo =
              op === '*'
                ? { opLatex: mulOperationLatex(curPoly.c0, rhsPoly.c0), requireReduced: false }
                : divOperationLatex(curPoly.c0, rhsPoly.c0);

            // Se è una frazione irriducibile già scritta n/d (es. 3/4), non serve box!
            const alreadyReducedFraction =
              op === '/' &&
              curPoly.c0.d === 1n &&
              rhsPoly.c0.d === 1n &&
              rhsPoly.c0.n > 1n &&
              bigGcd(curPoly.c0.n, rhsPoly.c0.n) === 1n &&
              mulNode.factors.length === 2;

            if (alreadyReducedFraction) {
              curList = rIsZero(expected) ? [] : [{ key: '', coeff: expected }];
              replaceChildInRoot(mulNode, makeRatNode(expected));
              continue;
            }

            if (isWholeMul) {
              const ctxBefore = renderCurrentRoot(mulNode);
              const actual = recorder.emitRatBox({
                title:
                  op === '*'
                    ? `Moltiplicazione · ${termLabel}`
                    : opInfo.requireReduced
                      ? `Semplificazione / divisione · ${termLabel}`
                      : `Divisione · ${termLabel}`,
                prompt:
                  op === '*'
                    ? `Eseguo la moltiplicazione nel ${termLabel}.`
                    : `Eseguo la divisione e riduco ai minimi termini nel ${termLabel}.`,
                operationLatex: opInfo.opLatex,
                expectedRat: expected,
                contextTemplateLatex: ctxBefore,
                buildBluePillLatex: r => {
                  replaceChildInRoot(mulNode, makeRatNode(r));
                  return renderCurrentRoot();
                },
                guideBefore: pendingGuides.splice(0, pendingGuides.length),
                requireReduced: opInfo.requireReduced,
              });
              curList = rIsZero(actual) ? [] : [{ key: '', coeff: actual }];
            } else {
              // Sostituiamo i primi due fattori nel mul corrente e continuiamo
              const subTarget: TermAst = {
                kind: 'mul',
                factors: [{ op: '*', node: makeRatNode(curPoly.c0) }, { op, node: makeRatNode(rhsPoly.c0) }],
              };
              const restFactors = mulNode.factors.slice(i + 1);
              const wrapperMul: Extract<TermAst, { kind: 'mul' }> = {
                kind: 'mul',
                factors: [{ op: '*', node: subTarget }, ...restFactors],
              };
              replaceChildInRoot(mulNode, wrapperMul);
              mulNode = wrapperMul;
              const ctxBefore = renderCurrentRoot(subTarget);
              const actual = recorder.emitRatBox({
                title: op === '*' ? `Moltiplicazione · ${termLabel}` : `Divisione · ${termLabel}`,
                prompt: op === '*' ? `Eseguo la moltiplicazione nel ${termLabel}.` : `Eseguo la divisione nel ${termLabel}.`,
                operationLatex: opInfo.opLatex,
                expectedRat: expected,
                contextTemplateLatex: ctxBefore,
                buildBluePillLatex: r => {
                  const nextMul: Extract<TermAst, { kind: 'mul' }> = {
                    kind: 'mul',
                    factors: [{ op: '*', node: makeRatNode(r) }, ...restFactors],
                  };
                  replaceChildInRoot(wrapperMul, nextMul);
                  mulNode = nextMul;
                  return renderCurrentRoot();
                },
                guideBefore: pendingGuides.splice(0, pendingGuides.length),
                requireReduced: opInfo.requireReduced,
              });
              // Riallineiamo i fattori rimanenti!
              const remainingReduced = reducedFactors.slice(i + 1);
              reducedFactors.splice(0, reducedFactors.length, rIsZero(actual) ? [] : [{ key: '', coeff: actual }], ...remainingReduced);
              i = 0;
              curList = reducedFactors[0];
            }
            continue;
          }

          // Caso 2: Divisione di un polinomio per una costante (es. (4x + 6) / 2)
          if (op !== '*') {
            if (rhsPoly.terms.size > 0) {
              throw new Error('Un singolo termine contiene l’incognita al denominatore di una divisione interna.');
            }
            if (rIsZero(rhsPoly.c0)) {
              zeroDivError = `Con il valore 0 ottenuto nel ${termLabel}, non è possibile dividere per zero.`;
              return [];
            }
            const d = rhsPoly.c0;
            if (rEq(d, R1)) {
              continue;
            }
            if (rEq(d, RM1)) {
              curList = curList.map(m => ({ key: m.key, coeff: rNeg(m.coeff) }));
              continue;
            }
            const outTerms: SignedMonomial[] = [...curList];
            for (let tIdx = 0; tIdx < outTerms.length; tIdx++) {
              const item = outTerms[tIdx];
              const expected = rDiv(item.coeff, d);
              // Se è es. 1 / 2 già irriducibile (es. x/2), non serve un box!
              const trivialHalf =
                item.coeff.d === 1n &&
                d.d === 1n &&
                d.n > 1n &&
                bigGcd(item.coeff.n, d.n) === 1n &&
                curList.length === 1;
              if (trivialHalf) {
                outTerms[tIdx] = { key: item.key, coeff: expected };
                continue;
              }
              const { opLatex, requireReduced } = divOperationLatex(item.coeff, d);
              // Mostriamo il contesto con @@RED@@ sul coefficiente in calcolo
              const buildPartialLatex = (redAt: number, vals: SignedMonomial[]): string => {
                return vals
                  .map((m, idx) => {
                    const kLat = monomialKeyLatex(m.key);
                    if (idx === redAt) {
                      const part = m.key ? `\\left(@@RED@@\\right)${kLat}` : `@@RED@@`;
                      return idx === 0 ? part : ` + ${part}`;
                    }
                    const absC = rAbs(m.coeff);
                    const body = !m.key ? rLatex(absC) : rEq(absC, R1) ? kLat : `${rLatex(absC)}${kLat}`;
                    if (idx === 0) return m.coeff.n < 0n ? `-${body}` : body;
                    return m.coeff.n < 0n ? ` - ${body}` : ` + ${body}`;
                  })
                  .join('');
              };
              const tempBefore = [...outTerms];
              // Per i termini non ancora divisi (idx > tIdx), mostriamo ancora / d
              const suffixUnprocessed = outTerms
                .slice(tIdx + 1)
                .map(m => {
                  const sign = m.coeff.n < 0n ? ' - ' : ' + ';
                  const absC = rAbs(m.coeff);
                  const kLat = monomialKeyLatex(m.key);
                  return `${sign}\\dfrac{${rLatex(absC)}${kLat}}{${rLatex(d)}}`;
                })
                .join('');
              const prefixProcessed = buildPartialLatex(tIdx, tempBefore.slice(0, tIdx + 1));
              const fullSlotTemplate = `\\left(${prefixProcessed}${suffixUnprocessed}\\right)`;

              const actual = recorder.emitRatBox({
                title: item.key ? `Divisione del coefficiente di ${monomialKeyLatex(item.key)}` : `Divisione del termine noto`,
                prompt: `Divido per ${rText(d)} nel ${termLabel} e riduco ai minimi termini.`,
                operationLatex: opLatex,
                expectedRat: expected,
                contextTemplateLatex: renderSlotContext(fullSlotTemplate),
                buildBluePillLatex: r => {
                  outTerms[tIdx] = { key: item.key, coeff: r };
                  const afterPrefix = signedMonomialsLatex(outTerms.slice(0, tIdx + 1));
                  const afterSlot = suffixUnprocessed ? `\\left(${afterPrefix}${suffixUnprocessed}\\right)` : polyRatioTermLatex(signedMonomialsToPoly(outTerms), varOrder);
                  if (!suffixUnprocessed && i === mulNode.factors.length - 1) {
                    replaceChildInRoot(mulNode, polyToAst(outTerms.filter(x => !rIsZero(x.coeff))));
                    return renderCurrentRoot();
                  }
                  return renderSlotContext(afterSlot);
                },
                guideBefore: pendingGuides.splice(0, pendingGuides.length),
                requireReduced,
              });
              outTerms[tIdx] = { key: item.key, coeff: actual };
            }
            curList = outTerms.filter(m => !rIsZero(m.coeff));
            if (i === mulNode.factors.length - 1) {
              replaceChildInRoot(mulNode, polyToAst(curList));
            }
            continue;
          }

          // Caso 3: Prodotto in cui almeno un fattore contiene l'incognita!
          // Es. 2 * x (nessun box: è già il monomio 2x!), 2 * (3x - 4) (box per 2*3 e 2*(-4)),
          // 3 * (x + 5) (3*x immediato, box per 3*5 = 15!), (x + 2)*(x - 1) (prodotti parziali!).
          const simpleScalarTimesSingleVar =
            curList.length === 1 &&
            !curList[0].key &&
            rhsList.length === 1 &&
            rhsList[0].key &&
            rEq(rhsList[0].coeff, R1);

          if (simpleScalarTimesSingleVar) {
            curList = [{ key: rhsList[0].key, coeff: curList[0].coeff }];
            if (i === mulNode.factors.length - 1) replaceChildInRoot(mulNode, polyToAst(curList));
            continue;
          }

          const isOuterMultiplyByOne =
            (curList.length === 1 && !curList[0].key && rEq(curList[0].coeff, R1)) ||
            (rhsList.length === 1 && !rhsList[0].key && rEq(rhsList[0].coeff, R1));

          // Espandiamo tutti i prodotti parziali curList × rhsList!
          const productPairs: { key: string; c1: Rat; c2: Rat; expected: Rat; needsBox: boolean }[] = [];
          for (const a of curList) {
            for (const b of rhsList) {
              const vA = splitMonomialKeyVars(a.key);
              const vB = splitMonomialKeyVars(b.key);
              if (vA.length + vB.length > 3) {
                throw new Error('Grado algebrico superiore al limite supportato in un singolo termine.');
              }
              const key = normalizeMonomialKey([...vA, ...vB]);
              const expected = rMul(a.coeff, b.coeff);
              const bothConst = !a.key && !b.key;
              const needsBox = isOuterMultiplyByOne
                ? false
                : bothConst
                  ? !(rEq(a.coeff, R1) && rEq(b.coeff, R1))
                  : !rEq(a.coeff, R1) && !rEq(b.coeff, R1);
              productPairs.push({ key, c1: a.coeff, c2: b.coeff, expected, needsBox });
            }
          }

          if (!isOuterMultiplyByOne && (curList.length > 1 || rhsList.length > 1)) {
            pendingGuides.push({
              text: `Applico la proprietà distributiva della moltiplicazione nel ${termLabel}:`,
              latex: renderCurrentRoot(),
            });
          }

          const resolvedTerms: SignedMonomial[] = [];
          for (let pIdx = 0; pIdx < productPairs.length; pIdx++) {
            const pair = productPairs[pIdx];
            if (!pair.needsBox) {
              if (!rIsZero(pair.expected)) {
                resolvedTerms.push({ key: pair.key, coeff: pair.expected });
              }
              continue;
            }
            const opLatex = mulOperationLatex(pair.c1, pair.c2);
            const kLat = monomialKeyLatex(pair.key);
            const donePrefix = resolvedTerms.length ? signedMonomialsLatex(resolvedTerms) + ' + ' : '';
            const currRed = pair.key ? `\\left(@@RED@@\\right)${kLat}` : `\\left(@@RED@@\\right)`;
            const futureSuffix = productPairs
              .slice(pIdx + 1)
              .map(fp => {
                const fk = monomialKeyLatex(fp.key);
                return ` + ${rFactorLatex(fp.c1)} \\cdot ${rFactorLatex(fp.c2)}${fk}`;
              })
              .join('');
            const slotTemplate = `\\left(${donePrefix}${currRed}${futureSuffix}\\right)`;

            const actual = recorder.emitRatBox({
              title: pair.key
                ? `Prodotto per il termine in ${kLat} · ${termLabel}`
                : `Prodotto dei termini noti · ${termLabel}`,
              prompt: `Moltiplico i coefficienti facendo attenzione ai segni (${termLabel}).`,
              operationLatex: opLatex,
              expectedRat: pair.expected,
              contextTemplateLatex: renderSlotContext(slotTemplate),
              buildBluePillLatex: r => {
                const nextList = [...resolvedTerms, ...(rIsZero(r) ? [] : [{ key: pair.key, coeff: r }])];
                if (!futureSuffix && i === mulNode.factors.length - 1) {
                  const tempAst = polyToAst(nextList);
                  replaceChildInRoot(mulNode, tempAst);
                  const out = renderCurrentRoot();
                  replaceChildInRoot(tempAst, mulNode);
                  return out;
                }
                const afterPre = signedMonomialsLatex(nextList);
                return renderSlotContext(`\\left(${afterPre}${futureSuffix}\\right)`);
              },
              guideBefore: pendingGuides.splice(0, pendingGuides.length),
            });
            if (!rIsZero(actual)) {
              resolvedTerms.push({ key: pair.key, coeff: actual });
            }
          }

          curList = resolvedTerms;
          if (i === mulNode.factors.length - 1) {
            const finalMulAst = polyToAst(curList);
            replaceChildInRoot(mulNode, finalMulAst);
            return combineLikeMonomials(curList, finalMulAst);
          }
        }

        // Se dal prodotto di due binomi sono nati termini simili (es. (x + 2)(x + 3) -> x^2 + 3x + 2x + 6), riduciamoli!
        return combineLikeMonomials(curList, mulNode);
      }

      case 'add': {
        // 1. Riduciamo prima internamente ciascun addendo
        const collected: SignedMonomial[] = [];
        let flippedParen = false;
        for (const it of node.items) {
          const sub = reduceNode(it.node);
          if (zeroDivError) return [];
          if (it.sign === '+') {
            collected.push(...sub);
          } else {
            if (sub.length >= 2) flippedParen = true;
            collected.push(...sub.map(m => ({ key: m.key, coeff: rNeg(m.coeff) })));
          }
        }
        const collectedAst = polyToAst(collected);
        replaceChildInRoot(node, collectedAst);
        if (flippedParen) {
          pendingGuides.push({
            text: `Tolgo le parentesi precedute dal segno meno nel ${termLabel} cambiando i segni dei termini interni:`,
            latex: renderCurrentRoot(),
          });
        }
        return combineLikeMonomials(collected, collectedAst);
      }
    }
  }

  /** Restituisce l'eventuale nodo `paren` che avvolge direttamente `target` dentro `rootAst`. */
  function findDirectParenWrapper(target: TermAst): Extract<TermAst, { kind: 'paren' }> | null {
    let found: Extract<TermAst, { kind: 'paren' }> | null = null;
    const visit = (n: TermAst) => {
      if (found) return;
      switch (n.kind) {
        case 'paren':
          if (n.child === target) {
            found = n;
            return;
          }
          visit(n.child);
          return;
        case 'neg':
          visit(n.child);
          return;
        case 'pow':
          visit(n.base);
          return;
        case 'root':
          visit(n.arg);
          return;
        case 'add':
          for (const it of n.items) visit(it.node);
          return;
        case 'mul':
          for (const f of n.factors) visit(f.node);
          return;
      }
    };
    visit(rootAst);
    return found;
  }

  /** Riduce i monomi simili (stessa parte letterale `key`) due a due da sinistra a destra,
   * aprendo un box numerico per ciascuna somma/differenza! */
  function combineLikeMonomials(list: SignedMonomial[], ownerNode: TermAst): SignedMonomial[] {
    let working = [...list];
    // Ordine canonico dei gradi da ridurre: grado decrescente, poi termini noti ('')
    const distinctKeys = [...new Set(working.map(m => m.key))].sort((a, b) => {
      if (!a && b) return 1;
      if (a && !b) return -1;
      const da = monomialDegree(a);
      const db = monomialDegree(b);
      if (da !== db) return db - da;
      return a.localeCompare(b);
    });

    for (const targetKey of distinctKeys) {
      while (true) {
        const matchingIndices = working
          .map((m, idx) => (m.key === targetKey ? idx : -1))
          .filter(idx => idx >= 0);
        if (matchingIndices.length < 2) break;

        const i1 = matchingIndices[0];
        const i2 = matchingIndices[1];
        const c1 = working[i1].coeff;
        const c2 = working[i2].coeff;
        const expected = rAdd(c1, c2);
        const { opLatex, isFracSum } = sumOperationLatex(c1, c2, false);

        const kLat = monomialKeyLatex(targetKey);
        const highlightedExpr = signedMonomialsLatex(working, [i1, i2]);
        const slotWithRed =
          working.length > 2 ? `\\left(${highlightedExpr}\\right)` : highlightedExpr;

        const buildContextWithSlot = (innerSlot: string): string => {
          if (rootAst === ownerNode) {
            return renderSlotContext(innerSlot);
          }
          const marker: TermAst = { kind: 'var', name: '@@SLOT@@' };
          replaceChildInRoot(ownerNode, marker);
          const rendered = renderCurrentRoot().replace('@@SLOT@@', innerSlot);
          replaceChildInRoot(marker, ownerNode);
          return rendered;
        };

        const actual = recorder.emitRatBox({
          title: targetKey
            ? `Somma dei termini simili in ${kLat} · ${termLabel}`
            : `Calcolo numerico · ${termLabel}`,
          prompt: isFracSum
            ? `${FRACTION_PROMPT} (${termLabel}).`
            : targetKey
              ? `Sommo i coefficienti dei termini simili in ${kLat} nel ${termLabel}.`
              : `Eseguo la somma algebrica nel ${termLabel}.`,
          operationLatex: opLatex,
          expectedRat: expected,
          contextTemplateLatex: buildContextWithSlot(slotWithRed),
          buildBluePillLatex: r => {
            const updated: SignedMonomial[] = [];
            for (let k = 0; k < working.length; k++) {
              if (k === i1) {
                if (!rIsZero(r)) updated.push({ key: targetKey, coeff: r });
              } else if (k === i2) {
                continue;
              } else {
                updated.push(working[k]);
              }
            }
            const tempAst = polyToAst(updated);
            const parenWrap =
              updated.length <= 1 && (!updated.length || updated[0].coeff.n >= 0n)
                ? findDirectParenWrapper(ownerNode)
                : null;
            if (parenWrap && rootAst === parenWrap) {
              replaceChildInRoot(parenWrap, tempAst);
              const out = renderCurrentRoot();
              replaceChildInRoot(tempAst, parenWrap);
              return out;
            }
            replaceChildInRoot(ownerNode, tempAst);
            const out = renderCurrentRoot();
            replaceChildInRoot(tempAst, ownerNode);
            return out;
          },
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
          fractionSum: isFracSum,
        });

        const nextWorking: SignedMonomial[] = [];
        for (let k = 0; k < working.length; k++) {
          if (k === i1) {
            if (!rIsZero(actual)) nextWorking.push({ key: targetKey, coeff: actual });
          } else if (k === i2) {
            continue;
          } else {
            nextWorking.push(working[k]);
          }
        }
        working = nextWorking;
        const nextAst = polyToAst(working);
        replaceChildInRoot(ownerNode, nextAst);
        ownerNode = nextAst;
      }
    }

    return working;
  }

  const finalMonomials = reduceNode(rootAst);
  const poly = signedMonomialsToPoly(finalMonomials);
  const finalSlotLatex = isRatioSlotTop ? polyRatioTermLatex(poly, varOrder) : polyLatex(poly, varOrder);
  return { poly, finalSlotLatex, ...(zeroDivError ? { zeroDivError } : {}) };
}
