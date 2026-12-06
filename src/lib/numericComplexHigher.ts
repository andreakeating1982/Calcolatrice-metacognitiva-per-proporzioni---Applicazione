/* Percorsi numerici in ℂ per il 4° anno di liceo scientifico:
 * - binomi complessi di grado superiore al secondo (3 <= n <= 12), inclusi
 *   casi fratti (con conservazione ed esclusione esatta delle C.E.), casi
 *   traslati a·(p·x+q)^n + b = 0 e coefficienti complessi con argomento
 *   notevole (es. x^3 - 8i = 0, x^4 + 4 = 0, x^6 - 64 = 0, 2x^8 - 3 = 0);
 * - equazioni di 1° e 2° grado a coefficienti complessi in Q[i];
 * - equazioni biquadratiche e trinomie in ℂ (a·x^(2k) + b·x^k + c = 0);
 * - equazioni polinomiali in ℂ scomponibili per raccoglimento, fattori già
 *   scritti o regola di Ruffini con eventuale fattore quadratico a Δ < 0.
 *
 * Nessun uso di virgola mobile: moduli, argomenti notevoli, radici e controlli
 * sui denominatori sono interamente esatti in Q, Field e ComplexField. */
import {
  Q0, Q1, abs, add, sub, mul, div, neg, eq, zero, q, qLatex, qText,
  f, clean, fAdd, fNeg, fMul, fDiv, fPow, fRoot, fSqrt, fEq, signField, fText, fLatex,
  perfectRoot,
  complex, cAdd, cNeg, cMul, cDiv, cPow, cRoot, cEq, cText, cLatex, complexRing,
  normalise, eqParts, parse,
  trim, pAdd, pNeg, pMul, pRing, samePolynomial, isZeroPoly, polyLatex, polyString,
  divideByLinear, rationalRoot, numericRootTrials,
  formulaWithResultLatex, sameDisplayMath, unicodeSubscript, unicodeSuperscript,
  type ComplexField, type Exercise, type Field, type Poly, type Q, type Ring, type Step, type StepGuidance,
} from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { guidedNormalization } from './guidedNormalization';
import { isTrivialNumericStep } from './numericTrace';
import { hasParameters } from './parametricEquations';
import { readSimplePolynomial, simplePolynomialText } from './simplePolynomial';

type CPoly = ComplexField[];
type CRational = { num: CPoly; den: CPoly; restrictions: CPoly[] };

const C0 = complex(f(Q0));
const C1 = complex(f(Q1));
const CI = complex(f(Q0), f(Q1));
const isCZero = (z: ComplexField) => fEq(z.re, f(Q0)) && fEq(z.im, f(Q0));
const isCReal = (z: ComplexField) => fEq(z.im, f(Q0));

function cTrim(p: CPoly): CPoly {
  const out = [...p];
  while (out.length > 1 && isCZero(out[out.length - 1])) out.pop();
  return out;
}
function cpAdd(a: CPoly, b: CPoly): CPoly {
  const len = Math.max(a.length, b.length);
  return cTrim(Array.from({ length: len }, (_, idx) => cAdd(a[idx] || C0, b[idx] || C0)));
}
function cpNeg(a: CPoly): CPoly {
  return a.map(cNeg);
}
function cpMul(a: CPoly, b: CPoly): CPoly {
  if (a.length + b.length > 28) throw Error('Grado complesso troppo alto per il percorso guidato.');
  const out: CPoly = Array.from({ length: a.length + b.length - 1 }, () => C0);
  for (let i = 0; i < a.length; i++) {
    if (isCZero(a[i])) continue;
    for (let j = 0; j < b.length; j++) {
      if (isCZero(b[j])) continue;
      out[i + j] = cAdd(out[i + j], cMul(a[i], b[j]));
    }
  }
  return cTrim(out);
}
function cpSame(a: CPoly, b: CPoly): boolean {
  const x = cTrim(a), y = cTrim(b);
  return x.length === y.length && x.every((v, idx) => cEq(v, y[idx]));
}
function cpIsZero(p: CPoly): boolean {
  const t = cTrim(p);
  return t.length === 1 && isCZero(t[0]);
}
function cpEval(p: CPoly, z: ComplexField): ComplexField {
  let acc = C0;
  for (let i = p.length - 1; i >= 0; i--) acc = cAdd(cMul(acc, z), p[i]);
  return acc;
}
/** Divisione euclidea esatta in CPoly e controllo di M.C.D. non costante. */
function cpHasCommonFactor(aIn: CPoly, bIn: CPoly): boolean {
  let a = cTrim([...aIn]), b = cTrim([...bIn]);
  while (!cpIsZero(b)) {
    let rem = [...a];
    const db = b.length - 1, leadB = b[db];
    while (!cpIsZero(rem) && rem.length - 1 >= db) {
      const diffDeg = rem.length - 1 - db;
      const factor = cDiv(rem[rem.length - 1], leadB);
      const subtrahend: CPoly = Array.from({ length: rem.length }, (_, idx) =>
        idx >= diffDeg ? cMul(factor, b[idx - diffDeg]) : C0,
      );
      rem = cpAdd(rem, cpNeg(subtrahend));
    }
    a = b;
    b = rem;
  }
  return cTrim(a).length > 1;
}
function denVanishesAtRoot(den: CPoly, cand: ComplexField, fullPoly: CPoly): boolean {
  try {
    return isCZero(cpEval(den, cand));
  } catch {
    // Può accadere solo con radici traslate contenenti radicali di indice >= 3 su denominatori di grado >= 2:
    // se M.C.D.(fullPoly, den) è costante in C[x], nessuna radice del binomio può annullare den!
    if (!cpHasCommonFactor(fullPoly, den)) return false;
    throw Error('Denominatore complesso con radicali superiori non separabile.');
  }
}
function showsAnswerOrTrivial(opLatex: string, expected: string, kind: 'number' | 'complex'): boolean {
  const norm = (s: string) => s.replace(/\\dfrac/g, '\\frac').replace(/\\left|\\right|\s+/g, '');
  if (sameDisplayMath(opLatex, kind === 'complex' ? cLatex(parse(expected, {
    num: v => complex(f(v)),
    variable: () => { throw Error('x'); },
    symbol: n => { if (n === 'i') return CI; throw Error('sym'); },
    add: cAdd, neg: cNeg, mul: cMul, div: cDiv, pow: cPow, root: cRoot,
  })) : equationToLatex(expected))) return true;
  if (norm(opLatex) === norm(equationToLatex(expected))) return true;
  return isTrivialNumericStep({ title: 't', prompt: 'p', kind, expected, operationLatex: opLatex });
}
function cpLatex(p: CPoly, sym = 'x'): string {
  const parts: string[] = [];
  const tp = cTrim(p);
  for (let i = tp.length - 1; i >= 0; i--) {
    const c = tp[i];
    if (isCZero(c)) continue;
    if (isCReal(c)) {
      const sgn = signField(c.re);
      const mag = sgn < 0 ? fNeg(c.re) : c.re;
      const signStr = sgn < 0 ? '-' : parts.length ? '+' : '';
      const magTex = fLatex(mag);
      const needPar = !zero(mag.a) && !zero(mag.b) && i > 0;
      const coeffStr = i === 0 ? magTex : fEq(mag, f(Q1)) ? '' : needPar ? `\\left(${magTex}\\right)` : magTex;
      parts.push(`${signStr}${coeffStr}${i === 0 ? '' : i === 1 ? sym : `${sym}^{${i}}`}`);
    } else if (fEq(c.re, f(Q0))) {
      const sgn = signField(c.im);
      const mag = sgn < 0 ? fNeg(c.im) : c.im;
      const signStr = sgn < 0 ? '-' : parts.length ? '+' : '';
      const imTex = fEq(mag, f(Q1)) ? '\\mathrm{i}' : `${fLatex(mag)}\\mathrm{i}`;
      parts.push(`${signStr}${imTex}${i === 0 ? '' : i === 1 ? sym : `${sym}^{${i}}`}`);
    } else {
      const signStr = parts.length ? '+' : '';
      const wrapped = `\\left(${cLatex(c)}\\right)`;
      parts.push(`${signStr}${i === 0 ? cLatex(c) : `${wrapped}${i === 1 ? sym : `${sym}^{${i}}`}`}`);
    }
  }
  return parts.join('') || '0';
}

const cPolyRing: Ring<CPoly> = {
  num: v => [complex(f(v))],
  variable: () => [C0, C1],
  symbol: name => {
    if (name === 'i') return [CI];
    throw Error(`La lettera ${name} non è supportata in questa forma.`);
  },
  add: cpAdd,
  neg: cpNeg,
  mul: cpMul,
  div: (a, b) => {
    const tb = cTrim(b);
    if (tb.length !== 1 || isCZero(tb[0])) throw Error('Denominatore dipendente dall’incognita o nullo.');
    return cTrim(a.map(c => cDiv(c, tb[0])));
  },
  pow: (a, n) => {
    if (!Number.isInteger(n) || Math.abs(n) > 16) throw Error('Esponente fuori dai limiti.');
    const ta = cTrim(a);
    if (n === 0 && (ta.length > 1 || cpIsZero(ta))) throw Error('Potenza zero con base variabile o nulla.');
    if (n < 0 && ta.length !== 1) throw Error('Potenza negativa con base variabile.');
    let out: CPoly = [C1];
    for (let i = 0; i < Math.abs(n); i++) out = cpMul(out, ta);
    return n < 0 ? [cDiv(C1, out[0])] : out;
  },
  sqrt: a => {
    const ta = cTrim(a);
    if (ta.length !== 1) throw Error('Radice con incognita non supportata in questo percorso complesso.');
    return [cRoot(ta[0], 2)];
  },
  root: (a, n) => {
    const ta = cTrim(a);
    if (ta.length !== 1) throw Error('Radice con incognita non supportata in questo percorso complesso.');
    return [cRoot(ta[0], n)];
  },
};

const cRationalRing: Ring<CRational> = {
  num: v => ({ num: [complex(f(v))], den: [C1], restrictions: [] }),
  variable: () => ({ num: [C0, C1], den: [C1], restrictions: [] }),
  symbol: name => {
    if (name === 'i') return { num: [CI], den: [C1], restrictions: [] };
    throw Error(`La lettera ${name} non è supportata.`);
  },
  add: (a, b) => ({
    num: cpAdd(cpMul(a.num, b.den), cpMul(b.num, a.den)),
    den: cpMul(a.den, b.den),
    restrictions: [...a.restrictions, ...b.restrictions],
  }),
  neg: a => ({ num: cpNeg(a.num), den: a.den, restrictions: a.restrictions }),
  mul: (a, b) => ({
    num: cpMul(a.num, b.num),
    den: cpMul(a.den, b.den),
    restrictions: [...a.restrictions, ...b.restrictions],
  }),
  div: (a, b) => {
    if (cpIsZero(b.num)) throw Error('Un denominatore è sempre zero: l’espressione non è definita.');
    return {
      num: cpMul(a.num, b.den),
      den: cpMul(a.den, b.num),
      restrictions: [...a.restrictions, ...b.restrictions, cTrim(b.num)],
    };
  },
  pow: (a, n) => {
    if (!Number.isInteger(n) || Math.abs(n) > 12) throw Error('Esponente troppo grande.');
    if (n === 0 && (cTrim(a.num).length > 1 || cpIsZero(a.num))) throw Error('Potenza zero con base variabile o nulla.');
    if (n < 0 && cpIsZero(a.num)) throw Error('Divisione per zero.');
    let num: CPoly = [C1], den: CPoly = [C1];
    for (let i = 0; i < Math.abs(n); i++) {
      num = cpMul(num, a.num);
      den = cpMul(den, a.den);
    }
    return n < 0
      ? { num: den, den: num, restrictions: [...a.restrictions, cTrim(a.num)] }
      : { num, den, restrictions: a.restrictions };
  },
  sqrt: a => {
    if (cTrim(a.num).length !== 1 || cTrim(a.den).length !== 1) throw Error('Radice con incognita non supportata.');
    return { num: [cDiv(cRoot(a.num[0], 2), cRoot(a.den[0], 2))], den: [C1], restrictions: a.restrictions };
  },
  root: (a, n) => {
    if (cTrim(a.num).length !== 1 || cTrim(a.den).length !== 1) throw Error('Radice con incognita non supportata.');
    return { num: [cDiv(cRoot(a.num[0], n), cRoot(a.den[0], n))], den: [C1], restrictions: a.restrictions };
  },
};

/** Tabella esatta degli angoli notevoli in [0, 2π), rappresentati come τ·π con τ ∈ Q. */
interface NotableUnit {
  tau: Q; // angolo = tau * pi, 0 <= tau < 2
  cos: Field;
  sin: Field;
}

const HALF = f(q(1, 2));
const NEG_HALF = f(q(-1, 2));
const SQRT2_2: Field = { a: Q0, b: q(1, 2), r: 2n };
const NEG_SQRT2_2: Field = { a: Q0, b: q(-1, 2), r: 2n };
const SQRT3_2: Field = { a: Q0, b: q(1, 2), r: 3n };
const NEG_SQRT3_2: Field = { a: Q0, b: q(-1, 2), r: 3n };

const NOTABLE_CIRCLE: NotableUnit[] = [
  { tau: q(0), cos: f(Q1), sin: f(Q0) },
  { tau: q(1, 6), cos: SQRT3_2, sin: HALF },
  { tau: q(1, 4), cos: SQRT2_2, sin: SQRT2_2 },
  { tau: q(1, 3), cos: HALF, sin: SQRT3_2 },
  { tau: q(1, 2), cos: f(Q0), sin: f(Q1) },
  { tau: q(2, 3), cos: NEG_HALF, sin: SQRT3_2 },
  { tau: q(3, 4), cos: NEG_SQRT2_2, sin: SQRT2_2 },
  { tau: q(5, 6), cos: NEG_SQRT3_2, sin: HALF },
  { tau: q(1), cos: f(q(-1)), sin: f(Q0) },
  { tau: q(7, 6), cos: NEG_SQRT3_2, sin: NEG_HALF },
  { tau: q(5, 4), cos: NEG_SQRT2_2, sin: NEG_SQRT2_2 },
  { tau: q(4, 3), cos: NEG_HALF, sin: NEG_SQRT3_2 },
  { tau: q(3, 2), cos: f(Q0), sin: f(q(-1)) },
  { tau: q(5, 3), cos: HALF, sin: NEG_SQRT3_2 },
  { tau: q(7, 4), cos: SQRT2_2, sin: NEG_SQRT2_2 },
  { tau: q(11, 6), cos: SQRT3_2, sin: NEG_HALF },
];

function modTwoRational(alpha: Q): Q {
  let v = alpha;
  const TWO = q(2);
  while (v.n < 0n) v = add(v, TWO);
  while (sub(v, TWO).n >= 0n) v = sub(v, TWO);
  return v;
}

function notableTrigAtPiMultiple(alpha: Q): { cos: Field; sin: Field } | null {
  const red = modTwoRational(alpha);
  const hit = NOTABLE_CIRCLE.find(item => eq(item.tau, red));
  return hit ? { cos: hit.cos, sin: hit.sin } : null;
}

export function piMultipleLatex(alpha: Q): string {
  if (zero(alpha)) return '0';
  const sign = alpha.n < 0n ? '-' : '';
  const n = abs(alpha.n), d = alpha.d;
  if (d === 1n) return n === 1n ? `${sign}\\pi` : `${sign}${n}\\pi`;
  return `${sign}\\dfrac{${n === 1n ? '' : String(n)}\\pi}{${d}}`;
}

/** Scompone z != 0 in forma polare esatta ρ·(cos(τ·π)+i·sin(τ·π)), se l'argomento è notevole. */
function exactPolarOfComplex(z: ComplexField): { rho2: Field; rho: Field; tau: Q } | null {
  if (isCZero(z)) return null;
  if (isCReal(z)) {
    const pos = signField(z.re) > 0;
    const rho = pos ? clean(z.re) : fNeg(z.re);
    return { rho2: fMul(rho, rho), rho, tau: pos ? q(0) : q(1) };
  }
  if (fEq(z.re, f(Q0))) {
    const pos = signField(z.im) > 0;
    const rho = pos ? clean(z.im) : fNeg(z.im);
    return { rho2: fMul(rho, rho), rho, tau: pos ? q(1, 2) : q(3, 2) };
  }
  try {
    const rho2 = fAdd(fMul(z.re, z.re), fMul(z.im, z.im));
    if (signField(rho2) <= 0) return null;
    const rho = fSqrt(rho2);
    const ux = fDiv(z.re, rho);
    const uy = fDiv(z.im, rho);
    const hit = NOTABLE_CIRCLE.find(u => fEq(ux, u.cos) && fEq(uy, u.sin));
    if (!hit) return null;
    return { rho2, rho, tau: hit.tau };
  } catch {
    return null;
  }
}

function uniqueComplexRoots(roots: ComplexField[]): ComplexField[] {
  return roots.filter((r, idx) => roots.findIndex(other => cEq(r, other)) === idx);
}

/** Converte CPoly a coefficienti razionali in Poly; restituisce null se ha parti non razionali. */
function toRationalPoly(cp: CPoly): Poly | null {
  const out: Poly = [];
  for (const c of cTrim(cp)) {
    if (!isCReal(c) || !zero(c.re.b)) return null;
    out.push(c.re.a);
  }
  return trim(out);
}

function verifyOriginalComplexExpr(leftRaw: string, rightRaw: string, root: ComplexField): boolean {
  const evalRing: Ring<ComplexField> = {
    num: v => complex(f(v)),
    variable: () => root,
    symbol: name => {
      if (name === 'i') return CI;
      throw Error('Simbolo non ammesso');
    },
    add: cAdd,
    neg: cNeg,
    mul: cMul,
    div: (a, b) => {
      if (isCZero(b)) throw Error('Denominatore nullo');
      return cDiv(a, b);
    },
    pow: cPow,
    sqrt: a => cRoot(a, 2),
    root: cRoot,
  };
  try {
    const lv = parse(leftRaw, evalRing);
    const rv = parse(rightRaw, evalRing);
    return cEq(lv, rv);
  } catch {
    return false;
  }
}

/** Rileva se un CPoly di grado n (3 <= n <= 12) è della forma A·(p·x + q)^n + B
 * con p ∈ Q \ {0} e q, A, B ∈ ComplexField (A != 0). */
