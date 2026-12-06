/* Equazioni fratte e algebriche riconducibili mediante sostituzione di potenza
 * t = x^k (2 <= k <= 12), più fallback affine t = (a·x + b)^k quando il
 * percorso diretto non è applicabile.
 *
 * Esempio guida (foto utente):
 *   1/(5 - x^4) + 1/(x^4 - 3) = 2
 *   -> Pongo t = x^4 >= 0: 1/(5 - t) + 1/(t - 3) = 2
 *   -> C.E.: t != 5, t != 3
 *   -> Equazione in t: 2t^2 - 16t + 32 = 0 -> Delta = 0 -> t_1 = 4 (ammesso)
 *   -> Ritorno alla x: x^4 = 4 -> x^2 = sqrt(4) = 2 -> x_1 = sqrt(2), x_2 = -sqrt(2).
 *
 * Tutte le trasformazioni e verifiche sono esatte in Q e Q(ᵏ√r); nessuna
 * verifica finale ridondante viene mostrata allo studente e ogni box richiede
 * un calcolo effettivo. */
import { equationToLatex } from './equationNotationLatex';
import { replaceXWithT } from './radicalEquations';
import type { Exercise, Field, Q, SolutionDomain, Step } from './equazioni';

type Poly = Q[];
type RationalExpression = { num: Poly; den: Poly; restrictions: Poly[] };
interface Ring<T> {
  num(q: Q): T;
  variable(): T;
  special?(): T;
  symbol?(name: string): T;
  add(a: T, b: T): T;
  neg(a: T): T;
  mul(a: T, b: T): T;
  div(a: T, b: T): T;
  pow(a: T, n: number): T;
  sqrt?(a: T): T;
  root?(a: T, n: number): T;
}

export interface PowerSubTools {
  q(n: bigint | number, d?: bigint | number): Q;
  add(a: Q, b: Q): Q;
  sub(a: Q, b: Q): Q;
  neg(a: Q): Q;
  mul(a: Q, b: Q): Q;
  div(a: Q, b: Q): Q;
  eq(a: Q, b: Q): boolean;
  zero(a: Q): boolean;
  qText(a: Q): string;
  qLatex(a: Q): string;
  f(v: Q): Field;
  fAdd(a: Field, b: Field): Field;
  fNeg(a: Field): Field;
  fMul(a: Field, b: Field): Field;
  fDiv(a: Field, b: Field): Field;
  fPow(a: Field, n: number): Field;
  fRoot(a: Field, n: number): Field;
  fEq(a: Field, b: Field): boolean;
  signField(a: Field): number;
  fText(a: Field): string;
  fLatex(a: Field): string;
  perfectRoot(v: Q, k: number): Q | null;
  sameDisplayMath(a: string, b: string): boolean;
  eqParts(s: string): [string, string];
  parse<T>(input: string, ring: Ring<T>): T;
  fieldRing: Ring<Field>;
  rationalRing: Ring<RationalExpression>;
  trim(a: Poly): Poly;
  pAdd(a: Poly, b: Poly): Poly;
  pNeg(a: Poly): Poly;
  pMul(a: Poly, b: Poly): Poly;
  samePolynomial(a: Poly, b: Poly): boolean;
  isZeroPoly(a: Poly): boolean;
  evalPoly(p: Poly, v: Field): Field;
  polyLatex(p: Poly): string;
  realRoots(p: Poly): Field[];
  realSet(condition: string): string;
  work(step: Step, op: string, left?: string, progress?: string): Step;
  nstep(title: string, prompt: string, expected: Q | Field, formula?: string): Step;
  choice(title: string, prompt: string, expected: string, options: string[]): Step;
  rewriteVariableToT(step: Step, prefix: string): Step;
  formulaWithResultLatex(lhs: string, formulaLatex: string, resultLatex: string): string;
  buildEquation(original: string, domain?: SolutionDomain): Exercise;
  verifyRationalExprAtField(leftRaw: string, rightRaw: string, root: Field): boolean;
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) {
    const r = x % y;
    x = y;
    y = r;
  }
  return x;
}

