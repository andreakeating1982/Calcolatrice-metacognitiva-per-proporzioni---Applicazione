/** Equazioni irrazionali e irrazionali fratte (anche con esponenti negativi o
 * frazionari) risolte con aritmetica esatta Q / Q(√r), senza approssimazioni.
 * Copre:
 * 1. Sostituzione t = ᵏ√(A(x)) per espressioni razionali in x e radicali dello
 *    stesso radicando (es. (√x + 2)/(x⁻¹ + 1) = √x, (√x + 1)/(√x − 1) = 3,
 *    x^(1/3) + x^(−1/3) = 5/2, √x + ⁴√x = 6).
 * 2. Isolamento di un singolo radicale in equazioni fratte con denominatori
 *    polinomiali in x (es. (√(x² + 3) − 1)/x = 1).
 * 3. Somma o differenza lineare di due radici quadrate uguale a una costante
 *    razionale (es. √(x + 1) + √(x − 2) = 3). */
import { equationToLatex } from './equationNotationLatex';
import type { Exercise, Field, Q, SolutionDomain, Step } from './equazioni';

type Poly = Q[];
type RationalExpression = { num: Poly; den: Poly; restrictions: Poly[] };
interface Ring<T> {
  num(q: Q): T; variable(): T; special?(): T; symbol?(name: string): T;
  add(a: T, b: T): T; neg(a: T): T; mul(a: T, b: T): T; div(a: T, b: T): T;
  pow(a: T, n: number): T; sqrt?(a: T): T; root?(a: T, n: number): T;
}

export interface RadicalTools {
  q(n: bigint | number, d?: bigint | number): Q;
  add(a: Q, b: Q): Q; sub(a: Q, b: Q): Q; neg(a: Q): Q; mul(a: Q, b: Q): Q; div(a: Q, b: Q): Q;
  eq(a: Q, b: Q): boolean; zero(a: Q): boolean;
  qText(a: Q): string; qLatex(a: Q): string;
  f(v: Q): Field; fAdd(a: Field, b: Field): Field; fNeg(a: Field): Field;
  fMul(a: Field, b: Field): Field; fDiv(a: Field, b: Field): Field;
  fPow(a: Field, n: number): Field; fRoot(a: Field, n: number): Field; fSqrt(a: Field): Field;
  fEq(a: Field, b: Field): boolean; signField(a: Field): number;
  fText(a: Field): string; fLatex(a: Field): string;
  perfectRoot(v: Q, k: number): Q | null;
  normalise(s: string): string;
  eqParts(s: string): [string, string];
  parse<T>(input: string, ring: Ring<T>): T;
  fieldRing: Ring<Field>;
  rationalRing: Ring<RationalExpression>;
  trim(a: Poly): Poly; pAdd(a: Poly, b: Poly): Poly; pNeg(a: Poly): Poly; pMul(a: Poly, b: Poly): Poly;
  samePolynomial(a: Poly, b: Poly): boolean; isZeroPoly(a: Poly): boolean;
  evalPoly(p: Poly, v: Field): Field;
  polyLatex(p: Poly): string; polyString(p: Poly): string;
  realRoots(p: Poly): Field[]; solvedPoly(p: Poly): Exercise;
  exclusionLatex(values: Field[]): string;
  finiteResult(original: string, family: string, steps: Step[], roots: Field[], empty?: string): Exercise;
  realSet(condition: string): string;
  work(step: Step, op: string, left?: string, progress?: string): Step;
  nstep(title: string, prompt: string, expected: Q | Field, formula?: string): Step;
  choice(title: string, prompt: string, expected: string, options: string[]): Step;
  branchSteps(ex: Exercise, prefix: string, workingEquation?: string): Step[];
  shiftXRootIndex(step: Step, offset: number): Step;
  rewriteVariableToT(step: Step, prefix: string): Step;
  formulaWithResultLatex(lhs: string, formulaLatex: string, resultLatex: string): string;
  buildEquation(original: string, domain?: SolutionDomain): Exercise;
  buildEquationRaw(original: string, domain?: SolutionDomain): Exercise;
}

/** Racchiude tra parentesi l'argomento atomico di √x, ∛x, ∜x, √2 o √∛x
 * quando scritto senza parentesi (p.es. da LaTeX \sqrt{x} → √x), mantenendo
 * identica la precedenza del parser e di KaTeX. */
export function wrapBareRadicals(input: string): string {
  const tokens = input.match(/sqrt|root-?\d+|(?:abs|sin|sen|cos|tan|tg|log\d*|ln)(?=\()|[a-zA-Z]|\d+(?:[.,]\d+)?|[()+\-*/^=|;,?]/gi);
  if (!tokens || tokens.join('') !== input) return input;
  const isRad = (t: string) => /^sqrt$|^root-?\d+$/i.test(t);
  const isCall = (t: string) => /^(?:abs|sin|sen|cos|tan|tg|log\d*|ln)$/i.test(t);
  let pos = 0;
  const readAtom = (): string => {
    const t = tokens[pos++];
    if (t === undefined) return '';
    if (t === '(') {
      let inner = '';
      while (pos < tokens.length && tokens[pos] !== ')') inner += readAtom();
      const close = tokens[pos] === ')' ? tokens[pos++] : '';
      return `(${inner}${close}`;
    }
    if (t === '|') {
      let inner = '';
      while (pos < tokens.length && tokens[pos] !== '|') inner += readAtom();
      const close = tokens[pos] === '|' ? tokens[pos++] : '';
      return `|${inner}${close}`;
    }
    if (isCall(t) && tokens[pos] === '(') return t + readAtom();
    if (isRad(t)) {
      if (tokens[pos] === '(') return t + readAtom();
      const next = tokens[pos];
      if (next !== undefined && (isRad(next) || isCall(next) || next === '|' || /^(?:[a-zA-Z]|\d)/.test(next))) {
        return `${t}(${readAtom()})`;
      }
    }
    return t;
  };
  let out = '';
  while (pos < tokens.length) out += readAtom();
  return out;
}

/** Sostituisce l'incognita x con t senza alterare comandi LaTeX (\text, \dfrac…)
 * né parole italiane, gestendo anche \\x_{1} dopo un a-capo LaTeX e ax+b. */
export function replaceXWithT(input: string): string {
  return input
    .replace(/(\\\\)|(\\[A-Za-z]+)|\bax(?=\s*[+-])/g, (m, nl, cmd) => (nl ? nl : cmd ? cmd : 'at'))
    .replace(/(\\\\)|(\\[A-Za-z]+)|(?<![A-Za-z])x(?![A-Za-z])/g, (m, nl, cmd) => (nl ? nl : cmd ? cmd : 't'));
}

function lcmInt(a: number, b: number): number {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) { const r = x % y; x = y; y = r; }
  return Math.abs(a / (x || 1) * b);
}

function tPowerPoly(power: number, t: RadicalTools): Poly {
  const Q0 = t.q(0), Q1 = t.q(1);
  return Array.from({ length: power + 1 }, (_, i) => (i === power ? Q1 : Q0));
}

function flattenGathered(latex: string): string[] {
  const trimmed = latex.trim();
  const m = /^\\begin\{gathered\}([\s\S]*)\\end\{gathered\}$/.exec(trimmed);
  if (!m) return [trimmed];
  return m[1].split('\\\\').map(s => s.trim()).filter(Boolean);
}

function appendLinesToProgress(existing: string | undefined, extraLines: string[]): string {
  const base = existing ? flattenGathered(existing) : [];
  const merged = [...base];
  for (const line of extraLines) {
    const clean = line.trim();
    if (clean && !merged.includes(clean)) merged.push(clean);
  }
  return merged.length <= 1 ? (merged[0] || '') : `\\begin{gathered}${merged.join('\\\\')}\\end{gathered}`;
}

function parenthesizeFieldForPower(val: Field, t: RadicalTools): string {
  const tex = t.fLatex(val);
  if (/^\d+$/.test(tex)) return tex;
  return `\\left(${tex}\\right)`;
}

/** Verifica esatta nell'equazione originale non sostituita per ciascuna coppia
 * (tVal, xVal) con tVal = ᵏ√(P(xVal)): nessun denominatore o base negativa può
 * annullarsi e i due membri devono coincidere esattamente in Field. */