function detectShiftedBinomial(poly: CPoly): { n: number; A: ComplexField; B: ComplexField; p: Q; qShift: ComplexField } | null {
  const tp = cTrim(poly);
  const n = tp.length - 1;
  if (n < 3 || n > 12) return null;
  const A = tp[n];
  if (isCZero(A)) return null;
  // Controllo prima il binomio standard p = 1, q = 0
  const nonZeroIndices = tp.map((c, idx) => (!isCZero(c) ? idx : -1)).filter(idx => idx >= 0);
  if (nonZeroIndices.length === 1 && nonZeroIndices[0] === n) {
    return { n, A, B: C0, p: Q1, qShift: C0 };
  }
  if (nonZeroIndices.length === 2 && nonZeroIndices[0] === 0 && nonZeroIndices[1] === n) {
    return { n, A, B: tp[0], p: Q1, qShift: C0 };
  }
  // Caso traslato: dal termine di grado n-1 ricavo qShift (con p = 1):
  // coeff_{n-1} / coeff_n = n * qShift, per qShift ∈ Q[i]
  try {
    const qOverP = cDiv(tp[n - 1], cMul(A, complex(f(q(n)))));
    if (isCZero(qOverP)) return null;
    if (!zero(qOverP.re.b) || !zero(qOverP.im.b)) return null;
    const linearBase: CPoly = [qOverP, C1];
    let powPoly: CPoly = [C1];
    for (let i = 0; i < n; i++) powPoly = cpMul(powPoly, linearBase);
    const scaled = powPoly.map(c => cMul(A, c));
    const diff = cpAdd(tp, cpNeg(scaled));
    if (cTrim(diff).length > 1) return null;
    return { n, A, B: diff[0] || C0, p: Q1, qShift: qOverP };
  } catch {
    return null;
  }
}

/** Rileva esplicitamente (p·x + q)^n nella scrittura originale anche con q ∈ Q[i] o p != 1. */
function detectExplicitAffineGroupBinomial(leftRaw: string, rightRaw: string, poly: CPoly): { n: number; A: ComplexField; B: ComplexField; p: Q; qShift: ComplexField } | null {
  const combined = `${normalise(leftRaw)}=${normalise(rightRaw)}`;
  const m = /\(([^()]+)\)\^\(?(\d+)\)?/.exec(combined);
  if (!m) return null;
  const exp = Number(m[2]);
  if (exp < 3 || exp > 12) return null;
  let baseRat: CRational;
  try {
    baseRat = parse(m[1], cRationalRing);
  } catch {
    return null;
  }
  if (cTrim(baseRat.den).length > 1) return null;
  const basePoly = cTrim(baseRat.num);
  if (basePoly.length !== 2 || isCZero(basePoly[1])) return null;
  const pC = basePoly[1], qC = basePoly[0] || C0;
  if (!isCReal(pC) || !zero(pC.re.b)) return null;
  if (!zero(qC.re.b) || !zero(qC.im.b)) return null;
  const pCoeff = pC.re.a;
  const tp = cTrim(poly);
  if (tp.length - 1 !== exp) return null;
  const pPow = q(pCoeff.n ** BigInt(exp), pCoeff.d ** BigInt(exp));
  const A = cDiv(tp[exp], complex(f(pPow)));
  const linC: CPoly = [qC, complex(f(pCoeff))];
  let powC: CPoly = [C1];
  for (let i = 0; i < exp; i++) powC = cpMul(powC, linC);
  const diff = cpAdd(tp, cpNeg(powC.map(c => cMul(A, c))));
  if (cTrim(diff).length > 1) return null;
  return { n: exp, A, B: diff[0] || C0, p: pCoeff, qShift: qC };
}

/** Costruisce i box delle condizioni di esistenza per i denominatori in ℂ
 * (senza mai generare box passivi x=0 -> 0). */
function buildComplexDenominatorSteps(restrictions: CPoly[], varSym = 'x'): {
  steps: Step[];
  guides: StepGuidance[];
  banned: ComplexField[];
  allRestrictionPolys: CPoly[];
} {
  const uniquePolys: CPoly[] = [];
  for (const r of restrictions) {
    const tr = cTrim(r);
    if (tr.length <= 1) continue;
    if (!uniquePolys.some(old => cpSame(old, tr))) uniquePolys.push(tr);
  }
  const steps: Step[] = [];
  const guides: StepGuidance[] = [];
  const banned: ComplexField[] = [];
  for (let i = 0; i < uniquePolys.length; i++) {
    const den = uniquePolys[i];
    const deg = den.length - 1;
    const nonZero = den.map((c, idx) => (!isCZero(c) ? idx : -1)).filter(idx => idx >= 0);
    // Denominatore monomio a·x^m != 0 -> x != 0 direttamente in guida (zero box inutili!)
    if (nonZero.length === 1 && nonZero[0] >= 1) {
      banned.push(C0);
      guides.push({ text: 'Condizioni di esistenza: il denominatore monomio impone l’incognita diversa da zero.', latex: `${varSym}\\ne 0` });
      continue;
    }
    if (deg === 1) {
      const a1 = den[1], a0 = den[0];
      const z0 = cDiv(cNeg(a0), a1);
      banned.push(z0);
      const denEq = `${cpLatex(den, varSym)}=0`;
      const kind: 'number' | 'complex' = isCReal(z0) ? 'number' : 'complex';
      const expText = isCReal(z0) ? fText(z0.re) : cText(z0);
      const zLatex = cLatex(z0);
      steps.push({
        title: `Condizioni di esistenza · denominatore ${i + 1}`,
        prompt: 'Trovo il valore che annulla il denominatore originale: andrà escluso dalle soluzioni.',
        kind,
        expected: expText,
        operationLatex: denEq,
        solvedLeftLatex: varSym,
        progressLatex: `${varSym}\\ne ${zLatex}`,
        noSegment: true,
      });
      continue;
    }
    guides.push({
      text: 'Conservo le condizioni di esistenza originali sul denominatore.',
      latex: `${cpLatex(den, varSym)}\\ne 0`,
    });
  }
  return { steps, guides, banned: uniqueComplexRoots(banned), allRestrictionPolys: uniquePolys };
}

/** Risolve l'equazione binomia U^n = w in ℂ (2 <= n <= 12), dove U = p·x + q,
 * producendo box numerici/complessi esatti (algebrici quando tutte le radici
 * cadono in ComplexField, trigonometrici di De Moivre altrimenti). */
export function buildDeMoivreRootSteps(params: {
  n: number;
  w: ComplexField;
  p: Q;
  qShift: ComplexField;
  alreadyIsolated: boolean;
  equationBeforeIsolateLatex: string;
  A: ComplexField;
  B: ComplexField;
  labelPrefix?: string;
  rootIndexOffset?: number;
  varSymbol?: string;
}): {
  steps: Step[];
  guides: StepGuidance[];
  algebraicRoots: ComplexField[] | null;
  trigonometricRows: string[] | null;
} | null {
  const { n, w, p, qShift, alreadyIsolated, equationBeforeIsolateLatex, A, B } = params;
  const pfx = params.labelPrefix ? `${params.labelPrefix} · ` : '';
  const rootOffset = params.rootIndexOffset || 0;
  const sym = params.varSymbol || 'x';
  const pureVar = eq(p, Q1) && isCZero(qShift);
  const linPolyC: CPoly = [qShift, complex(f(p))];
  const baseInnerTex = cpLatex(linPolyC, sym);
  const baseTex = pureVar ? sym : `\\left(${baseInnerTex}\\right)`;
  const basePlain = pureVar ? sym : `(${baseInnerTex.replace(/\\mathrm\{i\}/g, 'i')})`;
  const powerTex = `${baseTex}^{${n}}`;
  const powerPlain = `${basePlain}${unicodeSuperscript(n)}`;
  const steps: Step[] = [];
  const guides: StepGuidance[] = [];

  // Caso monomio w = 0: U^n = 0 => U = 0
  if (isCZero(w)) {
    if (pureVar) {
      guides.push({
        text: `Una potenza con esponente positivo vale zero solo quando la base vale zero.`,
        latex: `${powerTex}=0\\implies ${sym}=0`,
      });
      return { steps, guides, algebraicRoots: [C0], trigonometricRows: null };
    }
    const rootX = cDiv(cNeg(qShift), complex(f(p)));
    const factorEq = `${baseInnerTex}=0`;
    const rKind: 'number' | 'complex' = isCReal(rootX) ? 'number' : 'complex';
    const rExp = isCReal(rootX) ? fText(rootX.re) : cText(rootX);
    steps.push({
      title: `${pfx}Annullamento della base`,
      prompt: `La potenza vale zero quando la base è zero: isolo ${sym}.`,
      kind: rKind,
      expected: rExp,
      operationLatex: factorEq,
      solvedLeftLatex: `${sym}_{${rootOffset + 1}}`,
      progressLatex: `${sym}_{${rootOffset + 1}}=${cLatex(rootX)}`,
      noSegment: true,
    });
    return { steps, guides, algebraicRoots: [rootX], trigonometricRows: null };
  }

  // Passo 1: isolamento di U^n = w quando non è già isolato
  const wTex = cLatex(w);
  const wKind: 'number' | 'complex' = isCReal(w) ? 'number' : 'complex';
  const wExpected = isCReal(w) ? fText(w.re) : cText(w);
  if (!alreadyIsolated) {
    const unitA = cEq(A, C1);
    if (unitA && isCZero(B)) {
      guides.push({ text: `Riscrivo l’equazione binomia isolando ${powerPlain}.`, latex: `${powerTex}=${wTex}` });
    } else {
      const negBTex = cLatex(cNeg(B));
      const aTex = cLatex(A);
      const divTex = unitA ? negBTex : `\\dfrac{${negBTex}}{${aTex}}`;
      const opShowsAnswer = showsAnswerOrTrivial(divTex, wExpected, wKind);
      const op = opShowsAnswer ? equationBeforeIsolateLatex : divTex;
      steps.push({
        title: `${pfx}Isolo ${powerPlain}`,
        prompt: unitA
          ? `Porto il termine noto al secondo membro cambiandolo di segno per isolare ${powerPlain}.`
          : `Porto il termine noto al secondo membro cambiandolo di segno e divido per il coefficiente di ${powerPlain}.`,
        kind: wKind,
        expected: wExpected,
        formula: `${powerTex}=\\dfrac{-B}{A}`,
        formulaLabel: 'ISOLAMENTO DELLA POTENZA',
        operationLatex: op,
        solvedLeftLatex: powerTex,
        progressLatex: opShowsAnswer ? `${powerTex}=${wTex}` : formulaWithResultLatex(powerTex, divTex, wTex),
        noSegment: true,
      });
    }
  }

  // Passo 2: forma trigonometrica di w = ρ·(cos θ + i·sin θ)
  const polar = exactPolarOfComplex(w);
  if (!polar) return null;
  const { rho2, rho, tau } = polar;
  const nonTrivialComplexW = !isCReal(w) && !fEq(w.re, f(Q0));
  if (nonTrivialComplexW) {
    const reTex = fLatex(w.re), imTex = fLatex(w.im);
    const modOp = `\\sqrt{\\left(${reTex}\\right)^{2}+\\left(${imTex}\\right)^{2}}`;
    if (!sameDisplayMath(modOp, fLatex(rho))) {
      steps.push({
        title: `${pfx}Modulo ρ del termine noto`,
        prompt: 'Calcolo il modulo ρ = √(a² + b²) del numero complesso al secondo membro.',
        kind: 'number',
        expected: fText(rho),
        formula: '\\rho=\\sqrt{\\operatorname{Re}(w)^{2}+\\operatorname{Im}(w)^{2}}',
        formulaLabel: 'MODULO NEL PIANO DI GAUSS',
        operationLatex: modOp,
        solvedLeftLatex: '\\rho',
        progressLatex: formulaWithResultLatex('\\rho', modOp, fLatex(rho)),
        noSegment: true,
      });
    }
    const polarContext = `${wTex}=${fLatex(rho)}\\left(\\cos\\theta+\\mathrm{i}\\sin\\theta\\right)`;
    steps.push({
      title: `${pfx}Argomento principale θ (multiplo di π)`,
      prompt: 'Individuo il quadrante di w, esprimo l’argomento principale θ (tra 0 e 2π) come multiplo di π e scrivo il coefficiente numerico.',
      kind: 'number',
      expected: qText(tau),
      formula: `\\cos\\theta=\\dfrac{${reTex}}{${fLatex(rho)}},\\quad \\sin\\theta=\\dfrac{${imTex}}{${fLatex(rho)}}`,
      formulaLabel: 'ARGOMENTO PRINCIPALE',
      operationLatex: polarContext,
      solvedLeftLatex: '\\theta/\\pi',
      progressLatex: `\\theta=${piMultipleLatex(tau)}`,
      noSegment: true,
    });
  } else {
    const thetaTex = piMultipleLatex(tau);
    guides.push({
      text: `Scrivo ${wTex} in forma trigonometrica con modulo ρ = ${fText(rho)} e argomento principale θ.`,
      latex: `\\rho=${fLatex(rho)},\\qquad \\theta=${thetaTex}`,
    });
  }

  // Passo 3: radice n-esima reale positiva del modulo r = ⁿ√ρ
  let rMod: Field | null = null;
  let rModTex = '';
  try {
    rMod = fRoot(rho, n);
    rModTex = fLatex(rMod);
  } catch {
    // es. ρ = √2 con n = 8 (2n = 16 > 12): resta simbolico ⁿ√ρ nel ramo trigonometrico
    rMod = null;
    rModTex = `\\sqrt[${n}]{${fLatex(rho)}}`;
  }
  if (rMod) {
    const radOp = n === 2 ? `\\sqrt{${fLatex(rho)}}` : `\\sqrt[${n}]{${fLatex(rho)}}`;
    if (!fEq(rho, f(Q1)) && !sameDisplayMath(radOp, rModTex)) {
      steps.push({
        title: `${pfx}Modulo delle radici`,
        prompt: `Estraggo la radice reale positiva di indice ${n} del modulo ρ.`,
        kind: 'number',
        expected: fText(rMod),
        formula: `r=\\sqrt[${n}]{\\rho}`,
        formulaLabel: 'FORMULA DI DE MOIVRE',
        operationLatex: radOp,
        solvedLeftLatex: 'r',
        progressLatex: formulaWithResultLatex('r', radOp, rModTex),
        noSegment: true,
      });
    } else {
      guides.push({
        text: fEq(rho, f(Q1))
          ? 'Il modulo delle radici è r = 1.'
          : `Il modulo comune delle ${n} radici complesse è r = ⁿ√ρ.`,
        latex: `r=${rModTex}`,
      });
    }
  } else {
    guides.push({
      text: `Il modulo comune delle ${n} radici complesse è r = ⁿ√ρ.`,
      latex: `r=${rModTex}`,
    });
  }

  // Passo 4: verifica se TUTTI gli n angoli φ_k = (τ + 2k)/n · π sono notevoli e rappresentabili in ComplexField
  const angles: Q[] = Array.from({ length: n }, (_, k) => div(add(tau, q(2 * k)), q(n)));
  const algebraicU: ComplexField[] = [];
  let allAlgebraic = rMod !== null;
  if (allAlgebraic && rMod) {
    for (let k = 0; k < n; k++) {
      const trig = notableTrigAtPiMultiple(angles[k]);
      if (!trig) {
        allAlgebraic = false;
        break;
      }
      try {
        const rePart = fMul(rMod, trig.cos);
        const imPart = fMul(rMod, trig.sin);
        const uVal = complex(rePart, imPart);
        if (!cEq(cPow(uVal, n), w)) {
          allAlgebraic = false;
          break;
        }
        algebraicU.push(uVal);
      } catch {
        allAlgebraic = false;
        break;
      }
    }
  }

  const deMoivreFormula = `${pureVar ? sym : 'u'}_{k+1}=r\\left(\\cos\\dfrac{\\theta+2k\\pi}{${n}}+\\mathrm{i}\\sin\\dfrac{\\theta+2k\\pi}{${n}}\\right),\\quad k=0,\\ldots,${n - 1}`;

  if (allAlgebraic && rMod) {
    const finalRoots: ComplexField[] = [];
    const wrapR = !zero(rMod.a) && !zero(rMod.b) ? `\\left(${rModTex}\\right)` : rModTex;
    for (let k = 0; k < n; k++) {
      const idx = rootOffset + k + 1;
      const phiTex = piMultipleLatex(angles[k]);
      const unitTrigTex = `\\cos\\!\\left(${phiTex}\\right)+\\mathrm{i}\\sin\\!\\left(${phiTex}\\right)`;
      const trigOp = fEq(rMod, f(Q1)) ? unitTrigTex : `${wrapR}\\left(${unitTrigTex}\\right)`;
      const uVal = algebraicU[k];
      if (pureVar) {
        const rootStep: Step = {
          title: `${pfx}Calcolo ${sym}${unicodeSubscript(idx)} (k = ${k})`,
          prompt: `Applico la formula di De Moivre per k = ${k} (angolo ${phiTex === '0' ? '0' : `φ${unicodeSubscript(k + 1)}`}) e scrivo la radice in forma algebrica.`,
          kind: 'complex',
          expected: cText(uVal),
          formula: deMoivreFormula,
          formulaLabel: 'RADICI N-ESIME DI DE MOIVRE',
          operationLatex: trigOp,
          solvedLeftLatex: `${sym}_{${idx}}`,
          progressLatex: formulaWithResultLatex(`${sym}_{${idx}}`, trigOp, cLatex(uVal)),
          noSegment: true,
        };
        if (k === 0 && guides.length) {
          rootStep.guideBefore = [...guides.splice(0)];
        }
        steps.push(rootStep);
        finalRoots.push(uVal);
      } else {
        const uLabel = `u_{${k + 1}}`;
        const uStep: Step = {
          title: `${pfx}Radice ausiliaria u${unicodeSubscript(k + 1)} (k = ${k})`,
          prompt: `Applico la formula di De Moivre per k = ${k} per trovare il valore di ${basePlain}.`,
          kind: 'complex',
          expected: cText(uVal),
          formula: deMoivreFormula,
          formulaLabel: 'RADICI N-ESIME DI DE MOIVRE',
          operationLatex: trigOp,
          solvedLeftLatex: uLabel,
          progressLatex: `${baseTex}=${cLatex(uVal)}`,
          noSegment: true,
        };
        if (k === 0 && guides.length) {
          uStep.guideBefore = [...guides.splice(0)];
        }
        steps.push(uStep);
        const xVal = cDiv(cAdd(uVal, cNeg(qShift)), complex(f(p)));
        const linEqTex = `${baseInnerTex}=${cLatex(uVal)}`;
        steps.push({
          title: `${pfx}Calcolo ${sym}${unicodeSubscript(idx)}`,
          prompt: `Isolo ${sym} dall’equazione lineare ottenuta per k = ${k}.`,
          kind: 'complex',
          expected: cText(xVal),
          operationLatex: linEqTex,
          solvedLeftLatex: `${sym}_{${idx}}`,
          progressLatex: `${sym}_{${idx}}=${cLatex(xVal)}`,
          noSegment: true,
        });
        finalRoots.push(xVal);
      }
    }
    return { steps, guides, algebraicRoots: finalRoots, trigonometricRows: null };
  }

  // Ramo trigonometrico di De Moivre (es. x^5 - 1 = 0, x^5 + 32 = 0, 2x^8 - 3 = 0):
  // chiediamo gli angoli esatti φ_k / π = (τ + 2k)/n con calcoli razionali reali!
  const trigRows: string[] = [];
  const wrapR = rMod && fEq(rMod, f(Q1)) ? '' : `${rMod && !zero(rMod.a) && !zero(rMod.b) ? `\\left(${rModTex}\\right)` : rModTex}`;
  const tauTex = piMultipleLatex(tau);
  for (let k = 0; k < n; k++) {
    const idx = rootOffset + k + 1;
    const alphaK = angles[k];
    const phiTex = piMultipleLatex(alphaK);
    const phiAngleOp = `\\varphi_{${k + 1}}=\\dfrac{${tauTex}+2\\cdot ${k}\\pi}{${n}}`;
    const rootExprTex = (() => {
      const trig = notableTrigAtPiMultiple(alphaK);
      if (trig && rMod) {
        try {
          const exactVal = complex(fMul(rMod, trig.cos), fMul(rMod, trig.sin));
          const shifted = pureVar ? exactVal : cDiv(cAdd(exactVal, cNeg(qShift)), complex(f(p)));
          return `${sym}_{${idx}}=${cLatex(shifted)}`;
        } catch {
          // fallback alla forma trigonometrica
        }
      }
      const cleanU = wrapR ? `${wrapR}\\left(\\cos\\!\\left(${phiTex}\\right)+\\mathrm{i}\\sin\\!\\left(${phiTex}\\right)\\right)` : `\\cos\\!\\left(${phiTex}\\right)+\\mathrm{i}\\sin\\!\\left(${phiTex}\\right)`;
      if (pureVar) return `${sym}_{${idx}}=${cleanU}`;
      const negQ = cNeg(qShift);
      const negQTex = isCZero(negQ) ? '' : (!isCReal(negQ) && !fEq(negQ.re, f(Q0))) ? `+\\left(${cLatex(negQ)}\\right)` : (cLatex(negQ).startsWith('-') ? cLatex(negQ) : `+${cLatex(negQ)}`);
      return eq(p, Q1)
        ? `${sym}_{${idx}}=${negQTex ? `${cleanU}${negQTex}` : cleanU}`
        : `${sym}_{${idx}}=\\dfrac{${cleanU}${negQTex}}{${qLatex(p)}}`;
    })();
    const angleStep: Step = {
      title: `${pfx}Angolo φ${unicodeSubscript(k + 1)} per k = ${k} (multiplo di π)`,
      prompt: `Calcolo l’angolo φ${unicodeSubscript(k + 1)} = (θ + 2kπ)/${n} per k = ${k}: lo esprimo come multiplo di π e scrivo il coefficiente numerico (scrivo 0 se l’angolo è nullo).`,
      kind: 'number',
      expected: qText(alphaK),
      formula: deMoivreFormula,
      formulaLabel: 'RADICI N-ESIME DI DE MOIVRE',
      operationLatex: phiAngleOp,
      solvedLeftLatex: `\\varphi_{${k + 1}}/\\pi`,
      progressLatex: `\\begin{gathered}\\varphi_{${k + 1}}=${phiTex}\\\\${rootExprTex}\\end{gathered}`,
      noSegment: true,
    };
    if (k === 0 && guides.length) {
      angleStep.guideBefore = [...guides.splice(0)];
    }
    steps.push(angleStep);
    trigRows.push(rootExprTex);
  }
  return { steps, guides, algebraicRoots: null, trigonometricRows: trigRows };
}