function unicodeSubscript(n: number): string {
  return String(n).replace(/[0-9]/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
}

function unicodeSuperscript(n: number): string {
  return String(n).replace(/[0-9]/g, d => '⁰¹²³⁴⁵⁶₇⁸₉'[Number(d)]);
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

function absQ(v: Q, t: PowerSubTools): Q {
  return v.n < 0n ? t.neg(v) : v;
}

/** Sostituisce t = P(x)^k in un polinomio in t per verificare l'identità esatta in x. */
function composePolyWithBasePower(polyInT: Poly, basePoly: Poly, k: number, t: PowerSubTools): Poly {
  const Q0 = t.q(0), Q1 = t.q(1);
  let basePowK: Poly = [Q1];
  for (let i = 0; i < k; i++) basePowK = t.pMul(basePowK, basePoly);
  let out: Poly = [Q0];
  let currentPower: Poly = [Q1];
  const tp = t.trim([...polyInT]);
  for (let i = 0; i < tp.length; i++) {
    if (!t.zero(tp[i])) {
      out = t.pAdd(out, currentPower.map(c => t.mul(c, tp[i])));
    }
    if (i + 1 < tp.length) currentPower = t.pMul(currentPower, basePowK);
  }
  return t.trim(out);
}

/** Verifica esatta nell'equazione razionale originale non sostituita: nessun
 * denominatore può annullarsi in xVal e i due membri devono coincidere in Field. */
function verifyRationalAtRoot(leftRaw: string, rightRaw: string, xVal: Field, t: PowerSubTools): boolean {
  const Q0 = t.q(0), Q1 = t.q(1);
  const evalRing: Ring<Field> = {
    num: v => t.f(v),
    variable: () => xVal,
    add: (a, b) => t.fAdd(a, b),
    neg: a => t.fNeg(a),
    mul: (a, b) => t.fMul(a, b),
    div: (a, b) => {
      if (t.fEq(b, t.f(Q0))) throw Error('Denominatore nullo.');
      return t.fDiv(a, b);
    },
    pow: (a, n) => {
      if (n <= 0 && t.fEq(a, t.f(Q0))) throw Error('Potenza non positiva di zero.');
      return t.fPow(a, n);
    },
    root: (a, n) => t.fRoot(a, n),
    sqrt: a => t.fRoot(a, 2),
  };
  try {
    const lv = t.parse(leftRaw, evalRing);
    const rv = t.parse(rightRaw, evalRing);
    return t.fEq(lv, rv);
  } catch {
    return t.verifyRationalExprAtField(leftRaw, rightRaw, xVal);
  }
}

/** Trova il più grande divisore intermedio d | k (1 < d < k) tale che rhs ammetta
 * radice d-esima razionale esatta senza perdere rami reali:
 * valido se d è dispari oppure se k/d è pari (es. x^4 = 4 -> x^2 = 2). */
export function intermediateRationalPowerRoot(
  rhs: Q,
  k: number,
  perfectRoot: (v: Q, n: number) => Q | null,
): { divisor: number; remainingExp: number; midValue: Q } | null {
  if (k < 4 || perfectRoot(rhs, k)) return null;
  for (let d = k - 1; d >= 2; d--) {
    if (k % d !== 0) continue;
    const rem = k / d;
    if (d % 2 === 0 && rem % 2 !== 0) continue;
    if (d % 2 === 0 && rhs.n < 0n) continue;
    const mid = perfectRoot(rhs, d);
    if (mid) return { divisor: d, remainingExp: rem, midValue: mid };
  }
  return null;
}

/** Costruisce i passi di ritorno da (basePoly)^k = tVal (con basePoly di 1° grado
 * alpha*x + beta, in particolare basePoly = x quando alpha = 1, beta = 0). */
function buildReturnStepsForT(
  basePoly: Poly,
  k: number,
  tVal: Q,
  branchNumber: number,
  totalAcceptedT: number,
  currentRootOffset: number,
  t: PowerSubTools,
): { steps: Step[]; roots: Field[]; trivialZeroLine?: string } | null {
  const Q0 = t.q(0), Q1 = t.q(1);
  const beta = basePoly[0] || Q0;
  const alpha = basePoly[1] || Q1;
  const pureX = t.eq(alpha, Q1) && t.zero(beta);
  const baseTex = pureX ? 'x' : `\\left(${t.polyLatex(basePoly)}\\right)`;
  const basePlain = pureX ? 'x' : `(${t.polyLatex(basePoly)})`;
  const steps: Step[] = [];
  const roots: Field[] = [];

  // Caso t = 0: (alpha*x + beta)^k = 0 -> alpha*x + beta = 0
  if (t.zero(tVal)) {
    if (pureX) {
      const idx = currentRootOffset + 1;
      const xTex = totalAcceptedT === 1 ? 'x=0' : `x_{${idx}}=0`;
      steps.push(t.work(
        t.choice(
          `Ritorno alla x · t${branchNumber}`,
          'Sostituisco t = 0 nella relazione di potenza: quale valore assume x?',
          'Una potenza si annulla solo quando la base è zero, quindi x = 0',
          ['Una potenza si annulla solo quando la base è zero, quindi x = 0', 'Non esistono soluzioni reali'],
        ),
        `x^{${k}}=0`,
        `x^{${k}}=0`,
        `x^{${k}}=0\\implies ${xTex}`,
      ));
      return { steps, roots: [t.f(Q0)], trivialZeroLine: `x^{${k}}=0\\implies ${xTex}` };
    }
    const idx = currentRootOffset + 1;
    const xLabel = `x_{${idx}}`;
    const rootX = t.div(t.neg(beta), alpha);
    const factorEq = `${t.polyLatex(basePoly)}=0`;
    const minusBeta = beta.n < 0n ? `-\\left(${t.qLatex(beta)}\\right)` : t.qLatex(t.neg(beta));
    const isolateFormula = `\\dfrac{${minusBeta}}{${t.qLatex(alpha)}}`;
    const isUnitAlpha = (alpha.n < 0n ? -alpha.n : alpha.n) === alpha.d;
    const progress = !isUnitAlpha
      ? t.formulaWithResultLatex(xLabel, isolateFormula, t.qLatex(rootX))
      : `${xLabel}=${t.qLatex(rootX)}`;
    const sLin = t.work(
      t.nstep(
        `Ritorno alla x · soluzione ${idx}`,
        !isUnitAlpha
          ? 'La potenza vale zero quando la base è zero: porto il termine noto a destra cambiandolo di segno e divido per il coefficiente di x.'
          : 'La potenza vale zero quando la base è zero: porto il termine noto a destra cambiandolo di segno e trovo x.',
        rootX,
        `${baseTex}^{${k}}=0\\implies ${factorEq}`,
      ),
      factorEq,
      xLabel,
      progress,
    );
    sLin.guideBefore = [{
      text: 'Sostituisco t = 0 nella relazione della sostituzione.',
      latex: `${baseTex}^{${k}}=0\\implies ${factorEq}`,
    }];
    steps.push(sLin);
    return { steps, roots: [t.f(rootX)] };
  }

  // Caso t < 0 con k pari: nessuna soluzione reale da questo ramo
  if (tVal.n < 0n && k % 2 === 0) {
    const negEq = `${baseTex}^{${k}}=${t.qLatex(tVal)}`;
    steps.push(t.work(
      t.choice(
        `Ritorno alla x · t${branchNumber}`,
        'Il valore trovato per t può essere uguale a una potenza con esponente pari nei numeri reali?',
        'Nessuna soluzione reale',
        ['Una soluzione reale', 'Due soluzioni reali', 'Nessuna soluzione reale'],
      ),
      negEq,
      negEq,
      `${negEq}<0`,
    ));
    return { steps, roots: [] };
  }

  // Eventuale riduzione intermedia razionale (es. x^4 = 4 -> x^2 = sqrt(4) = 2)
  let workExp = k;
  let workRhs = tVal;
  const initialRelation = `${baseTex}^{${k}}=${t.qLatex(tVal)}`;
  let pendingGuide: { text: string; latex: string } | undefined = {
    text: `Torno alla x sostituendo il valore ammesso di t nella relazione ${pureX ? `x${unicodeSuperscript(k)} = t` : `(${t.polyLatex(basePoly)})${unicodeSuperscript(k)} = t`}.`,
    latex: initialRelation,
  };

  const mid = intermediateRationalPowerRoot(workRhs, workExp, t.perfectRoot);
  if (mid) {
    const midOp = mid.divisor === 2 ? `\\sqrt{${t.qLatex(workRhs)}}` : `\\sqrt[${mid.divisor}]{${t.qLatex(workRhs)}}`;
    const remTex = `${baseTex}^{${mid.remainingExp}}`;
    const remPlain = `${basePlain}${unicodeSuperscript(mid.remainingExp)}`;
    const evenNote = mid.divisor % 2 === 0 && mid.remainingExp % 2 === 0
      ? ` (il valore negativo non è accettabile nei reali)`
      : '';
    const sMid = t.work(
      t.nstep(
        `Ritorno alla x · Calcolo ${pureX ? `x${unicodeSuperscript(mid.remainingExp)}` : 'potenza intermedia'}`,
        mid.divisor === 2
          ? `Estraggo la radice quadrata positiva per trovare ${remPlain}${evenNote}.`
          : `Estraggo la radice di indice ${mid.divisor} per trovare ${remPlain}${evenNote}.`,
        t.f(mid.midValue),
        `${remTex}=${mid.divisor === 2 ? `\\sqrt{t}` : `\\sqrt[${mid.divisor}]{t}`}`,
      ),
      midOp,
      remTex,
      `\\begin{gathered}${initialRelation}\\\\${t.formulaWithResultLatex(remTex, midOp, t.qLatex(mid.midValue))}\\end{gathered}`,
    );
    sMid.noSegment = true;
    if (pendingGuide) {
      sMid.guideBefore = [pendingGuide];
      pendingGuide = undefined;
    }
    steps.push(sMid);
    workExp = mid.remainingExp;
    workRhs = mid.midValue;
  }

  // Estrazione delle radici reali di (basePoly)^(workExp) = workRhs
  const absRhs = absQ(workRhs, t);
  let rPos: Field;
  try {
    rPos = t.fRoot(t.f(absRhs), workExp);
  } catch {
    return null;
  }
  const u1 = workRhs.n < 0n ? t.fNeg(rPos) : rPos;
  const uList: Field[] = workExp % 2 === 0 ? [u1, t.fNeg(u1)] : [u1];

  const posRootOp = workExp === 2 ? `\\sqrt{${t.qLatex(absRhs)}}` : `\\sqrt[${workExp}]{${t.qLatex(absRhs)}}`;
  const irred = t.sameDisplayMath(posRootOp, t.fLatex(rPos));
  const powerEq = `${baseTex}^{${workExp}}=${t.qLatex(workRhs)}`;

  for (let bIdx = 0; bIdx < uList.length; bIdx++) {
    const uVal = uList[bIdx];
    const isSecondOpposite = bIdx === 1;
    const rawRootOp = workExp === 2
      ? `${isSecondOpposite ? '-' : ''}\\sqrt{${t.qLatex(workRhs)}}`
      : `${isSecondOpposite ? '-' : ''}\\sqrt[${workExp}]{${t.qLatex(workRhs)}}`;

    if (pureX) {
      const idx = currentRootOffset + roots.length + 1;
      const xLabel = `x_{${idx}}`;
      const formulaRem = workExp % 2 === 0
        ? (workExp === 2 ? `x_{1,2}=\\pm\\sqrt{x^{2}}` : `x_{1,2}=\\pm\\sqrt[${workExp}]{t}`)
        : `x=\\sqrt[${workExp}]{t}`;
      const prompt = isSecondOpposite
        ? 'Scrivo anche la soluzione opposta con il segno meno.'
        : workExp === 2
        ? `Estraggo la radice quadrata positiva per trovare x${unicodeSubscript(idx)}.`
        : workExp % 2 === 0
        ? `Estraggo la radice positiva di indice ${workExp} per trovare x${unicodeSubscript(idx)}.`
        : `Estraggo la radice di indice ${workExp} per trovare x${unicodeSubscript(idx)}.`;
      const sRoot = t.work(
        t.nstep(`Ritorno alla x · soluzione ${idx}`, prompt, uVal, formulaRem),
        irred ? powerEq : rawRootOp,
        xLabel,
        t.formulaWithResultLatex(xLabel, rawRootOp, t.fLatex(uVal)),
      );
      if (!irred) sRoot.noSegment = true;
      if (pendingGuide) {
        sRoot.guideBefore = [pendingGuide];
        pendingGuide = undefined;
      }
      steps.push(sRoot);
      roots.push(uVal);
    } else {
      // Base affine alpha*x + beta = uVal
      const idx = currentRootOffset + roots.length + 1;
      const xLabel = `x_{${idx}}`;
      const uLabel = t.polyLatex(basePoly);
      const sBase = t.work(
        t.nstep(
          `Ritorno alla x · Base ${idx}`,
          isSecondOpposite
            ? 'Scrivo il valore opposto della base con il segno meno.'
            : workExp === 2
            ? 'Estraggo la radice quadrata positiva per ricavare la base.'
            : `Estraggo la radice${workExp % 2 === 0 ? ' positiva' : ''} di indice ${workExp} per ricavare la base.`,
          uVal,
          `${baseTex}^{${workExp}}=${t.qLatex(workRhs)}`,
        ),
        irred ? powerEq : rawRootOp,
        uLabel,
        t.formulaWithResultLatex(uLabel, rawRootOp, t.fLatex(uVal)),
      );
      if (!irred) sBase.noSegment = true;
      if (pendingGuide) {
        sBase.guideBefore = [pendingGuide];
        pendingGuide = undefined;
      }
      steps.push(sBase);

      let rhsLinear = uVal;
      if (!t.zero(beta)) {
        rhsLinear = t.fAdd(uVal, t.fNeg(t.f(beta)));
        const lhsAfterBeta = t.polyLatex([Q0, alpha]);
        const subOp = `\\left(${t.fLatex(uVal)}\\right)-\\left(${t.qLatex(beta)}\\right)`;
        const sShift = t.work(
          t.nstep(
            `Ritorno alla x · Isolo ${t.eq(alpha, Q1) ? `x${unicodeSubscript(idx)}` : 'il termine con x'} (${idx})`,
            'Porto il termine noto al secondo membro cambiandolo di segno.',
            rhsLinear,
            `${uLabel}=${t.fLatex(uVal)}`,
          ),
          subOp,
          t.eq(alpha, Q1) ? xLabel : lhsAfterBeta,
          t.formulaWithResultLatex(t.eq(alpha, Q1) ? xLabel : lhsAfterBeta, subOp, t.fLatex(rhsLinear)),
        );
        sShift.noSegment = true;
        steps.push(sShift);
      }
      const xVal = t.fDiv(rhsLinear, t.f(alpha));
      if (!t.eq(alpha, Q1)) {
        const divOp = `\\dfrac{${t.fLatex(rhsLinear)}}{${t.qLatex(alpha)}}`;
        const linEq = `${t.polyLatex([Q0, alpha])}=${t.fLatex(rhsLinear)}`;
        const literalDiv = t.sameDisplayMath(divOp, t.fLatex(xVal));
        const sDiv = t.work(
          t.nstep(
            `Ritorno alla x · Calcolo x${unicodeSubscript(idx)}`,
            'Divido per il coefficiente della x.',
            xVal,
            `${linEq}\\implies ${xLabel}=\\dfrac{${t.fLatex(rhsLinear)}}{${t.qLatex(alpha)}}`,
          ),
          literalDiv ? linEq : divOp,
          xLabel,
          t.formulaWithResultLatex(xLabel, divOp, t.fLatex(xVal)),
        );
        sDiv.noSegment = true;
        steps.push(sDiv);
      }
      roots.push(xVal);
    }
  }

  return { steps, roots };
}

/** Rileva se un'espressione è funzione razionale della sola potenza (basePoly)^k
 * con 2 <= k <= 12 e costruisce il percorso guidato tramite t = (basePoly)^k. */
function solveWithBasePower(
  original: string,
  basePoly: Poly,
  requireVariableDenominator: boolean,
  t: PowerSubTools,
): Exercise | null {
  if (original.includes(';')) return null;
  let leftRaw: string, rightRaw: string;
  try {
    [leftRaw, rightRaw] = t.eqParts(original);
  } catch {
    return null;
  }
  const Q0 = t.q(0), Q1 = t.q(1);
  const pureX = basePoly.length === 2 && t.zero(basePoly[0]) && t.eq(basePoly[1], Q1);

  // Passo 1: verifica che ogni occorrenza di x compaia esclusivamente come potenza
  // intera non nulla (basePoly)^m e calcola k = MCD(|m|).
  const exponents: number[] = [];
  const negBasePoly = t.pNeg(basePoly);
  type ProbeNode = {
    origPoly: Poly | null;
    validInBase: boolean;
    baseExp?: number;
  };
  const probeRing: Ring<ProbeNode> = {
    num: v => ({ origPoly: [v], validInBase: true }),
    variable: () => (pureX
      ? { origPoly: [Q0, Q1], validInBase: false, baseExp: 1 }
      : { origPoly: [Q0, Q1], validInBase: false }),
    add: (a, b) => {
      const origPoly = a.origPoly && b.origPoly ? t.pAdd(a.origPoly, b.origPoly) : null;
      const isBase = !!origPoly && (t.samePolynomial(origPoly, basePoly) || t.samePolynomial(origPoly, negBasePoly));
      if (a.baseExp !== undefined && !a.validInBase) exponents.push(a.baseExp);
      if (b.baseExp !== undefined && !b.validInBase) exponents.push(b.baseExp);
      if (isBase) return { origPoly, validInBase: false, baseExp: 1 };
      return {
        origPoly,
        validInBase: (a.validInBase || a.baseExp !== undefined) && (b.validInBase || b.baseExp !== undefined),
      };
    },
    neg: a => {
      const origPoly = a.origPoly ? t.pNeg(a.origPoly) : null;
      if (a.baseExp !== undefined && !a.validInBase) {
        exponents.push(a.baseExp);
        return { origPoly, validInBase: true };
      }
      return { origPoly, validInBase: a.validInBase };
    },
    mul: (a, b) => {
      const origPoly = a.origPoly && b.origPoly ? t.pMul(a.origPoly, b.origPoly) : null;
      if (a.baseExp !== undefined && b.baseExp !== undefined) {
        return { origPoly, validInBase: false, baseExp: a.baseExp + b.baseExp };
      }
      if (a.baseExp !== undefined && !a.validInBase) exponents.push(a.baseExp);
      if (b.baseExp !== undefined && !b.validInBase) exponents.push(b.baseExp);
      return {
        origPoly,
        validInBase: (a.validInBase || a.baseExp !== undefined) && (b.validInBase || b.baseExp !== undefined),
      };
    },
    div: (a, b) => {
      let origPoly: Poly | null = null;
      if (a.origPoly && b.origPoly) {
        const tb = t.trim([...b.origPoly]);
        if (tb.length === 1 && !t.zero(tb[0])) origPoly = a.origPoly.map(c => t.div(c, tb[0]));
      }
      if (a.baseExp !== undefined && b.baseExp !== undefined) {
        return { origPoly, validInBase: false, baseExp: a.baseExp - b.baseExp };
      }
      if (a.baseExp !== undefined && !a.validInBase) exponents.push(a.baseExp);
      if (b.baseExp !== undefined && !b.validInBase) exponents.push(b.baseExp);
      return {
        origPoly,
        validInBase: (a.validInBase || a.baseExp !== undefined) && (b.validInBase || b.baseExp !== undefined),
      };
    },
    pow: (a, n) => {
      if (!Number.isInteger(n) || Math.abs(n) > 24) throw Error('Esponente fuori copertura.');
      let origPoly: Poly | null = null;
      if (a.origPoly && n >= 0 && (t.trim([...a.origPoly]).length - 1) * n <= 24) {
        origPoly = [Q1];
        for (let i = 0; i < n; i++) origPoly = t.pMul(origPoly, a.origPoly);
      }
      if (a.baseExp !== undefined) {
        const tot = a.baseExp * n;
        if (tot === 0) throw Error('Potenza zero con base variabile.');
        return { origPoly, validInBase: false, baseExp: tot };
      }
      return { origPoly, validInBase: a.validInBase };
    },
  };

  let lp: ProbeNode, rp: ProbeNode;
  try {
    lp = t.parse(leftRaw, probeRing);
    if (lp.baseExp !== undefined && !lp.validInBase) {
      exponents.push(lp.baseExp);
      lp = { ...lp, validInBase: true };
    }
    rp = t.parse(rightRaw, probeRing);
    if (rp.baseExp !== undefined && !rp.validInBase) {
      exponents.push(rp.baseExp);
      rp = { ...rp, validInBase: true };
    }
  } catch {
    return null;
  }
  if (!lp.validInBase || !rp.validInBase || !exponents.length) return null;

  let k = 0;
  for (const e of exponents) {
    if (e === 0) return null;
    k = k === 0 ? Math.abs(e) : gcdInt(k, Math.abs(e));
  }
  if (k < 2 || k > 12) return null;

  // Passo 2: riscrive l'equazione in t (usando 'x' come segnaposto interno per il solutore).
  type SubNode = {
    origPoly: Poly | null;
    rx: RationalExpression | null;
    text: string;
    baseExp?: number;
    negParity?: boolean;
    kind: 'atom' | 'pow' | 'neg' | 'mul' | 'div' | 'sum';
  };
  const rxConst = (v: Q): RationalExpression => ({ num: [v], den: [Q1], restrictions: [] });
  const tVarRx: RationalExpression = { num: [Q0, Q1], den: [Q1], restrictions: [] };
  const materialize = (n: SubNode): SubNode => {
    if (n.rx) return n;
    if (n.baseExp !== undefined && n.baseExp % k === 0) {
      const m = n.baseExp / k;
      if (Math.abs(m) > 8) throw Error('Grado in t troppo alto.');
      let rx = t.rationalRing.pow(tVarRx, m);
      let baseText = m === 0 ? '1' : m === 1 ? 'x' : m < 0 ? `x^(${m})` : `x^${m}`;
      let baseKind: SubNode['kind'] = m === 0 || m === 1 ? 'atom' : 'pow';
      if (n.negParity) {
        rx = t.rationalRing.neg(rx);
        baseText = `-${baseText}`;
        baseKind = 'neg';
      }
      return { ...n, rx, text: baseText, kind: baseKind };
    }
    throw Error('Espressione non riconducibile alla potenza scelta.');
  };
  const wrapFactor = (n: SubNode) => (n.kind === 'sum' || n.kind === 'neg' || n.kind === 'div' ? `(${n.text})` : n.text);
  const wrapDivLeft = (n: SubNode) => (n.kind === 'sum' || n.kind === 'neg' || n.kind === 'div' ? `(${n.text})` : n.text);
  const wrapDivRight = (n: SubNode) => (n.kind === 'atom' || n.kind === 'pow' ? n.text : `(${n.text})`);
  const wrapPowBase = (n: SubNode) => (/^[a-zA-Z0-9]+$/.test(n.text) ? n.text : `(${n.text})`);

  const subRing: Ring<SubNode> = {
    num: v => ({
      origPoly: [v],
      rx: rxConst(v),
      text: v.d === 1n ? (v.n < 0n ? `(${v.n})` : String(v.n)) : `(${t.qText(v)})`,
      kind: v.d === 1n && v.n >= 0n ? 'atom' : 'div',
    }),
    variable: () => (pureX
      ? { origPoly: [Q0, Q1], rx: null, text: '', baseExp: 1, kind: 'atom' }
      : { origPoly: [Q0, Q1], rx: null, text: '', kind: 'atom' }),
    add: (a, b) => {
      const origPoly = a.origPoly && b.origPoly ? t.pAdd(a.origPoly, b.origPoly) : null;
      if (origPoly && t.samePolynomial(origPoly, basePoly)) {
        return { origPoly, rx: null, text: '', baseExp: 1, negParity: false, kind: 'atom' };
      }
      if (origPoly && t.samePolynomial(origPoly, negBasePoly)) {
        return { origPoly, rx: null, text: '', baseExp: 1, negParity: true, kind: 'atom' };
      }
      try {
        const ma = materialize(a), mb = materialize(b);
        const rx = t.rationalRing.add(ma.rx!, mb.rx!);
        const text = mb.text.startsWith('-') ? `${ma.text}${mb.text}` : `${ma.text}+${mb.text}`;
        return { origPoly, rx, text, kind: 'sum' };
      } catch (err) {
        if (origPoly) return { origPoly, rx: null, text: '', kind: 'sum' };
        throw err;
      }
    },
    neg: a => {
      const origPoly = a.origPoly ? t.pNeg(a.origPoly) : null;
      if (origPoly && t.samePolynomial(origPoly, basePoly)) {
        return { origPoly, rx: null, text: '', baseExp: 1, negParity: false, kind: 'atom' };
      }
      if (origPoly && t.samePolynomial(origPoly, negBasePoly)) {
        return { origPoly, rx: null, text: '', baseExp: 1, negParity: true, kind: 'atom' };
      }
      try {
        const ma = materialize(a);
        const rx = t.rationalRing.neg(ma.rx!);
        const inner = ma.kind === 'sum' || ma.text.startsWith('-') ? `(${ma.text})` : ma.text;
        return { origPoly, rx, text: `-${inner}`, kind: 'neg' };
      } catch (err) {
        if (origPoly) return { origPoly, rx: null, text: '', kind: 'neg' };
        throw err;
      }
    },
    mul: (a, b) => {
      const origPoly = a.origPoly && b.origPoly ? t.pMul(a.origPoly, b.origPoly) : null;
      if (a.baseExp !== undefined && b.baseExp !== undefined) {
        return {
          origPoly,
          rx: null,
          text: '',
          baseExp: a.baseExp + b.baseExp,
          negParity: Boolean(a.negParity) !== Boolean(b.negParity),
          kind: 'pow',
        };
      }
      try {
        const ma = materialize(a), mb = materialize(b);
        return {
          origPoly,
          rx: t.rationalRing.mul(ma.rx!, mb.rx!),
          text: `${wrapFactor(ma)}*${wrapFactor(mb)}`,
          kind: 'mul',
        };
      } catch (err) {
        if (origPoly) return { origPoly, rx: null, text: '', kind: 'mul' };
        throw err;
      }
    },
    div: (a, b) => {
      let origPoly: Poly | null = null;
      if (a.origPoly && b.origPoly) {
        const tb = t.trim([...b.origPoly]);
        if (tb.length === 1 && !t.zero(tb[0])) origPoly = a.origPoly.map(c => t.div(c, tb[0]));
      }
      try {
        const ma = materialize(a), mb = materialize(b);
        return {
          origPoly,
          rx: t.rationalRing.div(ma.rx!, mb.rx!),
          text: `${wrapDivLeft(ma)}/${wrapDivRight(mb)}`,
          kind: 'div',
        };
      } catch (err) {
        if (origPoly) return { origPoly, rx: null, text: '', kind: 'div' };
        throw err;
      }
    },
    pow: (a, n) => {
      let origPoly: Poly | null = null;
      if (a.origPoly && n >= 0 && (t.trim([...a.origPoly]).length - 1) * n <= 24) {
        origPoly = [Q1];
        for (let i = 0; i < n; i++) origPoly = t.pMul(origPoly, a.origPoly);
      }
      if (a.baseExp !== undefined) {
        const flip = Boolean(a.negParity) && Math.abs(n) % 2 === 1;
        return { origPoly, rx: null, text: '', baseExp: a.baseExp * n, negParity: flip, kind: 'pow' };
      }
      const ma = materialize(a);
      const rx = t.rationalRing.pow(ma.rx!, n);
      if (n === 1) return { ...ma, origPoly, rx };
      const expText = n < 0 ? `(${n})` : String(n);
      return { origPoly, rx, text: `${wrapPowBase(ma)}^${expText}`, kind: 'pow' };
    },
  };

  let leftSub: SubNode, rightSub: SubNode;
  try {
    leftSub = materialize(t.parse(leftRaw, subRing));
    rightSub = materialize(t.parse(rightRaw, subRing));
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

  const subRestrictions = [...lCheck.restrictions, ...rCheck.restrictions].filter(p => t.trim([...p]).length > 1);
  if (requireVariableDenominator && !subRestrictions.length) return null;

  // Verifica algebrica esatta: sostituendo t = (basePoly)^k nella forma ridotta in t
  // si deve riottenere esattamente la stessa equazione razionale in x.
  const actualPolyT = t.trim(t.pAdd(t.pMul(lCheck.num, rCheck.den), t.pNeg(t.pMul(rCheck.num, lCheck.den))));
  const composedNumX = composePolyWithBasePower(actualPolyT, basePoly, k, t);
  const composedDenX = composePolyWithBasePower(t.pMul(lCheck.den, rCheck.den), basePoly, k, t);

  // Per k = 2 e base = x, non sostituire casi elementari come 1/(x^2+1)=1 dove
  // il polinomio portato a zero in x ha già grado <= 2 e un solo denominatore.
  if (pureX && k === 2 && composedNumX.length - 1 <= 2 && subRestrictions.length <= 1) {
    return null;
  }

  try {
    // Se i gradi rientrano in rationalRing, confrontiamo anche direttamente i polinomi incrociati.
    const lOrig = t.parse(leftRaw, t.rationalRing);
    const rOrig = t.parse(rightRaw, t.rationalRing);
    const origNumX = t.trim(t.pAdd(t.pMul(lOrig.num, rOrig.den), t.pNeg(t.pMul(rOrig.num, lOrig.den))));
    const origDenX = t.trim(t.pMul(lOrig.den, rOrig.den));
    if (!t.samePolynomial(t.pMul(composedNumX, origDenX), t.pMul(origNumX, composedDenX))) {
      return null;
    }
  } catch {
    // Per esponenti > 8 (es. x^10 o (x-1)^12) rationalRing diretto supera il limite di grado 8:
    // verifichiamo comunque la coincidenza fra subRing.rx e il parsing razionale di subEquation.
    const expectedDiff = t.rationalRing.add(leftSub.rx!, t.rationalRing.neg(rightSub.rx!));
    const actualDiff = t.rationalRing.add(lCheck, t.rationalRing.neg(rCheck));
    if (!t.samePolynomial(t.pMul(expectedDiff.num, actualDiff.den), t.pMul(actualDiff.num, expectedDiff.den))) {
      return null;
    }
  }

  let solvedInT: Exercise;
  try {
    solvedInT = t.buildEquation(subEquation, 'real');
  } catch {
    return null;
  }
  if (solvedInT.solutionLatex?.includes('\\operatorname{radice}')) return null;

  const evenPower = k % 2 === 0;
  const hasDenominatorInT = subRestrictions.length > 0;
  const family = hasDenominatorInT
    ? 'Equazione fratta con sostituzione di potenza'
    : 'Equazione riconducibile per sostituzione di potenza';

  const initialTex = equationToLatex(original);
  const baseTex = pureX ? 'x' : `\\left(${t.polyLatex(basePoly)}\\right)`;
  const basePlain = pureX ? 'x' : `(${t.polyLatex(basePoly)})`;
  const subDefTex = evenPower ? `t=${baseTex}^{${k}}\\ge0` : `t=${baseTex}^{${k}}`;
  const subPreviewTex = replaceXWithT(equationToLatex(subEquation));

  const prefixSteps: Step[] = [
    t.work(
      t.choice(
        'Sostituzione di potenza',
        `Come semplifico l’equazione ponendo t = ${basePlain}${unicodeSuperscript(k)}?`,
        evenPower
          ? `Pongo t = ${basePlain}${unicodeSuperscript(k)} (con t ≥ 0 nei reali) e riscrivo l’equazione in t`
          : `Pongo t = ${basePlain}${unicodeSuperscript(k)} e riscrivo l’equazione in t`,
        [
          evenPower
            ? `Pongo t = ${basePlain}${unicodeSuperscript(k)} (con t ≥ 0 nei reali) e riscrivo l’equazione in t`
            : `Pongo t = ${basePlain}${unicodeSuperscript(k)} e riscrivo l’equazione in t`,
          'Cancello gli esponenti senza sostituire',
          'Pongo sempre t = 0',
        ],
      ),
      initialTex,
      initialTex,
      `\\begin{gathered}${subDefTex}\\\\${subPreviewTex}\\end{gathered}`,
    ),
  ];

  const stripObtained = (s: Step): Step => ({ ...s, title: s.title.replace(/^Equazione ottenuta\s*·\s*/i, '') });

  // Caso identità in t (es. (x^4 + 1)/(x^4 - 3) = (x^4 + 1)/(x^4 - 3))
  if (solvedInT.note?.startsWith('Tutti i')) {
    const rawTSteps = solvedInT.steps
      .filter(s => !/^Verifica\s+\d+\s*·/i.test(s.title))
      .map(s => (/^Condizioni di esistenza/i.test(s.title)
        ? { ...t.rewriteVariableToT(stripObtained(s), 'Equazione in t'), title: s.title }
        : t.rewriteVariableToT(stripObtained(s), 'Equazione in t')));
    const xConditions: string[] = [];
    for (const den of subRestrictions) {
      let rootsT: Field[];
      try {
        rootsT = t.realRoots(den);
      } catch {
        return null;
      }
      for (const rt of rootsT) {
        if (!t.zero((rt as { b: Q }).b)) return null;
        if (evenPower && rt.a.n < 0n) continue;
        const ret = buildReturnStepsForT(basePoly, k, rt.a, 1, 1, 0, t);
        if (!ret) return null;
        for (const rxRoot of ret.roots) {
          const cond = `x\\ne ${t.fLatex(rxRoot)}`;
          if (!xConditions.includes(cond)) xConditions.push(cond);
        }
      }
    }
    const fullCond = xConditions.length ? xConditions.join('\\quad\\text{e}\\quad ') : '';
    return {
      original,
      family,
      steps: [...prefixSteps, ...rawTSteps],
      answers: [],
      answerLatex: [],
      ...(fullCond ? { solutionLatex: t.realSet(fullCond) } : { note: 'Tutti i numeri reali' }),
    };
  }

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

  // Raccoglie i candidati t (ammessi dai denominatori in t) e verifica che siano razionali
  // così da evitare radicali annidati non elementari del tipo ᵏ√(a + b√r).
  const candidateT: Q[] = [];
  for (const ans of solvedInT.answers) {
    let tVal: Field;
    try {
      tVal = t.parse(ans, t.fieldRing);
    } catch {
      return null;
    }
    if (!t.zero((tVal as { b: Q }).b)) return null;
    const ev = t.evalPoly(actualPolyT, tVal);
    if (!t.zero(ev.a) || !t.zero((ev as { b: Q }).b)) return null;
    const denOk = subRestrictions.every(den => t.signField(t.evalPoly(den, tVal)) !== 0);
    if (!denOk) {
      addExcludedT(`t=${t.qLatex(tVal.a)}\\quad\\text{da escludere}`);
      continue;
    }
    if (!candidateT.some(prev => t.eq(prev, tVal.a))) {
      candidateT.push(tVal.a);
    }
  }

  let tSteps = solvedInT.steps
    .filter(s => !/^Verifica\s+\d+\s*·/i.test(s.title))
    .map(s => (/^Condizioni di esistenza/i.test(s.title)
      ? { ...t.rewriteVariableToT(stripObtained(s), 'Equazione in t'), title: s.title }
      : t.rewriteVariableToT(stripObtained(s), 'Equazione in t')));

  tSteps = tSteps.filter(s => !isCandidateCheck(s.title));

  if (!candidateT.length) {
    excludedTLatex.forEach((exTex, idx) => {
      tSteps.push(t.work(
        t.choice(
          `Controllo t${idx + 1}`,
          'Il valore trovato per t rispetta le condizioni di esistenza?',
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

  // Passo 3: ritorno alla x per ciascun candidato t ammesso dai denominatori
  const backSteps: Step[] = [];
  const finalRoots: Field[] = [];
  const trivialZeroLines: string[] = [];

  for (let i = 0; i < candidateT.length; i++) {
    const tv = candidateT[i];
    const ret = buildReturnStepsForT(basePoly, k, tv, i + 1, candidateT.length, finalRoots.length, t);
    if (!ret) return null;
    for (const rx of ret.roots) {
      if (!verifyRationalAtRoot(leftRaw, rightRaw, rx, t)) return null;
      if (!finalRoots.some(prev => t.fEq(prev, rx))) {
        finalRoots.push(rx);
      }
    }
    if (ret.trivialZeroLine) trivialZeroLines.push(ret.trivialZeroLine);
    backSteps.push(...ret.steps);
  }

  const allSteps = [...prefixSteps, ...tSteps, ...backSteps];
  if (trivialZeroLines.length) {
    for (let i = allSteps.length - 1; i >= 0; i--) {
      if (allSteps[i].kind !== 'choice') {
        allSteps[i] = {
          ...allSteps[i],
          progressLatex: appendLinesToProgress(allSteps[i].progressLatex, trivialZeroLines),
        };
        break;
      }
    }
  }

  return {
    original,
    family,
    steps: allSteps,
    answers: finalRoots.map(t.fText),
    answerLatex: finalRoots.map(t.fLatex),
    ...(finalRoots.length ? {} : { note: 'Nessuna soluzione reale' }),
  };
}

/** 1. Sostituzione t = x^k (2 <= k <= 12) per equazioni fratte in potenze di x^k. */
export function solvePowerSubstitution(original: string, t: PowerSubTools): Exercise | null {
  const Q0 = t.q(0), Q1 = t.q(1);
  return solveWithBasePower(original, [Q0, Q1], true, t);
}

/** Estrae i candidati binomi affini alpha*x + beta elevati a potenza (alpha*x + beta)^n
 * con |n| >= 2, per il fallback t = (alpha*x + beta)^k quando il percorso in x fallisce. */
export function solveAffinePowerFallback(original: string, t: PowerSubTools): Exercise | null {
  if (original.includes(';')) return null;
  let leftRaw: string, rightRaw: string;
  try {
    [leftRaw, rightRaw] = t.eqParts(original);
  } catch {
    return null;
  }
  const Q0 = t.q(0), Q1 = t.q(1);
  const candidates: Poly[] = [];
  const pushCandidate = (p: Poly | null) => {
    if (!p) return;
    const tp = t.trim([...p]);
    // Binomio lineare con termine noto non nullo (il caso beta = 0 è già coperto da x^k)
    if (tp.length === 2 && !t.zero(tp[0]) && !t.zero(tp[1])) {
      if (!candidates.some(prev => t.samePolynomial(prev, tp) || t.samePolynomial(prev, t.pNeg(tp)))) {
        candidates.push(tp);
      }
    }
  };
  const scanRing: Ring<{ poly: Poly | null }> = {
    num: v => ({ poly: [v] }),
    variable: () => ({ poly: [Q0, Q1] }),
    add: (a, b) => ({ poly: a.poly && b.poly ? t.pAdd(a.poly, b.poly) : null }),
    neg: a => ({ poly: a.poly ? t.pNeg(a.poly) : null }),
    mul: (a, b) => ({ poly: a.poly && b.poly ? t.pMul(a.poly, b.poly) : null }),
    div: (a, b) => {
      if (a.poly && b.poly) {
        const tb = t.trim([...b.poly]);
        if (tb.length === 1 && !t.zero(tb[0])) return { poly: a.poly.map(c => t.div(c, tb[0])) };
      }
      return { poly: null };
    },
    pow: (a, n) => {
      if (Math.abs(n) >= 2 && a.poly) pushCandidate(a.poly);
      if (a.poly && n >= 0 && (t.trim([...a.poly]).length - 1) * n <= 12) {
        let r: Poly = [Q1];
        for (let i = 0; i < n; i++) r = t.pMul(r, a.poly);
        return { poly: r };
      }
      return { poly: null };
    },
  };
  try {
    t.parse(leftRaw, scanRing);
    t.parse(rightRaw, scanRing);
  } catch {
    return null;
  }
  for (const base of candidates) {
    const solved = solveWithBasePower(original, base, false, t);
    if (solved) return solved;
  }
  return null;
}