function verifyOriginalPair(
  leftRaw: string,
  rightRaw: string,
  basePoly: Poly,
  k: number,
  tVal: Field,
  xVal: Field,
  t: RadicalTools,
): boolean {
  const Q0 = t.q(0), Q1 = t.q(1);
  const baseAtX = t.evalPoly(basePoly, xVal);
  if (!t.fEq(baseAtX, t.fPow(tVal, k))) return false;
  if (k % 2 === 0 && (t.signField(baseAtX) < 0 || t.signField(tVal) < 0)) return false;

  type ValNode = { val: Field; origPoly: Poly | null; hasRad: boolean };
  const ring: Ring<ValNode> = {
    num: v => ({ val: t.f(v), origPoly: [v], hasRad: false }),
    variable: () => ({ val: xVal, origPoly: [Q0, Q1], hasRad: false }),
    add: (a, b) => ({
      val: t.fAdd(a.val, b.val),
      origPoly: !a.hasRad && !b.hasRad && a.origPoly && b.origPoly ? t.pAdd(a.origPoly, b.origPoly) : null,
      hasRad: a.hasRad || b.hasRad,
    }),
    neg: a => ({ val: t.fNeg(a.val), origPoly: !a.hasRad && a.origPoly ? t.pNeg(a.origPoly) : null, hasRad: a.hasRad }),
    mul: (a, b) => ({
      val: t.fMul(a.val, b.val),
      origPoly: !a.hasRad && !b.hasRad && a.origPoly && b.origPoly ? t.pMul(a.origPoly, b.origPoly) : null,
      hasRad: a.hasRad || b.hasRad,
    }),
    div: (a, b) => {
      if (t.fEq(b.val, t.f(Q0))) throw Error('Denominatore nullo.');
      const constDen = !b.hasRad && b.origPoly && t.trim([...b.origPoly]).length === 1 ? b.origPoly[0] : null;
      return {
        val: t.fDiv(a.val, b.val),
        origPoly: constDen && !a.hasRad && a.origPoly ? a.origPoly.map(c => t.div(c, constDen)) : null,
        hasRad: a.hasRad || b.hasRad,
      };
    },
    pow: (a, n) => {
      if (n <= 0 && t.fEq(a.val, t.f(Q0))) throw Error('Potenza non positiva di zero.');
      let poly: Poly | null = null;
      if (!a.hasRad && a.origPoly && n >= 0 && n <= 16) {
        poly = [Q1];
        for (let i = 0; i < n; i++) poly = t.pMul(poly, a.origPoly);
      }
      return { val: t.fPow(a.val, n), origPoly: poly, hasRad: a.hasRad };
    },
    root: (a, n) => {
      if (n % 2 === 0 && t.signField(a.val) < 0) throw Error('Radicando negativo.');
      if (!a.hasRad && a.origPoly && t.samePolynomial(a.origPoly, basePoly) && k % n === 0) {
        const out = t.fPow(tVal, k / n);
        if (n % 2 === 0 && t.signField(out) < 0) throw Error('Radice pari negativa.');
        if (!t.fEq(t.fPow(out, n), a.val)) throw Error('Identità della radice non verificata.');
        return { val: out, origPoly: null, hasRad: true };
      }
      return { val: t.fRoot(a.val, n), origPoly: null, hasRad: true };
    },
  };
  try {
    const lv = t.parse(leftRaw, ring), rv = t.parse(rightRaw, ring);
    return t.fEq(lv.val, rv.val);
  } catch {
    return false;
  }
}