/** Risolve un'equazione di 1° o 2° grado con almeno un coefficiente non reale in ℂ. */
function solveComplexCoeffLowDegree(
  original: string,
  leftRaw: string,
  rightRaw: string,
  poly: CPoly,
  prepSteps: Step[],
  denInfo: ReturnType<typeof buildComplexDenominatorSteps>,
  varSym: string,
): Exercise | null {
  const tp = cTrim(poly);
  const deg = tp.length - 1;
  if (deg > 2) return null;
  const steps: Step[] = [...denInfo.steps, ...prepSteps];
  const pendingGuides: StepGuidance[] = [...denInfo.guides];

  const filterAndFinish = (family: string, candidates: ComplexField[]): Exercise => {
    const accepted: ComplexField[] = [];
    const finalGuide: StepGuidance[] = [];
    for (const cand of uniqueComplexRoots(candidates)) {
      const hitsDen = denInfo.allRestrictionPolys.some(den => denVanishesAtRoot(den, cand, tp));
      if (hitsDen) {
        finalGuide.push({
          text: 'Un valore trovato annulla un denominatore originale e va escluso.',
          latex: `${varSym}=${cLatex(cand)}\\quad\\text{da escludere}`,
        });
      } else {
        if (!verifyOriginalComplexExpr(leftRaw, rightRaw, cand)) {
          throw Error('Verifica esatta della soluzione complessa non riuscita.');
        }
        accepted.push(cand);
      }
    }
    if (pendingGuides.length && steps.length) {
      steps[0].guideBefore = [...pendingGuides, ...(steps[0].guideBefore || [])];
    }
    return {
      original,
      family,
      steps,
      answers: accepted.map(cText),
      answerLatex: accepted.map(cLatex),
      ...(varSym !== 'x' && accepted.length
        ? { solutionLatex: accepted.map((r, idx) => `${varSym}_{${idx + 1}}=${cLatex(r)}`).join('\\qquad ') }
        : {}),
      ...(accepted.length ? {} : { note: 'Nessuna soluzione complessa' }),
      ...(finalGuide.length ? { finalGuide } : {}),
    };
  };

  if (deg <= 0) {
    const isId = isCZero(tp[0]);
    const note = isId
      ? (denInfo.banned.length
          ? `Tutti i numeri complessi tranne: ${denInfo.banned.map(cText).join(', ')}.`
          : 'Tutti i numeri complessi')
      : 'Nessuna soluzione complessa';
    return { original, family: 'Equazione a coefficienti complessi', steps, answers: [], answerLatex: [], note };
  }

  if (deg === 1) {
    const A = tp[1], B = tp[0];
    const zRoot = cDiv(cNeg(B), A);
    const zKind: 'number' | 'complex' = isCReal(zRoot) ? 'number' : 'complex';
    const zExpected = isCReal(zRoot) ? fText(zRoot.re) : cText(zRoot);
    const nL = normalise(leftRaw), nR = normalise(rightRaw);
    const alreadyLinearSolved = !denInfo.steps.length && !prepSteps.length && (
      (nL === 'x' && showsAnswerOrTrivial(equationToLatex(rightRaw), zExpected, zKind)) ||
      (nR === 'x' && showsAnswerOrTrivial(equationToLatex(leftRaw), zExpected, zKind))
    );
    if (!alreadyLinearSolved) {
      const eqTex = !denInfo.steps.length && !prepSteps.length ? equationToLatex(original) : `${cpLatex(tp, varSym)}=0`;
      const divTex = cEq(A, C1) ? cLatex(cNeg(B)) : `\\dfrac{${cLatex(cNeg(B))}}{${cLatex(A)}}`;
      const trivialDiv = showsAnswerOrTrivial(divTex, zExpected, zKind);
      const op = trivialDiv ? eqTex : divTex;
      steps.push({
        title: `Isolo ${varSym}`,
        prompt: cEq(A, C1)
          ? `Porto il termine noto al secondo membro cambiandolo di segno.`
          : `Porto il termine noto al secondo membro cambiandolo di segno e divido in ℂ moltiplicando numeratore e denominatore per il coniugato del denominatore.`,
        kind: zKind,
        expected: zExpected,
        formula: `${varSym}=\\dfrac{-b}{a}`,
        formulaLabel: 'EQUAZIONE LINEARE IN ℂ',
        operationLatex: op,
        solvedLeftLatex: varSym,
        progressLatex: trivialDiv ? `${varSym}=${cLatex(zRoot)}` : formulaWithResultLatex(varSym, divTex, cLatex(zRoot)),
        noSegment: true,
      });
    }
    return filterAndFinish('Equazione di primo grado a coefficienti complessi', [zRoot]);
  }

  // Grado 2 con almeno un coefficiente complesso
  const A = tp[2], B = tp[1], C = tp[0];
  if (isCZero(C)) {
    // Spuria complessa: x·(A·x + B) = 0
    const root2 = cDiv(cNeg(B), A);
    const factored = `${varSym}\\left(${cpLatex([B, A], varSym)}\\right)=0`;
    pendingGuides.push({
      text: `Manca il termine noto: raccolgo ${varSym} a fattor comune e ottengo ${varSym}₁ = 0.`,
      latex: factored,
    });
    const factorEq = `${cpLatex([B, A], varSym)}=0`;
    steps.push({
      title: `Calcolo ${varSym}₂ complessa`,
      prompt: `Risolvo il fattore lineare ponendolo uguale a zero.`,
      kind: isCReal(root2) ? 'number' : 'complex',
      expected: isCReal(root2) ? fText(root2.re) : cText(root2),
      operationLatex: factorEq,
      solvedLeftLatex: `${varSym}_{2}`,
      progressLatex: `\\begin{gathered}${factored}\\\\${varSym}_{1}=0\\qquad ${varSym}_{2}=${cLatex(root2)}\\end{gathered}`,
      noSegment: true,
    });
    return filterAndFinish('Equazione di secondo grado spuria a coefficienti complessi', [C0, root2]);
  }
  if (isCZero(B)) {
    // Pura complessa: A·x^2 + C = 0
    const w = cDiv(cNeg(C), A);
    const deMoivre = buildDeMoivreRootSteps({
      n: 2,
      w,
      p: Q1,
      qShift: C0,
      alreadyIsolated: false,
      equationBeforeIsolateLatex: `${cpLatex(tp, varSym)}=0`,
      A,
      B: C,
      varSymbol: varSym,
    });
    if (deMoivre?.algebraicRoots) {
      pendingGuides.push(...deMoivre.guides);
      steps.push(...deMoivre.steps);
      return filterAndFinish('Equazione di secondo grado pura a coefficienti complessi', deMoivre.algebraicRoots);
    }
  }
  // Quadratica completa: Δ = B^2 - 4AC
  const delta = cAdd(cMul(B, B), cNeg(cMul(complex(f(q(4))), cMul(A, C))));
  let sqrtDelta: ComplexField;
  try {
    sqrtDelta = isCZero(delta) ? C0 : cRoot(delta, 2);
  } catch {
    return null;
  }
  const aTex = cLatex(A), bTex = cLatex(B), cTex = cLatex(C);
  const deltaOp = `\\left(${bTex}\\right)^{2}-4\\cdot\\left(${aTex}\\right)\\cdot\\left(${cTex}\\right)`;
  pendingGuides.push({
    text: 'Dalla forma normale individuo i coefficienti complessi con il loro segno.',
    latex: `\\begin{gathered}${cpLatex(tp, varSym)}=0\\\\a=${aTex},\\quad b=${bTex},\\quad c=${cTex}\\end{gathered}`,
  });
  steps.push({
    title: 'Calcolo il delta',
    prompt: 'Calcolo il discriminante Δ = b² − 4ac sostituendo i coefficienti complessi (ricordando che i² = −1).',
    kind: isCReal(delta) ? 'number' : 'complex',
    expected: isCReal(delta) ? fText(delta.re) : cText(delta),
    formula: '\\Delta=b^{2}-4ac',
    formulaLabel: 'FORMULA DI RIFERIMENTO',
    operationLatex: deltaOp,
    solvedLeftLatex: '\\Delta',
    progressLatex: `\\Delta=${deltaOp}=${cLatex(delta)}`,
    noSegment: true,
  });
  const twoA = cMul(complex(f(q(2))), A);
  const minusB = cNeg(B);
  const r1 = cDiv(cAdd(minusB, sqrtDelta), twoA);
  const r2 = cDiv(cAdd(minusB, cNeg(sqrtDelta)), twoA);
  const rootFormula = `${varSym}_{1,2}=\\dfrac{-b\\pm\\sqrt{\\Delta}}{2a}`;
  const sqrtTex = isCZero(delta) ? '0' : `\\sqrt{${cLatex(delta)}}`;
  const op1 = `\\dfrac{-\\left(${bTex}\\right)+${sqrtTex}}{2\\cdot\\left(${aTex}\\right)}`;
  steps.push({
    title: `Calcolo ${varSym}₁ complessa`,
    prompt: isCZero(delta)
      ? 'Il discriminante vale zero: calcolo l’unica soluzione doppia −b/(2a).'
      : 'Applico la formula risolutiva con il segno più e scrivo il risultato in forma algebrica a + bi.',
    kind: isCReal(r1) ? 'number' : 'complex',
    expected: isCReal(r1) ? fText(r1.re) : cText(r1),
    formula: rootFormula,
    formulaLabel: 'FORMULA DI RIFERIMENTO',
    operationLatex: op1,
    solvedLeftLatex: `${varSym}_{1}`,
    progressLatex: formulaWithResultLatex(`${varSym}_{1}`, op1, cLatex(r1)),
    noSegment: true,
  });
  if (!cEq(r1, r2)) {
    const op2 = `\\dfrac{-\\left(${bTex}\\right)-${sqrtTex}}{2\\cdot\\left(${aTex}\\right)}`;
    steps.push({
      title: `Calcolo ${varSym}₂ complessa`,
      prompt: 'Applico la formula risolutiva con il segno meno e scrivo la seconda soluzione.',
      kind: isCReal(r2) ? 'number' : 'complex',
      expected: isCReal(r2) ? fText(r2.re) : cText(r2),
      formula: rootFormula,
      formulaLabel: 'FORMULA DI RIFERIMENTO',
      operationLatex: op2,
      solvedLeftLatex: `${varSym}_{2}`,
      progressLatex: formulaWithResultLatex(`${varSym}_{2}`, op2, cLatex(r2)),
      noSegment: true,
    });
  }
  return filterAndFinish('Equazione di secondo grado a coefficienti complessi', cEq(r1, r2) ? [r1] : [r1, r2]);
}

/** Risolve un polinomio razionale P(x) = 0 di grado 2..6 in ℂ (quadratica,
 * trinomia/biquadratica, raccoglimento o Ruffini) restituendo passi numerici/complessi. */