/** 1. Sostituzione t = ᵏ√(P(x)) per equazioni razionali/polinomiali in t. */
export function solveRadicalSubstitution(original: string, t: RadicalTools): Exercise | null {
  if (original.includes(';')) return null;
  let leftRaw: string, rightRaw: string;
  try { [leftRaw, rightRaw] = t.eqParts(original); } catch { return null; }
  const Q0 = t.q(0), Q1 = t.q(1);

  type FoundRadical = { radicand: Poly; index: number };
  const found: FoundRadical[] = [];
  type Probe = { poly: Poly | null; hasRad: boolean };
  const probeRing: Ring<Probe> = {
    num: v => ({ poly: [v], hasRad: false }),
    variable: () => ({ poly: [Q0, Q1], hasRad: false }),
    add: (a, b) => ({ poly: !a.hasRad && !b.hasRad && a.poly && b.poly ? t.pAdd(a.poly, b.poly) : null, hasRad: a.hasRad || b.hasRad }),
    neg: a => ({ poly: !a.hasRad && a.poly ? t.pNeg(a.poly) : null, hasRad: a.hasRad }),
    mul: (a, b) => ({ poly: !a.hasRad && !b.hasRad && a.poly && b.poly ? t.pMul(a.poly, b.poly) : null, hasRad: a.hasRad || b.hasRad }),
    div: (a, b) => {
      if (!b.hasRad && b.poly) {
        const tb = t.trim([...b.poly]);
        if (tb.length === 1 && !t.zero(tb[0])) {
          return { poly: !a.hasRad && a.poly ? a.poly.map(c => t.div(c, tb[0])) : null, hasRad: a.hasRad };
        }
      }
      return { poly: null, hasRad: a.hasRad || b.hasRad };
    },
    pow: (a, n) => {
      if (!Number.isInteger(n) || Math.abs(n) > 16) throw Error('Esponente fuori copertura.');
      if (!a.hasRad && a.poly) {
        const ta = t.trim([...a.poly]);
        if (n >= 0 && (ta.length - 1) * n <= 12) {
          let r: Poly = [Q1];
          for (let i = 0; i < n; i++) r = t.pMul(r, ta);
          return { poly: r, hasRad: false };
        }
        if (n < 0 && ta.length === 1 && !t.zero(ta[0])) {
          let r: Poly = [Q1];
          for (let i = 0; i < -n; i++) r = t.pMul(r, ta);
          return { poly: [t.div(Q1, r[0])], hasRad: false };
        }
      }
      return { poly: null, hasRad: a.hasRad };
    },
    root: (a, n) => {
      if (!Number.isInteger(n) || n < 2 || n > 12) throw Error('Indice fuori copertura per la sostituzione.');
      if (a.hasRad || !a.poly) throw Error('Radicale annidato o non polinomiale.');
      const tp = t.trim([...a.poly]);
      if (tp.length === 1) {
        const pr = t.perfectRoot(tp[0], n);
        if (!pr) throw Error('Radicale numerico non razionale.');
        return { poly: [pr], hasRad: false };
      }
      if (tp.length > 4) throw Error('Grado del radicando troppo alto.');
      found.push({ radicand: tp, index: n });
      return { poly: null, hasRad: true };
    },
  };

  try {
    t.parse(leftRaw, probeRing);
    t.parse(rightRaw, probeRing);
  } catch {
    return null;
  }
  if (!found.length) return null;
  const basePoly = found[0].radicand;
  if (found.some(item => !t.samePolynomial(item.radicand, basePoly))) return null;
  let k = 1;
  for (const item of found) {
    k = lcmInt(k, item.index);
    if (k > 8) return null;
  }
  if (k < 2) return null;
  const degBase = basePoly.length - 1;
  const evenRoot = k % 2 === 0;

  // Passo 2: costruisce sia l'espressione razionale esatta in t (usando 'x' come
  // segnaposto interno per il solutore razionale/polinomiale) sia il testo non
  // espanso fedele ai calcoli da guidare.
  type SubNode = {
    origPoly: Poly | null;
    hasRad: boolean;
    rx: RationalExpression | null;
    text: string;
    pureTPower?: number;
    kind: 'atom' | 'pow' | 'neg' | 'mul' | 'div' | 'sum';
  };
  const rxConst = (v: Q): RationalExpression => ({ num: [v], den: [Q1], restrictions: [] });
  const wrapFactor = (n: SubNode) => (n.kind === 'sum' || n.kind === 'neg' || n.kind === 'div' ? `(${n.text})` : n.text);
  const wrapDivLeft = (n: SubNode) => (n.kind === 'sum' || n.kind === 'neg' || n.kind === 'div' ? `(${n.text})` : n.text);
  const wrapDivRight = (n: SubNode) => (n.kind === 'atom' || n.kind === 'pow' ? n.text : `(${n.text})`);
  const wrapPowBase = (n: SubNode) => (/^[a-zA-Z0-9]+$/.test(n.text) ? n.text : `(${n.text})`);

  const buildVariableInT = (): { rx: RationalExpression; text: string; pureTPower?: number; kind: SubNode['kind'] } | null => {
    if (degBase !== 1) return null;
    const beta = basePoly[0] || Q0, alpha = basePoly[1] || Q0;
    const tk = tPowerPoly(k, t);
    const numPoly = t.pAdd(tk, [t.neg(beta)]).map(c => t.div(c, alpha));
    if (t.eq(alpha, Q1) && t.zero(beta)) {
      return { rx: { num: tk, den: [Q1], restrictions: [] }, text: `x^${k}`, pureTPower: k, kind: 'pow' };
    }
    const absBeta = beta.n < 0n ? t.neg(beta) : beta;
    const betaText = absBeta.d === 1n ? String(absBeta.n) : `(${t.qText(absBeta)})`;
    const shifted = t.zero(beta) ? `x^${k}` : `x^${k}${beta.n > 0n ? '-' : '+'}${betaText}`;
    if (t.eq(alpha, Q1)) return { rx: { num: numPoly, den: [Q1], restrictions: [] }, text: shifted, kind: 'sum' };
    const alphaText = alpha.d === 1n && alpha.n > 0n ? String(alpha.n) : `(${t.qText(alpha)})`;
    return { rx: { num: numPoly, den: [Q1], restrictions: [] }, text: `(${shifted})/${alphaText}`, kind: 'div' };
  };
  const varInT = buildVariableInT();

  const requireRx = (n: SubNode): RationalExpression => {
    if (!n.rx) throw Error('La x compare fuori dal radicale non lineare.');
    return n.rx;
  };
  const powerTextOfT = (exp: number): { text: string; kind: SubNode['kind'] } => {
    if (exp === 0) return { text: '1', kind: 'atom' };
    if (exp === 1) return { text: 'x', kind: 'atom' };
    if (exp < 0) return { text: `x^(${exp})`, kind: 'pow' };
    return { text: `x^${exp}`, kind: 'pow' };
  };

  const subRing: Ring<SubNode> = {
    num: v => ({
      origPoly: [v],
      hasRad: false,
      rx: rxConst(v),
      text: v.d === 1n ? (v.n < 0n ? `(${v.n})` : String(v.n)) : `(${t.qText(v)})`,
      kind: v.d === 1n && v.n >= 0n ? 'atom' : 'div',
    }),
    variable: () => ({
      origPoly: [Q0, Q1],
      hasRad: false,
      rx: varInT ? varInT.rx : null,
      text: varInT ? varInT.text : 'x',
      pureTPower: varInT?.pureTPower,
      kind: varInT ? varInT.kind : 'atom',
    }),
    add: (a, b) => {
      // Se l'intera somma prima di un esponente o di una radice coincide con P(x),
      // conserviamo anche origPoly per riconoscere (x+1)^(-1) = t^(-k).
      const origPoly = !a.hasRad && !b.hasRad && a.origPoly && b.origPoly ? t.pAdd(a.origPoly, b.origPoly) : null;
      if (!a.rx || !b.rx) {
        return { origPoly, hasRad: a.hasRad || b.hasRad, rx: null, text: '', kind: 'sum' };
      }
      const rx = t.rationalRing.add(a.rx, b.rx);
      const text = b.kind === 'neg' && b.text.startsWith('-') ? `${a.text}${b.text}` : `${a.text}+${b.text}`;
      return { origPoly, hasRad: a.hasRad || b.hasRad, rx, text, kind: 'sum' };
    },
    neg: a => {
      const origPoly = !a.hasRad && a.origPoly ? t.pNeg(a.origPoly) : null;
      if (!a.rx) return { origPoly, hasRad: a.hasRad, rx: null, text: '', kind: 'neg' };
      const rx = t.rationalRing.neg(a.rx);
      const inner = a.kind === 'sum' || a.text.startsWith('-') ? `(${a.text})` : a.text;
      return { origPoly, hasRad: a.hasRad, rx, text: `-${inner}`, kind: 'neg' };
    },
    mul: (a, b) => {
      const origPoly = !a.hasRad && !b.hasRad && a.origPoly && b.origPoly ? t.pMul(a.origPoly, b.origPoly) : null;
      if (!a.rx || !b.rx) return { origPoly, hasRad: a.hasRad || b.hasRad, rx: null, text: '', kind: 'mul' };
      return {
        origPoly,
        hasRad: a.hasRad || b.hasRad,
        rx: t.rationalRing.mul(a.rx, b.rx),
        text: `${wrapFactor(a)}*${wrapFactor(b)}`,
        kind: 'mul',
      };
    },
    div: (a, b) => {
      let origPoly: Poly | null = null;
      if (!a.hasRad && !b.hasRad && a.origPoly && b.origPoly) {
        const tb = t.trim([...b.origPoly]);
        if (tb.length === 1 && !t.zero(tb[0])) origPoly = a.origPoly.map(c => t.div(c, tb[0]));
      }
      // 1 / P(x) quando P(x) è esattamente il radicando base diventa 1 / t^k.
      if (a.rx && !b.hasRad && b.origPoly && t.samePolynomial(b.origPoly, basePoly)) {
        const tkRx: RationalExpression = { num: tPowerPoly(k, t), den: [Q1], restrictions: [] };
        const rx = t.rationalRing.div(a.rx, tkRx);
        return { origPoly: null, hasRad: true, rx, text: `${wrapDivLeft(a)}/x^${k}`, kind: 'div' };
      }
      if (!a.rx || !b.rx) return { origPoly, hasRad: a.hasRad || b.hasRad, rx: null, text: '', kind: 'div' };
      return {
        origPoly,
        hasRad: a.hasRad || b.hasRad,
        rx: t.rationalRing.div(a.rx, b.rx),
        text: `${wrapDivLeft(a)}/${wrapDivRight(b)}`,
        kind: 'div',
      };
    },
    pow: (a, n) => {
      if (!Number.isInteger(n) || Math.abs(n) > 8) throw Error('Esponente troppo grande nella sostituzione.');
      let origPoly: Poly | null = null;
      if (!a.hasRad && a.origPoly && n >= 0 && (t.trim([...a.origPoly]).length - 1) * n <= 12) {
        origPoly = [Q1];
        for (let i = 0; i < n; i++) origPoly = t.pMul(origPoly, a.origPoly);
      }
      // Sia x^n (quando P(x)=x) sia (P(x))^n diventano direttamente t^(k·n).
      const basePower = a.pureTPower ?? (!a.hasRad && a.origPoly && t.samePolynomial(a.origPoly, basePoly) ? k : undefined);
      if (basePower !== undefined) {
        const tot = basePower * n;
        if (Math.abs(tot) > 8) throw Error('Grado in t troppo alto.');
        const baseRx: RationalExpression = { num: [Q0, Q1], den: [Q1], restrictions: [] };
        const rx = t.rationalRing.pow(baseRx, tot);
        const formatted = powerTextOfT(tot);
        return { origPoly, hasRad: a.hasRad, rx, text: formatted.text, pureTPower: tot, kind: formatted.kind };
      }
      if (!a.rx) return { origPoly, hasRad: a.hasRad, rx: null, text: '', kind: 'pow' };
      const rx = t.rationalRing.pow(a.rx, n);
      if (n === 1) return { ...a, origPoly, rx };
      const expText = n < 0 ? `(${n})` : String(n);
      return { origPoly, hasRad: a.hasRad, rx, text: `${wrapPowBase(a)}^${expText}`, kind: 'pow' };
    },
    root: (a, n) => {
      if (!a.hasRad && a.origPoly) {
        const tp = t.trim([...a.origPoly]);
        if (tp.length === 1) {
          const pr = t.perfectRoot(tp[0], n);
          if (!pr) throw Error('Radicale costante irrazionale.');
          return subRing.num(pr);
        }
        if (t.samePolynomial(tp, basePoly) && k % n === 0) {
          const m = k / n;
          const formatted = powerTextOfT(m);
          return {
            origPoly: null,
            hasRad: true,
            rx: { num: tPowerPoly(m, t), den: [Q1], restrictions: [] },
            text: formatted.text,
            pureTPower: m,
            kind: formatted.kind,
          };
        }
      }
      throw Error('Radicale non riconducibile alla stessa sostituzione.');
    },
  };

  let leftSub: SubNode, rightSub: SubNode;
  try {
    leftSub = t.parse(leftRaw, subRing);
    rightSub = t.parse(rightRaw, subRing);
    requireRx(leftSub);
    requireRx(rightSub);
  } catch {
    return null;
  }

  const subEquation = `${leftSub.text}=${rightSub.text}`;
  let lCheck: RationalExpression, rCheck: RationalExpression;
  try {
    lCheck = t.parse(leftSub.text, t.rationalRing);
    rCheck = t.parse(rightSub.text, t.rationalRing);
  } catch {
    return null;
  }
  const expectedDiff = t.rationalRing.add(leftSub.rx!, t.rationalRing.neg(rightSub.rx!));
  const actualDiff = t.rationalRing.add(lCheck, t.rationalRing.neg(rCheck));
  const actualPolyT = t.pAdd(t.pMul(lCheck.num, rCheck.den), t.pNeg(t.pMul(rCheck.num, lCheck.den)));
  if (!t.samePolynomial(t.pMul(expectedDiff.num, actualDiff.den), t.pMul(actualDiff.num, expectedDiff.den))) return null;

  let solvedInT: Exercise;
  try {
    solvedInT = t.buildEquation(subEquation, 'real');
  } catch {
    return null;
  }
  // Evita percorsi in t con radici di Sturm non calcolabili numericamente.
  if (solvedInT.solutionLatex?.includes('\\operatorname{radice}')) return null;

  const subRestrictions = [...lCheck.restrictions, ...rCheck.restrictions].filter(p => t.trim([...p]).length > 1);
  const hasDenominatorInT = subRestrictions.length > 0;
  const family = hasDenominatorInT
    ? 'Equazione irrazionale fratta con sostituzione radicale'
    : 'Equazione irrazionale con sostituzione radicale';

  const initialTex = equationToLatex(original);
  const baseTex = t.polyLatex(basePoly);
  const radTex = k === 2 ? `\\sqrt{${baseTex}}` : `\\sqrt[${k}]{${baseTex}}`;
  const powerRelTex = `${baseTex}=t^{${k}}`;
  const condTex = evenRoot
    ? `\\begin{gathered}${baseTex}\\ge0\\\\t=${radTex}\\ge0\\\\${powerRelTex}\\end{gathered}`
    : `\\begin{gathered}${baseTex}\\in\\mathbb{R}\\\\t=${radTex}\\\\${powerRelTex}\\end{gathered}`;
  const subPreviewTex = replaceXWithT(equationToLatex(subEquation));

  const prefixSteps: Step[] = [
    t.work(
      t.choice(
        'Condizioni di esistenza della radice',
        evenRoot
          ? 'Quale condizione devono rispettare il radicando e la radice di indice pari nei numeri reali?'
          : 'Qual è il dominio del radicando di indice dispari prima della sostituzione?',
        evenRoot ? 'Sono entrambi maggiori o uguali a zero' : 'Il radicando può essere qualsiasi numero reale',
        evenRoot
          ? ['Sono entrambi maggiori o uguali a zero', 'Devono essere sempre negativi', 'Non servono condizioni']
          : ['Il radicando può essere qualsiasi numero reale', 'Deve essere sempre negativo', 'Deve essere sempre zero'],
      ),
      initialTex,
      initialTex,
      condTex,
    ),
    t.work(
      t.choice(
        'Sostituzione radicale',
        'Come riconduco l’equazione a una forma algebrica nella variabile ausiliaria t?',
        'Pongo t uguale alla radice e riscrivo l’equazione in t',
        ['Pongo t uguale alla radice e riscrivo l’equazione in t', 'Cancello la radice senza sostituire', 'Pongo sempre t uguale a zero'],
      ),
      initialTex,
      initialTex,
      subPreviewTex,
    ),
  ];

  // Caso identità in t (es. (√x·(x⁻¹+1))/(x⁻¹+1) = √x → t = t per t ≠ 0 e x ≥ 0).
  if (solvedInT.note?.startsWith('Tutti i')) {
    const stripObtained = (s: Step): Step => ({ ...s, title: s.title.replace(/^Equazione ottenuta\s*·\s*/i, '') });
  const rawTSteps = solvedInT.steps
      .filter(s => !/^Verifica\s+\d+\s*·/i.test(s.title))
      .map(s => (/^Condizioni di esistenza/i.test(s.title)
        ? { ...t.rewriteVariableToT(stripObtained(s), 'Equazione in t'), title: s.title }
        : t.rewriteVariableToT(stripObtained(s), 'Equazione in t')));
    const xConditions: string[] = [];
    if (evenRoot) xConditions.push(`${baseTex}\\ge0`);
    for (const den of subRestrictions) {
      const rootsT = t.realRoots(den);
      for (const rt of rootsT) {
        if (evenRoot && t.signField(rt) < 0) continue;
        if (degBase === 1) {
          const tkVal = t.fPow(rt, k);
          const xForbidden = t.fDiv(t.fAdd(tkVal, t.fNeg(t.f(basePoly[0] || Q0))), t.f(basePoly[1] || Q1));
          const cond = `x\\ne ${t.fLatex(xForbidden)}`;
          if (!xConditions.includes(cond)) xConditions.push(cond);
        } else if (t.zero(rt.b)) {
          const tkVal = t.fPow(rt, k);
          xConditions.push(`${baseTex}\\ne ${t.fLatex(tkVal)}`);
        } else return null;
      }
    }
    const fullCond = xConditions.length ? xConditions.join('\\quad\\text{e}\\quad ') : 'x\\in\\mathbb{R}';
    return {
      original,
      family,
      steps: [...prefixSteps, ...rawTSteps],
      answers: [],
      answerLatex: [],
      ...(xConditions.length ? { solutionLatex: t.realSet(fullCond) } : { note: 'Tutti i numeri reali' }),
    };
  }

  // Raccoglie eventuali esclusioni già trovate dai denominatori in t.
  const isCandidateCheck = (title: string) => /controllo candidato|verifica candidato|controllo t\d/i.test(title);
  const excludedTLatex: string[] = [];
  const addExcludedT = (latex: string) => {
    const clean = latex.trim();
    if (clean && !excludedTLatex.includes(clean)) excludedTLatex.push(clean);
  };
  for (const s of solvedInT.steps) {
    if (isCandidateCheck(s.title) && s.kind === 'choice' && /esclu/i.test(s.expected) && s.progressLatex) {
      const converted = replaceXWithT(s.progressLatex);
      const m = converted.match(/(t(?:_\{[^}]+\})?=[\s\S]*?\\quad\\text\{da escludere\})/i);
      if (m) addExcludedT(m[1]);
    }
  }

  const acceptedT: Field[] = [];
  for (const ans of solvedInT.answers) {
    const tVal = t.parse(ans, t.fieldRing);
    const ev = t.evalPoly(actualPolyT, tVal);
    if (!t.zero(ev.a) || !t.zero(ev.b)) return null;
    const denOk = subRestrictions.every(den => t.signField(t.evalPoly(den, tVal)) !== 0);
    const signOk = !evenRoot || t.signField(tVal) >= 0;
    if (!denOk || !signOk) {
      addExcludedT(`t=${t.fLatex(tVal)}\\quad\\text{da escludere}`);
    } else if (!acceptedT.some(prev => t.fEq(prev, tVal))) {
      acceptedT.push(tVal);
    }
  }

  // Per radicandi di grado ≥ 2 accettiamo solo valori razionali di t così da
  // evitare radicali annidati non rappresentabili in Field.
  if (degBase >= 2 && acceptedT.some(v => !t.zero(v.b))) return null;

  const stripObtained = (s: Step): Step => ({ ...s, title: s.title.replace(/^Equazione ottenuta\s*·\s*/i, '') });
  let tSteps = solvedInT.steps
    .filter(s => !/^Verifica\s+\d+\s*·/i.test(s.title))
    .map(s => (/^Condizioni di esistenza/i.test(s.title)
      ? { ...t.rewriteVariableToT(stripObtained(s), 'Equazione in t'), title: s.title }
      : t.rewriteVariableToT(stripObtained(s), 'Equazione in t')));

  if (!acceptedT.length) {
    // Nessun valore di t è ammesso: togliamo i controlli "ammesso", lasciamo/aggiungiamo
    // le scelte di esclusione in modo che toNumericExercise mostri il motivo in finalGuide.
    tSteps = tSteps.filter(s => !isCandidateCheck(s.title));
    excludedTLatex.forEach((exTex, idx) => {
      tSteps.push(t.work(
        t.choice(
          `Controllo t${idx + 1}`,
          'Il valore trovato per t rispetta le condizioni di esistenza e di segno della radice?',
          'No, va escluso',
          ['Sì, è ammesso', 'No, va escluso'],
        ),
        exTex,
        exTex,
        exTex,
      ));
    });
    return {
      original,
      family,
      steps: [...prefixSteps, ...tSteps],
      answers: [],
      answerLatex: [],
      note: 'Nessuna soluzione reale',
    };
  }

  // Quando almeno un valore di t è ammesso e seguono i box «Ritorno alla x»,
  // riportiamo l'esclusione di t direttamente nella pillola dell'ultimo calcolo
  // su t, senza spostarla erroneamente in fondo dopo il valore finale di x.
  tSteps = tSteps.filter(s => !isCandidateCheck(s.title));
  if (excludedTLatex.length) {
    for (let i = tSteps.length - 1; i >= 0; i--) {
      if (tSteps[i].kind !== 'choice') {
        tSteps[i] = {
          ...tSteps[i],
          progressLatex: appendLinesToProgress(tSteps[i].progressLatex, excludedTLatex),
        };
        break;
      }
    }
  }

  // Passo 3: Ritorno alla x per ogni valore ammesso di t.
  const backSteps: Step[] = [];
  const finalRoots: Field[] = [];
  const returnFormula = `${radTex}=t\\implies ${powerRelTex}`;

  for (let i = 0; i < acceptedT.length; i++) {
    const tVal = acceptedT[i];
    const tkVal = t.fPow(tVal, k);
    const powOp = `${parenthesizeFieldForPower(tVal, t)}^{${k}}`;
    const subRelation = `${radTex}=${t.fLatex(tVal)}`;

    const trivialUnitPower = t.zero(tVal.b) && (t.zero(tVal.a) || t.eq(tVal.a, Q1) || t.eq(tVal.a, t.q(-1)));
    if (degBase === 1) {
      const beta = basePoly[0] || Q0, alpha = basePoly[1] || Q1;
      const rootIdx = finalRoots.length + 1;
      const singleSolution = acceptedT.length === 1;
      const xLabel = singleSolution ? 'x' : `x_{${rootIdx}}`;
      const xTitle = singleSolution ? 'x' : `x${String(rootIdx).replace(/[0-9]/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])}`;
      if (t.eq(alpha, Q1) && t.zero(beta)) {
        if (!trivialUnitPower) {
          const sPow = t.work(
            t.nstep(
              `Ritorno alla x · Calcolo ${xTitle}`,
              k === 2
                ? 'Torno alla x: elevo al quadrato il valore ammesso di t.'
                : `Torno alla x: elevo alla potenza ${k} il valore ammesso di t.`,
              tkVal,
              returnFormula,
            ),
            powOp,
            xLabel,
            t.formulaWithResultLatex(xLabel, powOp, t.fLatex(tkVal)),
          );
          sPow.formulaLabel = 'FORMULA DI RIFERIMENTO';
          sPow.noSegment = true;
          sPow.guideBefore = [{ text: 'Sostituisco il valore ammesso di t nella relazione con la radice.', latex: subRelation }];
          backSteps.push(sPow);
        } else {
          backSteps.push(t.work(
            t.choice(
              `Ritorno alla x · ${xTitle}`,
              'Sostituisco il valore ammesso di t nella relazione con la radice.',
              'Sostituisco il valore ammesso di t e ricavo direttamente x',
              ['Sostituisco il valore ammesso di t e ricavo direttamente x', 'Scarto il valore ammesso'],
            ),
            subRelation,
            subRelation,
            `${subRelation}\\implies ${xLabel}=${t.fLatex(tkVal)}`,
          ));
        }
        if (!verifyOriginalPair(leftRaw, rightRaw, basePoly, k, tVal, tkVal, t)) return null;
        finalRoots.push(tkVal);
      } else {
        const pendingPowGuides = [{
          text: 'Sostituisco il valore ammesso di t nella relazione con la radice.',
          latex: trivialUnitPower ? `${subRelation}\\implies ${baseTex}=${t.fLatex(tkVal)}` : subRelation,
        }];
        if (!trivialUnitPower) {
          const sPow = t.work(
            t.nstep(
              `Ritorno alla x · Potenza di t${acceptedT.length > 1 ? ` (${i + 1})` : ''}`,
              k === 2
                ? 'Torno alla x: elevo al quadrato il valore ammesso di t.'
                : `Torno alla x: elevo alla potenza ${k} il valore ammesso di t.`,
              tkVal,
              returnFormula,
            ),
            powOp,
            baseTex,
            t.formulaWithResultLatex(baseTex, powOp, t.fLatex(tkVal)),
          );
          sPow.formulaLabel = 'FORMULA DI RIFERIMENTO';
          sPow.noSegment = true;
          sPow.guideBefore = pendingPowGuides.splice(0);
          backSteps.push(sPow);
        }

        let rhs = tkVal;
        if (!t.zero(beta)) {
          const shifted = t.fAdd(tkVal, t.fNeg(t.f(beta)));
          const subOp = `\\left(${t.fLatex(tkVal)}\\right)-\\left(${t.qLatex(beta)}\\right)`;
          const lhsAfterBeta = t.eq(alpha, Q1) ? xLabel : t.polyLatex([Q0, alpha]);
          const sShift = t.work(
            t.nstep(
              t.eq(alpha, Q1)
                ? `Ritorno alla x · Calcolo ${xTitle}`
                : `Ritorno alla x · Isolo il termine con x${acceptedT.length > 1 ? ` (${i + 1})` : ''}`,
              'Porto il termine noto al secondo membro cambiandolo di segno.',
              shifted,
              `${baseTex}=${t.fLatex(tkVal)}`,
            ),
            subOp,
            lhsAfterBeta,
            t.formulaWithResultLatex(lhsAfterBeta, subOp, t.fLatex(shifted)),
          );
          sShift.formulaLabel = 'FORMULA DI RIFERIMENTO';
          sShift.noSegment = true;
          if (pendingPowGuides.length) sShift.guideBefore = pendingPowGuides.splice(0);
          backSteps.push(sShift);
          rhs = shifted;
        }
        if (!t.eq(alpha, Q1)) {
          const xVal = t.fDiv(rhs, t.f(alpha));
          const divOp = `\\dfrac{${t.fLatex(rhs)}}{${t.qLatex(alpha)}}`;
          const linEq = `${t.polyLatex([Q0, alpha])}=${t.fLatex(rhs)}`;
          const literalDiv = divOp.replace(/\\dfrac/g, '\\frac').replace(/\\left|\\right|\s+/g, '') === t.fLatex(xVal).replace(/\\dfrac/g, '\\frac').replace(/\\left|\\right|\s+/g, '');
          const sDiv = t.work(
            t.nstep(
              `Ritorno alla x · Calcolo ${xTitle}`,
              'Divido per il coefficiente della x.',
              xVal,
              linEq,
            ),
            literalDiv ? linEq : divOp,
            xLabel,
            t.formulaWithResultLatex(xLabel, divOp, t.fLatex(xVal)),
          );
          sDiv.formulaLabel = 'FORMULA DI RIFERIMENTO';
          if (!literalDiv) sDiv.noSegment = true;
          if (pendingPowGuides.length) sDiv.guideBefore = pendingPowGuides.splice(0);
          backSteps.push(sDiv);
          rhs = xVal;
        }
        if (!verifyOriginalPair(leftRaw, rightRaw, basePoly, k, tVal, rhs, t)) return null;
        finalRoots.push(rhs);
      }
    } else {
      // Grado del radicando ≥ 2 e tVal razionale: calcola tVal^k, poi risolve P(x) − tVal^k = 0.
      const pendingPowGuides = [{
        text: 'Uguaglio il radicando alla potenza del valore ammesso di t.',
        latex: trivialUnitPower ? `${subRelation}\\implies ${baseTex}=${t.fLatex(tkVal)}` : subRelation,
      }];
      if (!trivialUnitPower) {
        const sPow = t.work(
          t.nstep(
            `Ritorno alla x · Potenza di t${acceptedT.length > 1 ? ` (${i + 1})` : ''}`,
            k === 2
              ? 'Elevo al quadrato il valore ammesso di t per uguagliarlo al radicando.'
              : `Elevo alla potenza ${k} il valore ammesso di t per uguagliarlo al radicando.`,
            tkVal,
            returnFormula,
          ),
          powOp,
          baseTex,
          t.formulaWithResultLatex(baseTex, powOp, t.fLatex(tkVal)),
        );
        sPow.formulaLabel = 'FORMULA DI RIFERIMENTO';
        sPow.noSegment = true;
        sPow.guideBefore = pendingPowGuides.splice(0);
        backSteps.push(sPow);
      }

      const targetPoly = t.pAdd(basePoly, [t.neg(tkVal.a)]);
      let polySolved: Exercise;
      try { polySolved = t.solvedPoly(targetPoly); } catch { return null; }
      if (polySolved.solutionLatex?.includes('\\operatorname{radice}')) return null;
      const offset = finalRoots.length;
      const branch = t.branchSteps(polySolved, `Ritorno alla x${acceptedT.length > 1 ? ` (${i + 1})` : ''}`, `${baseTex}=${t.qLatex(tkVal.a)}`)
        .map(s => (offset > 0 ? t.shiftXRootIndex(s, offset) : s));
      if (pendingPowGuides.length && branch.length) {
        branch[0] = { ...branch[0], guideBefore: [...pendingPowGuides.splice(0), ...(branch[0].guideBefore || [])] };
      }
      backSteps.push(...branch);
      for (const ansX of polySolved.answers) {
        const xVal = t.parse(ansX, t.fieldRing);
        if (!verifyOriginalPair(leftRaw, rightRaw, basePoly, k, tVal, xVal, t)) return null;
        if (!finalRoots.some(prev => t.fEq(prev, xVal))) finalRoots.push(xVal);
      }
    }
  }

  return t.finiteResult(original, family, [...prefixSteps, ...tSteps, ...backSteps], finalRoots);
}

/** 2. Singolo radicale (anche con radicando di grado ≥ 2) in un'equazione
 * fratta i cui denominatori dipendono solo da x: es. (√(x² + 3) − 1)/x = 1. */
export function solveFractionalSingleRadical(original: string, t: RadicalTools): Exercise | null {
  if (original.includes(';')) return null;
  let leftRaw: string, rightRaw: string;
  try { [leftRaw, rightRaw] = t.eqParts(original); } catch { return null; }
  const s = t.normalise(original);
  // Estrae gli atomi radicali di primo livello.
  const atoms: { start: number; end: number; text: string }[] = [];
  for (let i = 0; i < s.length;) {
    const m = /^(?:sqrt|root-?\d+)\(/i.exec(s.slice(i));
    if (m && !(i > 0 && /[a-zA-Z]/.test(s[i - 1]))) {
      const open = i + m[0].length - 1;
      let depth = 0, end = -1;
      for (let j = open; j < s.length; j++) {
        if (s[j] === '(') depth++;
        else if (s[j] === ')' && --depth === 0) { end = j + 1; break; }
      }
      if (end < 0) return null;
      atoms.push({ start: i, end, text: s.slice(i, end) });
      i = end;
    } else i++;
  }
  if (!atoms.length || atoms.some(a => a.text !== atoms[0].text)) return null;
  const atomText = atoms[0].text;
  let masked = '', cursor = 0;
  for (const a of atoms) { masked += s.slice(cursor, a.start) + 'y'; cursor = a.end; }
  masked += s.slice(cursor);

  const Q0 = t.q(0), Q1 = t.q(1);
  // Espressione (c(x)·y + r(x)) / d(x) lineare in y con denominatore solo in x.
  type LinRad = { c: Poly; r: Poly; d: Poly; restrictions: Poly[] };
  const mk = (c: Poly, r: Poly, d: Poly = [Q1], restrictions: Poly[] = []): LinRad => ({
    c: t.trim(c), r: t.trim(r), d: t.trim(d), restrictions,
  });
  const linRing: Ring<LinRad> = {
    num: v => mk([Q0], [v]),
    variable: () => mk([Q0], [Q0, Q1]),
    special: () => mk([Q1], [Q0]),
    add: (a, b) => mk(
      t.pAdd(t.pMul(a.c, b.d), t.pMul(b.c, a.d)),
      t.pAdd(t.pMul(a.r, b.d), t.pMul(b.r, a.d)),
      t.pMul(a.d, b.d),
      [...a.restrictions, ...b.restrictions],
    ),
    neg: a => mk(t.pNeg(a.c), t.pNeg(a.r), a.d, a.restrictions),
    mul: (a, b) => {
      if (!t.isZeroPoly(a.c) && !t.isZeroPoly(b.c)) throw Error('Prodotto non lineare nel radicale.');
      return mk(
        t.pAdd(t.pMul(a.c, b.r), t.pMul(b.c, a.r)),
        t.pMul(a.r, b.r),
        t.pMul(a.d, b.d),
        [...a.restrictions, ...b.restrictions],
      );
    },
    div: (a, b) => {
      if (!t.isZeroPoly(b.c) || t.isZeroPoly(b.r)) throw Error('Il denominatore contiene il radicale o è nullo.');
      return mk(
        t.pMul(a.c, b.d),
        t.pMul(a.r, b.d),
        t.pMul(a.d, b.r),
        [...a.restrictions, ...b.restrictions, b.r],
      );
    },
    pow: (a, n) => {
      if (!Number.isInteger(n) || Math.abs(n) > 8) throw Error('Esponente fuori copertura.');
      if (n === 0) {
        if (!t.isZeroPoly(a.c) || t.trim([...a.r]).length > 1 || t.isZeroPoly(a.r)) throw Error('Potenza zero condizionata.');
        return mk([Q0], [Q1], [Q1], a.restrictions);
      }
      if (n < 0) {
        if (!t.isZeroPoly(a.c) || t.isZeroPoly(a.r)) throw Error('Esponente negativo sul radicale.');
        let rPow: Poly = [Q1], dPow: Poly = [Q1];
        for (let i = 0; i < -n; i++) { rPow = t.pMul(rPow, a.r); dPow = t.pMul(dPow, a.d); }
        return mk([Q0], dPow, rPow, [...a.restrictions, a.r]);
      }
      let out = mk([Q0], [Q1]);
      for (let i = 0; i < n; i++) out = linRing.mul(out, a);
      return out;
    },
  };

  let leftLin: LinRad, rightLin: LinRad;
  try {
    const [mL, mR] = t.eqParts(masked);
    leftLin = t.parse(mL, linRing);
    rightLin = t.parse(mR, linRing);
  } catch {
    return null;
  }
  const restrictions = [...leftLin.restrictions, ...rightLin.restrictions].filter(p => t.trim([...p]).length > 1);
  if (!restrictions.length) return null;

  const coeffPoly = t.trim(t.pAdd(t.pMul(leftLin.c, rightLin.d), t.pNeg(t.pMul(rightLin.c, leftLin.d))));
  const restPoly = t.trim(t.pAdd(t.pMul(leftLin.r, rightLin.d), t.pNeg(t.pMul(rightLin.r, leftLin.d))));
  if (coeffPoly.length !== 1 || t.zero(coeffPoly[0])) return null;

  const steps: Step[] = [];
  const excluded: Field[] = [];
  for (let i = 0; i < restrictions.length; i++) {
    const p = restrictions[i];
    if (t.trim([...p]).length > 3) return null;
    let roots: Field[];
    try { roots = t.realRoots(p); } catch { return null; }
    const op = `${t.polyLatex(p)}=0`;
    if (!roots.length) {
      const dom = t.choice(`Condizioni di esistenza · ${i + 1}`, 'Il denominatore considerato può essere zero nei numeri reali?', 'No', ['Sì', 'No']);
      dom.formula = op; dom.formulaLabel = 'DENOMINATORE DA CONTROLLARE';
      steps.push(t.work(dom, op, op, t.exclusionLatex(excluded)));
    } else {
      const tp = t.trim([...p]);
      const nz = tp.map((coef, idx) => !t.zero(coef) ? idx : -1).filter(idx => idx >= 0);
      const unitMonomial = nz.length === 1 && nz[0] >= 1 && (tp[nz[0]].n < 0n ? -tp[nz[0]].n : tp[nz[0]].n) === tp[nz[0]].d;
      if (unitMonomial) {
        excluded.push(...roots);
        steps.push(t.work(
          t.choice(`Condizioni di esistenza · ${i + 1}`, 'Quale condizione impone il denominatore considerato?', 'L’incognita deve essere diversa da zero', ['L’incognita deve essere diversa da zero', 'L’incognita deve essere uguale a zero', 'Non servono condizioni']),
          op,
          op,
          t.exclusionLatex(excluded),
        ));
      } else {
        roots.forEach((v, j) => {
          const sStep = t.nstep(`Condizioni di esistenza · ${i + 1}.${j + 1}`, 'Trovo il valore di x che annulla il denominatore considerato: va escluso.', v, op);
          sStep.formulaLabel = 'DENOMINATORE DA CONTROLLARE';
          excluded.push(v);
          steps.push(t.work(sStep, op, 'x', t.exclusionLatex(excluded)));
        });
      }
    }
  }

  const c = coeffPoly[0];
  const target = restPoly.map(v => t.div(t.neg(v), c));
  const isolated = `${atomText}=${t.polyString(target)}`;
  let solved: Exercise;
  try { solved = t.buildEquationRaw(isolated, 'real'); } catch { return null; }
  if (solved.solutionLatex?.includes('\\operatorname{radice}') || solved.note?.startsWith('Tutti i')) return null;

  const initialTex = equationToLatex(original);
  const isolatedTex = `${equationToLatex(atomText)}=${t.polyLatex(target)}`;
  steps.push(t.work(
    t.choice(
      'Elimino i denominatori e isolo la radice',
      'Dopo le condizioni di esistenza sui denominatori, come riscrivo l’equazione?',
      'Moltiplico per i denominatori e isolo la radice',
      ['Moltiplico per i denominatori e isolo la radice', 'Cancello i denominatori senza condizioni', 'Ignoro la radice'],
    ),
    initialTex,
    initialTex,
    isolatedTex,
  ));

  const innerSteps = solved.steps.filter(st => !/^Verifica\s+\d+\s*·/i.test(st.title));
  steps.push(...innerSteps);

  const atomMatch = /^(sqrt|root(-?\d+))\(([\s\S]*)\)$/i.exec(atomText);
  if (!atomMatch) return null;
  const rawIdx = atomMatch[1].toLowerCase() === 'sqrt' ? 2 : Number(atomMatch[2]);
  const absIdx = Math.abs(rawIdx);
  let radPoly: Poly;
  try {
    radPoly = t.trim(t.parse(atomMatch[3], {
      num: v => [v],
      variable: () => [Q0, Q1],
      add: t.pAdd,
      neg: t.pNeg,
      mul: t.pMul,
      div: (a, b) => {
        const tb = t.trim([...b]);
        if (tb.length !== 1 || t.zero(tb[0])) throw Error('Non polinomiale');
        return a.map(v => t.div(v, tb[0]));
      },
      pow: (a, n) => {
        if (!Number.isInteger(n) || n < 0 || n > 6) throw Error('Grado non previsto');
        let res: Poly = [Q1];
        for (let i = 0; i < n; i++) res = t.pMul(res, a);
        return res;
      },
    }));
  } catch {
    return null;
  }
  const [mLeft, mRight] = t.eqParts(masked);

  const accepted: Field[] = [];
  const bannedLatex: string[] = [];
  for (const ans of solved.answers) {
    const r = t.parse(ans, t.fieldRing);
    const hitBan = excluded.some(b => t.fEq(b, r));
    if (hitBan) {
      bannedLatex.push(`x=${t.fLatex(r)}\\quad\\text{da escludere}`);
    } else {
      // Verifica esatta in Q(√d) usando y = target(r): controlla y^n = A(r),
      // il segno della radice pari e l'uguaglianza fratta mascherata senza radici annidate.
      try {
        const yVal = t.evalPoly(target, r);
        const radAtR = t.evalPoly(radPoly, r);
        const yPos = rawIdx < 0 ? t.fDiv(t.f(Q1), yVal) : yVal;
        if (absIdx % 2 === 0 && (t.signField(radAtR) < 0 || t.signField(yPos) < 0)) return null;
        if (!t.fEq(t.fPow(yPos, absIdx), radAtR)) return null;
        const evalMasked = (side: string) => t.parse(side, {
          ...t.fieldRing,
          variable: () => r,
          special: () => yVal,
        });
        if (!t.fEq(evalMasked(mLeft), evalMasked(mRight))) return null;
      } catch {
        return null;
      }
      accepted.push(r);
    }
  }

  if (bannedLatex.length) {
    bannedLatex.forEach((bTex, idx) => {
      steps.push(t.work(
        t.choice(
          `Controllo candidato denominatore ${idx + 1}`,
          'Il candidato trovato rispetta le condizioni di esistenza dei denominatori?',
          'No, va escluso',
          ['Sì, è ammesso', 'No, va escluso'],
        ),
        bTex,
        bTex,
        bTex,
      ));
    });
  }

  return t.finiteResult(original, 'Equazione irrazionale fratta', steps, accepted);
}

/** 3. Combinazione lineare di due radici quadrate uguale a una costante razionale:
 * c₁·√A(x) + c₂·√B(x) = c₀ (es. √(x+1) + √(x-2) = 3). */
export function solveTwoSquareRoots(original: string, t: RadicalTools): Exercise | null {
  if (original.includes(';')) return null;
  const s = t.normalise(original);
  const atoms: { start: number; end: number; text: string; inner: string }[] = [];
  for (let i = 0; i < s.length;) {
    const m = /^sqrt\(/i.exec(s.slice(i));
    if (m && !(i > 0 && /[a-zA-Z]/.test(s[i - 1]))) {
      const open = i + m[0].length - 1;
      let depth = 0, end = -1;
      for (let j = open; j < s.length; j++) {
        if (s[j] === '(') depth++;
        else if (s[j] === ')' && --depth === 0) { end = j + 1; break; }
      }
      if (end < 0) return null;
      const inner = s.slice(open + 1, end - 1);
      if (/sqrt|root-?\d+/i.test(inner)) return null;
      atoms.push({ start: i, end, text: s.slice(i, end), inner });
      i = end;
    } else i++;
  }
  if (atoms.length !== 2 || atoms[0].text === atoms[1].text) return null;

  let masked = '';
  masked += s.slice(0, atoms[0].start) + 'x' + s.slice(atoms[0].end, atoms[1].start) + 'y' + s.slice(atoms[1].end);
  // Nessun'altra x deve comparire fuori dalle due radici.
  const outside = s.slice(0, atoms[0].start) + ' ' + s.slice(atoms[0].end, atoms[1].start) + ' ' + s.slice(atoms[1].end);
  if (/[xXyYzZtT]/.test(outside)) return null;

  const Q0 = t.q(0), Q1 = t.q(1);
  let polyA: Poly, polyB: Poly;
  const pRingOnly: Ring<Poly> = {
    num: v => [v],
    variable: () => [Q0, Q1],
    add: t.pAdd,
    neg: t.pNeg,
    mul: t.pMul,
    div: (a, b) => {
      const tb = t.trim([...b]);
      if (tb.length !== 1 || t.zero(tb[0])) throw Error('Non polinomiale');
      return a.map(c => t.div(c, tb[0]));
    },
    pow: (a, n) => {
      if (!Number.isInteger(n) || n < 0 || n > 4) throw Error('Grado non supportato');
      let r: Poly = [Q1];
      for (let i = 0; i < n; i++) r = t.pMul(r, a);
      return r;
    },
  };
  try {
    polyA = t.trim(t.parse(atoms[0].inner, pRingOnly));
    polyB = t.trim(t.parse(atoms[1].inner, pRingOnly));
  } catch {
    return null;
  }
  if (polyA.length > 3 || polyB.length > 3 || (polyA.length <= 1 && polyB.length <= 1)) return null;

  type Lin2 = { c1: Q; c2: Q; c0: Q };
  const mk2 = (c1: Q, c2: Q, c0: Q): Lin2 => ({ c1, c2, c0 });
  const lin2Ring: Ring<Lin2> = {
    num: v => mk2(Q0, Q0, v),
    variable: () => mk2(Q1, Q0, Q0),
    special: () => mk2(Q0, Q1, Q0),
    add: (a, b) => mk2(t.add(a.c1, b.c1), t.add(a.c2, b.c2), t.add(a.c0, b.c0)),
    neg: a => mk2(t.neg(a.c1), t.neg(a.c2), t.neg(a.c0)),
    mul: (a, b) => {
      const av = !t.zero(a.c1) || !t.zero(a.c2), bv = !t.zero(b.c1) || !t.zero(b.c2);
      if (av && bv) throw Error('Prodotto tra radici non lineare.');
      return mk2(
        t.add(t.mul(a.c1, b.c0), t.mul(b.c1, a.c0)),
        t.add(t.mul(a.c2, b.c0), t.mul(b.c2, a.c0)),
        t.mul(a.c0, b.c0),
      );
    },
    div: (a, b) => {
      if (!t.zero(b.c1) || !t.zero(b.c2) || t.zero(b.c0)) throw Error('Divisione per radice o per zero.');
      return mk2(t.div(a.c1, b.c0), t.div(a.c2, b.c0), t.div(a.c0, b.c0));
    },
    pow: (a, n) => {
      if (n === 1) return a;
      if (!t.zero(a.c1) || !t.zero(a.c2) || !Number.isInteger(n) || Math.abs(n) > 8) throw Error('Potenza non lineare.');
      return mk2(Q0, Q0, t.fPow(t.f(a.c0), n).a);
    },
  };

  let left2: Lin2, right2: Lin2;
  try {
    const [mL, mR] = t.eqParts(masked);
    left2 = t.parse(mL, lin2Ring);
    right2 = t.parse(mR, lin2Ring);
  } catch {
    return null;
  }
  const c1 = t.sub(left2.c1, right2.c1), c2 = t.sub(left2.c2, right2.c2), c0 = t.sub(right2.c0, left2.c0);
  if (t.zero(c1) || t.zero(c2)) return null;

  const initialTex = equationToLatex(original);
  const aTex = t.polyLatex(polyA), bTex = t.polyLatex(polyB);
  const conditionsTex = `${aTex}\\ge0\\quad\\text{e}\\quad ${bTex}\\ge0`;
  const steps: Step[] = [
    t.work(
      t.choice(
        'Condizioni di esistenza',
        'Quali condizioni devono rispettare i due radicandi nei numeri reali?',
        'Entrambi devono essere maggiori o uguali a zero',
        ['Entrambi devono essere maggiori o uguali a zero', 'Possono essere negativi', 'Non servono condizioni'],
      ),
      initialTex,
      initialTex,
      conditionsTex,
    ),
  ];

  // Normalizza dividendo per c1: √A = d − s·√B, con d = c0/c1 e s = c2/c1.
  const d = t.div(c0, c1), sCoeff = t.div(c2, c1);
  if (sCoeff.n > 0n && d.n < 0n) {
    steps.push(t.work(
      t.choice(
        'Conclusione sul segno',
        'La somma di due radici quadrate non negative può essere uguale a un numero negativo?',
        'Nessuna soluzione reale',
        ['Nessuna soluzione reale', 'Tutti i numeri reali', 'Sempre due soluzioni'],
      ),
      initialTex,
      initialTex,
      '\\varnothing',
    ));
    return {
      original,
      family: 'Equazione irrazionale con due radici quadrate',
      steps,
      answers: [],
      answerLatex: [],
      note: 'Nessuna soluzione reale',
      finalGuide: [{ text: 'Una combinazione di radici quadrate con coefficienti positivi non può essere negativa nei reali.' }],
    };
  }

  if (t.zero(d)) {
    if (sCoeff.n > 0n) {
      // √A + s·√B = 0 con s > 0 ⇔ A(x) = 0 e B(x) = 0.
      let solvedA: Exercise;
      try { solvedA = t.solvedPoly(polyA); } catch { return null; }
      const sZeroA = t.work(
        t.nstep('Annullo il primo radicando', 'La somma di due radici non negative è zero solo se entrambi i radicandi si annullano: risolvo prima il primo radicando uguale a zero.', solvedA.answers.length === 1 ? t.parse(solvedA.answers[0], t.fieldRing) : Q0),
        `${aTex}=0`, 'x', solvedA.answers.length === 1 ? `x=${solvedA.answerLatex[0]}` : `${aTex}=0`,
      );
      if (solvedA.answers.length === 1 && polyA.length === 2) {
        sZeroA.noSegment = true;
        steps.push(sZeroA);
      } else {
        steps.push(...t.branchSteps(solvedA, 'Primo radicando nullo', `${aTex}=0`));
      }
      const accepted: Field[] = [];
      for (const [idx, ans] of solvedA.answers.entries()) {
        const r = t.parse(ans, t.fieldRing);
        if (t.fEq(t.evalPoly(polyA, r), t.f(Q0)) && t.fEq(t.evalPoly(polyB, r), t.f(Q0))) {
          accepted.push(r);
        } else {
          const ex = `x=${t.fLatex(r)}\\quad\\text{da escludere}`;
          steps.push(t.work(t.choice(`Controllo candidato ${idx + 1}`, 'Il valore annulla anche il secondo radicando?', 'No, va escluso', ['Sì, è ammesso', 'No, va escluso']), ex, ex, ex));
        }
      }
      return t.finiteResult(original, 'Equazione irrazionale con due radici quadrate', steps, accepted);
    }
    // √A = |s|·√B ⇔ A(x) = s²·B(x) con A ≥ 0 e B ≥ 0.
    const s2 = t.mul(sCoeff, sCoeff);
    const diffPoly = t.pAdd(polyA, t.pNeg(polyB.map(v => t.mul(v, s2))));
    let solvedDiff: Exercise;
    try { solvedDiff = t.solvedPoly(diffPoly); } catch { return null; }
    if (solvedDiff.note?.startsWith('Tutti i')) return null;
    const eqAfterSquare = `${aTex}=${t.eq(s2, Q1) ? bTex : `${t.qLatex(s2)}\\left(${bTex}\\right)`}`;
    steps.push(t.work(
      t.choice('Isolo e confronto le due radici', 'Isolando le due radici con coefficienti positivi ed elevando al quadrato, quale equazione ottengo?',
        'Uguaglio i quadrati dei due membri', ['Uguaglio i quadrati dei due membri', 'Cancello un radicando', 'Ignoro i coefficienti']),
      initialTex, initialTex, eqAfterSquare,
    ));
    steps.push(...t.branchSteps(solvedDiff, 'Equazione dopo il quadrato', `${aTex}=${t.polyString(polyB.map(v => t.mul(v, s2)))}`));
    const accepted: Field[] = [];
    for (const ans of solvedDiff.answers) {
      const r = t.parse(ans, t.fieldRing);
      const va = t.evalPoly(polyA, r), vb = t.evalPoly(polyB, r);
      if (t.signField(va) < 0 || t.signField(vb) < 0) {
        const ex = `x=${t.fLatex(r)}\\quad\\text{da escludere}`;
        steps.push(t.work(t.choice('Controllo candidato', 'Il candidato rispetta le condizioni?', 'No, va escluso', ['Sì, è ammesso', 'No, va escluso']), ex, ex, ex));
        continue;
      }
      accepted.push(r);
    }
    return t.finiteResult(original, 'Equazione irrazionale con due radici quadrate', steps, accepted);
  }

  // Caso generale d ≠ 0: √A = d − s·√B ⇒ A = d² + s²·B − 2·d·s·√B.
  // Lasciamo sviluppare i calcoli numerici e la raccolta dei termini al motore
  // guidato, senza pre-calcolare in silenzio l'isolamento della seconda radice.
  const d2 = t.mul(d, d), s2 = t.mul(sCoeff, sCoeff), twoDS = t.mul(t.q(2), t.mul(d, sCoeff));
  const numPoly = t.pAdd([d2], t.pAdd(polyB.map(v => t.mul(v, s2)), t.pNeg(polyA)));
  const rhsPoly = numPoly.map(v => t.div(v, twoDS));
  const absS = sCoeff.n < 0n ? t.neg(sCoeff) : sCoeff;
  const sFactorTex = t.eq(absS, Q1) ? '' : t.qLatex(absS);
  const isolatedFirstTex = `\\sqrt{${aTex}}=${t.qLatex(d)}${sCoeff.n > 0n ? '-' : '+'}${sFactorTex}\\sqrt{${bTex}}`;
  const dPlain = d.d === 1n ? `(${d.n})` : `(${t.qText(d)})`;
  const sPlain = t.eq(absS, Q1) ? '' : `*(${t.qText(absS)})^2`;
  const doublePlain = `2*${dPlain}${t.eq(absS, Q1) ? '' : `*(${t.qText(absS)})`}`;
  const afterFirstSquarePlain = `(${atoms[0].inner})=${dPlain}^2+(${atoms[1].inner})${sPlain}${sCoeff.n > 0n ? '-' : '+'}(${doublePlain})*sqrt(${atoms[1].inner})`;
  const afterFirstSquareTex = equationToLatex(afterFirstSquarePlain);

  steps.push(t.work(
    t.choice(
      'Isolo una radice ed elevo al quadrato',
      'Come elimino la prima radice quadrata quando compaiono due radicali?',
      'Isolo una radice ed elevo entrambi i membri al quadrato',
      ['Isolo una radice ed elevo entrambi i membri al quadrato', 'Elevo separatamente ogni singolo termine', 'Cancello entrambe le radici'],
    ),
    initialTex,
    initialTex,
    `${isolatedFirstTex}\\implies ${afterFirstSquareTex}`,
  ));

  let secondSolved: Exercise;
  try { secondSolved = t.buildEquation(afterFirstSquarePlain, 'real'); } catch { return null; }
  if (secondSolved.solutionLatex?.includes('\\operatorname{radice}') || secondSolved.note?.startsWith('Tutti i')) return null;

  // Conserva tutti i passi guidati del secondo isolamento/quadrato, rieseguendo
  // la verifica finale di ammissibilità sull'equazione ORIGINALE con entrambe le radici.
  const isCheckStep = (title: string) => /verifica|controllo candidato/i.test(title);
  steps.push(...secondSolved.steps.filter(st => !isCheckStep(st.title) && st.title !== 'Condizioni di esistenza'));

  // Raccoglie tutti i candidati del secondo quadrato: sia quelli ammessi dal
  // sotto-problema sia eventuali esclusi da rivalutare in modo esatto.
  const candidatePool: Field[] = [];
  const pSecond = t.pAdd(polyB, t.pNeg(t.pMul(rhsPoly, rhsPoly)));
  let allCandidateStrings = secondSolved.answers;
  try {
    const rawPolySolved = t.solvedPoly(pSecond);
    if (rawPolySolved.answers.length) allCandidateStrings = rawPolySolved.answers;
  } catch { /* usa i candidati già restituiti */ }
  for (const ans of allCandidateStrings) {
    const r = t.parse(ans, t.fieldRing);
    if (!candidatePool.some(prev => t.fEq(prev, r))) candidatePool.push(r);
  }

  const accepted: Field[] = [];
  for (const [idx, r] of candidatePool.entries()) {
    const va = t.evalPoly(polyA, r), vb = t.evalPoly(polyB, r);
    if (t.signField(va) < 0 || t.signField(vb) < 0) {
      const ex = `x=${t.fLatex(r)}\\quad\\text{da escludere}`;
      steps.push(t.work(t.choice(`Controllo candidato ${idx + 1}`, 'Il candidato rispetta le condizioni iniziali?', 'No, va escluso', ['Sì, è ammesso', 'No, va escluso']), ex, ex, ex));
      continue;
    }
    let rootA: Field, rootB: Field;
    try { rootA = t.fSqrt(va); rootB = t.fSqrt(vb); } catch { return null; }
    const lhsVal = t.fAdd(t.fMul(t.f(c1), rootA), t.fMul(t.f(c2), rootB));
    if (t.fEq(lhsVal, t.f(c0))) {
      accepted.push(r);
    } else {
      const ex = `x=${t.fLatex(r)}\\quad\\text{da escludere}`;
      steps.push(t.work(t.choice(`Controllo candidato ${idx + 1}`, 'Il candidato soddisfa l’uguaglianza irrazionale di partenza?', 'No, va escluso', ['Sì, è ammesso', 'No, va escluso']), ex, ex, ex));
    }
  }

  return t.finiteResult(original, 'Equazione irrazionale con due radici quadrate', steps, accepted);
}