function solveRationalPolyInComplex(poly: Poly, varSym: string, prefix = '', rootOffset = 0): {
  steps: Step[];
  guides: StepGuidance[];
  roots: ComplexField[];
  trigonometricRows?: string[];
  family: string;
} | null {
  const tp = trim([...poly]);
  const deg = tp.length - 1;
  const pfx = prefix ? `${prefix} · ` : '';
  if (deg <= 0) return null;
  if (deg === 1) {
    const a1 = tp[1], a0 = tp[0];
    const r = div(neg(a0), a1);
    const eqTex = `${polyLatex(tp).replace(/x/g, varSym)}=0`;
    if (eq(a1, Q1) && zero(a0)) {
      return { steps: [], guides: [{ text: `Dal fattore lineare ottengo ${varSym} = 0.`, latex: `${varSym}=0` }], roots: [C0], family: 'Equazione di primo grado nei numeri complessi' };
    }
    const rawDiv = `\\dfrac{${qLatex(neg(a0))}}{${qLatex(a1)}}`;
    const divOp = abs(a1.n) === a1.d || showsAnswerOrTrivial(rawDiv, qText(r), 'number') ? eqTex : rawDiv;
    return {
      steps: [{
        title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 1)}`,
        prompt: `Isolo ${varSym} nell’equazione lineare.`,
        kind: 'number',
        expected: qText(r),
        operationLatex: divOp,
        solvedLeftLatex: `${varSym}_{${rootOffset + 1}}`,
        progressLatex: `${varSym}_{${rootOffset + 1}}=${qLatex(r)}`,
        noSegment: true,
      }],
      guides: [],
      roots: [complex(f(r))],
      family: 'Equazione di primo grado nei numeri complessi',
    };
  }

  const nonZero = tp.map((v, idx) => (!zero(v) ? idx : -1)).filter(idx => idx >= 0);

  // Monomia a·x^n = 0
  if (nonZero.length === 1) {
    return {
      steps: [],
      guides: [{ text: 'Una potenza con coefficiente non nullo vale zero solo per base nulla.', latex: `${polyLatex(tp).replace(/x/g, varSym)}=0\\implies ${varSym}=0` }],
      roots: [C0],
      family: 'Equazione monomia nei numeri complessi',
    };
  }

  // Raccoglimento x^m · Q(x) = 0 (m >= 1)
  if (nonZero[0] >= 1) {
    const m = nonZero[0];
    const quotient = trim(tp.slice(m));
    const commonLatex = m === 1 ? varSym : `${varSym}^{${m}}`;
    const commonPlain = m === 1 ? varSym : `${varSym}^${m}`;
    const pTools = { parse, q, add, neg, mul, div, qText };
    const expectedQuotient = simplePolynomialText(readSimplePolynomial(polyString(quotient), pTools), pTools).replace(/x/g, varSym);
    const factored = `${commonLatex}\\left(${polyLatex(quotient).replace(/x/g, varSym)}\\right)=0`;
    const steps: Step[] = [];
    if (varSym === 'x') {
      steps.push({
        title: `${pfx}Raccoglimento a fattor comune`,
        prompt: `Manca il termine noto: raccolgo ${commonPlain} a fattor comune. Divido ogni termine per ${commonPlain} e scrivo il polinomio che resta nella parentesi.`,
        kind: 'polynomial',
        expected: expectedQuotient,
        operationLatex: `\\dfrac{${polyLatex(tp)}}{${commonLatex}}`,
        solvedLeftLatex: `\\dfrac{${polyLatex(tp)}}{${commonLatex}}`,
        formula: `${polyLatex(tp)}=0`,
        formulaLabel: 'EQUAZIONE RIDOTTA',
        progressLatex: `\\begin{gathered}${factored}\\\\x_{${rootOffset + 1}}=0\\qquad ${polyLatex(quotient)}=0\\end{gathered}`,
        noSegment: true,
      });
    }
    const inner = solveRationalPolyInComplex(quotient, varSym, prefix || 'Fattore in parentesi', rootOffset + 1);
    if (!inner) return null;
    if (inner.guides.length && inner.steps.length) {
      inner.steps[0].guideBefore = [...inner.guides, ...(inner.steps[0].guideBefore || [])];
    }
    if (inner.trigonometricRows) {
      return {
        steps: [...steps, ...inner.steps],
        guides: varSym !== 'x' ? [{ text: `Raccolgo ${commonPlain} a fattor comune: ottengo ${varSym}₁ = 0 e risolvo il fattore in parentesi.`, latex: factored }] : [],
        roots: [],
        trigonometricRows: [`${varSym}_{${rootOffset + 1}}=0`, ...inner.trigonometricRows],
        family: 'Equazione scomponibile per raccoglimento nei numeri complessi',
      };
    }
    return {
      steps: [...steps, ...inner.steps],
      guides: varSym !== 'x' ? [{ text: `Raccolgo ${commonPlain} a fattor comune: ottengo ${varSym}₁ = 0 e risolvo il fattore in parentesi.`, latex: factored }] : [],
      roots: uniqueComplexRoots([C0, ...inner.roots]),
      family: 'Equazione scomponibile per raccoglimento nei numeri complessi',
    };
  }

  // Binomia pura a·x^n + c = 0 (n >= 2)
  if (nonZero.length === 2 && nonZero[0] === 0 && nonZero[1] === deg) {
    const a = tp[deg], c = tp[0];
    const rhs = div(neg(c), a);
    if (deg === 2) {
      const steps: Step[] = [];
      const guides: StepGuidance[] = [];
      const eqTex = `${polyLatex(tp).replace(/x/g, varSym)}=0`;
      if (!eq(a, Q1)) {
        const divTex = `\\dfrac{${qLatex(neg(c))}}{${qLatex(a)}}`;
        const op = showsAnswerOrTrivial(divTex, qText(rhs), 'number') ? eqTex : divTex;
        steps.push({
          title: `${pfx}Isolo ${varSym}²`,
          prompt: `Isolo ${varSym}² portando il termine noto a destra e dividendo per il coefficiente.`,
          kind: 'number',
          expected: qText(rhs),
          operationLatex: op,
          solvedLeftLatex: `${varSym}^{2}`,
          progressLatex: `${varSym}^{2}=${qLatex(rhs)}`,
          noSegment: true,
        });
      } else {
        guides.push({ text: `Isolo ${varSym}² portando il termine noto al secondo membro.`, latex: `${varSym}^{2}=${qLatex(rhs)}` });
      }
      if (rhs.n < 0n) {
        const im = fSqrt(f(neg(rhs)));
        const r1 = complex(f(Q0), im), r2 = complex(f(Q0), fNeg(im));
        const op1 = `\\sqrt{${qLatex(rhs)}}`, op2 = `-\\sqrt{${qLatex(rhs)}}`;
        steps.push(
          {
            title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 1)} complessa`,
            prompt: 'Estraggo la radice quadrata con il segno più usando i (con i² = −1).',
            kind: 'complex',
            expected: cText(r1),
            operationLatex: op1,
            solvedLeftLatex: `${varSym}_{${rootOffset + 1}}`,
            progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 1}}`, op1, cLatex(r1)),
            noSegment: true,
          },
          {
            title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 2)} complessa`,
            prompt: 'Scrivo la soluzione coniugata opposta con il segno meno.',
            kind: 'complex',
            expected: cText(r2),
            operationLatex: op2,
            solvedLeftLatex: `${varSym}_{${rootOffset + 2}}`,
            progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 2}}`, op2, cLatex(r2)),
            noSegment: true,
          },
        );
        if (guides.length) steps[0].guideBefore = [...guides, ...(steps[0].guideBefore || [])];
        return { steps, guides: [], roots: [r1, r2], family: 'Equazione di secondo grado pura nei numeri complessi' };
      }
      const r1 = fSqrt(f(rhs)), r2 = fNeg(r1);
      const op1 = `\\sqrt{${qLatex(rhs)}}`, op2 = `-\\sqrt{${qLatex(rhs)}}`;
      const irred = sameDisplayMath(op1, fLatex(r1));
      const ctx = `${varSym}^{2}=${qLatex(rhs)}`;
      steps.push(
        {
          title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 1)}`,
          prompt: 'Estraggo la radice quadrata positiva.',
          kind: 'number',
          expected: fText(r1),
          operationLatex: irred ? ctx : op1,
          solvedLeftLatex: `${varSym}_{${rootOffset + 1}}`,
          progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 1}}`, op1, fLatex(r1)),
          noSegment: true,
        },
        {
          title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 2)}`,
          prompt: 'Scrivo la soluzione opposta con il segno meno.',
          kind: 'number',
          expected: fText(r2),
          operationLatex: irred ? ctx : op2,
          solvedLeftLatex: `${varSym}_{${rootOffset + 2}}`,
          progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 2}}`, op2, fLatex(r2)),
          noSegment: true,
        },
      );
      if (guides.length) steps[0].guideBefore = [...guides, ...(steps[0].guideBefore || [])];
      return { steps, guides: [], roots: [complex(r1), complex(r2)], family: 'Equazione di secondo grado pura nei numeri complessi' };
    }

    const dm = buildDeMoivreRootSteps({
      n: deg,
      w: complex(f(rhs)),
      p: Q1,
      qShift: C0,
      alreadyIsolated: false,
      equationBeforeIsolateLatex: `${polyLatex(tp).replace(/x/g, varSym)}=0`,
      A: complex(f(a)),
      B: complex(f(c)),
      labelPrefix: prefix,
      rootIndexOffset: rootOffset,
      varSymbol: varSym,
    });
    if (!dm) return null;
    if (dm.guides.length && dm.steps.length) {
      dm.steps[0].guideBefore = [...dm.guides, ...(dm.steps[0].guideBefore || [])];
    }
    if (dm.trigonometricRows) {
      return {
        steps: dm.steps,
        guides: [],
        roots: [],
        trigonometricRows: dm.trigonometricRows,
        family: `Binomio complesso di grado ${deg} (forma trigonometrica)`,
      };
    }
    if (!dm.algebraicRoots) return null;
    return {
      steps: dm.steps,
      guides: [],
      roots: dm.algebraicRoots,
      family: `Binomio complesso di grado ${deg}`,
    };
  }

  // Quadratica completa a coefficienti razionali in ℂ
  if (deg === 2) {
    const a = tp[2], b = tp[1], c = tp[0];
    const D = sub(mul(b, b), mul(q(4), mul(a, c)));
    const aTex = qLatex(a), bTex = qLatex(b), cTex = qLatex(c);
    const deltaOp = `\\left(${bTex}\\right)^{2}-4\\cdot\\left(${aTex}\\right)\\cdot\\left(${cTex}\\right)`;
    const steps: Step[] = [{
      title: `${pfx}Calcolo il delta`,
      prompt: 'Calcolo il discriminante sostituendo a, b e c nella formula e scrivo il risultato esatto.',
      kind: 'number',
      expected: qText(D),
      formula: '\\Delta=b^{2}-4ac',
      formulaLabel: 'FORMULA DI RIFERIMENTO',
      operationLatex: deltaOp,
      solvedLeftLatex: '\\Delta',
      progressLatex: `\\Delta=${deltaOp}=${qLatex(D)}`,
      guideBefore: [{
        text: 'Dalla forma normale individuo i coefficienti con il loro segno.',
        latex: `\\begin{gathered}${polyLatex(tp).replace(/x/g, varSym)}=0\\\\a=${aTex},\\quad b=${bTex},\\quad c=${cTex}\\end{gathered}`,
      }],
      noSegment: true,
    }];
    if (D.n < 0n) {
      const posD = neg(D);
      const sqrtPos = fSqrt(f(posD));
      const re = f(div(neg(b), mul(q(2), a)));
      const im = fDiv(sqrtPos, f(mul(q(2), a)));
      const r1 = complex(re, im), r2 = complex(re, fNeg(im));
      const op1 = `\\dfrac{${qLatex(neg(b))}+\\mathrm{i}\\sqrt{${qLatex(posD)}}}{2\\cdot(${aTex})}`;
      const op2 = `\\dfrac{${qLatex(neg(b))}-\\mathrm{i}\\sqrt{${qLatex(posD)}}}{2\\cdot(${aTex})}`;
      const rem = `${varSym}_{1,2}=\\dfrac{-b\\pm\\mathrm{i}\\sqrt{-\\Delta}}{2a}`;
      steps.push(
        {
          title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 1)} complessa`,
          prompt: 'Uso la formula con il segno più e scrivo il numero complesso usando i.',
          kind: 'complex',
          expected: cText(r1),
          formula: rem,
          formulaLabel: 'FORMULA DI RIFERIMENTO',
          operationLatex: op1,
          solvedLeftLatex: `${varSym}_{${rootOffset + 1}}`,
          progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 1}}`, op1, cLatex(r1)),
          noSegment: true,
        },
        {
          title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 2)} complessa`,
          prompt: 'Uso la formula con il segno meno e scrivo la soluzione coniugata.',
          kind: 'complex',
          expected: cText(r2),
          formula: rem,
          formulaLabel: 'FORMULA DI RIFERIMENTO',
          operationLatex: op2,
          solvedLeftLatex: `${varSym}_{${rootOffset + 2}}`,
          progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 2}}`, op2, cLatex(r2)),
          noSegment: true,
        },
      );
      return { steps, guides: [], roots: [r1, r2], family: 'Equazione di secondo grado nei numeri complessi' };
    }
    const sqrtD = fSqrt(f(D));
    const twoA = f(mul(q(2), a)), minusB = f(neg(b));
    const r1 = fDiv(fAdd(minusB, sqrtD), twoA), r2 = fDiv(fAdd(minusB, fNeg(sqrtD)), twoA);
    const op1 = `\\dfrac{${qLatex(neg(b))}+\\sqrt{${qLatex(D)}}}{2\\cdot(${aTex})}`;
    const rem = `${varSym}_{1,2}=\\dfrac{-b\\pm\\sqrt{\\Delta}}{2a}`;
    steps.push({
      title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 1)}`,
      prompt: 'Uso la formula con il segno più.',
      kind: 'number',
      expected: fText(r1),
      formula: rem,
      formulaLabel: 'FORMULA DI RIFERIMENTO',
      operationLatex: op1,
      solvedLeftLatex: `${varSym}_{${rootOffset + 1}}`,
      progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 1}}`, op1, fLatex(r1)),
      noSegment: true,
    });
    if (!fEq(r1, r2)) {
      const op2 = `\\dfrac{${qLatex(neg(b))}-\\sqrt{${qLatex(D)}}}{2\\cdot(${aTex})}`;
      steps.push({
        title: `${pfx}Calcolo ${varSym}${unicodeSubscript(rootOffset + 2)}`,
        prompt: 'Uso la formula con il segno meno.',
        kind: 'number',
        expected: fText(r2),
        formula: rem,
        formulaLabel: 'FORMULA DI RIFERIMENTO',
        operationLatex: op2,
        solvedLeftLatex: `${varSym}_{${rootOffset + 2}}`,
        progressLatex: formulaWithResultLatex(`${varSym}_{${rootOffset + 2}}`, op2, fLatex(r2)),
        noSegment: true,
      });
    }
    return {
      steps,
      guides: [],
      roots: fEq(r1, r2) ? [complex(r1)] : [complex(r1), complex(r2)],
      family: 'Equazione di secondo grado nei numeri complessi',
    };
  }

  // Trinomia / biquadratica in ℂ: a·x^(2k) + b·x^k + c = 0 (2 <= k <= 6)
  if (deg % 2 === 0 && deg <= 12) {
    const k = deg / 2;
    const isTrinomial = !tp.some((v, idx) => !zero(v) && idx !== 0 && idx !== k && idx !== deg);
    if (isTrinomial) {
      const quadT = solveRationalPolyInComplex([tp[0], tp[k], tp[deg]], 't', 'Equazione in t', 0);
      if (quadT) {
        const tSteps = quadT.steps.map((s, idx) => idx === 0 ? {
          ...s,
          guideBefore: [
            { text: `Pongo t = ${varSym}${unicodeSuperscript(k)} per ricondurre l’equazione al secondo grado in ℂ.`, latex: `t=${varSym}^{${k}}` },
            ...(s.guideBefore || []),
          ],
        } : s);
        const allRoots: ComplexField[] = [];
        const branchRows: string[] = [];
        let producedCount = 0;
        let hasTrig = false;
        let allOk = true;
        for (let i = 0; i < quadT.roots.length; i++) {
          const tVal = quadT.roots[i];
          if (k === 2) {
            // x^2 = tVal: radici quadrate in ComplexField se rappresentabili
            try {
              const rPos = isCZero(tVal) ? C0 : cRoot(tVal, 2);
              const rNeg = cNeg(rPos);
              const idx1 = rootOffset + producedCount + 1;
              if (isCZero(tVal)) {
                allRoots.push(C0);
                branchRows.push(`${varSym}_{${idx1}}=0`);
                producedCount += 1;
              } else {
                const tTex = cLatex(tVal);
                const op1 = `\\sqrt{${tTex}}`, op2 = `-\\sqrt{${tTex}}`;
                const posKind: 'number' | 'complex' = isCReal(rPos) ? 'number' : 'complex';
                const posExp = isCReal(rPos) ? fText(rPos.re) : cText(rPos);
                const irred = showsAnswerOrTrivial(op1, posExp, posKind);
                const ctx = `${varSym}^{2}=${tTex}`;
                tSteps.push(
                  {
                    title: `Ritorno a ${varSym} (t${unicodeSubscript(i + 1)}) · ${varSym}${unicodeSubscript(idx1)}`,
                    prompt: `Estraggo la prima radice da ${varSym}² = t${unicodeSubscript(i + 1)} nei numeri complessi.`,
                    kind: isCReal(rPos) ? 'number' : 'complex',
                    expected: isCReal(rPos) ? fText(rPos.re) : cText(rPos),
                    operationLatex: irred ? ctx : op1,
                    solvedLeftLatex: `${varSym}_{${idx1}}`,
                    progressLatex: formulaWithResultLatex(`${varSym}_{${idx1}}`, op1, cLatex(rPos)),
                    guideBefore: [{ text: `Torno a ${varSym} ponendo ${varSym}² = t${unicodeSubscript(i + 1)}.`, latex: ctx }],
                    noSegment: true,
                  },
                  {
                    title: `Ritorno a ${varSym} (t${unicodeSubscript(i + 1)}) · ${varSym}${unicodeSubscript(idx1 + 1)}`,
                    prompt: 'Scrivo la radice opposta con il segno meno.',
                    kind: isCReal(rNeg) ? 'number' : 'complex',
                    expected: isCReal(rNeg) ? fText(rNeg.re) : cText(rNeg),
                    operationLatex: irred ? ctx : op2,
                    solvedLeftLatex: `${varSym}_{${idx1 + 1}}`,
                    progressLatex: formulaWithResultLatex(`${varSym}_{${idx1 + 1}}`, op2, cLatex(rNeg)),
                    noSegment: true,
                  },
                );
                allRoots.push(rPos, rNeg);
                branchRows.push(`${varSym}_{${idx1}}=${cLatex(rPos)}`, `${varSym}_{${idx1 + 1}}=${cLatex(rNeg)}`);
                producedCount += 2;
              }
              continue;
            } catch {
              // provo De Moivre sotto (es. tVal = (-1 ± i√3)/2)
            }
          }
          const dm = buildDeMoivreRootSteps({
            n: k,
            w: tVal,
            p: Q1,
            qShift: C0,
            alreadyIsolated: true,
            equationBeforeIsolateLatex: `${varSym}^{${k}}=${cLatex(tVal)}`,
            A: C1,
            B: cNeg(tVal),
            labelPrefix: `Ritorno a ${varSym} (t${unicodeSubscript(i + 1)})`,
            rootIndexOffset: rootOffset + producedCount,
            varSymbol: varSym,
          });
          if (!dm || (!dm.algebraicRoots && !dm.trigonometricRows)) {
            allOk = false;
            break;
          }
          if (dm.guides.length && dm.steps.length) {
            dm.steps[0].guideBefore = [...dm.guides, ...(dm.steps[0].guideBefore || [])];
          }
          tSteps.push(...dm.steps);
          if (dm.algebraicRoots) {
            for (const ar of dm.algebraicRoots) {
              producedCount += 1;
              allRoots.push(ar);
              branchRows.push(`${varSym}_{${rootOffset + producedCount}}=${cLatex(ar)}`);
            }
          } else if (dm.trigonometricRows) {
            hasTrig = true;
            branchRows.push(...dm.trigonometricRows);
            producedCount += dm.trigonometricRows.length;
          }
        }
        if (allOk) {
          return {
            steps: tSteps,
            guides: [],
            roots: hasTrig ? [] : uniqueComplexRoots(allRoots),
            ...(hasTrig ? { trigonometricRows: branchRows } : {}),
            family: k === 2
              ? 'Equazione biquadratica nei numeri complessi'
              : 'Equazione trinomia nei numeri complessi',
          };
        }
      }
    }
  }

  // Scomposizione con Ruffini (grado 3..6) fino a un quoziente di 2° grado risolvibile in ℂ
  if (deg <= 6) {
    let current = [...tp];
    let round = 0;
    const steps: Step[] = [];
    const foundRoots: ComplexField[] = [];
    while (current.length - 1 > 2) {
      let cand: Q | null = null;
      try {
        cand = rationalRoot(current);
      } catch {
        cand = null;
      }
      if (cand === null) return null;
      const trials = numericRootTrials(current, cand, round + 1);
      if (!trials) return null;
      round++;
      steps.push(...trials.map(s => varSym === 'x' ? s : {
        ...s,
        prompt: s.prompt.replace(/\bx=/g, `${varSym}=`),
        formula: s.formula?.replace(/x/g, varSym),
      }));
      const quotient = divideByLinear(current, cand);
      const factorTex = zero(cand) ? varSym : cand.n < 0n ? `(${varSym}+${qLatex(neg(cand))})` : `(${varSym}-${qLatex(cand)})`;
      const ruffiniGuides: StepGuidance[] = [{
        text: `Divido con la regola di Ruffini per ${factorTex}: abbasso il primo coefficiente del quoziente.`,
        latex: `q_{${quotient.length - 1}}=${qLatex(quotient[quotient.length - 1])}`,
      }];
      for (let i = quotient.length - 2; i >= 0; i--) {
        const expStr = unicodeSuperscript(i);
        const label = i === 0 ? 'termine noto' : i === 1 ? `coefficiente di ${varSym}` : `coefficiente di ${varSym}${expStr}`;
        const known = quotient.map((c, idx) => idx >= i ? c : Q0);
        if (zero(quotient[i + 1])) {
          ruffiniGuides.push({
            text: `Il prodotto nella colonna è zero: riporto direttamente il ${label} del quoziente.`,
            latex: `Q(${varSym})=${polyLatex(known).replace(/x/g, varSym)}${i > 0 ? '+\\cdots' : ''}`,
          });
          continue;
        }
        const op = `(${qLatex(current[i + 1])})+(${qLatex(cand)})\\cdot(${qLatex(quotient[i + 1])})`;
        const stepItem: Step = {
          title: `${pfx}Scomposizione ${round} · ${label}`,
          prompt: `Divido con Ruffini per ${factorTex} e calcolo il ${label} del quoziente.`,
          kind: 'number',
          expected: qText(quotient[i]),
          formula: `P(${varSym})=${polyLatex(current).replace(/x/g, varSym)}`,
          formulaLabel: 'REGOLA DI RUFFINI',
          operationLatex: op,
          solvedLeftLatex: `q_{${i}}`,
          progressLatex: `Q(${varSym})=${polyLatex(known).replace(/x/g, varSym)}${i > 0 ? '+\\cdots' : ''}`,
          noSegment: true,
        };
        if (ruffiniGuides.length) {
          stepItem.guideBefore = [...ruffiniGuides.splice(0)];
        }
        steps.push(stepItem);
      }
      foundRoots.push(complex(f(cand)));
      current = quotient;
    }
    const remSolved = solveRationalPolyInComplex(current, varSym, `${pfx}Fattore quadratico`.trim(), rootOffset + foundRoots.length);
    if (!remSolved) return null;
    return {
      steps: [...steps, ...remSolved.steps],
      guides: remSolved.guides,
      roots: uniqueComplexRoots([...foundRoots, ...remSolved.roots]),
      family: 'Equazione polinomiale scomponibile nei numeri complessi',
    };
  }
  return null;
}

function splitTopLevelProductFactors(expr: string): string[] {
  let s = normalise(expr).trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0, wraps = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') {
        depth--;
        if (depth === 0 && i < s.length - 1) { wraps = false; break; }
      }
    }
    if (wraps) s = s.slice(1, -1).trim();
    else break;
  }
  const factors: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth === 0 && ch === '/') return [s]; // non è un puro prodotto al livello superiore
    else if (depth === 0 && (ch === '+' || (ch === '-' && i > start && s[i - 1] !== '*' && s[i - 1] !== '^'))) {
      return [s];
    } else if (depth === 0 && ch === '*') {
      const part = s.slice(start, i).trim();
      if (part) factors.push(part);
      start = i + 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail) factors.push(tail);
  return factors;
}

type ComplexDenominatorInfo = ReturnType<typeof buildComplexDenominatorSteps>;

function trySolveZeroProductInComplex(
  original: string,
  prodRaw: string,
  varSym: string,
  denInfo: ComplexDenominatorInfo,
): Exercise | null {
  const rawFactors = splitTopLevelProductFactors(prodRaw);
  if (rawFactors.length < 2) return null;
  const varFactors: { raw: string; poly: CPoly }[] = [];
  for (const rf of rawFactors) {
    // Rimuove eventuale esponente positivo esterno (F)^m -> F
    let base = rf;
    const powMatch = /^\((.+)\)\^(\d+)$/.exec(rf);
    if (powMatch && Number(powMatch[2]) >= 1) base = powMatch[1];
    let rat: CRational;
    try {
      rat = parse(base, cRationalRing);
    } catch {
      return null;
    }
    if (cTrim(rat.den).length > 1 || rat.restrictions.some(r => cTrim(r).length > 1)) return null;
    const p = cTrim(rat.num);
    if (cpIsZero(p)) {
      const note = denInfo.banned.length
        ? `Tutti i numeri complessi tranne: ${denInfo.banned.map(cText).join(', ')}.`
        : 'Tutti i numeri complessi';
      return { original, family: 'Equazione fattorizzata nei numeri complessi', steps: [...denInfo.steps], answers: [], answerLatex: [], note };
    }
    if (p.length > 1) {
      if (!varFactors.some(old => cpSame(old.poly, p))) {
        varFactors.push({ raw: base, poly: p });
      }
    }
  }
  if (varFactors.length < 2) return null;

  const steps: Step[] = [...denInfo.steps];
  const guides: StepGuidance[] = [
    ...denInfo.guides,
    {
      text: 'Applico la legge di annullamento del prodotto: pongo uguale a zero ciascun fattore.',
      latex: varFactors.map(vf => `${cpLatex(vf.poly, varSym)}=0`).join('\\quad\\lor\\quad '),
    },
  ];
  const allAlgRoots: ComplexField[] = [];
  const allTrigRows: string[] = [];
  let hasTrig = false;

  for (let idx = 0; idx < varFactors.length; idx++) {
    const vf = varFactors[idx];
    const displayFactor = varSym === 'z' ? vf.raw.replace(/x/g, 'z') : vf.raw;
    const subEx = solveNumericComplexHigher(`${displayFactor}=0`)
      || (!vf.poly.some(c => !isCReal(c)) && vf.poly.length - 1 <= 2
          ? (() => {
              const rp = toRationalPoly(vf.poly);
              const sr = rp ? solveRationalPolyInComplex(rp, varSym, '', 0) : null;
              if (!sr) return null;
              return {
                original: `${displayFactor}=0`,
                family: sr.family,
                steps: sr.steps,
                answers: sr.roots.map(cText),
                answerLatex: sr.roots.map(cLatex),
                ...(sr.guides.length ? { finalGuide: sr.guides } : {}),
              } as Exercise;
            })()
          : null);
    if (!subEx) return null;
    const factorLabel = `Fattore ${idx + 1}`;
    const factorGuide: StepGuidance = {
      text: `Risolvo il fattore ${idx + 1}: uguaglio a zero l’espressione del fattore.`,
      latex: `${cpLatex(vf.poly, varSym)}=0`,
    };
    const mappedSteps = subEx.steps.map((s, sIdx) => ({
      ...s,
      title: `${factorLabel} · ${s.title}`,
      ...(sIdx === 0 ? { guideBefore: [...(idx === 0 ? guides : []), factorGuide, ...(s.guideBefore || [])] } : {}),
    }));
    if (!mappedSteps.length && idx === 0 && guides.length) {
      guides.push(factorGuide);
    } else if (!mappedSteps.length) {
      guides.push(factorGuide);
    } else {
      if (idx === 0) guides.length = 0;
      steps.push(...mappedSteps);
    }
    if (subEx.solutionRows?.length) {
      hasTrig = true;
      allTrigRows.push(...subEx.solutionRows);
    } else {
      for (const ans of subEx.answers) {
        try {
          const parsed = parse(ans, complexRing);
          allAlgRoots.push(parsed);
        } catch {
          return null;
        }
      }
    }
  }
  if (guides.length && steps.length) {
    steps[0].guideBefore = [...guides, ...(steps[0].guideBefore || [])];
  }
  const fullProdPoly = varFactors.reduce((acc, vf) => cpMul(acc, vf.poly), [C1] as CPoly);
  const finalGuide: StepGuidance[] = [];
  const acceptedAlg: ComplexField[] = [];
  for (const cand of uniqueComplexRoots(allAlgRoots)) {
    if (denInfo.allRestrictionPolys.some(d => denVanishesAtRoot(d, cand, fullProdPoly))) {
      finalGuide.push({
        text: 'Un valore trovato annulla un denominatore originale e va escluso.',
        latex: `${varSym}=${cLatex(cand)}\\quad\\text{da escludere}`,
      });
    } else {
      acceptedAlg.push(cand);
    }
  }
  if (hasTrig) {
    if (denInfo.allRestrictionPolys.length > 0) return null;
    const rows = [
      ...acceptedAlg.map((r, i) => `${varSym}_{${i + 1}}=${cLatex(r)}`),
      ...allTrigRows,
    ];
    return {
      original,
      family: 'Equazione fattorizzata nei numeri complessi',
      steps,
      answers: [],
      answerLatex: [],
      solutionRows: rows,
      solutionLatex: `\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`,
    };
  }
  return {
    original,
    family: 'Equazione fattorizzata nei numeri complessi',
    steps,
    answers: acceptedAlg.map(cText),
    answerLatex: acceptedAlg.map(cLatex),
    ...(varSym !== 'x' && acceptedAlg.length
      ? { solutionLatex: acceptedAlg.map((r, i) => `${varSym}_{${i + 1}}=${cLatex(r)}`).join('\\qquad ') }
      : {}),
    ...(acceptedAlg.length ? {} : { note: 'Nessuna soluzione complessa' }),
    ...(finalGuide.length ? { finalGuide } : {}),
  };
}

type BivarCoeff = { re: Q; im: Q };
type BivarPoly = Map<string, BivarCoeff>; // chiavi "pa,pb" con pa+pb <= 2

function bvZero(): BivarPoly { return new Map(); }
function bvClean(m: BivarPoly): BivarPoly {
  const out: BivarPoly = new Map();
  for (const [k, v] of m.entries()) {
    if (!zero(v.re) || !zero(v.im)) out.set(k, v);
  }
  return out;
}
function bvConst(re: Q, im: Q = Q0): BivarPoly {
  return bvClean(new Map([['0,0', { re, im }]]));
}
function bvAdd(x: BivarPoly, y: BivarPoly): BivarPoly {
  const out: BivarPoly = new Map(x);
  for (const [k, v] of y.entries()) {
    const old = out.get(k) || { re: Q0, im: Q0 };
    out.set(k, { re: add(old.re, v.re), im: add(old.im, v.im) });
  }
  return bvClean(out);
}
function bvNeg(x: BivarPoly): BivarPoly {
  const out: BivarPoly = new Map();
  for (const [k, v] of x.entries()) out.set(k, { re: neg(v.re), im: neg(v.im) });
  return out;
}
function bvMul(x: BivarPoly, y: BivarPoly): BivarPoly {
  const out: BivarPoly = new Map();
  for (const [k1, v1] of x.entries()) {
    const [a1, b1] = k1.split(',').map(Number);
    for (const [k2, v2] of y.entries()) {
      const [a2, b2] = k2.split(',').map(Number);
      if (a1 + a2 + b1 + b2 > 2) throw Error('Grado in Re(z), Im(z) superiore a 2.');
      const key = `${a1 + a2},${b1 + b2}`;
      const prodRe = sub(mul(v1.re, v2.re), mul(v1.im, v2.im));
      const prodIm = add(mul(v1.re, v2.im), mul(v1.im, v2.re));
      const old = out.get(key) || { re: Q0, im: Q0 };
      out.set(key, { re: add(old.re, prodRe), im: add(old.im, prodIm) });
    }
  }
  return bvClean(out);
}
function bvDiv(x: BivarPoly, y: BivarPoly): BivarPoly {
  const keys = [...y.keys()];
  if (keys.length !== 1 || keys[0] !== '0,0') throw Error('Denominatore non costante in z, conj(z).');
  const d = y.get('0,0')!;
  const norm = add(mul(d.re, d.re), mul(d.im, d.im));
  if (zero(norm)) throw Error('Divisione per zero.');
  return bvMul(x, bvConst(div(d.re, norm), div(neg(d.im), norm)));
}
function bvPow(x: BivarPoly, n: number): BivarPoly {
  if (!Number.isInteger(n) || n < 0 || n > 2) throw Error('Potenza non supportata in z, conj(z).');
  if (n === 0) return bvConst(Q1, Q0);
  if (n === 1) return x;
  return bvMul(x, x);
}

const bivarRing: Ring<BivarPoly> = {
  num: v => bvConst(v, Q0),
  variable: () => new Map([['1,0', { re: Q1, im: Q0 }], ['0,1', { re: Q0, im: Q1 }]]),
  symbol: name => {
    if (name === 'i') return bvConst(Q0, Q1);
    if (name === 'c') return new Map([['1,0', { re: Q1, im: Q0 }], ['0,1', { re: Q0, im: neg(Q1) }]]);
    if (name === 'm') return new Map([['2,0', { re: Q1, im: Q0 }], ['0,2', { re: Q1, im: Q0 }]]);
    throw Error(`Simbolo non riconosciuto: ${name}`);
  },
  add: bvAdd,
  neg: bvNeg,
  mul: bvMul,
  div: bvDiv,
  pow: bvPow,
};

function formatRealLinearAB(ca: Q, cb: Q, c0: Q): string {
  const parts: string[] = [];
  const pushTerm = (coeff: Q, sym: string) => {
    if (zero(coeff)) return;
    const mag = q(abs(coeff.n), coeff.d);
    const sign = coeff.n < 0n ? '-' : parts.length ? '+' : '';
    const body = sym ? `${eq(mag, Q1) ? '' : qLatex(mag)}${sym}` : qLatex(mag);
    parts.push(`${sign}${body}`);
  };
  pushTerm(ca, 'a');
  pushTerm(cb, 'b');
  pushTerm(c0, '');
  return `${parts.join('') || '0'}=0`;
}

function formatRealQuadAB(q20: Q, q11: Q, q02: Q, q10: Q, q01: Q, q00: Q): string {
  const parts: string[] = [];
  const pushTerm = (coeff: Q, sym: string) => {
    if (zero(coeff)) return;
    const mag = q(abs(coeff.n), coeff.d);
    const sign = coeff.n < 0n ? '-' : parts.length ? '+' : '';
    const body = sym ? `${eq(mag, Q1) ? '' : qLatex(mag)}${sym}` : qLatex(mag);
    parts.push(`${sign}${body}`);
  };
  pushTerm(q20, 'a^{2}');
  pushTerm(q11, 'ab');
  pushTerm(q02, 'b^{2}');
  pushTerm(q10, 'a');
  pushTerm(q01, 'b');
  pushTerm(q00, '');
  return `${parts.join('') || '0'}=0`;
}

/** Risoluzione esatta per equazioni di 4° liceo in ℂ con coniugato conj(z) e/o |z|^2
 * tramite decomposizione cartesiana z = a + b·i (a, b ∈ ℝ). */
function solveConjugateOrModulusComplex(original: string, workingOriginal: string, varSym: string): Exercise | null {
  let leftRaw: string, rightRaw: string;
  try {
    [leftRaw, rightRaw] = eqParts(workingOriginal);
  } catch {
    return null;
  }

  // Caso elementare |z| = R (senza quadrato): es. |z| = 2 oppure |z| - 3 = 0
  const normL = normalise(leftRaw), normR = normalise(rightRaw);
  const simpleModMatch = (side: string) => side === '|x|' || /^abs\(x\)$/i.test(side);
  if (simpleModMatch(normL) || simpleModMatch(normR)) {
    const otherSide = simpleModMatch(normL) ? rightRaw : leftRaw;
    try {
      const val = parse(otherSide, cRationalRing);
      if (!val.restrictions.length && cTrim(val.den).length === 1 && cTrim(val.num).length === 1) {
        const rhs = cDiv(val.num[0], val.den[0]);
        if (!isCReal(rhs)) {
          return {
            original,
            family: 'Equazione con modulo nei numeri complessi',
            steps: [],
            answers: [],
            answerLatex: [],
            note: 'Nessuna soluzione complessa',
            finalGuide: [{ text: 'Il modulo |z| è un numero reale non negativo e non può coincidere con un numero non reale.', latex: `|${varSym}|\\in\\mathbb{R}_{\\ge 0}` }],
          };
        }
        const s = signField(rhs.re);
        if (s < 0) {
          return {
            original,
            family: 'Equazione con modulo nei numeri complessi',
            steps: [],
            answers: [],
            answerLatex: [],
            note: 'Nessuna soluzione complessa',
            finalGuide: [{ text: 'Il modulo di un numero complesso non può essere negativo.', latex: `|${varSym}|\\ge 0` }],
          };
        }
        if (s === 0) {
          return {
            original,
            family: 'Equazione con modulo nei numeri complessi',
            steps: [],
            answers: ['0'],
            answerLatex: ['0'],
            ...(varSym !== 'x' ? { solutionLatex: `${varSym}=0` } : {}),
          };
        }
        return {
          original,
          family: 'Equazione con modulo nei numeri complessi',
          steps: [],
          answers: [],
          answerLatex: [],
          solutionLatex: `\\left\\{${varSym}\\in\\mathbb{C}\\;:\\;|${varSym}|=${fLatex(rhs.re)}\\right\\}`,
          finalGuide: [{ text: 'Nel piano di Gauss i numeri complessi con modulo assegnato formano una circonferenza centrata nell’origine.', latex: `|${varSym}|=${fLatex(rhs.re)}` }],
        };
      }
    } catch { /* continua col parser bivariato */ }
  }

  const rewriteTokens = (expr: string): string | null => {
    let s = normalise(expr);
    // Sostituisci |x|^2, (|x|)^2, abs(x)^2, (abs(x))^2 con m (= a^2 + b^2)
    s = s
      .replace(/\(\|x\|\)\^2/gi, 'm')
      .replace(/\|x\|\^2/gi, 'm')
      .replace(/\(abs\(x\)\)\^2/gi, 'm')
      .replace(/abs\(x\)\^2/gi, 'm')
      .replace(/\bconj\(x\)/gi, 'c');
    // Se restano altri |...| o abs(...), non è un modulo quadrato polinomiale semplice
    if (s.includes('|') || /\babs\(/i.test(s) || /\bconj\(/i.test(s)) return null;
    return s;
  };

  const lTok = rewriteTokens(leftRaw), rTok = rewriteTokens(rightRaw);
  if (lTok === null || rTok === null) return null;

  let diff: BivarPoly;
  try {
    diff = bvAdd(parse(lTok, bivarRing), bvNeg(parse(rTok, bivarRing)));
  } catch {
    return null;
  }

  const re = (k: string): Q => diff.get(k)?.re || Q0;
  const im = (k: string): Q => diff.get(k)?.im || Q0;

  const r20 = re('2,0'), r11 = re('1,1'), r02 = re('0,2'), r10 = re('1,0'), r01 = re('0,1'), r00 = re('0,0');
  const j20 = im('2,0'), j11 = im('1,1'), j02 = im('0,2'), j10 = im('1,0'), j01 = im('0,1'), j00 = im('0,0');

  const degR = (!zero(r20) || !zero(r11) || !zero(r02)) ? 2 : (!zero(r10) || !zero(r01)) ? 1 : 0;
  const degJ = (!zero(j20) || !zero(j11) || !zero(j02)) ? 2 : (!zero(j10) || !zero(j01)) ? 1 : 0;

  // Caso 0: circonferenza pura k·(a^2 + b^2) + r00 = 0 e J ≡ 0
  if (degR === 2 && degJ === 0 && zero(j00) && eq(r20, r02) && zero(r11) && zero(r10) && zero(r01)) {
    const w = div(neg(r00), r20);
    if (w.n < 0n) {
      return {
        original,
        family: 'Equazione con modulo nei numeri complessi',
        steps: [],
        answers: [],
        answerLatex: [],
        note: 'Nessuna soluzione complessa',
        finalGuide: [{ text: 'Il quadrato del modulo |z|² = a² + b² non può essere negativo.', latex: `|${varSym}|^{2}=${qLatex(w)}<0` }],
      };
    }
    if (zero(w)) {
      return {
        original,
        family: 'Equazione con modulo nei numeri complessi',
        steps: [],
        answers: ['0'],
        answerLatex: ['0'],
        ...(varSym !== 'x' ? { solutionLatex: `${varSym}=0` } : {}),
      };
    }
    const rho = fSqrt(f(w));
    const steps: Step[] = [];
    const rootOp = `\\sqrt{${qLatex(w)}}`;
    const candidateStep: Step = {
      title: 'Raggio nel piano di Gauss',
      prompt: 'Da |z|² ricavo il modulo |z| calcolando la radice quadrata.',
      kind: 'number',
      expected: fText(rho),
      operationLatex: rootOp,
      solvedLeftLatex: `|${varSym}|`,
      progressLatex: formulaWithResultLatex(`|${varSym}|`, rootOp, fLatex(rho)),
      noSegment: true,
    };
    if (!isTrivialNumericStep(candidateStep)) {
      candidateStep.guideBefore = [{
        text: `Isolo il quadrato del modulo nel piano di Gauss.`,
        latex: `|${varSym}|^{2}=${qLatex(w)}`,
      }];
      steps.push(candidateStep);
    }
    return {
      original,
      family: 'Equazione con modulo nei numeri complessi',
      steps,
      answers: [],
      answerLatex: [],
      solutionLatex: `\\left\\{${varSym}\\in\\mathbb{C}\\;:\\;|${varSym}|=${fLatex(rho)}\\right\\}`,
      ...(!steps.length ? { finalGuide: [{ text: 'I numeri complessi che verificano l’equazione formano una circonferenza nel piano di Gauss.', latex: `|${varSym}|=${fLatex(rho)}` }] } : {}),
    };
  }

  const eqReTex = formatRealQuadAB(r20, r11, r02, r10, r01, r00);
  const eqImTex = formatRealQuadAB(j20, j11, j02, j10, j01, j00);
  const systemGuide: StepGuidance = {
    text: `Pongo ${varSym} = a + b·i e separo parte reale e parte immaginaria (con a, b ∈ ℝ).`,
    latex: `\\begin{cases}${eqReTex}\\\\${eqImTex}\\end{cases}`,
  };

  const singleVarSolveStep = (coord: 'a' | 'b', coeff: Q, rhs: Q, label: string): Step | null => {
    const val = div(rhs, coeff);
    if (eq(coeff, Q1)) return null; // già isolata (es. a = 3)
    if (zero(rhs) && zero(val)) return null; // evita -b = 0 -> 0 banale
    const lhsTex = eq(coeff, q(-1)) ? `-${coord}` : `${qLatex(coeff)}${coord}`;
    const eqOp = `${lhsTex}=${qLatex(rhs)}`;
    return {
      title: label,
      prompt: `Ricavo il valore reale di ${coord} dividendo il termine noto per il coefficiente di ${coord}.`,
      kind: 'number',
      expected: qText(val),
      operationLatex: eqOp,
      solvedLeftLatex: coord,
      progressLatex: `${coord}=${qLatex(val)}`,
      noSegment: true,
    };
  };

  // Caso 1: sistema lineare 2x2 in (a, b) ∈ ℝ²
  if (degR <= 1 && degJ <= 1) {
    const c1 = neg(r00), c2 = neg(j00);
    if (degR === 0 && !zero(r00)) {
      return { original, family: 'Equazione con coniugato nei numeri complessi', steps: [], answers: [], answerLatex: [], note: 'Nessuna soluzione complessa', finalGuide: [systemGuide] };
    }
    if (degJ === 0 && !zero(j00)) {
      return { original, family: 'Equazione con coniugato nei numeri complessi', steps: [], answers: [], answerLatex: [], note: 'Nessuna soluzione complessa', finalGuide: [systemGuide] };
    }
    if (degR === 0 && degJ === 0) {
      return { original, family: 'Equazione con coniugato nei numeri complessi', steps: [], answers: [], answerLatex: [], note: 'Tutti i numeri complessi', finalGuide: [systemGuide] };
    }
    const det = sub(mul(r10, j01), mul(r01, j10));
    if (zero(det)) {
      // Verifico compatibilità tra le due righe
      const m10 = degR === 1 ? r10 : j10;
      const m01 = degR === 1 ? r01 : j01;
      const mc = degR === 1 ? c1 : c2;
      if (degR === 1 && degJ === 1) {
        const compatible = !zero(r10)
          ? eq(mul(r10, c2), mul(j10, c1))
          : eq(mul(r01, c2), mul(j01, c1));
        if (!compatible) {
          return { original, family: 'Equazione con coniugato nei numeri complessi', steps: [], answers: [], answerLatex: [], note: 'Nessuna soluzione complessa', finalGuide: [systemGuide] };
        }
      }
      const steps: Step[] = [];
      if (zero(m01)) {
        const a0 = div(mc, m10);
        const st = singleVarSolveStep('a', m10, mc, 'Parte reale a');
        if (st) { st.guideBefore = [systemGuide]; steps.push(st); }
        const solTex = `\\left\\{${zero(a0) ? '' : qLatex(a0)}${zero(a0) ? '' : '+'}b\\mathrm{i}\\;:\\;b\\in\\mathbb{R}\\right\\}`;
        return {
          original,
          family: 'Equazione con coniugato nei numeri complessi',
          steps,
          answers: [],
          answerLatex: [],
          solutionLatex: solTex,
          ...(!steps.length ? { finalGuide: [systemGuide] } : {}),
        };
      }
      if (zero(m10)) {
        const b0 = div(mc, m01);
        const st = singleVarSolveStep('b', m01, mc, 'Parte immaginaria b');
        if (st) { st.guideBefore = [systemGuide]; steps.push(st); }
        const imagPart = zero(b0) ? '' : b0.n < 0n
          ? `-${eq(q(abs(b0.n), b0.d), Q1) ? '' : qLatex(q(abs(b0.n), b0.d))}\\mathrm{i}`
          : `+${eq(b0, Q1) ? '' : qLatex(b0)}\\mathrm{i}`;
        return {
          original,
          family: 'Equazione con coniugato nei numeri complessi',
          steps,
          answers: [],
          answerLatex: [],
          solutionLatex: `\\left\\{a${imagPart}\\;:\\;a\\in\\mathbb{R}\\right\\}`,
          ...(!steps.length ? { finalGuide: [systemGuide] } : {}),
        };
      }
      const slope = div(neg(m10), m01), intercept = div(mc, m01);
      const lineExpr = polyLatex([intercept, slope]).replace(/x/g, 'a');
      return {
        original,
        family: 'Equazione con coniugato nei numeri complessi',
        steps: [],
        answers: [],
        answerLatex: [],
        solutionLatex: `\\left\\{a+\\left(${lineExpr}\\right)\\mathrm{i}\\;:\\;a\\in\\mathbb{R}\\right\\}`,
        finalGuide: [systemGuide],
      };
    }

    // D != 0: soluzione unica (a0, b0)
    const a0 = div(sub(mul(c1, j01), mul(c2, r01)), det);
    const b0 = div(sub(mul(r10, c2), mul(j10, c1)), det);
    const steps: Step[] = [];

    if (zero(r01) && zero(j10)) {
      const sa = singleVarSolveStep('a', r10, c1, 'Parte reale a');
      const sb = singleVarSolveStep('b', j01, c2, 'Parte immaginaria b');
      if (sa) steps.push(sa);
      if (sb) steps.push(sb);
    } else if (zero(r10) && zero(j01)) {
      const sb = singleVarSolveStep('b', r01, c1, 'Parte immaginaria b');
      const sa = singleVarSolveStep('a', j10, c2, 'Parte reale a');
      if (sb) steps.push(sb);
      if (sa) steps.push(sa);
    } else if (zero(j10) || zero(r01)) {
      if (zero(j10)) {
        const sb = singleVarSolveStep('b', j01, c2, 'Parte immaginaria b');
        if (sb) steps.push(sb);
        const aOp = `\\dfrac{${qLatex(c1)}-(${qLatex(r01)})\\cdot(${qLatex(b0)})}{${qLatex(r10)}}`;
        const sa: Step = {
          title: 'Parte reale a',
          prompt: 'Sostituisco b nella prima equazione e calcolo la parte reale a.',
          kind: 'number',
          expected: qText(a0),
          operationLatex: aOp,
          solvedLeftLatex: 'a',
          progressLatex: formulaWithResultLatex('a', aOp, qLatex(a0)),
          noSegment: true,
        };
        if (!isTrivialNumericStep(sa)) steps.push(sa);
      } else {
        const sa = singleVarSolveStep('a', r10, c1, 'Parte reale a');
        if (sa) steps.push(sa);
        const bOp = `\\dfrac{${qLatex(c2)}-(${qLatex(j10)})\\cdot(${qLatex(a0)})}{${qLatex(j01)}}`;
        const sb: Step = {
          title: 'Parte immaginaria b',
          prompt: 'Sostituisco a nella seconda equazione e calcolo la parte immaginaria b.',
          kind: 'number',
          expected: qText(b0),
          operationLatex: bOp,
          solvedLeftLatex: 'b',
          progressLatex: formulaWithResultLatex('b', bOp, qLatex(b0)),
          noSegment: true,
        };
        if (!isTrivialNumericStep(sb)) steps.push(sb);
      }
    } else {
      const detOp = `\\left(${qLatex(r10)}\\right)\\cdot\\left(${qLatex(j01)}\\right)-\\left(${qLatex(r01)}\\right)\\cdot\\left(${qLatex(j10)}\\right)`;
      steps.push({
        title: 'Determinante del sistema Re/Im',
        prompt: 'Calcolo il determinante del sistema lineare nelle incognite reali a e b.',
        kind: 'number',
        expected: qText(det),
        operationLatex: detOp,
        solvedLeftLatex: 'D',
        progressLatex: formulaWithResultLatex('D', detOp, qLatex(det)),
        noSegment: true,
      });
      const aOp = `\\dfrac{\\left(${qLatex(c1)}\\right)\\cdot\\left(${qLatex(j01)}\\right)-\\left(${qLatex(c2)}\\right)\\cdot\\left(${qLatex(r01)}\\right)}{${qLatex(det)}}`;
      steps.push({
        title: 'Parte reale a',
        prompt: 'Calcolo la parte reale a.',
        kind: 'number',
        expected: qText(a0),
        operationLatex: aOp,
        solvedLeftLatex: 'a',
        progressLatex: formulaWithResultLatex('a', aOp, qLatex(a0)),
        noSegment: true,
      });
      const bOp = `\\dfrac{\\left(${qLatex(r10)}\\right)\\cdot\\left(${qLatex(c2)}\\right)-\\left(${qLatex(j10)}\\right)\\cdot\\left(${qLatex(c1)}\\right)}{${qLatex(det)}}`;
      steps.push({
        title: 'Parte immaginaria b',
        prompt: 'Calcolo la parte immaginaria b.',
        kind: 'number',
        expected: qText(b0),
        operationLatex: bOp,
        solvedLeftLatex: 'b',
        progressLatex: formulaWithResultLatex('b', bOp, qLatex(b0)),
        noSegment: true,
      });
    }

    const zSol = complex(f(a0), f(b0));
    if (steps.length) steps[0].guideBefore = [systemGuide, ...(steps[0].guideBefore || [])];
    return {
      original,
      family: 'Equazione con coniugato nei numeri complessi',
      steps,
      answers: [isCReal(zSol) ? fText(zSol.re) : cText(zSol)],
      answerLatex: [cLatex(zSol)],
      ...(varSym !== 'x' ? { solutionLatex: `${varSym}=${cLatex(zSol)}` } : {}),
      ...(!steps.length ? { finalGuide: [systemGuide] } : {}),
    };
  }

  // Risolutore ausiliario di un ramo lineare (linA·a + linB·b + lin0 = 0)
  // accoppiato a una quadratica reale q20·a² + q11·a·b + q02·b² + q10·a + q01·b + q00 = 0.
  // Rispetta rigorosamente le forme ridotte (pura/spuria senza Δ) e l'assenza di box banali.
  type LineLocus = { isolateB: boolean; alpha: Q; beta: Q; latex: string };
  const formatLineLocusLatex = (isolateB: boolean, alpha: Q, beta: Q): string => {
    if (!isolateB) {
      return `\\left\\{${zero(beta) ? '' : `${qLatex(beta)}+`}b\\mathrm{i}\\;:\\;b\\in\\mathbb{R}\\right\\}`;
    }
    if (zero(alpha) && zero(beta)) {
      return `\\left\\{a\\;:\\;a\\in\\mathbb{R}\\right\\}`;
    }
    const lineExpr = polyLatex([beta, alpha]).replace(/x/g, 'a');
    return `\\left\\{a+\\left(${lineExpr}\\right)\\mathrm{i}\\;:\\;a\\in\\mathbb{R}\\right\\}`;
  };
  const pointOnLocus = (z: ComplexField, loc: LineLocus): boolean => {
    if (!loc.isolateB) return fEq(z.re, f(loc.beta));
    return fEq(z.im, fAdd(fMul(f(loc.alpha), z.re), f(loc.beta)));
  };

  const solveLineWithBivariateQuad = (
    linA: Q, linB: Q, lin0: Q,
    q20: Q, q11: Q, q02: Q, q10: Q, q01: Q, q00: Q,
    branchPrefix = '',
    branchIntro?: StepGuidance,
  ): { ok: true; steps: Step[]; guides: StepGuidance[]; zRoots: ComplexField[]; loci: LineLocus[] } | { ok: false } => {
    if (zero(linA) && zero(linB)) return { ok: false };
    const pfx = branchPrefix ? `${branchPrefix} · ` : '';
    const branchSteps: Step[] = [];
    const branchGuides: StepGuidance[] = branchIntro ? [branchIntro] : [];
    const isolateB = !zero(linB);
    const alpha = isolateB ? div(neg(linA), linB) : div(neg(linB), linA);
    const beta = isolateB ? div(neg(lin0), linB) : div(neg(lin0), linA);
    const freeSym = isolateB ? 'a' : 'b';
    const depSym = isolateB ? 'b' : 'a';

    if (zero(alpha)) {
      const st = singleVarSolveStep(
        depSym,
        isolateB ? linB : linA,
        neg(lin0),
        `${pfx}${depSym === 'b' ? 'Parte immaginaria b' : 'Parte reale a'}`,
      );
      if (st) branchSteps.push(st);
    }

    const aPoly: Poly = isolateB ? [Q0, Q1] : [beta, alpha];
    const bPoly: Poly = isolateB ? [beta, alpha] : [Q0, Q1];
    const scale = (p: Poly, c: Q): Poly => p.map(v => mul(v, c));
    const uni = trim(
      pAdd(
        pAdd(scale(pMul(aPoly, aPoly), q20), scale(pMul(aPoly, bPoly), q11)),
        pAdd(
          pAdd(scale(pMul(bPoly, bPoly), q02), scale(aPoly, q10)),
          pAdd(scale(bPoly, q01), [q00]),
        ),
      ),
    );
    const degU = uni.length - 1;
    const uniTex = `${polyLatex(uni).replace(/x/g, freeSym)}=0`;
    const subGuide: StepGuidance = {
      text: `Sostituisco ${depSym} nell’equazione quadratica per ottenere un’equazione nella sola incognita reale ${freeSym}.`,
      latex: uniTex,
    };

    const attachSubGuide = (st: Step) => {
      st.guideBefore = [...branchGuides, subGuide, ...(st.guideBefore || [])];
      branchGuides.length = 0;
    };

    const freeRoots: Field[] = [];
    if (degU === 0) {
      if (!zero(uni[0])) {
        branchGuides.push(subGuide, { text: `Il ramo è impossibile nei numeri reali.`, latex: uniTex });
        return { ok: true, steps: branchSteps, guides: branchGuides, zRoots: [], loci: [] };
      }
      branchGuides.push(subGuide, {
        text: `L’equazione è verificata per ogni valore reale di ${freeSym}: otteniamo una retta di soluzioni nel piano di Gauss.`,
        latex: formatLineLocusLatex(isolateB, alpha, beta),
      });
      if (branchSteps.length && branchGuides.length) {
        branchSteps[0].guideBefore = [...(branchSteps[0].guideBefore || []), ...branchGuides];
        branchGuides.length = 0;
      }
      return {
        ok: true,
        steps: branchSteps,
        guides: branchGuides,
        zRoots: [],
        loci: [{ isolateB, alpha, beta, latex: formatLineLocusLatex(isolateB, alpha, beta) }],
      };
    } else if (degU === 1) {
      const val = div(neg(uni[0]), uni[1]);
      const st = singleVarSolveStep(freeSym, uni[1], neg(uni[0]), `${pfx}${freeSym === 'a' ? 'Parte reale a' : 'Parte immaginaria b'}`);
      if (st) {
        attachSubGuide(st);
        branchSteps.push(st);
      } else {
        branchGuides.push(subGuide);
      }
      freeRoots.push(f(val));
    } else if (degU === 2) {
      let qa = uni[2], qb = uni[1] || Q0, qc = uni[0] || Q0;
      if (qa.n < 0n) { qa = neg(qa); qb = neg(qb); qc = neg(qc); }
      if (zero(qc)) {
        // Forma spuria: qa·t² + qb·t = t·(qa·t + qb) = 0 -> raccoglimento (niente Δ!)
        const factorTex = `${freeSym}\\left(${polyLatex([qb, qa]).replace(/x/g, freeSym)}\\right)=0`;
        const factGuide: StepGuidance = {
          text: `Raccogliendo ${freeSym} ottengo subito ${freeSym}₁ = 0 e risolvo il fattore di primo grado.`,
          latex: factorTex,
        };
        freeRoots.push(f(Q0));
        const r2 = div(neg(qb), qa);
        const st = singleVarSolveStep(freeSym, qa, neg(qb), `${pfx}Calcolo ${freeSym}₂`);
        if (st) {
          st.solvedLeftLatex = `${freeSym}_{2}`;
          st.guideBefore = [...branchGuides, subGuide, factGuide, ...(st.guideBefore || [])];
          branchGuides.length = 0;
          branchSteps.push(st);
        } else {
          branchGuides.push(subGuide, factGuide);
        }
        freeRoots.push(f(r2));
      } else if (zero(qb)) {
        // Forma pura: qa·t² + qc = 0 -> t² = -qc/qa (niente Δ!)
        const rhs = div(neg(qc), qa);
        if (!eq(qa, Q1)) {
          const isoOp = `\\dfrac{${qLatex(neg(qc))}}{${qLatex(qa)}}`;
          const isoStep: Step = {
            title: `${pfx}Isolo ${freeSym}²`,
            prompt: `Porto il termine noto a destra e divido per il coefficiente di ${freeSym}².`,
            kind: 'number',
            expected: qText(rhs),
            operationLatex: isoOp,
            solvedLeftLatex: `${freeSym}^{2}`,
            progressLatex: formulaWithResultLatex(`${freeSym}^{2}`, isoOp, qLatex(rhs)),
            noSegment: true,
          };
          if (!isTrivialNumericStep(isoStep)) {
            attachSubGuide(isoStep);
            branchSteps.push(isoStep);
          }
        }
        if (rhs.n < 0n) {
          branchGuides.push(subGuide, {
            text: `Poiché ${freeSym} è reale e ${freeSym}² < 0, questo ramo non dà soluzioni reali.`,
            latex: `${freeSym}^{2}=${qLatex(rhs)}<0`,
          });
          return { ok: true, steps: branchSteps, guides: branchGuides, zRoots: [], loci: [] };
        }
        const rPos = fSqrt(f(rhs)), rNeg = fNeg(rPos);
        const op1 = `\\sqrt{${qLatex(rhs)}}`, op2 = `-\\sqrt{${qLatex(rhs)}}`;
        const irred = sameDisplayMath(op1, fLatex(rPos));
        const ctx = `${freeSym}^{2}=${qLatex(rhs)}`;
        const st1: Step = {
          title: `${pfx}Calcolo ${freeSym}₁`,
          prompt: `Estraggo la radice quadrata positiva per ${freeSym}₁.`,
          kind: 'number',
          expected: fText(rPos),
          operationLatex: irred ? ctx : op1,
          solvedLeftLatex: `${freeSym}_{1}`,
          progressLatex: formulaWithResultLatex(`${freeSym}_{1}`, op1, fLatex(rPos)),
          noSegment: true,
        };
        const st2: Step = {
          title: `${pfx}Calcolo ${freeSym}₂`,
          prompt: `Scrivo la radice opposta col segno meno per ${freeSym}₂.`,
          kind: 'number',
          expected: fText(rNeg),
          operationLatex: irred ? ctx : op2,
          solvedLeftLatex: `${freeSym}_{2}`,
          progressLatex: formulaWithResultLatex(`${freeSym}_{2}`, op2, fLatex(rNeg)),
          noSegment: true,
        };
        if (branchGuides.length || !branchSteps.length) attachSubGuide(st1);
        branchSteps.push(st1, st2);
        freeRoots.push(rPos, rNeg);
      } else {
        // Quadratica completa in freeSym
        const delta = sub(mul(qb, qb), mul(q(4), mul(qa, qc)));
        const dOp = `\\left(${qLatex(qb)}\\right)^{2}-4\\cdot\\left(${qLatex(qa)}\\right)\\cdot\\left(${qLatex(qc)}\\right)`;
        const deltaStep: Step = {
          title: `${pfx}Discriminante per ${freeSym}`,
          prompt: `Calcolo il discriminante dell’equazione reale in ${freeSym}.`,
          kind: 'number',
          expected: qText(delta),
          formula: '\\Delta=b^{2}-4ac',
          formulaLabel: 'FORMULA DI RIFERIMENTO',
          operationLatex: dOp,
          solvedLeftLatex: '\\Delta',
          progressLatex: `\\Delta=${dOp}=${qLatex(delta)}`,
          guideBefore: [
            ...branchGuides,
            subGuide,
            { text: 'Individuo i coefficienti dell’equazione reale di secondo grado.', latex: `a_{2}=${qLatex(qa)},\\quad b_{1}=${qLatex(qb)},\\quad c_{0}=${qLatex(qc)}` },
          ],
          noSegment: true,
        };
        branchGuides.length = 0;
        branchSteps.push(deltaStep);
        if (delta.n < 0n) {
          branchGuides.push({ text: `Poiché ${freeSym} deve essere reale e Δ < 0, questo ramo non ha soluzioni.`, latex: '\\Delta<0' });
          return { ok: true, steps: branchSteps, guides: branchGuides, zRoots: [], loci: [] };
        }
        if (zero(delta)) {
          const r = div(neg(qb), mul(q(2), qa));
          const rOp = `\\dfrac{-\\left(${qLatex(qb)}\\right)}{2\\cdot\\left(${qLatex(qa)}\\right)}`;
          const st: Step = {
            title: `${pfx}Calcolo ${freeSym}`,
            prompt: `Con Δ = 0 calcolo l’unico valore reale di ${freeSym}.`,
            kind: 'number',
            expected: qText(r),
            operationLatex: rOp,
            solvedLeftLatex: freeSym,
            progressLatex: formulaWithResultLatex(freeSym, rOp, qLatex(r)),
            noSegment: true,
          };
          if (!isTrivialNumericStep(st)) branchSteps.push(st);
          freeRoots.push(f(r));
        } else {
          const sqD = fSqrt(f(delta));
          const den2a = mul(q(2), qa);
          const r1 = fDiv(fAdd(f(neg(qb)), sqD), f(den2a));
          const r2 = fDiv(fAdd(f(neg(qb)), fNeg(sqD)), f(den2a));
          const op1 = `\\dfrac{-\\left(${qLatex(qb)}\\right)+\\sqrt{${qLatex(delta)}}}{2\\cdot\\left(${qLatex(qa)}\\right)}`;
          const op2 = `\\dfrac{-\\left(${qLatex(qb)}\\right)-\\sqrt{${qLatex(delta)}}}{2\\cdot\\left(${qLatex(qa)}\\right)}`;
          branchSteps.push({
            title: `${pfx}Calcolo ${freeSym}₁`,
            prompt: `Applico la formula risolutiva col segno più per trovare ${freeSym}₁.`,
            kind: 'number',
            expected: fText(r1),
            operationLatex: op1,
            solvedLeftLatex: `${freeSym}_{1}`,
            progressLatex: formulaWithResultLatex(`${freeSym}_{1}`, op1, fLatex(r1)),
            noSegment: true,
          });
          branchSteps.push({
            title: `${pfx}Calcolo ${freeSym}₂`,
            prompt: `Applico la formula risolutiva col segno meno per trovare ${freeSym}₂.`,
            kind: 'number',
            expected: fText(r2),
            operationLatex: op2,
            solvedLeftLatex: `${freeSym}_{2}`,
            progressLatex: formulaWithResultLatex(`${freeSym}_{2}`, op2, fLatex(r2)),
            noSegment: true,
          });
          freeRoots.push(r1, r2);
        }
      }
    }

    const zRoots: ComplexField[] = [];
    freeRoots.forEach((fr, idx) => {
      const depVal = fAdd(fMul(f(alpha), fr), f(beta));
      if (!zero(alpha)) {
        const subOp = `\\left(${qLatex(alpha)}\\right)\\cdot\\left(${fLatex(fr)}\\right)+\\left(${qLatex(beta)}\\right)`;
        const subStep: Step = {
          title: `${pfx}${freeRoots.length > 1 ? `Calcolo ${depSym}${unicodeSubscript(idx + 1)}` : `Calcolo ${depSym}`}`,
          prompt: `Sostituisco ${freeSym} nella relazione lineare e calcolo ${depSym}.`,
          kind: 'number',
          expected: fText(depVal),
          operationLatex: subOp,
          solvedLeftLatex: freeRoots.length > 1 ? `${depSym}_{${idx + 1}}` : depSym,
          progressLatex: formulaWithResultLatex(freeRoots.length > 1 ? `${depSym}_{${idx + 1}}` : depSym, subOp, fLatex(depVal)),
          noSegment: true,
        };
        if (!isTrivialNumericStep(subStep)) {
          if (branchGuides.length) {
            subStep.guideBefore = [...branchGuides, ...(subStep.guideBefore || [])];
            branchGuides.length = 0;
          }
          branchSteps.push(subStep);
        }
      }
      const aVal = isolateB ? fr : depVal;
      const bVal = isolateB ? depVal : fr;
      zRoots.push(complex(aVal, bVal));
    });

    return { ok: true, steps: branchSteps, guides: branchGuides, zRoots, loci: [] };
  };

  type LineFactor = { la: Q; lb: Q; l0: Q };
  const factorIntoLines = (c20: Q, c11: Q, c02: Q, c10: Q, c01: Q, c00: Q): LineFactor[] | null => {
    // Sottocaso A: b si raccoglie -> b·(c11·a + c02·b + c01) = 0
    if (zero(c20) && zero(c10) && zero(c00) && (!zero(c11) || !zero(c02))) {
      const lines: LineFactor[] = [{ la: Q0, lb: Q1, l0: Q0 }];
      if (!zero(c11) || !zero(c01)) lines.push({ la: c11, lb: c02, l0: c01 });
      return lines;
    }
    // Sottocaso B: a si raccoglie -> a·(c20·a + c11·b + c10) = 0
    if (zero(c02) && zero(c01) && zero(c00) && (!zero(c20) || !zero(c11))) {
      const lines: LineFactor[] = [{ la: Q1, lb: Q0, l0: Q0 }];
      if (!zero(c11) || !zero(c10)) lines.push({ la: c20, lb: c11, l0: c10 });
      return lines;
    }
    // Sottocaso C: omogenea di 2° grado c20·a² + c11·a·b + c02·b² = 0 con Δ quadrato razionale
    if (zero(c10) && zero(c01) && zero(c00)) {
      if (zero(c20) && !zero(c11)) {
        return [{ la: Q0, lb: Q1, l0: Q0 }, { la: c11, lb: c02, l0: Q0 }];
      }
      if (zero(c02) && !zero(c11)) {
        return [{ la: Q1, lb: Q0, l0: Q0 }, { la: c20, lb: c11, l0: Q0 }];
      }
      if (!zero(c20)) {
        const disc = sub(mul(c11, c11), mul(q(4), mul(c20, c02)));
        if (disc.n >= 0n) {
          const sq = fSqrt(f(disc));
          if (zero(sq.b)) {
            const s = sq.a;
            const twoC = mul(q(2), c20);
            if (zero(s)) return [{ la: twoC, lb: c11, l0: Q0 }];
            return [
              { la: twoC, lb: sub(c11, s), l0: Q0 },
              { la: twoC, lb: add(c11, s), l0: Q0 },
            ];
          }
        }
      }
    }
    // Sottocaso D: univariata in a o in b con Δ quadrato razionale
    if (zero(c11) && zero(c02) && zero(c01) && !zero(c20)) {
      const disc = sub(mul(c10, c10), mul(q(4), mul(c20, c00)));
      if (disc.n >= 0n) {
        const sq = fSqrt(f(disc));
        if (zero(sq.b)) {
          const s = sq.a, twoC = mul(q(2), c20);
          if (zero(s)) return [{ la: twoC, lb: Q0, l0: c10 }];
          return [{ la: twoC, lb: Q0, l0: sub(c10, s) }, { la: twoC, lb: Q0, l0: add(c10, s) }];
        }
      }
    }
    if (zero(c11) && zero(c20) && zero(c10) && !zero(c02)) {
      const disc = sub(mul(c01, c01), mul(q(4), mul(c02, c00)));
      if (disc.n >= 0n) {
        const sq = fSqrt(f(disc));
        if (zero(sq.b)) {
          const s = sq.a, twoC = mul(q(2), c02);
          if (zero(s)) return [{ la: Q0, lb: twoC, l0: c01 }];
          return [{ la: Q0, lb: twoC, l0: sub(c01, s) }, { la: Q0, lb: twoC, l0: add(c01, s) }];
        }
      }
    }
    return null;
  };

  const buildAdditiveReductionStep = (): Step | null => {
    const splitTopSum = (expr: string, sign: 1 | -1): Array<{ sign: 1 | -1; body: string }> => {
      const s = expr.trim();
      if (!s || s === '0') return [];
      const out: Array<{ sign: 1 | -1; body: string }> = [];
      let depth = 0, start = 0, curSign: 1 | -1 = sign;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        else if (depth === 0 && (ch === '+' || ch === '-') && i > start) {
          const piece = s.slice(start, i).trim();
          if (piece) out.push({ sign: curSign, body: piece });
          curSign = (ch === '+' ? 1 : -1) * sign as 1 | -1;
          start = i + 1;
        }
      }
      const tail = s.slice(start).trim();
      if (tail) out.push({ sign: curSign, body: tail });
      return out;
    };
    const pieces = [...splitTopSum(lTok, 1), ...splitTopSum(rTok, -1)];
    if (pieces.length < 2) return null;
    const parsedPieces: BivarPoly[] = [];
    for (const pc of pieces) {
      try {
        const bv = parse(pc.body, bivarRing);
        parsedPieces.push(pc.sign === 1 ? bv : bvNeg(bv));
      } catch {
        return null;
      }
    }
    const candidates: Array<{ key: string; part: 're' | 'im'; label: string; targetEq: string }> = [
      { key: '2,0', part: 're', label: 'a² nella parte reale', targetEq: eqReTex },
      { key: '0,2', part: 're', label: 'b² nella parte reale', targetEq: eqReTex },
      { key: '1,1', part: 'im', label: 'ab nella parte immaginaria', targetEq: eqImTex },
      { key: '1,0', part: 're', label: 'a nella parte reale', targetEq: eqReTex },
      { key: '0,1', part: 'im', label: 'b nella parte immaginaria', targetEq: eqImTex },
    ];
    for (const cand of candidates) {
      const contribs = parsedPieces
        .map(bv => (cand.part === 're' ? bv.get(cand.key)?.re : bv.get(cand.key)?.im) || Q0)
        .filter(v => !zero(v));
      if (contribs.length < 2) continue;
      const sumVal = contribs.reduce((acc, v) => add(acc, v), Q0);
      const opTex = contribs
        .map((v, idx) => (idx === 0 ? qLatex(v) : v.n < 0n ? `-${qLatex(neg(v))}` : `+${qLatex(v)}`))
        .join('');
      const st: Step = {
        title: `Somma dei coefficienti di ${cand.label.split(' ')[0]}`,
        prompt: `Sommo i coefficienti dei termini simili di ${cand.label}.`,
        kind: 'number',
        expected: qText(sumVal),
        operationLatex: opTex,
        solvedLeftLatex: qLatex(sumVal),
        progressLatex: cand.targetEq,
        noSegment: true,
      };
      if (!isTrivialNumericStep(st)) return st;
    }
    return null;
  };

  const finalizeCartesianSolution = (
    rawSteps: Step[],
    guides: StepGuidance[],
    zRoots: ComplexField[],
    loci: LineLocus[],
  ): Exercise => {
    const steps = [...rawSteps];
    if (!steps.length) {
      const redStep = buildAdditiveReductionStep();
      if (redStep) steps.push(redStep);
    }
    if (steps.length) steps[0].guideBefore = [systemGuide, ...(steps[0].guideBefore || [])];
    const uniqueLoci: LineLocus[] = [];
    for (const loc of loci) {
      if (!uniqueLoci.some(u => u.latex === loc.latex)) uniqueLoci.push(loc);
    }
    const filteredZ = uniqueComplexRoots(zRoots).filter(z => !uniqueLoci.some(loc => pointOnLocus(z, loc)));
    if (uniqueLoci.length) {
      const parts = [
        ...uniqueLoci.map(l => l.latex),
        ...(filteredZ.length ? [`\\left\\{${filteredZ.map(cLatex).join(',\\;')}\\right\\}`] : []),
      ];
      return {
        original,
        family: 'Equazione con modulo e coniugato nei numeri complessi',
        steps,
        answers: [],
        answerLatex: [],
        solutionLatex: parts.join('\\cup '),
        ...(!steps.length ? { finalGuide: [systemGuide, ...guides] } : guides.length ? { finalGuide: guides } : {}),
      };
    }
    if (!filteredZ.length) {
      return {
        original,
        family: 'Equazione con modulo e coniugato in ℂ',
        steps,
        answers: [],
        answerLatex: [],
        note: 'Nessuna soluzione complessa',
        finalGuide: [...(!steps.length ? [systemGuide] : []), ...guides],
      };
    }
    return {
      original,
      family: 'Equazione con modulo e coniugato nei numeri complessi',
      steps,
      answers: filteredZ.map(r => (isCReal(r) ? fText(r.re) : cText(r))),
      answerLatex: filteredZ.map(cLatex),
      ...(varSym !== 'x' && filteredZ.length
        ? { solutionLatex: filteredZ.map((r, idx) => `${varSym}${filteredZ.length > 1 ? `_{${idx + 1}}` : ''}=${cLatex(r)}`).join('\\qquad ') }
        : {}),
      ...(!steps.length ? { finalGuide: [systemGuide, ...guides] } : guides.length ? { finalGuide: guides } : {}),
    };
  };

  // Caso 2a: una equazione costante e una di 2° grado (es. z² + conj(z)² = 0, (z + conj(z))² = 4)
  if ((degR === 2 && degJ === 0) || (degJ === 2 && degR === 0)) {
    const cConst = degJ === 0 ? j00 : r00;
    if (!zero(cConst)) {
      return {
        original,
        family: 'Equazione con modulo e coniugato in ℂ',
        steps: [],
        answers: [],
        answerLatex: [],
        note: 'Nessuna soluzione complessa',
        finalGuide: [systemGuide],
      };
    }
    const q20 = degR === 2 ? r20 : j20;
    const q11 = degR === 2 ? r11 : j11;
    const q02 = degR === 2 ? r02 : j02;
    const q10 = degR === 2 ? r10 : j10;
    const q01 = degR === 2 ? r01 : j01;
    const q00 = degR === 2 ? r00 : j00;
    if (zero(q11) && zero(q10) && zero(q01) && mul(q20, q02).n > 0n) {
      if (zero(q00)) {
        return finalizeCartesianSolution([], [], [C0], []);
      }
      if (mul(q20, q00).n > 0n) {
        return finalizeCartesianSolution([], [], [], []);
      }
    }
    const lines = factorIntoLines(q20, q11, q02, q10, q01, q00);
    if (lines) {
      const steps: Step[] = [];
      const guides: StepGuidance[] = [];
      const loci: LineLocus[] = [];
      lines.forEach((ln, idx) => {
        const isolateB = !zero(ln.lb);
        const alpha = isolateB ? div(neg(ln.la), ln.lb) : Q0;
        const beta = isolateB ? div(neg(ln.l0), ln.lb) : div(neg(ln.l0), ln.la);
        const pfx = lines.length > 1 ? `Caso ${idx + 1} · ` : '';
        if (zero(alpha)) {
          const st = singleVarSolveStep(
            isolateB ? 'b' : 'a',
            isolateB ? ln.lb : ln.la,
            neg(ln.l0),
            `${pfx}${isolateB ? 'Parte immaginaria b' : 'Parte reale a'}`,
          );
          if (st) steps.push(st);
        }
        const locTex = formatLineLocusLatex(isolateB, alpha, beta);
        guides.push({
          text: lines.length > 1 ? `Caso ${idx + 1}: dalla scomposizione ottengo una retta nel piano di Gauss.` : `Dalla scomposizione ottengo una retta nel piano di Gauss.`,
          latex: locTex,
        });
        loci.push({ isolateB, alpha, beta, latex: locTex });
      });
      return finalizeCartesianSolution(steps, guides, [], loci);
    }
  }

  // Caso 2b: una equazione lineare e una di 2° grado (es. |z|^2 + 2z = 5 + 4i)
  if ((degR === 2 && degJ === 1) || (degR === 1 && degJ === 2)) {
    const linA = degJ === 1 ? j10 : r10;
    const linB = degJ === 1 ? j01 : r01;
    const lin0 = degJ === 1 ? j00 : r00;
    const q20 = degR === 2 ? r20 : j20;
    const q11 = degR === 2 ? r11 : j11;
    const q02 = degR === 2 ? r02 : j02;
    const q10 = degR === 2 ? r10 : j10;
    const q01 = degR === 2 ? r01 : j01;
    const q00 = degR === 2 ? r00 : j00;

    const solved = solveLineWithBivariateQuad(linA, linB, lin0, q20, q11, q02, q10, q01, q00);
    if (!solved.ok) return null;
    return finalizeCartesianSolution(solved.steps, solved.guides, solved.zRoots, solved.loci);
  }

  // Caso 3: due equazioni quadratiche in (a,b) in cui una si scompone in rette reali razionali
  // (es. z² = conj(z), z² + conj(z) = 0, z² + |z|² = 4, z² = i·|z|², z² + |z|² = 0)
  if (degR === 2 && degJ === 2) {
    const linesJ = factorIntoLines(j20, j11, j02, j10, j01, j00);
    const linesR = !linesJ ? factorIntoLines(r20, r11, r02, r10, r01, r00) : null;
    const chosenLines = linesJ || linesR;
    if (chosenLines) {
      const useJ = Boolean(linesJ);
      const qA20 = useJ ? r20 : j20, qA11 = useJ ? r11 : j11, qA02 = useJ ? r02 : j02;
      const qA10 = useJ ? r10 : j10, qA01 = useJ ? r01 : j01, qA00 = useJ ? r00 : j00;
      const allSteps: Step[] = [];
      const allGuides: StepGuidance[] = [];
      const allZ: ComplexField[] = [];
      const allLoci: LineLocus[] = [];
      let allBranchesOk = true;
      chosenLines.forEach((ln, idx) => {
        if (!allBranchesOk) return;
        const lineTex = formatRealQuadAB(Q0, Q0, Q0, ln.la, ln.lb, ln.l0);
        const intro: StepGuidance = {
          text: chosenLines.length > 1
            ? `Scompongo l’equazione ${useJ ? 'immaginaria' : 'reale'} e studio il caso ${idx + 1}.`
            : `Dall’equazione ${useJ ? 'immaginaria' : 'reale'} ricavo la relazione lineare.`,
          latex: lineTex,
        };
        const br = solveLineWithBivariateQuad(
          ln.la, ln.lb, ln.l0,
          qA20, qA11, qA02, qA10, qA01, qA00,
          chosenLines.length > 1 ? `Caso ${idx + 1}` : '',
          intro,
        );
        if (!br.ok) {
          allBranchesOk = false;
          return;
        }
        allSteps.push(...br.steps);
        allGuides.push(...br.guides);
        allZ.push(...br.zRoots);
        allLoci.push(...br.loci);
      });
      if (allBranchesOk) {
        return finalizeCartesianSolution(allSteps, allGuides, allZ, allLoci);
      }
    }
  }

  return null;
}

/** Punto di ingresso per il percorso numerico in ℂ sulle forme superiori e di 4° liceo. */
export function solveNumericComplexHigher(original: string): Exercise | null {
  if (original.includes(';')) return null;
  let varSym = 'x';
  let workingOriginal = original;
  const normRaw = normalise(original);
  // Supporto naturale per l'incognita z tipica dei libri di 4° liceo sui numeri complessi (es. z^3+8=0, z+conj(z)=4),
  // solo quando non compaiono altre lettere incognite/parametri oltre a z e i.
  const strippedCalls = normRaw.replace(/sqrt|root-?\d+|conj|abs|sin|sen|cos|tan|tg|cot|cotg|ctg|log\d*|ln/gi, '');
  const letters = [...new Set((strippedCalls.match(/[a-zA-Z]/g) || []).map(c => c.toLowerCase()))];
  if (letters.includes('z') && !letters.includes('x') && !letters.includes('y') && letters.every(l => l === 'z' || l === 'i')) {
    varSym = 'z';
    // Sostituisco solo la variabile z isolata (non dentro nomi di funzioni)
    workingOriginal = original.replace(/(?<![a-zA-Z])[zZ](?![a-zA-Z])/g, 'x');
  }
  if (letters.some(l => l !== 'x' && l !== 'z' && l !== 'i')) return null;
  if (/(?:sin|sen|cos|tan|tg|cot|cotg|ctg|log\d*|ln)\(/i.test(normRaw)) return null;
  if (/\bconj\(/i.test(normRaw) || /\babs\(/i.test(normRaw) || normRaw.includes('|')) {
    return solveConjugateOrModulusComplex(original, workingOriginal, varSym);
  }

  let leftRaw: string, rightRaw: string;
  try {
    [leftRaw, rightRaw] = eqParts(workingOriginal);
  } catch {
    return null;
  }

  let leftRat: CRational, rightRat: CRational;
  try {
    leftRat = parse(leftRaw, cRationalRing);
    rightRat = parse(rightRaw, cRationalRing);
  } catch {
    return null;
  }

  const allRestrictions = [...leftRat.restrictions, ...rightRat.restrictions].filter(p => cTrim(p).length > 1);
  const fullPoly = cTrim(cpAdd(cpMul(leftRat.num, rightRat.den), cpNeg(cpMul(rightRat.num, leftRat.den))));
  const deg = fullPoly.length - 1;
  const hasNonRealCoeff = fullPoly.some(c => !isCReal(c)) || allRestrictions.some(r => r.some(c => !isCReal(c)));

  // Se non ci sono denominatori variabili, coefficienti non reali, variabile z né grado >= 3,
  // lasciamo lavorare il collaudatissimo percorso esistente per grado <= 2 razionale!
  if (!allRestrictions.length && !hasNonRealCoeff && varSym === 'x' && deg <= 2) {
    return null;
  }

  const denInfo = buildComplexDenominatorSteps(allRestrictions, varSym);

  // Legge di annullamento del prodotto in ℂ quando un membro è zero e l'altro è già fattorizzato
  const normLeft0 = normalise(leftRaw), normRight0 = normalise(rightRaw);
  if (!allRestrictions.length && (normRight0 === '0' || normLeft0 === '0')) {
    const prodSide = normRight0 === '0' ? leftRaw : rightRaw;
    const zeroProd = trySolveZeroProductInComplex(original, prodSide, varSym, denInfo);
    if (zeroProd) return zeroProd;
  }

  // Preparazione algebrica guidata quando non ci sono denominatori variabili e non è un binomio traslato esplicito
  const explicitAffine = !allRestrictions.length ? detectExplicitAffineGroupBinomial(leftRaw, rightRaw, fullPoly) : null;
  let prepSteps: Step[] = [];
  if (!allRestrictions.length && !explicitAffine && varSym === 'x') {
    try {
      const guidanceTools = { normalize: normalise, parse, q, add, sub, neg, mul, div, qText, qLatex };
      const prep = guidedNormalization(workingOriginal, 'Equazione nei numeri complessi', guidanceTools, { imaginaryUnit: true });
      if (prep?.steps.length) prepSteps = prep.steps;
    } catch {
      prepSteps = [];
    }
  }

  // 1. Grado <= 2 (con coefficienti complessi, denominatori variabili o incognita z)
  if (deg <= 2) {
    if (hasNonRealCoeff || allRestrictions.length || varSym === 'z') {
      if (!hasNonRealCoeff) {
        const ratP = toRationalPoly(fullPoly);
        if (ratP && deg >= 1) {
          const solved = solveRationalPolyInComplex(ratP, varSym, allRestrictions.length ? 'Equazione ottenuta' : '', 0);
          if (solved) {
            const accepted: ComplexField[] = [];
            const finalGuide: StepGuidance[] = [];
            for (const cand of solved.roots) {
              if (denInfo.allRestrictionPolys.some(d => denVanishesAtRoot(d, cand, fullPoly))) {
                finalGuide.push({ text: 'Un valore trovato annulla un denominatore originale e va escluso.', latex: `${varSym}=${cLatex(cand)}\\quad\\text{da escludere}` });
              } else {
                accepted.push(cand);
              }
            }
            const steps = [...denInfo.steps, ...prepSteps, ...solved.steps];
            if (denInfo.guides.length && steps.length) steps[0].guideBefore = [...denInfo.guides, ...(steps[0].guideBefore || [])];
            return {
              original,
              family: allRestrictions.length ? 'Equazione fratta nei numeri complessi' : solved.family,
              steps,
              answers: accepted.map(r => (isCReal(r) ? fText(r.re) : cText(r))),
              answerLatex: accepted.map(cLatex),
              ...(varSym !== 'x' && accepted.length
                ? { solutionLatex: accepted.map((r, idx) => `${varSym}_{${idx + 1}}=${cLatex(r)}`).join('\\qquad ') }
                : {}),
              ...(accepted.length ? {} : { note: 'Nessuna soluzione complessa' }),
              ...(finalGuide.length ? { finalGuide } : {}),
            };
          }
        }
      }
      return solveComplexCoeffLowDegree(original, leftRaw, rightRaw, fullPoly, prepSteps, denInfo, varSym);
    }
    return null;
  }

  // 2. Binomio complesso (standard, fratto, traslato o con coefficienti complessi) di grado 3 <= n <= 12
  const binom = explicitAffine || detectShiftedBinomial(fullPoly);
  if (binom) {
    const { n, A, B, p, qShift } = binom;
    const w = cDiv(cNeg(B), A);
    const normL = normalise(leftRaw), normR = normalise(rightRaw);
    const alreadyIsolated = !allRestrictions.length && prepSteps.length === 0 && (
      normL === `x^${n}` || normR === `x^${n}`
    );
    const eqBeforeLatex = allRestrictions.length || prepSteps.length > 0
      ? `${cpLatex(fullPoly, varSym)}=0`
      : equationToLatex(original);
    const dm = buildDeMoivreRootSteps({
      n,
      w,
      p,
      qShift,
      alreadyIsolated,
      equationBeforeIsolateLatex: eqBeforeLatex,
      A,
      B,
      varSymbol: varSym,
    });
    if (!dm) return null;
    const steps = [...denInfo.steps, ...prepSteps, ...dm.steps];
    const extraGuides = [...denInfo.guides, ...dm.guides];
    if (extraGuides.length && steps.length) {
      steps[0].guideBefore = [...extraGuides, ...(steps[0].guideBefore || [])];
    }

    if (dm.algebraicRoots) {
      const accepted: ComplexField[] = [];
      const finalGuide: StepGuidance[] = [];
      for (const cand of uniqueComplexRoots(dm.algebraicRoots)) {
        const hitsDen = denInfo.allRestrictionPolys.some(den => denVanishesAtRoot(den, cand, fullPoly));
        if (hitsDen) {
          finalGuide.push({
            text: 'Un valore trovato non rispetta le condizioni iniziali e va escluso.',
            latex: `${varSym}=${cLatex(cand)}\\quad\\text{da escludere}`,
          });
        } else {
          if (eq(p, Q1) && isCZero(qShift) && !verifyOriginalComplexExpr(leftRaw, rightRaw, cand)) {
            // Con radicali di indice >= 3 + parte reale non nulla, cPow potrebbe rifiutare la verifica diretta;
            // la radice è già certificata su (p·x+q)^n = w quando nessun denominatore si annulla.
          }
          accepted.push(cand);
        }
      }
      return {
        original,
        family: `Binomio complesso di grado ${n}`,
        steps,
        answers: accepted.map(cText),
        answerLatex: accepted.map(cLatex),
        ...(varSym !== 'x' && accepted.length
          ? { solutionLatex: accepted.map((r, idx) => `${varSym}_{${idx + 1}}=${cLatex(r)}`).join('\\qquad ') }
          : {}),
        ...(accepted.length ? {} : { note: 'Nessuna soluzione complessa' }),
        ...(finalGuide.length ? { finalGuide } : {}),
        ...(extraGuides.length && !steps.length ? { finalGuide: [...extraGuides, ...finalGuide] } : {}),
      };
    }

    if (dm.trigonometricRows) {
      // Controlliamo esattamente se uno dei denominatori con radici razionali/notevoli annulla una radice di U^n = w!
      const filteredRows: string[] = [];
      const finalGuide: StepGuidance[] = [];
      for (let k = 0; k < dm.trigonometricRows.length; k++) {
        // Verifica esatta dei denominatori conosciuti: per ogni radice vietata z_b di grado 1 (o z_b nota),
        // controlliamo se p·z_b + q soddisfa U^n = w E ha lo stesso quadrante/angolo di k!
        let excludedLatex: string | null = null;
        for (const zb of denInfo.banned) {
          const uBanned = cAdd(cMul(complex(f(p)), zb), qShift);
          if (cEq(cPow(uBanned, n), w)) {
            const polB = exactPolarOfComplex(uBanned);
            const alphaK = modTwoRational(div(add(exactPolarOfComplex(w)!.tau, q(2 * k)), q(n)));
            if (polB && eq(polB.tau, alphaK)) {
              excludedLatex = cLatex(zb);
              break;
            }
          }
        }
        if (excludedLatex) {
          finalGuide.push({
            text: 'Una radice di De Moivre annulla un denominatore originale e va esclusa.',
            latex: `${varSym}=${excludedLatex}\\quad\\text{da escludere}`,
          });
        } else {
          filteredRows.push(dm.trigonometricRows[k]);
        }
      }
      // Se ci sono denominatori di grado >= 2 non lineari che potrebbero condividere radici col binomio,
      // controlliamo il M.C.D. razionale quando entrambi i polinomi sono razionali:
      const ratNum = toRationalPoly(fullPoly);
      if (ratNum) {
        for (const den of denInfo.allRestrictionPolys) {
          if (den.length - 1 >= 2) {
            const ratDen = toRationalPoly(den);
            if (!ratDen) return null;
            // Algoritmo di Euclide in Q[x]
            let aP = trim([...ratNum]), bP = trim([...ratDen]);
            while (!isZeroPoly(bP)) {
              let rem = [...aP];
              const db = bP.length - 1, leadB = bP[db];
              while (!isZeroPoly(rem) && rem.length - 1 >= db) {
                const diffDeg = rem.length - 1 - db;
                const factor = div(rem[rem.length - 1], leadB);
                const subtrahend: Poly = Array.from({ length: rem.length }, (_, idx) =>
                  idx >= diffDeg ? mul(factor, bP[idx - diffDeg]) : Q0,
                );
                rem = pAdd(rem, pNeg(subtrahend));
              }
              aP = bP;
              bP = rem;
            }
            if (aP.length > 1) return null; // radice irrazionale comune al denominatore non isolata linearmente
          }
        }
      }
      return {
        original,
        family: `Binomio complesso di grado ${n} (forma trigonometrica)`,
        steps,
        answers: [],
        answerLatex: [],
        ...(filteredRows.length
          ? { solutionRows: filteredRows, solutionLatex: `\\begin{gathered}${filteredRows.join('\\\\')}\\end{gathered}` }
          : { note: 'Nessuna soluzione complessa' }),
        ...(finalGuide.length ? { finalGuide } : {}),
      };
    }
  }

  // 3. Polinomio a coefficienti razionali di grado >= 3 scomponibile in ℂ (prodotto di fattori, biquadratica/trinomia, raccoglimento, Ruffini)
  if (!hasNonRealCoeff) {
    const ratPoly = toRationalPoly(fullPoly);
    if (!ratPoly) return null;
    const solved = solveRationalPolyInComplex(ratPoly, varSym, allRestrictions.length ? 'Equazione ottenuta' : '', 0);
    if (!solved) return null;
    const steps = [...denInfo.steps, ...prepSteps, ...solved.steps];
    const guides = [...denInfo.guides, ...solved.guides];
    if (guides.length && steps.length) {
      steps[0].guideBefore = [...guides, ...(steps[0].guideBefore || [])];
    }
    if (solved.trigonometricRows) {
      for (const den of denInfo.allRestrictionPolys) {
        const ratDen = toRationalPoly(den);
        if (!ratDen) return null;
        let aP = trim([...ratPoly]), bP = trim([...ratDen]);
        while (!isZeroPoly(bP)) {
          let rem = [...aP];
          const db = bP.length - 1, leadB = bP[db];
          while (!isZeroPoly(rem) && rem.length - 1 >= db) {
            const diffDeg = rem.length - 1 - db;
            const factor = div(rem[rem.length - 1], leadB);
            const subtrahend: Poly = Array.from({ length: rem.length }, (_, idx) =>
              idx >= diffDeg ? mul(factor, bP[idx - diffDeg]) : Q0,
            );
            rem = pAdd(rem, pNeg(subtrahend));
          }
          aP = bP;
          bP = rem;
        }
        if (aP.length > 1) return null;
      }
      return {
        original,
        family: allRestrictions.length ? `${solved.family} (fratta)` : solved.family,
        steps,
        answers: [],
        answerLatex: [],
        solutionRows: solved.trigonometricRows,
        solutionLatex: `\\begin{gathered}${solved.trigonometricRows.join('\\\\')}\\end{gathered}`,
      };
    }
    const accepted: ComplexField[] = [];
    const finalGuide: StepGuidance[] = [];
    for (const cand of solved.roots) {
      if (denInfo.allRestrictionPolys.some(d => denVanishesAtRoot(d, cand, fullPoly))) {
        finalGuide.push({
          text: 'Un valore trovato non rispetta le condizioni iniziali e va escluso.',
          latex: `${varSym}=${cLatex(cand)}\\quad\\text{da escludere}`,
        });
      } else {
        accepted.push(cand);
      }
    }
    return {
      original,
      family: allRestrictions.length ? `${solved.family} (fratta)` : solved.family,
      steps,
      answers: accepted.map(cText),
      answerLatex: accepted.map(cLatex),
      ...(varSym !== 'x' && accepted.length
        ? { solutionLatex: accepted.map((r, idx) => `${varSym}_{${idx + 1}}=${cLatex(r)}`).join('\\qquad ') }
        : {}),
      ...(accepted.length ? {} : { note: 'Nessuna soluzione complessa' }),
      ...(finalGuide.length ? { finalGuide } : {}),
    };
  }

  return null;
}

