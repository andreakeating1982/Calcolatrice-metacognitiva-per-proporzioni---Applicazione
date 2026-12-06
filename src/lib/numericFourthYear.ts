/** Percorsi numerici guidati per il 4° anno di liceo scientifico (campo reale):
 * - equazioni esponenziali con basi commensurabili anche a secondo membro numerico
 *   (es. 4^x=8), potenze ed equazioni per sostituzione in base e (numero di Nepero)
 *   ed esponenziali elementari risolubili tramite logaritmo esatto;
 * - equazioni logaritmiche con somme, differenze e multipli interi di logaritmi
 *   nella stessa base (con conservazione ed esclusione esatta delle C.E. originarie)
 *   ed equazioni logaritmiche per sostituzione t = log_b(P(x)) o t = ln(P(x));
 * - equazioni goniometriche in radianti con tutti gli angoli notevoli, isolamento
 *   affine, equazioni algebriche in sin/cos/tan (anche con identità pitagorica e
 *   formule di duplicazione), equazioni omogenee di 1° e 2° grado in sin e cos,
 *   equazioni lineari in sin e cos con coefficienti radicali (metodo dell'angolo
 *   aggiunto) e confronti tra funzioni goniometriche di argomenti lineari distinti.
 *
 * Tutti i calcoli e i controlli di dominio usano aritmetica esatta in Q e Field
 * (BigInt e radicali quadratici esatti), senza approssimazioni in virgola mobile
 * e senza passi di verifica finale o box passivi privi di calcolo. */
import {
  Q0, Q1, abs, add, sub, mul, div, neg, eq, zero, q, qLatex, qText,
  f, clean, fAdd, fNeg, fMul, fDiv, fPow, fRoot, fSqrt, fEq, signField, fText, fLatex,
  perfectRoot, fieldRing, evalPoly,
  normalise, eqParts, parse,
  trim, pAdd, pNeg, pMul, pRing, isZeroPoly, polyLatex, polyString,
  unicodeSubscript,
  type Exercise, type Field, type Poly, type Q, type Ring, type Step, type StepGuidance,
} from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { isTrivialNumericStep } from './numericTrace';
import { replaceXWithT } from './radicalEquations';

type RealSolver = (equation: string) => Exercise;
type TrigKind = 'sin' | 'cos' | 'tan';

function normMath(s: string): string {
  return (s || '')
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\left|\\right|\s+/g, '')
    .replace(/^\(([-+]?\d+)\)$/, '$1');
}

function isStepGenuine(step: Step): boolean {
  if (step.kind === 'choice') return false;
  if (step.kind === 'monomial' || step.kind === 'polynomial') return true;
  const op = step.operationLatex || '';
  const expTex = equationToLatex(step.expected);
  if (normMath(op) === normMath(expTex)) return false;
  if (normMath(op) === `${normMath(expTex)}=x` || normMath(op) === `x=${normMath(expTex)}`) return false;
  if (/^[+-]?[xyzt](?:\^\{?\d+\}?)?=0$/i.test(normMath(op)) && step.expected === '0') return false;
  if (isTrivialNumericStep({ ...step, noSegment: false, formulaLabel: undefined })) return false;
  return true;
}

class StepCollector {
  readonly steps: Step[] = [];
  private pending: StepGuidance[] = [];

  guide(text: string, latex?: string) {
    if (!text && !latex) return;
    const item: StepGuidance = { text, ...(latex ? { latex } : {}) };
    if (!this.pending.some(g => g.text === item.text && g.latex === item.latex)) {
      this.pending.push(item);
    }
  }

  guides(items?: StepGuidance[]) {
    for (const g of items || []) this.guide(g.text, g.latex);
  }

  pushNumber(
    title: string,
    prompt: string,
    value: Q | Field,
    operationLatex: string,
    solvedLeftLatex: string,
    progressLatex: string,
    extra?: { formula?: string; formulaLabel?: string; equationProgressLatex?: string },
  ) {
    const asField = 'r' in value ? clean(value) : f(value);
    const expected = fText(asField);
    const candidate: Step = {
      title,
      prompt,
      expected,
      kind: 'number',
      operationLatex,
      solvedLeftLatex,
      progressLatex,
      noSegment: true,
      ...(extra?.formula ? { formula: extra.formula } : {}),
      ...(extra?.formulaLabel ? { formulaLabel: extra.formulaLabel } : {}),
      ...(extra?.equationProgressLatex ? { equationProgressLatex: extra.equationProgressLatex } : {}),
    };
    if (!isStepGenuine(candidate)) {
      if (progressLatex) this.guide(prompt, progressLatex);
      return;
    }
    const guides = this.pending.splice(0);
    this.steps.push({
      ...candidate,
      ...(guides.length ? { guideBefore: guides } : {}),
    });
  }

  pushExternalSteps(steps: Step[], prefix?: string, toT = false) {
    for (const raw of steps) {
      const converted = toT ? rewriteStepToT(raw, prefix) : prefix ? { ...raw, title: `${prefix} · ${raw.title}` } : { ...raw };
      if (!isStepGenuine(converted)) {
        this.guides(converted.guideBefore);
        continue;
      }
      const guides = [...this.pending.splice(0), ...(converted.guideBefore || [])];
      const dedup: StepGuidance[] = [];
      for (const g of guides) {
        if (!dedup.some(old => old.text === g.text && old.latex === g.latex)) dedup.push(g);
      }
      this.steps.push({
        ...converted,
        ...(dedup.length ? { guideBefore: dedup } : { guideBefore: undefined }),
      });
    }
  }

  flushFinalGuides(extra?: StepGuidance[]): StepGuidance[] | undefined {
    const all: StepGuidance[] = [];
    for (const g of [...this.pending.splice(0), ...(extra || [])]) {
      if (!all.some(old => old.text === g.text && old.latex === g.latex)) all.push(g);
    }
    return all.length ? all : undefined;
  }
}

function rewriteStepToT(step: Step, prefix?: string): Step {
  const tex = (s?: string) => (s !== undefined ? replaceXWithT(s) : undefined);
  const cleanTitle = tex(step.title.replace(/^\d+\s*·\s*/, '')) || step.title;
  return {
    ...step,
    title: prefix ? `${prefix} · ${cleanTitle}` : cleanTitle,
    prompt: tex(step.prompt) || step.prompt,
    ...(step.kind === 'polynomial' || step.kind === 'monomial'
      ? { expected: tex(step.expected) || step.expected }
      : {}),
    ...(step.guideBefore
      ? { guideBefore: step.guideBefore.map(g => ({ text: tex(g.text) || g.text, ...(g.latex ? { latex: tex(g.latex) } : {}) })) }
      : {}),
    ...(step.formula ? { formula: tex(step.formula) } : {}),
    ...(step.operationLatex ? { operationLatex: tex(step.operationLatex) } : {}),
    ...(step.solvedLeftLatex ? { solvedLeftLatex: tex(step.solvedLeftLatex) } : {}),
    ...(step.progressLatex ? { progressLatex: tex(step.progressLatex) } : {}),
    ...(step.equationProgressLatex ? { equationProgressLatex: tex(step.equationProgressLatex) } : {}),
    ...(step.equationCalculationTemplateLatex ? { equationCalculationTemplateLatex: tex(step.equationCalculationTemplateLatex) } : {}),
    ...(step.calculationTemplateLatex ? { calculationTemplateLatex: tex(step.calculationTemplateLatex) } : {}),
    ...(step.pillDetailLatex ? { pillDetailLatex: tex(step.pillDetailLatex) } : {}),
    ...(step.calculationProgressLatex ? { calculationProgressLatex: tex(step.calculationProgressLatex) } : {}),
  };
}

function scalePoly(p: Poly, c: Q): Poly {
  return trim(p.map(v => mul(v, c)));
}

function onlyPolynomial(expr: string): Poly | null {
  try {
    const p = trim(parse(expr, pRing));
    if (p.length > 5) return null;
    return p;
  } catch {
    return null;
  }
}

function onlyLinear(expr: string): { a: Q; b: Q; poly: Poly } | null {
  const p = onlyPolynomial(expr);
  if (!p || p.length > 2) return null;
  const a = p[1] || Q0;
  const b = p[0] || Q0;
  if (zero(a)) return null;
  return { a, b, poly: p };
}

function endBalancedGroup(s: string, openIdx: number): number {
  if (s[openIdx] !== '(') return -1;
  let depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function uniqueFields(items: Field[]): Field[] {
  const out: Field[] = [];
  for (const item of items) {
    const c = clean(item);
    if (!out.some(old => fEq(old, c))) out.push(c);
  }
  return out;
}

function finiteExercise(
  original: string,
  family: string,
  collector: StepCollector,
  roots: Field[],
  extraGuides?: StepGuidance[],
): Exercise {
  const uniq = uniqueFields(roots);
  const finalGuide = collector.flushFinalGuides(extraGuides);
  if (!uniq.length) {
    return {
      original,
      family,
      steps: collector.steps,
      answers: [],
      answerLatex: [],
      note: 'Nessuna soluzione reale',
      ...(finalGuide ? { finalGuide } : {}),
    };
  }
  return {
    original,
    family,
    steps: collector.steps,
    answers: uniq.map(fText),
    answerLatex: uniq.map(fLatex),
    ...(finalGuide ? { finalGuide } : {}),
  };
}

function symbolicExercise(
  original: string,
  family: string,
  collector: StepCollector,
  solutionLatex: string,
  extraGuides?: StepGuidance[],
): Exercise {
  const finalGuide = collector.flushFinalGuides(extraGuides);
  return {
    original,
    family,
    steps: collector.steps,
    answers: [],
    answerLatex: [],
    solutionLatex,
    ...(finalGuide ? { finalGuide } : {}),
  };
}

function linearSymbolLatex(a: Q, b: Q, sym: string): string {
  return replaceXWithT(polyLatex([b, a])).replace(/t/g, sym);
}

/* ============================================================================
 * 1. EQUAZIONI ESPONENZIALI (basi commensurabili, base e, logaritmi esatti)
 * ============================================================================ */

type ParsedExpAtom = { base: 'e' | Q; exp: Poly; raw: string };

function parseSingleExpSide(side: string): ParsedExpAtom | null {
  const s = normalise(side);
  const idx = s.indexOf('^');
  if (idx <= 0) return null;
  const baseStr = s.slice(0, idx);
  const expStr = s.slice(idx + 1);
  if (!/[xX]/.test(expStr)) return null;
  if (!/^[xX]$/.test(expStr)) {
    const end = endBalancedGroup(expStr, 0);
    if (end !== expStr.length) return null;
  }
  const expPoly = onlyPolynomial(expStr);
  if (!expPoly || expPoly.length < 2) return null;
  if (baseStr === 'e' || baseStr === '(e)') {
    return { base: 'e', exp: expPoly, raw: s };
  }
  if (/[a-zA-Z]/.test(baseStr)) return null;
  try {
    const bVal = parse(baseStr, fieldRing);
    if (!zero(bVal.b) || bVal.a.n <= 0n || eq(bVal.a, Q1)) return null;
    return { base: bVal.a, exp: expPoly, raw: s };
  } catch {
    return null;
  }
}

function parsePureEPower(side: string): Q | null {
  const s = normalise(side);
  if (s === '1') return Q0;
  if (s === 'e') return Q1;
  if (s === '1/e') return q(-1);
  const m = /^e\^(.+)$/.exec(s);
  if (m) {
    try {
      const v = parse(m[1], fieldRing);
      if (zero(v.b)) return v.a;
    } catch {
      return null;
    }
  }
  const inv = /^1\/e\^(.+)$/.exec(s);
  if (inv) {
    try {
      const v = parse(inv[1], fieldRing);
      if (zero(v.b)) return neg(v.a);
    } catch {
      return null;
    }
  }
  return null;
}

function integerPowerOfRational(target: Q, base: Q): number | null {
  for (let k = -12; k <= 12; k++) {
    if (k === 0) continue;
    const p = fPow(f(base), k);
    if (zero(p.b) && eq(p.a, target)) return k;
  }
  return null;
}

function findCommonRationalBase(a: Q, c: Q): { base: Q; m: number; n: number } | null {
  const candidates: Q[] = [];
  const pushCand = (cand: Q | null) => {
    if (!cand || cand.n <= 0n || eq(cand, Q1)) return;
    const normalized = cand.n < cand.d ? div(Q1, cand) : cand;
    if (!candidates.some(old => eq(old, normalized))) candidates.push(normalized);
    if (!candidates.some(old => eq(old, cand))) candidates.push(cand);
  };
  for (let d = 1; d <= 8; d++) {
    pushCand(d === 1 ? a : perfectRoot(a, d));
    pushCand(d === 1 ? c : perfectRoot(c, d));
  }
  for (const cand of candidates) {
    const m = integerPowerOfRational(a, cand);
    const n = integerPowerOfRational(c, cand);
    if (m !== null && n !== null) return { base: cand, m, n };
  }
  return null;
}

function scanBaseEAtoms(input: string): { start: number; end: number; text: string; k: number }[] | null {
  const s = normalise(input);
  const out: { start: number; end: number; text: string; k: number }[] = [];
  for (let i = 0; i < s.length; ) {
    if (s[i] === 'e' && !(i > 0 && /[a-zA-Z0-9_]/.test(s[i - 1])) && s[i + 1] === '^') {
      const next = i + 2;
      let end = -1;
      if (/[xX]/.test(s[next] || '') && s[next + 1] !== '^') {
        end = next + 1;
      } else if (s[next] === '(') {
        const close = endBalancedGroup(s, next);
        if (close > 0) end = close;
      }
      if (end < 0) return null;
      const expText = s.slice(next, end);
      const lin = onlyLinear(expText);
      if (!lin || !zero(lin.b) || lin.a.d !== 1n || abs(lin.a.n) > 6n) return null;
      out.push({ start: i, end, text: s.slice(i, end), k: Number(lin.a.n) });
      i = end;
      continue;
    }
    i++;
  }
  return out.length ? out : null;
}

function solveExponentialIsolated(
  original: string,
  expAtom: ParsedExpAtom,
  rhsSide: string,
  solveReal: RealSolver,
  collector: StepCollector,
): Exercise | null {
  const baseTex = expAtom.base === 'e' ? '\\mathrm{e}' : `(${qLatex(expAtom.base)})`;
  const expTex = polyLatex(expAtom.exp);

  if (expAtom.base === 'e') {
    const otherExp = parseSingleExpSide(rhsSide);
    if (otherExp && otherExp.base === 'e') {
      const eqExps = `${polyString(expAtom.exp)}=${polyString(otherExp.exp)}`;
      collector.guide(
        'Le potenze hanno la stessa base e positiva e diversa da 1: uguaglio gli esponenti.',
        `${expTex}=${polyLatex(otherExp.exp)}`,
      );
      const subEx = solveReal(eqExps);
      collector.pushExternalSteps(subEx.steps, 'Equazione degli esponenti');
      if (subEx.note) {
        const finalGuide = collector.flushFinalGuides(subEx.finalGuide);
        return { original, family: 'Equazione esponenziale in base e', steps: collector.steps, answers: [], answerLatex: [], note: subEx.note, ...(finalGuide ? { finalGuide } : {}) };
      }
      const roots = subEx.answers.map(v => parse(v, fieldRing));
      return finiteExercise(original, 'Equazione esponenziale in base e', collector, roots, subEx.finalGuide);
    }
    const purePower = parsePureEPower(rhsSide);
    if (purePower !== null && !/[xX]/.test(rhsSide)) {
      if (zero(purePower)) {
        collector.pushNumber(
          'Esponente in base e',
          'Trovo l’esponente che rende la potenza di e uguale a 1.',
          Q0,
          '\\mathrm{e}^{\\square}=1',
          '\\text{esponente}',
          `${expTex}=0`,
        );
      } else {
        collector.guide(
          'Riscrivo il secondo membro come potenza in base e e uguaglio gli esponenti.',
          `${expTex}=${qLatex(purePower)}`,
        );
      }
      const subEx = solveReal(`${polyString(expAtom.exp)}=${qText(purePower)}`);
      collector.pushExternalSteps(subEx.steps, 'Equazione degli esponenti');
      const roots = subEx.answers.map(v => parse(v, fieldRing));
      return finiteExercise(original, 'Equazione esponenziale in base e', collector, roots, subEx.finalGuide);
    }
  }

  if (/(?<![a-zA-Z])e(?![a-zA-Z])|[xX]/.test(rhsSide)) return null;
  let rhsVal: Field;
  try {
    rhsVal = clean(parse(rhsSide, fieldRing));
  } catch {
    return null;
  }

  if (signField(rhsVal) <= 0) {
    collector.guide(
      'Una potenza con base positiva è sempre strettamente positiva: non può essere nulla né negativa.',
      `${baseTex}^{${expTex}}>0`,
    );
    return finiteExercise(original, 'Equazione esponenziale', collector, []);
  }

  // Caso basi commensurabili con secondo membro razionale (es. 4^x = 8)
  if (expAtom.base !== 'e' && zero(rhsVal.b)) {
    if (eq(rhsVal.a, Q1)) {
      collector.pushNumber(
        'Esponente nullo',
        'Trovo l’esponente che rende la potenza uguale a 1.',
        Q0,
        `${baseTex}^{\\square}=1`,
        '\\text{esponente}',
        `${expTex}=0`,
      );
      const subEx = solveReal(`${polyString(expAtom.exp)}=0`);
      collector.pushExternalSteps(subEx.steps, 'Equazione degli esponenti');
      return finiteExercise(original, 'Equazione esponenziale', collector, subEx.answers.map(v => parse(v, fieldRing)), subEx.finalGuide);
    }
    const common = findCommonRationalBase(expAtom.base, rhsVal.a);
    if (common) {
      const bTex = `(${qLatex(common.base)})`;
      const scaledExp = scalePoly(expAtom.exp, q(common.m));
      const scaledExpTex = polyLatex(scaledExp);
      collector.guide(
        `Riconosco la base comune ${qText(common.base)} tra ${qText(expAtom.base)} e ${qText(rhsVal.a)}.`,
        `${qLatex(expAtom.base)}=${bTex}^{m},\\quad ${qLatex(rhsVal.a)}=${bTex}^{n}`,
      );
      if (common.m !== 1) {
        collector.pushNumber(
          'Esponente della prima base',
          'Scrivo la base della potenza come potenza della base comune e calcolo l’esponente.',
          q(common.m),
          `${bTex}^{\\square}=${qLatex(expAtom.base)}`,
          'm',
          `${bTex}^{${scaledExpTex}}=${qLatex(rhsVal.a)}`,
        );
      }
      collector.pushNumber(
        'Esponente del secondo membro',
        'Scrivo il secondo membro come potenza della stessa base comune e calcolo l’esponente.',
        q(common.n),
        `${bTex}^{\\square}=${qLatex(rhsVal.a)}`,
        'n',
        `${scaledExpTex}=${common.n}`,
      );
      const subEx = solveReal(`${polyString(scaledExp)}=${common.n}`);
      collector.pushExternalSteps(subEx.steps, 'Equazione degli esponenti');
      const roots = subEx.answers.map(v => parse(v, fieldRing));
      return finiteExercise(original, 'Equazione esponenziale', collector, roots, subEx.finalGuide);
    }
  }

  // Caso esponenziale con esponente lineare e risultato logaritmico esatto (es. 2^x = 5, e^(2*x+1) = 7)
  if (expAtom.exp.length > 2) return null;
  const a = expAtom.exp[1] || Q0;
  const b = expAtom.exp[0] || Q0;
  if (zero(a)) return null;
  const logTex =
    expAtom.base === 'e'
      ? `\\ln\\!\\left(${fLatex(rhsVal)}\\right)`
      : `\\dfrac{\\ln\\!\\left(${fLatex(rhsVal)}\\right)}{\\ln\\!\\left(${qLatex(expAtom.base)}\\right)}`;

  if (eq(a, Q1) && zero(b)) {
    const sol =
      expAtom.base === 'e'
        ? `x=\\ln\\!\\left(${fLatex(rhsVal)}\\right)`
        : `x=\\log_{${qLatex(expAtom.base)}}\\!\\left(${fLatex(rhsVal)}\\right)=${logTex}`;
    collector.guide(
      'La potenza è già isolata e il secondo membro è positivo: applico direttamente la definizione di logaritmo.',
      sol,
    );
    return symbolicExercise(original, 'Equazione esponenziale in forma logaritmica esatta', collector, sol);
  }

  collector.guide(
    expAtom.base === 'e'
      ? 'Applico il logaritmo naturale a entrambi i membri.'
      : 'Applico il logaritmo a entrambi i membri per portare l’esponente davanti.',
    `${expTex}=${logTex}`,
  );

  const constPart = div(neg(b), a);
  const logCoeff = div(Q1, a);
  if (!zero(b)) {
    collector.pushNumber(
      'Termine razionale',
      'Isolo la parte razionale sottraendo il termine noto e dividendo per il coefficiente di x.',
      constPart,
      `${linearSymbolLatex(a, b, 'q')}=0`,
      '\\text{termine razionale}',
      `x=${qLatex(constPart)}+\\dfrac{${logTex}}{${qLatex(a)}}`,
      { formula: 'ax+b=L \\implies x=-\\frac{b}{a}+\\frac{1}{a}L', formulaLabel: 'ISOLAMENTO LINEARE' },
    );
  }
  if (!eq(abs(a.n) === a.d ? Q1 : Q0, Q1)) {
    collector.pushNumber(
      'Coefficiente del logaritmo',
      'Calcolo il reciproco del coefficiente di x che moltiplica il logaritmo.',
      logCoeff,
      `${linearSymbolLatex(a, Q0, 's')}=1`,
      '\\text{coeff. log}',
      zero(constPart) ? `x=${qLatex(logCoeff)}\\cdot ${logTex}` : `x=${qLatex(constPart)}${logCoeff.n < 0n ? '' : '+'}${qLatex(logCoeff)}\\cdot ${logTex}`,
    );
  } else if (eq(a, q(-1))) {
    collector.pushNumber(
      'Segno del logaritmo',
      'Divido per −1 il coefficiente davanti al logaritmo.',
      logCoeff,
      '-s=1',
      '\\text{coeff. log}',
      zero(constPart) ? `x=-${logTex}` : `x=${qLatex(constPart)}-${logTex}`,
    );
  }

  const numTex = zero(b) ? logTex : `${logTex}${b.n > 0n ? `-${qLatex(b)}` : `+${qLatex(neg(b))}`}`;
  const sol = eq(a, Q1) ? `x=${numTex}` : eq(a, q(-1)) ? `x=-\\left(${numTex}\\right)` : `x=\\dfrac{${numTex}}{${qLatex(a)}}`;
  return symbolicExercise(original, 'Equazione esponenziale in forma logaritmica esatta', collector, sol);
}

function solveFourthYearExponential(original: string, solveReal: RealSolver): Exercise | null {
  let parts: [string, string];
  try {
    parts = eqParts(original);
  } catch {
    return null;
  }
  const [lhs, rhs] = parts;
  const collector = new StepCollector();

  const leftExp = parseSingleExpSide(lhs);
  const rightExp = parseSingleExpSide(rhs);
  if (leftExp) {
    const direct = solveExponentialIsolated(original, leftExp, rhs, solveReal, collector);
    if (direct) return direct;
  }
  if (rightExp && !leftExp) {
    const direct = solveExponentialIsolated(original, rightExp, lhs, solveReal, collector);
    if (direct) return direct;
  }

  // Equazioni in base e riconducibili a t = e^x > 0 (anche con isolamento lineare es. 2*e^x - 6 = 0)
  const eAtoms = scanBaseEAtoms(original);
  if (eAtoms && eAtoms.length > 0) {
    const s = normalise(original);
    let masked = '';
    let last = 0;
    for (const atom of eAtoms) {
      masked += s.slice(last, atom.start);
      const absK = Math.abs(atom.k);
      const powExpr = absK === 1 ? 'x' : `(x^${absK})`;
      masked += atom.k > 0 ? powExpr : `(1/${powExpr})`;
      last = atom.end;
    }
    masked += s.slice(last);
    const leftover = masked.replace(/[xX]/g, '');
    if (/[a-zA-Z]/.test(leftover.replace(/sqrt|root-?\d+/gi, ''))) return null;

    let subEx: Exercise;
    try {
      subEx = solveReal(masked);
    } catch {
      return null;
    }
    if (subEx.note === 'Tutti i numeri reali') {
      const finalGuide = collector.flushFinalGuides();
      return { original, family: 'Equazione esponenziale in base e', steps: collector.steps, answers: [], answerLatex: [], note: 'Tutti i numeri reali', ...(finalGuide ? { finalGuide } : {}) };
    }
    if (subEx.note === 'Nessuna soluzione reale' || (!subEx.answers.length && !subEx.steps.length)) {
      return finiteExercise(original, 'Equazione esponenziale in base e', collector, []);
    }
    if (!subEx.answers.length) return null;

    const eqInTLatex = replaceXWithT(equationToLatex(masked));
    collector.guide('Pongo t uguale all’esponenziale in base e.', 't=\\mathrm{e}^{x},\\quad t>0');
    collector.guide('Riscrivo l’equazione nell’incognita ausiliaria t.', eqInTLatex);
    collector.pushExternalSteps(subEx.steps, 'Equazione in t', true);

    const tCandidates = subEx.answers.map(v => clean(parse(v, fieldRing)));
    const excludedGuides: StepGuidance[] = [...(subEx.finalGuide || []).map(g => ({ text: replaceXWithT(g.text), ...(g.latex ? { latex: replaceXWithT(g.latex) } : {}) }))];
    const positiveT: Field[] = [];
    for (const tv of tCandidates) {
      if (signField(tv) <= 0) {
        excludedGuides.push({
          text: 'Un valore di t non rispetta la condizione t > 0 e va escluso.',
          latex: `t=${fLatex(tv)}\\le 0\\quad\\text{da escludere}`,
        });
      } else {
        positiveT.push(tv);
      }
    }

    if (!positiveT.length) {
      return finiteExercise(original, 'Equazione esponenziale in base e con sostituzione', collector, [], excludedGuides);
    }

    const rationalX: Field[] = [];
    const symbolicLines: string[] = [];
    let hasIrrationalLog = false;

    positiveT.forEach((tv, idx) => {
      const subLabel = positiveT.length > 1 ? `x_{${idx + 1}}` : 'x';
      const titleSuffix = positiveT.length > 1 ? ` · x${unicodeSubscript(idx + 1)}` : '';
      if (zero(tv.b) && eq(tv.a, Q1)) {
        collector.guide('Torno all’incognita x ponendo eˣ uguale al valore positivo trovato.', '\\mathrm{e}^{x}=1');
        collector.pushNumber(
          `Ritorno alla x${titleSuffix}`,
          'Trovo l’esponente di e che dà 1.',
          Q0,
          '\\mathrm{e}^{\\square}=1',
          subLabel,
          `${subLabel}=0`,
        );
        rationalX.push(f(Q0));
        symbolicLines.push(`${subLabel}=0`);
      } else {
        hasIrrationalLog = true;
        const lnVal = `\\ln\\!\\left(${fLatex(tv)}\\right)`;
        collector.guide(
          'Torno all’incognita x applicando la definizione di logaritmo naturale al valore positivo di t.',
          `\\mathrm{e}^{x}=${fLatex(tv)}\\implies ${subLabel}=${lnVal}`,
        );
        symbolicLines.push(`${subLabel}=${lnVal}`);
      }
    });

    if (!hasIrrationalLog) {
      return finiteExercise(original, 'Equazione esponenziale in base e con sostituzione', collector, rationalX, excludedGuides);
    }
    const solLatex = symbolicLines.length === 1 ? symbolicLines[0] : `\\begin{gathered}${symbolicLines.join('\\\\')}\\end{gathered}`;
    return symbolicExercise(original, 'Equazione esponenziale in base e con sostituzione', collector, solLatex, excludedGuides);
  }

  return null;
}

/* ============================================================================
 * 2. EQUAZIONI LOGARITMICHE (proprietà dei logaritmi e sostituzione)
 * ============================================================================ */

type LogAtom = {
  start: number;
  end: number;
  raw: string;
  base: 'e' | Q;
  argStr: string;
  argPoly: Poly;
};

function scanLogAtoms(input: string): LogAtom[] | null {
  const s = normalise(input);
  const out: LogAtom[] = [];
  for (let i = 0; i < s.length; ) {
    const m = /^(?:ln|log(\d*))\(/i.exec(s.slice(i));
    if (m && !(i > 0 && /[a-zA-Z0-9_]/.test(s[i - 1]))) {
      const openIdx = i + m[0].length - 1;
      const closeIdx = endBalancedGroup(s, openIdx);
      if (closeIdx < 0) return null;
      const isLn = /^ln\(/i.test(m[0]);
      let base: 'e' | Q = 'e';
      if (!isLn) {
        const digits = m[1] || '10';
        if (digits.length > 3) return null;
        const b = q(BigInt(digits));
        if (b.n <= 1n) return null;
        base = b;
      }
      const argStr = s.slice(openIdx + 1, closeIdx - 1);
      const argPoly = onlyPolynomial(argStr);
      if (!argPoly) return null;
      if (argPoly.length < 2 && (!argPoly.length || argPoly[0].n <= 0n)) return null;
      out.push({
        start: i,
        end: closeIdx,
        raw: s.slice(i, closeIdx),
        base,
        argStr,
        argPoly,
      });
      i = closeIdx;
      continue;
    }
    i++;
  }
  return out.length ? out : null;
}

function logBaseLatex(base: 'e' | Q, argTex: string): string {
  if (base === 'e') return `\\ln\\!\\left(${argTex}\\right)`;
  if (eq(base, q(10))) return `\\log\\!\\left(${argTex}\\right)`;
  return `\\log_{${qLatex(base)}}\\!\\left(${argTex}\\right)`;
}

type LogLinearVec = { coeffs: Q[]; constant: Q };

function parseLogLinearSide(side: string, uniqueRaws: string[]): LogLinearVec | null {
  const s = normalise(side);
  const atoms = scanLogAtoms(s) || [];
  let expr = '';
  let last = 0;
  const markers: number[] = [];
  for (const a of atoms) {
    const idx = uniqueRaws.indexOf(a.raw);
    if (idx < 0) return null;
    expr += s.slice(last, a.start) + `L${markers.length}`;
    markers.push(idx);
    last = a.end;
  }
  expr += s.slice(last);
  if (/[a-zA-Z]/.test(expr.replace(/L\d+|sqrt|root-?\d+/g, ''))) return null;

  // Valutiamo i coefficienti lineari sostituendo L_k con la base canonica in Q^(m+1)
  const dim = uniqueRaws.length;
  const zeroVec = (): LogLinearVec => ({ coeffs: Array.from({ length: dim }, () => Q0), constant: Q0 });
  const isConst = (v: LogLinearVec) => v.coeffs.every(zero);

  // Sostituiamo sequenzialmente ogni marker con una chiamata parse dedicata tramite tokenizzazione semplice:
  // poiché markers <= 6, sostituiamo L0..Lk con variabili valutando a punti razionali esatti (grado <= 1 verificato!).
  // Verifica rigorosa di linearità tramite anello affine multivariato!
  let current = expr;
  // Costruiamo un parser ricorsivo per espressioni aritmetiche con atomi L0, L1, ...
  const vecRing = {
    num: (n: Q): LogLinearVec => ({ coeffs: Array.from({ length: dim }, () => Q0), constant: n }),
    atom: (idx: number): LogLinearVec => ({
      coeffs: Array.from({ length: dim }, (_, j) => (j === idx ? Q1 : Q0)),
      constant: Q0,
    }),
    add: (a: LogLinearVec, b: LogLinearVec): LogLinearVec => ({
      coeffs: a.coeffs.map((c, j) => add(c, b.coeffs[j])),
      constant: add(a.constant, b.constant),
    }),
    neg: (a: LogLinearVec): LogLinearVec => ({
      coeffs: a.coeffs.map(neg),
      constant: neg(a.constant),
    }),
    mul: (a: LogLinearVec, b: LogLinearVec): LogLinearVec => {
      if (!isConst(a) && !isConst(b)) throw Error('Prodotto non lineare tra logaritmi.');
      if (isConst(a)) {
        return { coeffs: b.coeffs.map(c => mul(a.constant, c)), constant: mul(a.constant, b.constant) };
      }
      return { coeffs: a.coeffs.map(c => mul(b.constant, c)), constant: mul(a.constant, b.constant) };
    },
    div: (a: LogLinearVec, b: LogLinearVec): LogLinearVec => {
      if (!isConst(b) || zero(b.constant)) throw Error('Divisione per logaritmo.');
      return { coeffs: a.coeffs.map(c => div(c, b.constant)), constant: div(a.constant, b.constant) };
    },
  };

  // Valutiamo per ciascun atomo sostituendo L_j -> x (con gli altri L_i = 0) e verificando che la somma coincida per tutti i punti!
  try {
    const evalWith = (assign: Q[]): Q => {
      let tmp = current;
      for (let mIdx = markers.length - 1; mIdx >= 0; mIdx--) {
        const v = assign[markers[mIdx]];
        tmp = tmp.replace(new RegExp(`L${mIdx}\\b`, 'g'), `(${qText(v)})`);
      }
      const val = parse(tmp, fieldRing);
      if (!zero(val.b)) throw Error('Coefficiente irrazionale non supportato nella combinazione di logaritmi.');
      return val.a;
    };
    // Verifichiamo assenza di potenze >= 2 o prodotti usando pRing su una variabile ausiliaria x per ogni L_j e per la somma!
    for (let k = 0; k < dim; k++) {
      let single = current;
      for (let mIdx = markers.length - 1; mIdx >= 0; mIdx--) {
        single = single.replace(new RegExp(`L${mIdx}\\b`, 'g'), markers[mIdx] === k ? 'x' : '0');
      }
      const poly = trim(parse(single, pRing));
      if (poly.length > 2) return null;
    }
    let allX = current;
    for (let mIdx = markers.length - 1; mIdx >= 0; mIdx--) {
      allX = allX.replace(new RegExp(`L${mIdx}\\b`, 'g'), 'x');
    }
    if (trim(parse(allX, pRing)).length > 2) return null;

    const c0 = evalWith(Array.from({ length: dim }, () => Q0));
    const coeffs = Array.from({ length: dim }, (_, k) =>
      sub(evalWith(Array.from({ length: dim }, (__, j) => (j === k ? Q1 : Q0))), c0),
    );
    // Verifica incrociata su punto (2, 3, 5, ...) per escludere prodotti misti L0*L1
    const primes = [2n, 3n, 5n, 7n, 11n, 13n];
    const testPt = Array.from({ length: dim }, (_, k) => q(primes[k % primes.length] + BigInt(k)));
    let expectedAtPt = c0;
    for (let k = 0; k < dim; k++) expectedAtPt = add(expectedAtPt, mul(coeffs[k], testPt[k]));
    if (!eq(evalWith(testPt), expectedAtPt)) return null;
    void vecRing;
    void zeroVec;
    return { coeffs, constant: c0 };
  } catch {
    return null;
  }
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = abs(a), y = abs(b);
  while (y !== 0n) { const t = x % y; x = y; y = t; }
  return x || 1n;
}

function lcmBig(a: bigint, b: bigint): bigint {
  return (abs(a) / gcdBig(a, b)) * abs(b);
}

function solveFourthYearLogarithm(original: string, solveReal: RealSolver): Exercise | null {
  const atoms = scanLogAtoms(original);
  if (!atoms || !atoms.length) return null;
  if (!atoms.some(a => a.argPoly.length >= 2)) return null;
  let firstBase = atoms[0].base;
  const baseChangeCollector = new StepCollector();
  let workingOriginal = original;
  if (atoms.some(a => (a.base === 'e') !== (firstBase === 'e') || (a.base !== 'e' && firstBase !== 'e' && !eq(a.base, firstBase)))) {
    if (atoms.some(a => a.base === 'e')) return null;
    // Verifica se tutte le basi sono potenze intere positive di una base comune b0 >= 2 (es. log2 e log4)
    let commonBase: Q | null = null;
    let exps: number[] = [];
    for (let cand = 2; cand <= 10; cand++) {
      const b0 = q(cand);
      const curExps: number[] = [];
      let okAll = true;
      for (const a of atoms) {
        const ab = a.base as Q;
        let foundExp: number | null = null;
        for (let m = 1; m <= 6; m++) {
          const pVal = fPow(f(b0), m);
          if (zero(pVal.b) && eq(pVal.a, ab)) { foundExp = m; break; }
        }
        if (foundExp === null) { okAll = false; break; }
        curExps.push(foundExp);
      }
      if (okAll) { commonBase = b0; exps = curExps; break; }
    }
    if (!commonBase) return null;
    firstBase = commonBase;
    const b0Str = commonBase.d === 1n ? String(commonBase.n) : null;
    if (!b0Str) return null;
    const seenBases = new Set<string>();
    for (let idx = 0; idx < atoms.length; idx++) {
      const ab = atoms[idx].base as Q;
      const m = exps[idx];
      if (m > 1 && !seenBases.has(qText(ab))) {
        seenBases.add(qText(ab));
        baseChangeCollector.pushNumber(
          `Cambio di base · esponente di ${qText(ab)}`,
          `Esprimo la base ${qText(ab)} come potenza di ${b0Str} per applicare il cambio di base.`,
          q(m),
          `(${qLatex(commonBase)})^{\\square}=${qLatex(ab)}`,
          'm',
          `\\log_{${qLatex(ab)}}\\!\\left(${polyLatex(atoms[idx].argPoly)}\\right)=\\dfrac{1}{${m}}\\log_{${b0Str}}\\!\\left(${polyLatex(atoms[idx].argPoly)}\\right)`,
          { formula: '\\log_{b^{m}}(A)=\\dfrac{1}{m}\\log_{b}(A)', formulaLabel: 'CAMBIO DI BASE' },
        );
      }
    }
    const normOrig = normalise(original);
    let rebuilt = '';
    let lastPos = 0;
    for (let idx = 0; idx < atoms.length; idx++) {
      const a = atoms[idx];
      const m = exps[idx];
      rebuilt += normOrig.slice(lastPos, a.start);
      const newCall = eq(commonBase, q(10)) ? `log(${a.argStr})` : `log${b0Str}(${a.argStr})`;
      rebuilt += m === 1 ? newCall : `((1/${m})*${newCall})`;
      lastPos = a.end;
    }
    rebuilt += normOrig.slice(lastPos);
    workingOriginal = rebuilt;
  }

  const effectiveAtoms = workingOriginal === original ? atoms : scanLogAtoms(workingOriginal);
  if (!effectiveAtoms || !effectiveAtoms.length) return null;

  let parts: [string, string];
  try {
    parts = eqParts(workingOriginal);
  } catch {
    return null;
  }
  const [lhs, rhs] = parts;

  // Raccogliamo gli atomi distinti mantenendo l'ordine di apparizione
  const uniqueAtoms: LogAtom[] = [];
  for (const a of effectiveAtoms) {
    if (!uniqueAtoms.some(u => u.raw === a.raw)) uniqueAtoms.push(a);
  }
  if (uniqueAtoms.length > 5) return null;

  const varAtoms = uniqueAtoms.filter(a => a.argPoly.length >= 2);
  if (!varAtoms.length) return null;
  const conditionsLatex = varAtoms.map(a => `${polyLatex(a.argPoly)}>0`).join('\\quad\\text{e}\\quad ');

  // Caso A: Combinazione lineare di logaritmi con la stessa base
  const leftLin = parseLogLinearSide(lhs, uniqueAtoms.map(u => u.raw));
  const rightLin = parseLogLinearSide(rhs, uniqueAtoms.map(u => u.raw));
  if (leftLin && rightLin) {
    const netCoeffs = leftLin.coeffs.map((c, i) => sub(c, rightLin.coeffs[i]));
    let netConst = sub(rightLin.constant, leftLin.constant);
    if (netCoeffs.every(zero)) return null;

    // Moltiplichiamo per il m.c.m. dei denominatori dei coefficienti dei logaritmi
    let mult = 1n;
    for (const c of netCoeffs) mult = lcmBig(mult, c.d);
    if (mult > 4n) return null;
    const intCoeffs = netCoeffs.map(c => Number((c.n * mult) / c.d));
    netConst = mul(netConst, q(mult));

    // Se tutti i coefficienti non nulli sono negativi, cambiamo segno a entrambi i membri
    if (intCoeffs.every(c => c <= 0)) {
      for (let i = 0; i < intCoeffs.length; i++) intCoeffs[i] = -intCoeffs[i];
      netConst = neg(netConst);
    }

    const posFactors: { atom: LogAtom; power: number }[] = [];
    const negFactors: { atom: LogAtom; power: number }[] = [];
    let posDeg = 0, negDeg = 0;
    for (let i = 0; i < intCoeffs.length; i++) {
      const k = intCoeffs[i];
      if (k === 0) continue;
      const deg = (uniqueAtoms[i].argPoly.length - 1) * Math.abs(k);
      if (Math.abs(k) > 4) return null;
      if (k > 0) {
        posFactors.push({ atom: uniqueAtoms[i], power: k });
        posDeg += deg;
      } else {
        negFactors.push({ atom: uniqueAtoms[i], power: -k });
        negDeg += deg;
      }
    }
    if (posDeg > 4 || negDeg > 4 || (posDeg === 0 && negDeg === 0)) return null;

    const factorListString = (items: { atom: LogAtom; power: number }[]): string => {
      if (!items.length) return '1';
      return items
        .map(({ atom, power }) => (power === 1 ? `(${polyString(atom.argPoly)})` : `((${polyString(atom.argPoly)})^${power})`))
        .join('*');
    };
    const factorListLatex = (items: { atom: LogAtom; power: number }[]): string => {
      if (!items.length) return '1';
      return items
        .map(({ atom, power }) => {
          const inner = polyLatex(atom.argPoly);
          const needParens = items.length > 1 || power > 1;
          const wrapped = needParens && /[+-]/.test(inner.slice(1)) ? `(${inner})` : inner;
          return power === 1 ? wrapped : `${wrapped.startsWith('(') ? wrapped : `(${wrapped})`}^{${power}}`;
        })
        .join('');
    };

    const collector = baseChangeCollector;
    collector.guide('Conservo le condizioni di esistenza originali di tutti gli argomenti.', conditionsLatex);

    // Calcolo di b^(netConst) se razionale esatto
    let rhsTarget: Q | null = null;
    if (zero(netConst)) {
      rhsTarget = Q1;
    } else if (firstBase !== 'e' && abs(netConst.n) <= 12n && netConst.d <= 6n) {
      const rootB = netConst.d === 1n ? firstBase : perfectRoot(firstBase, Number(netConst.d));
      if (rootB) {
        const val = fPow(f(rootB), Number(netConst.n));
        if (zero(val.b)) rhsTarget = val.a;
      }
    }

    if (!rhsTarget) {
      // Caso singolo logaritmo lineare log_b(a*x+c) = r con risultato esatto in ℝ (es. ln(x)=2, ln(2*x-1)=3, log2(x)=1/2)
      if (posFactors.length === 1 && negFactors.length === 0 && posFactors[0].power === 1 && posFactors[0].atom.argPoly.length === 2) {
        const poly = posFactors[0].atom.argPoly;
        const c0 = poly[0] || Q0;
        const a1 = poly[1] || Q0;
        if (!zero(a1)) {
          const rExp = netConst;
          if (firstBase !== 'e' && abs(rExp.n) <= 8n && rExp.d <= 6n) {
            try {
              const rootBase = rExp.d === 2n ? fSqrt(f(firstBase)) : fRoot(f(firstBase), Number(rExp.d));
              const radVal = clean(fPow(rootBase, Number(rExp.n)));
              const argTex = polyLatex(poly);
              const logEqOp = `${logBaseLatex(firstBase, argTex)}=${qLatex(rExp)}`;
              collector.pushNumber(
                'Definizione di logaritmo e radice',
                'Applico la definizione di logaritmo trasformando l’esponente frazionario in radice e scrivo il valore esatto.',
                radVal,
                logEqOp,
                argTex,
                `${argTex}=${fLatex(radVal)}`,
                { formula: 'b^{m/n}=\\sqrt[n]{b^{m}}', formulaLabel: 'ESPONENTE FRAZIONARIO' },
              );
              const finalX = clean(fDiv(fAdd(radVal, fNeg(f(c0))), f(a1)));
              if (!eq(a1, Q1) || !zero(c0)) {
                collector.pushNumber(
                  'Isolo la x',
                  'Ricavo il valore esatto di x.',
                  finalX,
                  `${argTex}=${fLatex(radVal)}`,
                  'x',
                  `x=${fLatex(finalX)}`,
                );
              }
              return finiteExercise(original, 'Equazione logaritmica', collector, [finalX]);
            } catch {
              /* cade nel caso simbolico sottostante */
            }
          }
          const powTex = firstBase === 'e'
            ? (eq(rExp, Q1) ? '\\mathrm{e}' : `\\mathrm{e}^{${qLatex(rExp)}}`)
            : `\\left(${qLatex(firstBase)}\\right)^{${qLatex(rExp)}}`;
          const argTex = polyLatex(poly);
          if (eq(a1, Q1) && zero(c0)) {
            const sol = `x=${powTex}`;
            collector.guide('Applico direttamente la definizione di logaritmo: la potenza di base positiva soddisfa la condizione x > 0.', sol);
            return symbolicExercise(original, firstBase === 'e' ? 'Equazione con logaritmo naturale in forma esatta' : 'Equazione logaritmica in forma esatta', collector, sol);
          }
          collector.guide('Applico la definizione di logaritmo: una potenza di base positiva è positiva, quindi la C.E. è soddisfatta.', `${argTex}=${powTex}`);
          const constTerm = div(neg(c0), a1);
          const powCoeff = div(Q1, a1);
          if (!zero(c0)) {
            collector.pushNumber(
              'Termine razionale',
              'Isolo il termine razionale sottraendo il termine noto e dividendo per il coefficiente di x.',
              constTerm,
              `${linearSymbolLatex(a1, c0, 'q')}=0`,
              '\\text{termine razionale}',
              `x=${qLatex(constTerm)}+\\dfrac{${powTex}}{${qLatex(a1)}}`,
            );
          }
          if (!eq(abs(a1.n) === a1.d ? Q1 : Q0, Q1)) {
            collector.pushNumber(
              'Coefficiente della potenza',
              'Calcolo il reciproco del coefficiente di x.',
              powCoeff,
              `${linearSymbolLatex(a1, Q0, 's')}=1`,
              '\\text{coeff.}',
              zero(constTerm) ? `x=${qLatex(powCoeff)}\\cdot ${powTex}` : `x=${qLatex(constTerm)}${powCoeff.n < 0n ? '' : '+'}${qLatex(powCoeff)}\\cdot ${powTex}`,
            );
          } else if (eq(a1, q(-1))) {
            collector.pushNumber(
              'Segno della potenza',
              'Divido per −1 il coefficiente davanti alla potenza.',
              powCoeff,
              '-s=1',
              '\\text{coeff.}',
              zero(constTerm) ? `x=-${powTex}` : `x=${qLatex(constTerm)}-${powTex}`,
            );
          }
          const numTex = zero(c0) ? powTex : `${powTex}${c0.n > 0n ? `-${qLatex(c0)}` : `+${qLatex(neg(c0))}`}`;
          const sol = eq(a1, Q1) ? `x=${numTex}` : eq(a1, q(-1)) ? `x=-\\left(${numTex}\\right)` : `x=\\dfrac{${numTex}}{${qLatex(a1)}}`;
          return symbolicExercise(original, firstBase === 'e' ? 'Equazione con logaritmo naturale in forma esatta' : 'Equazione logaritmica in forma esatta', collector, sol);
        }
      }
      return null;
    }

    let algEqString: string;
    let algEqLatex: string;
    if (zero(netConst) && posFactors.length > 0 && negFactors.length > 0) {
      const leftLogTex = logBaseLatex(firstBase, factorListLatex(posFactors));
      const rightLogTex = logBaseLatex(firstBase, factorListLatex(negFactors));
      collector.guide('Applico le proprietà dei logaritmi per ricondurre i due membri a un singolo logaritmo per parte.', `${leftLogTex}=${rightLogTex}`);
      algEqString = `${factorListString(posFactors)}=${factorListString(negFactors)}`;
      algEqLatex = `${factorListLatex(posFactors)}=${factorListLatex(negFactors)}`;
      collector.guide('Poiché la base è uguale, uguaglio gli argomenti.', algEqLatex);
    } else {
      const argCombinedLatex = negFactors.length
        ? `\\dfrac{${factorListLatex(posFactors)}}{${factorListLatex(negFactors)}}`
        : factorListLatex(posFactors);
      const singleLogLatex = `${logBaseLatex(firstBase, argCombinedLatex)}=${qLatex(netConst)}`;
      collector.guide('Applico le proprietà dei logaritmi nella stessa base.', singleLogLatex);

      const baseTex = firstBase === 'e' ? '\\mathrm{e}' : `(${qLatex(firstBase)})`;
      const powerOp = firstBase === 'e' && zero(netConst) ? '\\mathrm{e}^{0}' : `${baseTex}^{${qLatex(netConst)}}`;
      algEqLatex = `${argCombinedLatex}=${qLatex(rhsTarget)}`;
      collector.guide('Applico la definizione di logaritmo.', `${argCombinedLatex}=${powerOp}`);
      collector.pushNumber(
        'Calcolo la potenza della base',
        'Elevo la base del logaritmo all’esponente indicato.',
        rhsTarget,
        powerOp,
        powerOp,
        algEqLatex,
      );
      algEqString = negFactors.length
        ? `(${factorListString(posFactors)})/(${factorListString(negFactors)})=${qText(rhsTarget)}`
        : `${factorListString(posFactors)}=${qText(rhsTarget)}`;
    }

    let subEx: Exercise;
    try {
      subEx = solveReal(algEqString);
    } catch {
      return null;
    }
    collector.pushExternalSteps(subEx.steps, 'Equazione degli argomenti');
    if (subEx.note === 'Tutti i numeri reali') {
      return symbolicExercise(original, 'Equazione logaritmica', collector, `\\left\\{x\\in\\mathbb{R}\\;:\\;${conditionsLatex}\\right\\}`);
    }

    const candidates = subEx.answers.map(v => clean(parse(v, fieldRing)));
    const accepted: Field[] = [];
    const excludedGuides: StepGuidance[] = [...(subEx.finalGuide || [])];
    for (const cand of candidates) {
      const ok = uniqueAtoms.every(a => signField(evalPoly(a.argPoly, cand)) > 0);
      if (ok) {
        accepted.push(cand);
      } else {
        excludedGuides.push({
          text: 'Un valore trovato non rispetta le condizioni iniziali dei logaritmi e va escluso.',
          latex: `x=${fLatex(cand)}\\quad\\text{da escludere}`,
        });
      }
    }
    const family = firstBase === 'e' ? 'Equazione con logaritmo naturale' : 'Equazione logaritmica';
    return finiteExercise(original, family, collector, accepted, excludedGuides);
  }

  // Caso B: Equazioni logaritmiche per sostituzione t = log_b(P(x)) o t = ln(P(x))
  if (uniqueAtoms.length === 1) {
    const atom = uniqueAtoms[0];
    const s = normalise(workingOriginal);
    let masked = '';
    let last = 0;
    for (const occ of effectiveAtoms) {
      masked += s.slice(last, occ.start) + '(x)';
      last = occ.end;
    }
    masked += s.slice(last);
    const leftover = masked.replace(/[xX]/g, '');
    if (/[a-zA-Z]/.test(leftover.replace(/sqrt|root-?\d+/gi, ''))) return null;

    let subEx: Exercise;
    try {
      subEx = solveReal(masked);
    } catch {
      return null;
    }
    if (subEx.note === 'Nessuna soluzione reale' || (!subEx.answers.length && !subEx.steps.length)) {
      const collector = new StepCollector();
      collector.guide('Conservo la condizione di esistenza del logaritmo.', conditionsLatex);
      return finiteExercise(original, 'Equazione logaritmica con sostituzione', collector, []);
    }
    if (!subEx.answers.length) return null;

    const collector = baseChangeCollector;
    const atomTex = logBaseLatex(atom.base, polyLatex(atom.argPoly));
    const eqInTLatex = replaceXWithT(equationToLatex(masked));
    collector.guide('Conservo la condizione di esistenza originale del logaritmo.', conditionsLatex);
    collector.guide('Pongo t uguale al logaritmo ripetuto e riscrivo l’equazione in t.', `t=${atomTex},\\qquad ${eqInTLatex}`);
    collector.pushExternalSteps(subEx.steps, 'Equazione in t', true);

    const tRoots = subEx.answers.map(v => clean(parse(v, fieldRing)));
    const algebraicX: Field[] = [];
    const symbolicLines: string[] = [];
    let hasSymbolicBranch = false;
    const isSimpleX = atom.argPoly.length === 2 && zero(atom.argPoly[0]) && eq(atom.argPoly[1], Q1);

    for (let idx = 0; idx < tRoots.length; idx++) {
      const tv = tRoots[idx];
      const branchLabel = tRoots.length > 1 ? `Ramo t${unicodeSubscript(idx + 1)}` : 'Ritorno alla x';
      if (atom.base === 'e') {
        if (zero(tv.b) && zero(tv.a)) {
          if (isSimpleX) {
            collector.pushNumber(
              `${branchLabel} · calcolo x`,
              'Applico la definizione di logaritmo naturale: e⁰ vale 1.',
              Q1,
              '\\ln(x)=0',
              'x',
              'x=1',
            );
            algebraicX.push(f(Q1));
            symbolicLines.push('x=1');
          } else {
            const branchEx = solveReal(`${polyString(atom.argPoly)}=1`);
            collector.guide('Dal ramo ln(...) = 0 ricavo che l’argomento vale 1.', `${polyLatex(atom.argPoly)}=1`);
            collector.pushExternalSteps(branchEx.steps, branchLabel);
            for (const ans of branchEx.answers) {
              const r = clean(parse(ans, fieldRing));
              if (signField(evalPoly(atom.argPoly, r)) > 0) {
                algebraicX.push(r);
                symbolicLines.push(`x=${fLatex(r)}`);
              }
            }
          }
        } else {
          if (atom.argPoly.length > 2) return null;
          hasSymbolicBranch = true;
          const aLin = atom.argPoly[1] || Q0;
          const bLin = atom.argPoly[0] || Q0;
          const ePow = zero(tv.b) && eq(tv.a, Q1) ? '\\mathrm{e}' : `\\mathrm{e}^{${fLatex(tv)}}`;
          const num = zero(bLin) ? ePow : `${ePow}${bLin.n > 0n ? `-${qLatex(bLin)}` : `+${qLatex(neg(bLin))}`}`;
          const xExpr = eq(aLin, Q1) ? num : `\\dfrac{${num}}{${qLatex(aLin)}}`;
          collector.guide(
            'Torno alla x applicando la definizione di logaritmo naturale.',
            `${atomTex}=${fLatex(tv)}\\implies x=${xExpr}`,
          );
          symbolicLines.push(`x=${xExpr}`);
        }
      } else {
        if (!zero(tv.b) || abs(tv.a.n) > 12n || tv.a.d > 6n) return null;
        const rootB = tv.a.d === 1n ? atom.base : perfectRoot(atom.base, Number(tv.a.d));
        if (!rootB) {
          if (atom.argPoly.length > 2) return null;
          hasSymbolicBranch = true;
          const aLin = atom.argPoly[1] || Q0;
          const bLin = atom.argPoly[0] || Q0;
          const powTex = `\\left(${qLatex(atom.base)}\\right)^{${qLatex(tv.a)}}`;
          const num = zero(bLin) ? powTex : `${powTex}${bLin.n > 0n ? `-${qLatex(bLin)}` : `+${qLatex(neg(bLin))}`}`;
          const xExpr = eq(aLin, Q1) ? num : `\\dfrac{${num}}{${qLatex(aLin)}}`;
          collector.guide('Torno alla x applicando la definizione di logaritmo.', `${atomTex}=${qLatex(tv.a)}\\implies x=${xExpr}`);
          symbolicLines.push(`x=${xExpr}`);
          continue;
        }
        const w = fPow(f(rootB), Number(tv.a.n)).a;
        const powOp =
          abs(tv.a.n) >= 2n || tv.a.d > 1n
            ? `(${qLatex(atom.base)})^{${qLatex(tv.a)}}`
            : `${logBaseLatex(atom.base, isSimpleX ? 'x' : polyLatex(atom.argPoly))}=${qLatex(tv.a)}`;
        collector.guide('Torno alla x applicando la definizione di logaritmo.', `${atomTex}=${qLatex(tv.a)}`);
        if (isSimpleX) {
          collector.pushNumber(
            `${branchLabel} · calcolo x`,
            'Calcolo la potenza della base per trovare x.',
            w,
            powOp,
            'x',
            `x=${qLatex(w)}`,
          );
          algebraicX.push(f(w));
          symbolicLines.push(`x=${qLatex(w)}`);
        } else {
          collector.pushNumber(
            `${branchLabel} · potenza della base`,
            'Calcolo la potenza della base.',
            w,
            powOp,
            powOp,
            `${polyLatex(atom.argPoly)}=${qLatex(w)}`,
          );
          const branchEx = solveReal(`${polyString(atom.argPoly)}=${qText(w)}`);
          collector.pushExternalSteps(branchEx.steps, branchLabel);
          for (const ans of branchEx.answers) {
            const r = clean(parse(ans, fieldRing));
            if (signField(evalPoly(atom.argPoly, r)) > 0) {
              algebraicX.push(r);
              symbolicLines.push(`x=${fLatex(r)}`);
            }
          }
        }
      }
    }

    const family = atom.base === 'e' ? 'Equazione con logaritmo naturale per sostituzione' : 'Equazione logaritmica con sostituzione';
    if (!hasSymbolicBranch) {
      return finiteExercise(original, family, collector, algebraicX, subEx.finalGuide);
    }
    const numbered = symbolicLines.map((line, i) =>
      symbolicLines.length > 1 ? line.replace(/^x=/, `x_{${i + 1}}=`) : line,
    );
    const solTex = numbered.length === 1 ? numbered[0] : `\\begin{gathered}${numbered.join('\\\\')}\\end{gathered}`;
    return symbolicExercise(original, family, collector, solTex, subEx.finalGuide);
  }

  return null;
}

/* ============================================================================
 * 3. EQUAZIONI GONIOMETRICHE IN RADIANTI (4° anno liceo scientifico)
 * ============================================================================ */

type TrigCallAtom = {
  start: number;
  end: number;
  raw: string;
  kind: TrigKind;
  argStr: string;
  a: Q;
  b: Q;
  phiPi: Q;
  argPoly: Poly;
  argLatex: string;
};

function formatTrigArgLatex(a: Q, b: Q, phiPi: Q): string {
  const base = polyLatex([b, a]);
  if (zero(phiPi)) return base;
  const mag = q(abs(phiPi.n), phiPi.d);
  const pTex = eq(mag, Q1) ? '\\pi' : `${qLatex(mag)}\\pi`;
  return `${base}${phiPi.n < 0n ? '-' : '+'}${pTex}`;
}

function parseTrigLinearArg(argStr: string): { a: Q; b: Q; phiPi: Q; poly: Poly } | null {
  // Supporta sia a·x + b sia a·x + b + phiPi·π (con pi oppure π)
  const replaced = argStr.replace(/\\pi\b|π|\bpi\b/gi, '(y)');
  if (/[a-zA-Z]/.test(replaced.replace(/[xXyY]/g, ''))) return null;
  type ArgVec = { a: Q; b: Q; p: Q };
  const argRing: Ring<ArgVec> = {
    num: v => ({ a: Q0, b: v, p: Q0 }),
    variable: () => ({ a: Q1, b: Q0, p: Q0 }),
    special: () => ({ a: Q0, b: Q0, p: Q1 }),
    add: (u, v) => ({ a: add(u.a, v.a), b: add(u.b, v.b), p: add(u.p, v.p) }),
    neg: u => ({ a: neg(u.a), b: neg(u.b), p: neg(u.p) }),
    mul: (u, v) => {
      const uConst = zero(u.a) && zero(u.p);
      const vConst = zero(v.a) && zero(v.p);
      if (!uConst && !vConst) throw Error('Argomento non lineare.');
      if (uConst) return { a: mul(u.b, v.a), b: mul(u.b, v.b), p: mul(u.b, v.p) };
      return { a: mul(v.b, u.a), b: mul(v.b, u.b), p: mul(v.b, u.p) };
    },
    div: (u, v) => {
      if (!zero(v.a) || !zero(v.p) || zero(v.b)) throw Error('Divisione non costante nell’argomento.');
      return { a: div(u.a, v.b), b: div(u.b, v.b), p: div(u.p, v.b) };
    },
    pow: (u, n) => {
      if (!Number.isInteger(n) || Math.abs(n) > 6) throw Error('Potenza non lineare.');
      if (n === 0) return { a: Q0, b: Q1, p: Q0 };
      if (!zero(u.a) || !zero(u.p)) {
        if (n === 1) return u;
        throw Error('Argomento di grado superiore a 1.');
      }
      let r = Q1;
      for (let k = 0; k < Math.abs(n); k++) r = mul(r, u.b);
      return { a: Q0, b: n < 0 ? div(Q1, r) : r, p: Q0 };
    },
  };
  try {
    const res = parse(replaced, argRing);
    if (zero(res.a)) return null;
    return { a: res.a, b: res.b, phiPi: res.p, poly: [res.b, res.a] };
  } catch {
    return null;
  }
}

function scanTrigCalls(input: string): TrigCallAtom[] | null {
  const s = normalise(input.replace(/π/g, 'pi'));
  const out: TrigCallAtom[] = [];
  for (let i = 0; i < s.length; ) {
    const m = /^(sin|sen|cos|tan|tg)\(/i.exec(s.slice(i));
    if (m && !(i > 0 && /[a-zA-Z0-9_]/.test(s[i - 1]))) {
      const openIdx = i + m[0].length - 1;
      const closeIdx = endBalancedGroup(s, openIdx);
      if (closeIdx < 0) return null;
      const rawName = m[1].toLowerCase();
      const kind: TrigKind = rawName === 'sen' ? 'sin' : rawName === 'tg' ? 'tan' : (rawName as TrigKind);
      const argStr = s.slice(openIdx + 1, closeIdx - 1);
      const lin = parseTrigLinearArg(argStr);
      if (!lin) return null;
      out.push({
        start: i,
        end: closeIdx,
        raw: s.slice(i, closeIdx),
        kind,
        argStr,
        a: lin.a,
        b: lin.b,
        phiPi: lin.phiPi,
        argPoly: lin.poly,
        argLatex: formatTrigArgLatex(lin.a, lin.b, lin.phiPi),
      });
      i = closeIdx;
      continue;
    }
    i++;
  }
  return out.length ? out : null;
}

const SQRT2_HALF: Field = clean(parse('sqrt(2)/2', fieldRing));
const SQRT3_HALF: Field = clean(parse('sqrt(3)/2', fieldRing));
const SQRT3: Field = clean(parse('sqrt(3)', fieldRing));
const SQRT3_THIRD: Field = clean(parse('sqrt(3)/3', fieldRing));
const HALF: Field = f(q(1, 2));

function remarkableSinAngle(val: Field): Q | null {
  const table: [Field, Q][] = [
    [f(q(-1)), q(-1, 2)],
    [fNeg(SQRT3_HALF), q(-1, 3)],
    [fNeg(SQRT2_HALF), q(-1, 4)],
    [fNeg(HALF), q(-1, 6)],
    [f(Q0), Q0],
    [HALF, q(1, 6)],
    [SQRT2_HALF, q(1, 4)],
    [SQRT3_HALF, q(1, 3)],
    [f(Q1), q(1, 2)],
  ];
  for (const [target, angle] of table) {
    if (fEq(val, target)) return angle;
  }
  return null;
}

function remarkableCosAngle(val: Field): Q | null {
  const table: [Field, Q][] = [
    [f(Q1), Q0],
    [SQRT3_HALF, q(1, 6)],
    [SQRT2_HALF, q(1, 4)],
    [HALF, q(1, 3)],
    [f(Q0), q(1, 2)],
    [fNeg(HALF), q(2, 3)],
    [fNeg(SQRT2_HALF), q(3, 4)],
    [fNeg(SQRT3_HALF), q(5, 6)],
    [f(q(-1)), Q1],
  ];
  for (const [target, angle] of table) {
    if (fEq(val, target)) return angle;
  }
  return null;
}

function remarkableTanAngle(val: Field): Q | null {
  const table: [Field, Q][] = [
    [fNeg(SQRT3), q(-1, 3)],
    [f(q(-1)), q(-1, 4)],
    [fNeg(SQRT3_THIRD), q(-1, 6)],
    [f(Q0), Q0],
    [SQRT3_THIRD, q(1, 6)],
    [f(Q1), q(1, 4)],
    [SQRT3, q(1, 3)],
  ];
  for (const [target, angle] of table) {
    if (fEq(val, target)) return angle;
  }
  return null;
}

function remarkableUnitCircleAngle(cosVal: Field, sinVal: Field): Q | null {
  const candidates: [Field, Field, Q][] = [
    [f(Q1), f(Q0), Q0],
    [SQRT3_HALF, HALF, q(1, 6)],
    [SQRT2_HALF, SQRT2_HALF, q(1, 4)],
    [HALF, SQRT3_HALF, q(1, 3)],
    [f(Q0), f(Q1), q(1, 2)],
    [fNeg(HALF), SQRT3_HALF, q(2, 3)],
    [fNeg(SQRT2_HALF), SQRT2_HALF, q(3, 4)],
    [fNeg(SQRT3_HALF), HALF, q(5, 6)],
    [f(q(-1)), f(Q0), Q1],
    [fNeg(SQRT3_HALF), fNeg(HALF), q(-5, 6)],
    [fNeg(SQRT2_HALF), fNeg(SQRT2_HALF), q(-3, 4)],
    [fNeg(HALF), fNeg(SQRT3_HALF), q(-2, 3)],
    [f(Q0), f(q(-1)), q(-1, 2)],
    [HALF, fNeg(SQRT3_HALF), q(-1, 3)],
    [SQRT2_HALF, fNeg(SQRT2_HALF), q(-1, 4)],
    [SQRT3_HALF, fNeg(HALF), q(-1, 6)],
  ];
  for (const [cTarget, sTarget, phi] of candidates) {
    if (fEq(cosVal, cTarget) && fEq(sinVal, sTarget)) return phi;
  }
  return null;
}

function modPeriod(anchor: Q, period: Q): Q {
  // Riduce anchor modulo period > 0 nell'intervallo (-period/2, period] o [0, period)
  // mantenendo anchor invariato se è già un angolo fondamentale compatto in (-period, period).
  const ratio = div(anchor, period);
  if (abs(ratio.n) < ratio.d) return anchor;
  const num = anchor.n * period.d;
  const den = anchor.d * period.n;
  let rem = num % den;
  if (rem < 0n) rem += den;
  return q(rem, anchor.d * period.d);
}

function formatPeriodicLine(constant: Q, piCoeff: Q, periodCoeff: Q): string {
  const parts: string[] = [];
  const addPart = (c: Q, sym: string) => {
    if (zero(c)) return;
    const mag = q(abs(c.n), c.d);
    const coeffStr = sym && eq(mag, Q1) ? '' : qLatex(mag);
    const sign = c.n < 0n ? '-' : parts.length ? '+' : '';
    parts.push(`${sign}${coeffStr}${sym}`);
  };
  addPart(constant, '');
  addPart(piCoeff, '\\pi');
  addPart(periodCoeff, 'k\\pi');
  return `x=${parts.join('') || '0'}`;
}

function formatFamiliesSolution(lines: string[]): string {
  const uniq: string[] = [];
  for (const l of lines) {
    if (!uniq.includes(l)) uniq.push(l);
  }
  if (uniq.length === 1) return `\\begin{gathered}${uniq[0]}\\\\\\text{con }k\\in\\mathbb{Z}\\end{gathered}`;
  return `\\begin{gathered}${uniq.join('\\\\\\text{oppure}\\\\')}\\\\\\text{con }k\\in\\mathbb{Z}\\end{gathered}`;
}

/** Risolve a·x + b + phiPi·π = alphaPi·π + period0·kπ isolando x con passi non banali. */
function isolateLinearAngleFamily(
  collector: StepCollector,
  labelPrefix: string,
  a: Q,
  b: Q,
  phiPi: Q,
  alphaPi: Q,
  period0: Q,
  emitPeriodStep: boolean,
): string {
  let netAlpha = alphaPi;
  if (!zero(phiPi)) {
    const diff = sub(alphaPi, phiPi);
    const op = `${qLatex(alphaPi)}-${phiPi.n < 0n ? `\\left(${qLatex(phiPi)}\\right)` : `\\left(${qLatex(phiPi)}\\right)`}`;
    collector.pushNumber(
      `${labelPrefix ? `${labelPrefix} · ` : ''}Angolo al netto della fase`,
      'Sottraggo il coefficiente di π della fase dall’angolo trovato.',
      diff,
      op,
      '\\alpha/\\pi',
      `${polyLatex([b, a])}=${zero(diff) ? '0' : `${qLatex(diff)}\\pi`}+${eq(period0, Q1) ? '' : qLatex(period0)}k\\pi`,
    );
    netAlpha = diff;
  }

  const constant = div(neg(b), a);
  const piPart = div(netAlpha, a);
  const absA = q(abs(a.n), a.d);
  const perPart = div(period0, absA);
  const reducedPi = modPeriod(piPart, perPart);
  const line = formatPeriodicLine(constant, reducedPi, perPart);

  if (!zero(b)) {
    collector.pushNumber(
      `${labelPrefix ? `${labelPrefix} · ` : ''}Termine senza π`,
      'Isolo il termine razionale senza π nell’argomento.',
      constant,
      `${linearSymbolLatex(a, b, 'q')}=0`,
      '\\text{termine senza }\\pi',
      line,
    );
  }
  if (!eq(a, Q1) && !zero(netAlpha)) {
    const divOp = netAlpha.d === 1n && a.d === 1n && abs(netAlpha.n) < abs(a.n)
      ? `${linearSymbolLatex(a, Q0, 'c')}=${qLatex(netAlpha)}`
      : `\\dfrac{${qLatex(netAlpha)}}{${qLatex(a)}}`;
    collector.pushNumber(
      `${labelPrefix ? `${labelPrefix} · ` : ''}Coefficiente di π`,
      'Divido il coefficiente di π per il coefficiente di x.',
      piPart,
      divOp,
      '\\text{coeff. di }\\pi',
      line,
    );
  }
  if (emitPeriodStep && !eq(absA, Q1)) {
    const perOp = period0.d === 1n && absA.d === 1n && period0.n < absA.n
      ? `${linearSymbolLatex(absA, Q0, 'p')}=${qLatex(period0)}`
      : `\\dfrac{${qLatex(period0)}}{${qLatex(absA)}}`;
    collector.pushNumber(
      `${labelPrefix ? `${labelPrefix} · ` : ''}Coefficiente di kπ`,
      'Divido il periodo per il valore assoluto del coefficiente di x.',
      perPart,
      perOp,
      '\\text{coeff. di }k\\pi',
      line,
    );
  }
  return line;
}

/** Aggiunge i box per trig(a·x + b + phiPi·π) = val quando val è un valore notevole. */
function appendRemarkableTrigBranch(
  collector: StepCollector,
  kind: TrigKind,
  a: Q,
  b: Q,
  phiPi: Q,
  val: Field,
  branchPrefix: string,
): string[] | 'out_of_range' | null {
  const argTex = zero(phiPi)
    ? polyLatex([b, a])
    : `${polyLatex([b, a])}${phiPi.n < 0n ? '' : '+'}${qLatex(phiPi)}\\pi`;
  const trigEqTex = `\\${kind}\\!\\left(${argTex}\\right)=${fLatex(val)}`;
  const pfx = branchPrefix ? `${branchPrefix} · ` : '';

  if (kind === 'sin' || kind === 'cos') {
    const gtOne = signField(fAdd(val, fNeg(f(Q1)))) > 0;
    const ltNegOne = signField(fAdd(val, f(Q1))) < 0;
    if (gtOne || ltNegOne) return 'out_of_range';
  }

  if (kind === 'sin') {
    const alpha1 = remarkableSinAngle(val);
    if (!alpha1) return null;
    if (zero(alpha1)) {
      collector.pushNumber(
        `${pfx}Angolo di riferimento`,
        'Esprimo l’angolo fondamentale del seno come multiplo di π e scrivo il coefficiente.',
        Q0,
        trigEqTex,
        '\\theta_{0}/\\pi',
        `${argTex}=k\\pi`,
      );
      return [isolateLinearAngleFamily(collector, branchPrefix, a, b, phiPi, Q0, Q1, true)];
    }
    if (eq(abs(alpha1.n) === 1n && alpha1.d === 2n ? Q1 : Q0, Q1)) {
      collector.pushNumber(
        `${pfx}Angolo fondamentale`,
        'Nell’intervallo [−π/2, π/2], esprimo l’angolo come multiplo di π e scrivo il coefficiente.',
        alpha1,
        trigEqTex,
        '\\theta_{0}/\\pi',
        `${argTex}=${qLatex(alpha1)}\\pi+2k\\pi`,
      );
      return [isolateLinearAngleFamily(collector, branchPrefix, a, b, phiPi, alpha1, q(2), true)];
    }
    const alpha2 = sub(Q1, alpha1);
    collector.pushNumber(
      `${pfx}Primo angolo fondamentale`,
      'Nell’intervallo [−π/2, π/2], esprimo il primo angolo fondamentale come multiplo di π e scrivo il coefficiente.',
      alpha1,
      trigEqTex,
      '\\theta_{1}/\\pi',
      `\\theta_{1}=${qLatex(alpha1)}\\pi+2k\\pi`,
      { formula: '\\theta_{1}=\\arcsin(v)\\in\\left[-\\tfrac{\\pi}{2},\\tfrac{\\pi}{2}\\right]', formulaLabel: 'ANGOLO FONDAMENTALE' },
    );
    collector.pushNumber(
      `${pfx}Secondo angolo supplementare`,
      'Calcolo il coefficiente di π del secondo angolo fondamentale usando π − θ₁.',
      alpha2,
      `1-\\left(${qLatex(alpha1)}\\right)`,
      '\\theta_{2}/\\pi',
      `\\theta_{2}=${qLatex(alpha2)}\\pi+2k\\pi`,
      { formula: '\\theta_{2}=\\pi-\\theta_{1}', formulaLabel: 'ANGOLO SUPPLEMENTARE' },
    );
    const l1 = isolateLinearAngleFamily(collector, branchPrefix ? `${branchPrefix} (1° ramo)` : 'Primo ramo', a, b, phiPi, alpha1, q(2), false);
    const l2 = isolateLinearAngleFamily(collector, branchPrefix ? `${branchPrefix} (2° ramo)` : 'Secondo ramo', a, b, phiPi, alpha2, q(2), true);
    return [l1, l2];
  }

  if (kind === 'cos') {
    const alpha0 = remarkableCosAngle(val);
    if (!alpha0) return null;
    if (eq(alpha0, q(1, 2))) {
      collector.pushNumber(
        `${pfx}Angolo fondamentale`,
        'Nell’intervallo [0, π], esprimo l’angolo in cui il coseno si annulla come multiplo di π e scrivo il coefficiente.',
        alpha0,
        trigEqTex,
        '\\theta_{0}/\\pi',
        `${argTex}=\\frac{1}{2}\\pi+k\\pi`,
      );
      return [isolateLinearAngleFamily(collector, branchPrefix, a, b, phiPi, alpha0, Q1, true)];
    }
    if (zero(alpha0) || eq(alpha0, Q1)) {
      collector.pushNumber(
        `${pfx}Angolo fondamentale`,
        'Nell’intervallo [0, π], esprimo l’angolo fondamentale come multiplo di π e scrivo il coefficiente.',
        alpha0,
        trigEqTex,
        '\\theta_{0}/\\pi',
        `${argTex}=${zero(alpha0) ? '0' : '\\pi'}+2k\\pi`,
      );
      return [isolateLinearAngleFamily(collector, branchPrefix, a, b, phiPi, alpha0, q(2), true)];
    }
    collector.pushNumber(
      `${pfx}Angolo fondamentale`,
      'Nell’intervallo [0, π], esprimo l’angolo fondamentale del coseno come multiplo di π e scrivo il coefficiente.',
      alpha0,
      trigEqTex,
      '\\theta_{0}/\\pi',
      `\\theta=\\pm ${qLatex(alpha0)}\\pi+2k\\pi`,
      { formula: '\\theta=\\pm\\theta_{0}+2k\\pi,\\quad \\theta_{0}\\in[0,\\pi]', formulaLabel: 'FAMIGLIE DEL COSENO' },
    );
    if (eq(a, Q1) && zero(b) && zero(phiPi)) {
      collector.pushNumber(
        `${pfx}Periodicità`,
        'Esprimo il periodo fondamentale del coseno come multiplo di π e scrivo il coefficiente.',
        q(2),
        trigEqTex,
        'T/\\pi',
        `x=\\pm ${qLatex(alpha0)}\\pi+2k\\pi`,
      );
      return [`x=${qLatex(alpha0)}\\pi+2k\\pi`, `x=-${qLatex(alpha0)}\\pi+2k\\pi`];
    }
    const l1 = isolateLinearAngleFamily(collector, branchPrefix ? `${branchPrefix} (+θ₀)` : 'Primo ramo', a, b, phiPi, alpha0, q(2), false);
    const l2 = isolateLinearAngleFamily(collector, branchPrefix ? `${branchPrefix} (−θ₀)` : 'Secondo ramo', a, b, phiPi, neg(alpha0), q(2), true);
    return [l1, l2];
  }

  // kind === 'tan'
  const alpha0 = remarkableTanAngle(val);
  if (!alpha0) return null;
  collector.guide('Conservo la condizione di esistenza della tangente.', `\\cos\\!\\left(${argTex}\\right)\\ne 0`);
  collector.pushNumber(
    `${pfx}Angolo fondamentale`,
    'Nell’intervallo (−π/2, π/2), esprimo l’angolo fondamentale della tangente come multiplo di π e scrivo il coefficiente.',
    alpha0,
    trigEqTex,
    '\\theta_{0}/\\pi',
    `${argTex}=${zero(alpha0) ? '0' : `${qLatex(alpha0)}\\pi`}+k\\pi`,
    { formula: '\\theta=\\theta_{0}+k\\pi,\\quad \\theta_{0}\\in\\left(-\\tfrac{\\pi}{2},\\tfrac{\\pi}{2}\\right)', formulaLabel: 'FAMIGLIA DELLA TANGENTE' },
  );
  if (eq(a, Q1) && zero(b) && zero(phiPi)) {
    collector.pushNumber(
      `${pfx}Periodicità`,
      'Esprimo il periodo della tangente come multiplo di π e scrivo il coefficiente.',
      Q1,
      trigEqTex,
      'T/\\pi',
      formatPeriodicLine(Q0, alpha0, Q1),
    );
    return [formatPeriodicLine(Q0, alpha0, Q1)];
  }
  return [isolateLinearAngleFamily(collector, branchPrefix, a, b, phiPi, alpha0, Q1, true)];
}

type FieldAffine = { m: Field; q: Field };
const fieldAffineRing: Ring<FieldAffine> = {
  num: v => ({ m: f(Q0), q: f(v) }),
  variable: () => ({ m: f(Q1), q: f(Q0) }),
  add: (a, b) => ({ m: fAdd(a.m, b.m), q: fAdd(a.q, b.q) }),
  neg: a => ({ m: fNeg(a.m), q: fNeg(a.q) }),
  mul: (a, b) => {
    const z0 = f(Q0);
    if (!fEq(a.m, z0) && !fEq(b.m, z0)) throw Error('Prodotto non affine.');
    return { m: fAdd(fMul(a.m, b.q), fMul(b.m, a.q)), q: fMul(a.q, b.q) };
  },
  div: (a, b) => {
    if (!fEq(b.m, f(Q0)) || fEq(b.q, f(Q0))) throw Error('Divisione per l’incognita.');
    return { m: fDiv(a.m, b.q), q: fDiv(a.q, b.q) };
  },
  pow: (a, n) => {
    if (!Number.isInteger(n) || Math.abs(n) > 8) throw Error('Potenza non supportata.');
    if (n === 0) return { m: f(Q0), q: f(Q1) };
    let res: FieldAffine = { m: f(Q0), q: f(Q1) };
    for (let i = 0; i < Math.abs(n); i++) res = fieldAffineRing.mul(res, a);
    return n < 0 ? fieldAffineRing.div({ m: f(Q0), q: f(Q1) }, res) : res;
  },
  sqrt: a => {
    if (!fEq(a.m, f(Q0))) throw Error('Radice sull’incognita.');
    return { m: f(Q0), q: fSqrt(a.q) };
  },
};

/** 3A. Equazione goniometrica elementare o affinemente isolabile con angoli notevoli */
function tryAffineRemarkableTrig(original: string, atoms: TrigCallAtom[]): Exercise | null {
  const uniqRaws = [...new Set(atoms.map(a => a.raw))];
  if (uniqRaws.length !== 1) return null;
  const atom = atoms[0];
  const s = normalise(original.replace(/π/g, 'pi'));
  let masked = '';
  let last = 0;
  for (const occ of atoms) {
    masked += s.slice(last, occ.start) + 'x';
    last = occ.end;
  }
  masked += s.slice(last);
  if (/[a-zA-Z]/.test(masked.replace(/sqrt|root-?\d+|x/gi, ''))) return null;

  let lhsAff: FieldAffine, rhsAff: FieldAffine;
  try {
    const [l, r] = eqParts(masked);
    lhsAff = parse(l, fieldAffineRing);
    rhsAff = parse(r, fieldAffineRing);
  } catch {
    return null;
  }
  const mCoeff = clean(fAdd(lhsAff.m, fNeg(rhsAff.m)));
  const qConst = clean(fAdd(lhsAff.q, fNeg(rhsAff.q)));
  if (fEq(mCoeff, f(Q0))) return null;
  const targetVal = clean(fDiv(fNeg(qConst), mCoeff));

  const collector = new StepCollector();
  const atomTex = `\\${atom.kind}\\!\\left(${atom.argLatex}\\right)`;
  const normSides = eqParts(original.replace(/π/g, 'pi'));
  const alreadyIsolated = atoms.length === 1 && (normalise(normSides[0]) === atom.raw || normalise(normSides[1]) === atom.raw);

  if (!alreadyIsolated) {
    const mTex = fLatex(mCoeff);
    const qTex = fLatex(qConst);
    const linTex = `${fEq(mCoeff, f(Q1)) ? '' : fEq(mCoeff, f(q(-1))) ? '-' : `\\left(${mTex}\\right)`}u${fEq(qConst, f(Q0)) ? '' : signField(qConst) < 0 ? `${qTex}` : `+${qTex}`}=0`;
    collector.guide('Isolo la funzione goniometrica ponendo u uguale ad essa.', `u=${atomTex}`);
    collector.pushNumber(
      'Isolo il valore della funzione',
      'Porto i termini noti al secondo membro e divido per il coefficiente della funzione.',
      targetVal,
      linTex,
      atomTex,
      `${atomTex}=${fLatex(targetVal)}`,
    );
  }

  const lines = appendRemarkableTrigBranch(collector, atom.kind, atom.a, atom.b, atom.phiPi, targetVal, '');
  if (lines === 'out_of_range') {
    collector.guide(
      `Il valore trovato è fuori dall’intervallo [−1, 1] ammesso dal ${atom.kind === 'sin' ? 'seno' : 'coseno'}.`,
      `\\left|${fLatex(targetVal)}\\right|>1`,
    );
    return finiteExercise(original, 'Equazione trigonometrica elementare (radianti)', collector, []);
  }
  if (!lines) return null;
  return symbolicExercise(original, 'Equazione trigonometrica elementare (radianti)', collector, formatFamiliesSolution(lines));
}

/** 3B. Confronto tra due funzioni goniometriche: f1(α1) = ± f2(α2) */
function tryTrigComparison(original: string, atoms: TrigCallAtom[]): Exercise | null {
  if (atoms.length !== 2) return null;
  const [t1, t2] = atoms;
  if (t1.raw === t2.raw) return null;
  if ((t1.kind === 'tan') !== (t2.kind === 'tan')) return null;

  const s = normalise(original.replace(/π/g, 'pi'));
  const masked = s.slice(0, t1.start) + '(U)' + s.slice(t1.end, t2.start) + '(V)' + s.slice(t2.end);
  if (/[a-zA-Z]/.test(masked.replace(/sqrt|root-?\d+/gi, '').replace(/[UV]/g, ''))) return null;

  let c1: Field, c2: Field, c0: Field;
  try {
    const [l, r] = eqParts(masked);
    const evalUV = (u: Field, v: Field): Field => {
      const subStr = (str: string) => str.replace(/U/g, `(${fText(u)})`).replace(/V/g, `(${fText(v)})`);
      return clean(fAdd(parse(subStr(l), fieldRing), fNeg(parse(subStr(r), fieldRing))));
    };
    // Verifica assenza di gradi >= 2
    const checkLin = (str: string) => trim(parse(str.replace(/U|V/g, 'x'), pRing)).length <= 2;
    if (!checkLin(l.replace(/sqrt\([^)]+\)/g, '2')) || !checkLin(r.replace(/sqrt\([^)]+\)/g, '2'))) return null;
    c0 = evalUV(f(Q0), f(Q0));
    c1 = clean(fAdd(evalUV(f(Q1), f(Q0)), fNeg(c0)));
    c2 = clean(fAdd(evalUV(f(Q0), f(Q1)), fNeg(c0)));
    const checkMix = evalUV(f(q(2)), f(q(3)));
    const wantMix = clean(fAdd(c0, fAdd(fMul(c1, f(q(2))), fMul(c2, f(q(3))))));
    if (!fEq(checkMix, wantMix)) return null;
  } catch {
    return null;
  }

  if (!fEq(c0, f(Q0)) || fEq(c1, f(Q0)) || fEq(c2, f(Q0))) return null;
  const ratio = clean(fDiv(fNeg(c2), c1));
  let signRhs: 1 | -1;
  if (fEq(ratio, f(Q1))) signRhs = 1;
  else if (fEq(ratio, f(q(-1)))) signRhs = -1;
  else return null;

  // Normalizziamo: se t1 è cos e t2 è sin, scambiamo i ruoli così da avere sempre sin(α1) = ±cos(α2)
  let leftT = t1, rightT = t2, sgn: 1 | -1 = signRhs;
  if (leftT.kind === 'cos' && rightT.kind === 'sin') {
    leftT = t2;
    rightT = t1;
  }

  const collector = new StepCollector();
  const a1 = leftT.a, b1 = leftT.b, p1 = leftT.phiPi;
  const a2 = rightT.a, b2 = rightT.b, p2 = rightT.phiPi;
  const alpha1Tex = leftT.argLatex;
  const alpha2Tex = rightT.argLatex;

  type LinearCongruence = {
    label: string;
    aRhs: Q;
    bRhs: Q;
    piOffset: Q;
    period: Q;
    opCoeffLatex: string;
  };
  const congruences: LinearCongruence[] = [];

  if (leftT.kind === 'tan' && rightT.kind === 'tan') {
    collector.guide(
      'Conservo le condizioni di esistenza delle due tangenti.',
      `\\cos\\!\\left(${alpha1Tex}\\right)\\ne 0\\quad\\text{e}\\quad \\cos\\!\\left(${alpha2Tex}\\right)\\ne 0`,
    );
    if (sgn === 1) {
      collector.guide('Uguaglio gli argomenti a meno di multipli interi di π.', `${alpha1Tex}=${alpha2Tex}+k\\pi`);
      congruences.push({ label: '', aRhs: a2, bRhs: b2, piOffset: p2, period: Q1, opCoeffLatex: `(${qLatex(a1)})-(${qLatex(a2)})` });
    } else {
      collector.guide('Uso la disparità della tangente: −tan(β) = tan(−β).', `\\tan\\!\\left(${alpha1Tex}\\right)=\\tan\\!\\left(-(${alpha2Tex})\\right)`);
      congruences.push({ label: '', aRhs: neg(a2), bRhs: neg(b2), piOffset: neg(p2), period: Q1, opCoeffLatex: `(${qLatex(a1)})+(${qLatex(a2)})` });
    }
  } else if (leftT.kind === 'sin' && rightT.kind === 'sin') {
    const effA2 = sgn === 1 ? a2 : neg(a2);
    const effB2 = sgn === 1 ? b2 : neg(b2);
    const effP2 = sgn === 1 ? p2 : neg(p2);
    const betaTex = formatTrigArgLatex(effA2, effB2, effP2);
    if (sgn === -1) {
      collector.guide('Uso la disparità del seno: −sin(β) = sin(−β).', `\\sin\\!\\left(${alpha1Tex}\\right)=\\sin\\!\\left(${betaTex}\\right)`);
    } else {
      collector.guide('Confronto i due seni con la stessa funzione goniometrica.', `\\sin\\!\\left(${alpha1Tex}\\right)=\\sin\\!\\left(${betaTex}\\right)`);
    }
    congruences.push(
      { label: 'Primo ramo', aRhs: effA2, bRhs: effB2, piOffset: effP2, period: q(2), opCoeffLatex: `(${qLatex(a1)})-(${qLatex(effA2)})` },
      { label: 'Secondo ramo', aRhs: neg(effA2), bRhs: neg(effB2), piOffset: sub(Q1, effP2), period: q(2), opCoeffLatex: `(${qLatex(a1)})+(${qLatex(effA2)})` },
    );
  } else if (leftT.kind === 'cos' && rightT.kind === 'cos') {
    if (sgn === 1) {
      collector.guide('Applico le due famiglie di uguaglianza tra coseni: α = ±β + 2kπ.', `\\cos\\!\\left(${alpha1Tex}\\right)=\\cos\\!\\left(${alpha2Tex}\\right)`);
      congruences.push(
        { label: 'Primo ramo', aRhs: a2, bRhs: b2, piOffset: p2, period: q(2), opCoeffLatex: `(${qLatex(a1)})-(${qLatex(a2)})` },
        { label: 'Secondo ramo', aRhs: neg(a2), bRhs: neg(b2), piOffset: neg(p2), period: q(2), opCoeffLatex: `(${qLatex(a1)})+(${qLatex(a2)})` },
      );
    } else {
      collector.guide(
        'Uso gli archi supplementari: −cos(β) = cos(π − β).',
        `\\cos\\!\\left(${alpha1Tex}\\right)=\\cos\\!\\left(\\pi-(${alpha2Tex})\\right)`,
      );
      congruences.push(
        { label: 'Primo ramo', aRhs: neg(a2), bRhs: neg(b2), piOffset: sub(Q1, p2), period: q(2), opCoeffLatex: `(${qLatex(a1)})+(${qLatex(a2)})` },
        { label: 'Secondo ramo', aRhs: a2, bRhs: b2, piOffset: add(p2, Q1), period: q(2), opCoeffLatex: `(${qLatex(a1)})-(${qLatex(a2)})` },
      );
    }
  } else if (leftT.kind === 'sin' && rightT.kind === 'cos') {
    if (sgn === 1) {
      collector.guide(
        'Uso gli archi complementari: cos(β) = sin(π/2 − β).',
        `\\sin\\!\\left(${alpha1Tex}\\right)=\\sin\\!\\left(\\frac{\\pi}{2}-(${alpha2Tex})\\right)`,
      );
      congruences.push(
        { label: 'Primo ramo', aRhs: neg(a2), bRhs: neg(b2), piOffset: sub(q(1, 2), p2), period: q(2), opCoeffLatex: `(${qLatex(a1)})+(${qLatex(a2)})` },
        { label: 'Secondo ramo', aRhs: a2, bRhs: b2, piOffset: add(q(1, 2), p2), period: q(2), opCoeffLatex: `(${qLatex(a1)})-(${qLatex(a2)})` },
      );
    } else {
      collector.guide(
        'Uso gli archi associati: −cos(β) = sin(β − π/2).',
        `\\sin\\!\\left(${alpha1Tex}\\right)=\\sin\\!\\left((${alpha2Tex})-\\frac{\\pi}{2}\\right)`,
      );
      congruences.push(
        { label: 'Primo ramo', aRhs: a2, bRhs: b2, piOffset: sub(p2, q(1, 2)), period: q(2), opCoeffLatex: `(${qLatex(a1)})-(${qLatex(a2)})` },
        { label: 'Secondo ramo', aRhs: neg(a2), bRhs: neg(b2), piOffset: sub(q(3, 2), p2), period: q(2), opCoeffLatex: `(${qLatex(a1)})+(${qLatex(a2)})` },
      );
    }
  }

  const familyLines: string[] = [];
  for (const cong of congruences) {
    const netA = sub(a1, cong.aRhs);
    const netB = sub(b1, cong.bRhs);
    if (zero(netA)) {
      if (!zero(netB)) continue;
      const ratioP = div(cong.piOffset, cong.period);
      if (ratioP.d === 1n) {
        const finalGuide = collector.flushFinalGuides();
        return { original, family: 'Equazione goniometrica per confronto (radianti)', steps: collector.steps, answers: [], answerLatex: [], note: 'Tutti i numeri reali', ...(finalGuide ? { finalGuide } : {}) };
      }
      continue;
    }
    collector.pushNumber(
      `${cong.label ? `${cong.label} · ` : ''}Somma dei termini con x`,
      'Porto i termini con x al primo membro e sommo algebricamente i coefficienti.',
      netA,
      cong.opCoeffLatex,
      '\\text{coeff. di }x',
      `${polyLatex([netB, netA])}=${zero(cong.piOffset) ? '0' : `${qLatex(cong.piOffset)}\\pi`}+${eq(cong.period, Q1) ? '' : qLatex(cong.period)}k\\pi`,
    );

    if (leftT.kind === 'tan' && rightT.kind === 'tan' && zero(netB)) {
      // Controllo modulare C.E. per tan(a1·x + p1·π) = ±tan(a2·x + p2·π)
      const effOffset = sub(cong.piOffset, p1);
      const xPi0 = div(effOffset, netA);
      const xPer = div(cong.period, q(abs(netA.n), netA.d));
      const checkForbidden = (kInt: number): boolean => {
        const xk = add(xPi0, mul(q(kInt), xPer));
        for (const [ca, cp] of [[a1, p1], [a2, p2]] as [Q, Q][]) {
          const val = sub(add(mul(ca, xk), cp), q(1, 2));
          if (val.d === 1n) return true;
        }
        return false;
      };
      let anyValid = false;
      let anyForbidden = false;
      for (let kInt = 0; kInt < 12; kInt++) {
        if (checkForbidden(kInt)) anyForbidden = true;
        else anyValid = true;
      }
      if (!anyValid) {
        return finiteExercise(original, 'Equazione goniometrica per confronto (radianti)', collector, []);
      }
      if (anyForbidden) {
        if (!checkForbidden(0) && checkForbidden(1)) {
          const line = isolateLinearAngleFamily(collector, cong.label, netA, netB, p1, cong.piOffset, mul(cong.period, q(2)), true);
          familyLines.push(line);
          continue;
        }
        return null;
      }
    }

    const line = isolateLinearAngleFamily(collector, cong.label, netA, netB, p1, cong.piOffset, cong.period, true);
    familyLines.push(line);
  }

  if (!familyLines.length) {
    return finiteExercise(original, 'Equazione goniometrica per confronto (radianti)', collector, []);
  }
  return symbolicExercise(original, 'Equazione goniometrica per confronto (radianti)', collector, formatFamiliesSolution(familyLines));
}

/** 3C. Equazioni lineari in sin(θ) e cos(θ) su Field (metodo dell'angolo aggiunto)
 * ed equazioni omogenee di 1° e 2° grado in sin(θ) e cos(θ). */
function trySameAngleSinCos(original: string, atoms: TrigCallAtom[], solveReal: RealSolver): Exercise | null {
  if (atoms.some(a => a.kind === 'tan')) return null;
  const a0 = atoms[0].a, b0 = atoms[0].b;
  if (atoms.some(a => !eq(a.a, a0) || !eq(a.b, b0) || !zero(a.phiPi))) return null;
  const hasSin = atoms.some(a => a.kind === 'sin');
  const hasCos = atoms.some(a => a.kind === 'cos');
  if (!hasSin || !hasCos) return null;

  const s = normalise(original);
  let masked = '';
  let last = 0;
  for (const occ of atoms) {
    masked += s.slice(last, occ.start) + (occ.kind === 'sin' ? '(S)' : '(C)');
    last = occ.end;
  }
  masked += s.slice(last);
  if (/[a-zA-Z]/.test(masked.replace(/sqrt|root-?\d+/gi, '').replace(/[SC]/g, ''))) return null;

  // Estraiamo i coefficienti del polinomio bivariato di grado <= 2 in (S, C) su Field:
  // P(S, C) = c20·S² + c11·S·C + c02·C² + c10·S + c01·C + c00 = 0
  type BivPoly = Field[][]; // coeffs[i][j] per S^i * C^j, i+j <= 2
  const zeroBiv = (): BivPoly => [
    [f(Q0), f(Q0), f(Q0)],
    [f(Q0), f(Q0), f(Q0)],
    [f(Q0), f(Q0), f(Q0)],
  ];
  const bivDeg = (p: BivPoly): number => {
    let d = 0;
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) if (!fEq(p[i][j], f(Q0))) d = Math.max(d, i + j);
    return d;
  };
  const bivAdd = (x: BivPoly, y: BivPoly): BivPoly => {
    const out = zeroBiv();
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) out[i][j] = clean(fAdd(x[i][j], y[i][j]));
    return out;
  };
  const bivNeg = (x: BivPoly): BivPoly => {
    const out = zeroBiv();
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) out[i][j] = fNeg(x[i][j]);
    return out;
  };
  const bivMul = (x: BivPoly, y: BivPoly): BivPoly => {
    const out = zeroBiv();
    for (let i1 = 0; i1 <= 2; i1++) {
      for (let j1 = 0; j1 <= 2; j1++) {
        if (fEq(x[i1][j1], f(Q0))) continue;
        for (let i2 = 0; i2 <= 2; i2++) {
          for (let j2 = 0; j2 <= 2; j2++) {
            if (fEq(y[i2][j2], f(Q0))) continue;
            if (i1 + i2 + j1 + j2 > 2) throw Error('Grado superiore a 2 in sin e cos.');
            out[i1 + i2][j1 + j2] = clean(fAdd(out[i1 + i2][j1 + j2], fMul(x[i1][j1], y[i2][j2])));
          }
        }
      }
    }
    return out;
  };

  const evalBivSide = (sideStr: string): BivPoly => {
    // Sostituiamo S -> x e C -> special in parse()
    const bivRing: Ring<BivPoly> = {
      num: v => { const b = zeroBiv(); b[0][0] = f(v); return b; },
      variable: () => { const b = zeroBiv(); b[1][0] = f(Q1); return b; },
      special: () => { const b = zeroBiv(); b[0][1] = f(Q1); return b; },
      add: bivAdd,
      neg: bivNeg,
      mul: bivMul,
      div: (a, b) => {
        if (bivDeg(b) > 0 || fEq(b[0][0], f(Q0))) throw Error('Divisione per funzione.');
        const out = zeroBiv();
        for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) out[i][j] = clean(fDiv(a[i][j], b[0][0]));
        return out;
      },
      pow: (a, n) => {
        if (!Number.isInteger(n) || n < 0 || n > 2) throw Error('Potenza non supportata.');
        let res = zeroBiv(); res[0][0] = f(Q1);
        for (let k = 0; k < n; k++) res = bivMul(res, a);
        return res;
      },
      sqrt: a => {
        if (bivDeg(a) > 0) throw Error('Radice su funzione.');
        const out = zeroBiv(); out[0][0] = fSqrt(a[0][0]); return out;
      },
    };
    return parse(sideStr.replace(/S/g, 'x').replace(/C/g, 'y'), bivRing);
  };

  let poly: BivPoly;
  try {
    const [l, r] = eqParts(masked);
    poly = bivAdd(evalBivSide(l), bivNeg(evalBivSide(r)));
  } catch {
    return null;
  }

  const deg = bivDeg(poly);
  const argTex = polyLatex(atoms[0].argPoly);
  const c00 = poly[0][0], c10 = poly[1][0], c01 = poly[0][1];
  const c20 = poly[2][0], c11 = poly[1][1], c02 = poly[0][2];

  // Caso 1: Equazione lineare a·sin(θ) + b·cos(θ) + c00 = 0 (grado 1)
  if (deg === 1 && !fEq(c10, f(Q0)) && !fEq(c01, f(Q0))) {
    const aCoef = c10;
    const bCoef = c01;
    const rhsC = clean(fNeg(c00));

    // Se rhsC == 0: omogenea di 1° grado -> tan(θ) = -b/a
    if (fEq(rhsC, f(Q0))) {
      const collector = new StepCollector();
      const tanTarget = clean(fDiv(fNeg(bCoef), aCoef));
      collector.guide(
        'Poiché cos(θ) = 0 non annulla il primo membro, divido entrambi i membri per cos(θ) ottenendo un’equazione in tan(θ).',
        `\\left(${fLatex(aCoef)}\\right)\\tan\\!\\left(${argTex}\\right)+\\left(${fLatex(bCoef)}\\right)=0`,
      );
      const linTex = `${fEq(aCoef, f(Q1)) ? '' : `\\left(${fLatex(aCoef)}\\right)`}t${signField(bCoef) < 0 ? fLatex(bCoef) : `+${fLatex(bCoef)}`}=0`;
      collector.pushNumber(
        'Calcolo tan(θ)',
        'Isolo il valore di tan(θ).',
        tanTarget,
        linTex,
        `\\tan\\!\\left(${argTex}\\right)`,
        `\\tan\\!\\left(${argTex}\\right)=${fLatex(tanTarget)}`,
      );
      const rem = appendRemarkableTrigBranch(collector, 'tan', a0, b0, Q0, tanTarget, '');
      if (rem && rem !== 'out_of_range') {
        return symbolicExercise(original, 'Equazione goniometrica omogenea di 1° grado (radianti)', collector, formatFamiliesSolution(rem));
      }
      const arctanTex = `\\arctan\\!\\left(${fLatex(tanTarget)}\\right)`;
      const sol = eq(a0, Q1) && zero(b0)
        ? `\\begin{gathered}x=${arctanTex}+k\\pi\\\\\\text{con }k\\in\\mathbb{Z}\\end{gathered}`
        : `\\begin{gathered}x=\\dfrac{${arctanTex}-(${qLatex(b0)})+k\\pi}{${qLatex(a0)}}\\\\\\text{con }k\\in\\mathbb{Z}\\end{gathered}`;
      return symbolicExercise(original, 'Equazione goniometrica omogenea di 1° grado (radianti)', collector, sol);
    }

    // Lineare completa a·sin(θ) + b·cos(θ) = c con metodo dell'angolo aggiunto
    const collector = new StepCollector();
    collector.guide(
      'Applico il metodo dell’angolo aggiunto per combinare seno e coseno.',
      `\\left(${fLatex(aCoef)}\\right)\\sin\\!\\left(${argTex}\\right)+\\left(${fLatex(bCoef)}\\right)\\cos\\!\\left(${argTex}\\right)=${fLatex(rhsC)}`,
    );
    const r2 = clean(fAdd(fMul(aCoef, aCoef), fMul(bCoef, bCoef)));
    collector.pushNumber(
      'Quadrato dell’ampiezza',
      'Calcolo R² sommando i quadrati dei coefficienti di seno e coseno.',
      r2,
      `\\left(${fLatex(aCoef)}\\right)^{2}+\\left(${fLatex(bCoef)}\\right)^{2}`,
      'R^{2}',
      `R^{2}=${fLatex(r2)}`,
      { formula: 'R^{2}=a^{2}+b^{2}', formulaLabel: 'QUADRATO DELL’AMPIEZZA' },
    );

    const c2 = clean(fMul(rhsC, rhsC));
    if (signField(fAdd(c2, fNeg(r2))) > 0) {
      collector.guide(
        'Il quadrato del termine noto supera R²: l’equazione non ammette soluzioni reali.',
        `${fLatex(c2)}>${fLatex(r2)}`,
      );
      return finiteExercise(original, 'Equazione goniometrica lineare in seno e coseno (radianti)', collector, []);
    }

    let rAmp: Field | null = null;
    try {
      rAmp = clean(fSqrt(r2));
    } catch {
      rAmp = null;
    }

    if (rAmp) {
      collector.pushNumber(
        'Ampiezza R',
        'Estraggo la radice quadrata positiva di R².',
        rAmp,
        `\\sqrt{${fLatex(r2)}}`,
        'R',
        `R=${fLatex(rAmp)}`,
      );
      const cosPhi = clean(fDiv(aCoef, rAmp));
      const sinPhi = clean(fDiv(bCoef, rAmp));
      const sinTarget = clean(fDiv(rhsC, rAmp));
      const phiPi = remarkableUnitCircleAngle(cosPhi, sinPhi);
      if (phiPi !== null) {
        const shiftedArg = `${argTex}${phiPi.n < 0n ? '' : '+'}${qLatex(phiPi)}\\pi`;
        collector.pushNumber(
          'Angolo ausiliario φ',
          'Individuo l’angolo φ tale che cos(φ) = a/R e sin(φ) = b/R, espresso come multiplo di π (scrivo il coefficiente).',
          phiPi,
          `\\cos(\\varphi)=${fLatex(cosPhi)},\\;\\sin(\\varphi)=${fLatex(sinPhi)}`,
          '\\varphi/\\pi',
          `\\sin\\!\\left(${shiftedArg}\\right)=${fLatex(sinTarget)}`,
          { formula: 'a\\sin\\theta+b\\cos\\theta=R\\sin(\\theta+\\varphi)', formulaLabel: 'ANGOLO AGGIUNTO' },
        );
        const lines = appendRemarkableTrigBranch(collector, 'sin', a0, b0, phiPi, sinTarget, '');
        if (lines && lines !== 'out_of_range') {
          return symbolicExercise(original, 'Equazione goniometrica lineare in seno e coseno (radianti)', collector, formatFamiliesSolution(lines));
        }
      }
      const alpha = `\\arcsin\\!\\left(${fLatex(sinTarget)}\\right)`;
      const phase = `\\operatorname{atan2}\\!\\left(${fLatex(bCoef)},${fLatex(aCoef)}\\right)`;
      const first = `x=\\dfrac{${alpha}-${phase}-(${qLatex(b0)})+2k\\pi}{${qLatex(a0)}}`;
      const second = `x=\\dfrac{\\pi-${alpha}-${phase}-(${qLatex(b0)})+2k\\pi}{${qLatex(a0)}}`;
      return symbolicExercise(
        original,
        'Equazione goniometrica lineare in seno e coseno (radianti)',
        collector,
        `\\begin{gathered}${first}\\\\\\text{oppure}\\\\${second}\\\\\\text{con }k\\in\\mathbb{Z}\\end{gathered}`,
      );
    }
    return null;
  }

  // Caso 2: Grado 2 — duplicazione inversa sin·cos, raccoglimento sin/cos, riduzione pitagorica oppure omogenea di 2° grado
  if (deg === 2) {
    // Sottocaso Prodotto sin(θ)·cos(θ) = k -> sin(2θ) = 2k
    if (
      fEq(c20, f(Q0)) && fEq(c02, f(Q0)) &&
      fEq(c10, f(Q0)) && fEq(c01, f(Q0)) &&
      !fEq(c11, f(Q0))
    ) {
      const sin2Target = clean(fDiv(fMul(f(q(-2)), c00), c11));
      const dblPoly: Poly = [mul(q(2), b0), mul(q(2), a0)];
      const dblArgTex = polyLatex(dblPoly);
      const collector = new StepCollector();
      collector.guide(
        'Applico la formula di duplicazione del seno 2·sin(θ)·cos(θ) = sin(2θ).',
        `2\\sin\\!\\left(${argTex}\\right)\\cos\\!\\left(${argTex}\\right)=\\sin\\!\\left(${dblArgTex}\\right)`,
      );
      if (!fEq(c11, f(q(2))) || !fEq(fNeg(c00), sin2Target)) {
        const halfCoeff = clean(fDiv(c11, f(q(2))));
        const opTex = `${fEq(halfCoeff, f(Q1)) ? '' : `\\left(${fLatex(halfCoeff)}\\right)`}s${fEq(c00, f(Q0)) ? '' : signField(c00) < 0 ? fLatex(c00) : `+${fLatex(c00)}`}=0`;
        collector.pushNumber(
          'Isolo sin(2θ)',
          'Ricavo il valore numerico di sin(2θ).',
          sin2Target,
          opTex,
          `\\sin\\!\\left(${dblArgTex}\\right)`,
          `\\sin\\!\\left(${dblArgTex}\\right)=${fLatex(sin2Target)}`,
          { formula: '\\sin(2\\theta)=2\\sin(\\theta)\\cos(\\theta)', formulaLabel: 'DUPLICAZIONE DEL SENO' },
        );
      }
      const rem = appendRemarkableTrigBranch(collector, 'sin', mul(q(2), a0), mul(q(2), b0), Q0, sin2Target, '');
      if (rem === 'out_of_range') {
        return finiteExercise(original, 'Equazione goniometrica riconducibile a duplicazione (radianti)', collector, []);
      }
      if (rem) {
        return symbolicExercise(original, 'Equazione goniometrica riconducibile a duplicazione (radianti)', collector, formatFamiliesSolution(rem));
      }
    }

    // Sottocaso Raccoglimento di sin(θ) o cos(θ) (legge di annullamento del prodotto):
    // es. sin(x)*(2*cos(x)-1)=0 -> c02=0, c01=0, c00=0 e sin(θ)·(c20·sin(θ)+c11·cos(θ)+c10)=0
    if (fEq(c02, f(Q0)) && fEq(c01, f(Q0)) && fEq(c00, f(Q0)) && !fEq(c10, f(Q0))) {
      const collector = new StepCollector();
      const linParts: string[] = [];
      if (!fEq(c20, f(Q0))) linParts.push(`(${fText(c20)})*sin(${atoms[0].argStr})`);
      if (!fEq(c11, f(Q0))) linParts.push(`(${fText(c11)})*cos(${atoms[0].argStr})`);
      linParts.push(`(${fText(c10)})`);
      const secondEq = `${linParts.join('+')}=0`;
      collector.guide(
        'Applico la legge di annullamento del prodotto raccogliendo sin(θ) a fattor comune.',
        `\\sin\\!\\left(${argTex}\\right)=0\\quad\\lor\\quad ${equationToLatex(secondEq)}`,
      );
      const familyLines: string[] = [];
      const firstLines = appendRemarkableTrigBranch(collector, 'sin', a0, b0, Q0, f(Q0), 'Primo fattore');
      if (firstLines && firstLines !== 'out_of_range') familyLines.push(...firstLines);
      const secondEx = solveFourthYearTrig(secondEq, solveReal);
      if (secondEx) {
        collector.pushExternalSteps(secondEx.steps, 'Secondo fattore');
        if (secondEx.solutionLatex) {
          const cleanSec = secondEx.solutionLatex.replace(/,\s*\\qquad\s*k\\in\\mathbb\{Z\}$/, '').replace(/^\\begin\{gathered\}|\\end\{gathered\}$/g, '').replace(/\\\\\\text\{con \}k\\in\\mathbb\{Z\}$/, '');
          for (const part of cleanSec.split('\\\\\\text{oppure}\\\\')) {
            if (part.trim()) familyLines.push(part.trim());
          }
        }
        if (familyLines.length) {
          return symbolicExercise(original, 'Equazione goniometrica per annullamento del prodotto (radianti)', collector, formatFamiliesSolution(familyLines));
        }
      }
    }
    if (fEq(c20, f(Q0)) && fEq(c10, f(Q0)) && fEq(c00, f(Q0)) && !fEq(c01, f(Q0))) {
      const collector = new StepCollector();
      const linParts: string[] = [];
      if (!fEq(c11, f(Q0))) linParts.push(`(${fText(c11)})*sin(${atoms[0].argStr})`);
      if (!fEq(c02, f(Q0))) linParts.push(`(${fText(c02)})*cos(${atoms[0].argStr})`);
      linParts.push(`(${fText(c01)})`);
      const secondEq = `${linParts.join('+')}=0`;
      collector.guide(
        'Applico la legge di annullamento del prodotto raccogliendo cos(θ) a fattor comune.',
        `\\cos\\!\\left(${argTex}\\right)=0\\quad\\lor\\quad ${equationToLatex(secondEq)}`,
      );
      const familyLines: string[] = [];
      const firstLines = appendRemarkableTrigBranch(collector, 'cos', a0, b0, Q0, f(Q0), 'Primo fattore');
      if (firstLines && firstLines !== 'out_of_range') familyLines.push(...firstLines);
      const secondEx = solveFourthYearTrig(secondEq, solveReal);
      if (secondEx) {
        collector.pushExternalSteps(secondEx.steps, 'Secondo fattore');
        if (secondEx.solutionLatex) {
          const cleanSec = secondEx.solutionLatex.replace(/,\s*\\qquad\s*k\\in\\mathbb\{Z\}$/, '').replace(/^\\begin\{gathered\}|\\end\{gathered\}$/g, '').replace(/\\\\\\text\{con \}k\\in\\mathbb\{Z\}$/, '');
          for (const part of cleanSec.split('\\\\\\text{oppure}\\\\')) {
            if (part.trim()) familyLines.push(part.trim());
          }
        }
        if (familyLines.length) {
          return symbolicExercise(original, 'Equazione goniometrica per annullamento del prodotto (radianti)', collector, formatFamiliesSolution(familyLines));
        }
      }
    }
    // Sottocaso Pitagorico: es. 2*cos(x)^2 - sin(x) - 1 = 0 (c11 == 0 e solo una funzione ha grado 1)
    if (fEq(c11, f(Q0)) && (fEq(c10, f(Q0)) || fEq(c01, f(Q0)))) {
      if (!fEq(c10, f(Q0)) && fEq(c01, f(Q0)) && !fEq(c02, f(Q0))) {
        // Tutto in sin(θ): C² = 1 - S²
        const A = clean(fAdd(c20, fNeg(c02)));
        const B = c10;
        const C = clean(fAdd(c00, c02));
        if (zero(A.b) && zero(B.b) && zero(C.b)) {
          const collector = new StepCollector();
          collector.guide('Uso l’identità fondamentale cos²(θ) = 1 − sin²(θ) per ottenere un’equazione nella sola funzione seno.', `\\cos^{2}\\!\\left(${argTex}\\right)=1-\\sin^{2}\\!\\left(${argTex}\\right)`);
          const eqInSin = `(${qText(A.a)})*(sin(${atoms[0].argStr}))^2+(${qText(B.a)})*sin(${atoms[0].argStr})+(${qText(C.a)})=0`;
          const solved = tryTrigPolynomialSubstitution(original, eqInSin, 'sin', a0, b0, atoms[0].argPoly, solveReal, collector);
          if (solved) return solved;
        }
      }
      if (!fEq(c01, f(Q0)) && fEq(c10, f(Q0)) && !fEq(c20, f(Q0))) {
        // Tutto in cos(θ): S² = 1 - C²
        const A = clean(fAdd(c02, fNeg(c20)));
        const B = c01;
        const C = clean(fAdd(c00, c20));
        if (zero(A.b) && zero(B.b) && zero(C.b)) {
          const collector = new StepCollector();
          collector.guide('Uso l’identità fondamentale sin²(θ) = 1 − cos²(θ) per ottenere un’equazione nella sola funzione coseno.', `\\sin^{2}\\!\\left(${argTex}\\right)=1-\\cos^{2}\\!\\left(${argTex}\\right)`);
          const eqInCos = `(${qText(A.a)})*(cos(${atoms[0].argStr}))^2+(${qText(B.a)})*cos(${atoms[0].argStr})+(${qText(C.a)})=0`;
          const solved = tryTrigPolynomialSubstitution(original, eqInCos, 'cos', a0, b0, atoms[0].argPoly, solveReal, collector);
          if (solved) return solved;
        }
      }
    }

    // Sottocaso Omogenea di 2° grado: c10 == 0 e c01 == 0, c00 omogeneizzato con c00*(S² + C²)
    if (fEq(c10, f(Q0)) && fEq(c01, f(Q0))) {
      const A = clean(fAdd(c20, c00));
      const B = c11;
      const C = clean(fAdd(c02, c00));
      if (!zero(A.b) || !zero(B.b) || !zero(C.b)) return null;

      const collector = new StepCollector();
      if (!fEq(c00, f(Q0))) {
        collector.guide(
          'Rendo l’equazione omogenea moltiplicando il termine noto per sin²(θ) + cos²(θ) = 1.',
          `\\sin^{2}\\!\\left(${argTex}\\right)+\\cos^{2}\\!\\left(${argTex}\\right)=1`,
        );
      }

      const familyLines: string[] = [];

      // Se A == 0: cos(θ) si raccoglie -> cos(θ) = 0 oppure B·sin(θ) + C·cos(θ) = 0
      if (zero(A.a)) {
        if (zero(B.a)) return null;
        collector.guide(
          'Raccolgo cos(θ) a fattor comune ottenendo due rami.',
          `\\cos\\!\\left(${argTex}\\right)\\left(${qLatex(B.a)}\\sin\\!\\left(${argTex}\\right)${C.a.n < 0n ? '' : '+'}${qLatex(C.a)}\\cos\\!\\left(${argTex}\\right)\\right)=0`,
        );
        const cosZeroLines = appendRemarkableTrigBranch(collector, 'cos', a0, b0, Q0, f(Q0), 'Ramo cos = 0');
        if (cosZeroLines && cosZeroLines !== 'out_of_range') familyLines.push(...cosZeroLines);
        const tanTarget = f(div(neg(C.a), B.a));
        if (!zero(C.a)) {
          collector.pushNumber(
            'Secondo ramo · calcolo tan(θ)',
            'Dal secondo fattore ricavo tan(θ).',
            tanTarget,
            `${linearSymbolLatex(B.a, C.a, 't')}=0`,
            `\\tan\\!\\left(${argTex}\\right)`,
            `\\tan\\!\\left(${argTex}\\right)=${fLatex(tanTarget)}`,
          );
        }
        const tanLines = appendRemarkableTrigBranch(collector, 'tan', a0, b0, Q0, tanTarget, 'Secondo ramo');
        if (tanLines && tanLines !== 'out_of_range') {
          familyLines.push(...tanLines);
        } else {
          const arctanTex = `\\arctan\\!\\left(${fLatex(tanTarget)}\\right)`;
          familyLines.push(eq(a0, Q1) && zero(b0) ? `x=${arctanTex}+k\\pi` : `x=\\dfrac{${arctanTex}-(${qLatex(b0)})+k\\pi}{${qLatex(a0)}}`);
        }
        return symbolicExercise(original, 'Equazione goniometrica omogenea di 2° grado (radianti)', collector, formatFamiliesSolution(familyLines));
      }

      // A != 0: cos(θ) = 0 non è soluzione -> divido per cos²(θ) e pongo t = tan(θ)
      const polyTPoly: Poly = [C.a, B.a, A.a];
      const eqInX = `${polyString(polyTPoly)}=0`;
      const eqInTLatex = `${replaceXWithT(polyLatex(polyTPoly))}=0`;
      collector.guide(
        'Poiché cos(θ) = 0 non verifica l’equazione, divido per cos²(θ) e pongo t = tan(θ).',
        `t=\\tan\\!\\left(${argTex}\\right),\\qquad ${eqInTLatex}`,
      );

      let subEx: Exercise;
      try {
        subEx = solveReal(eqInX);
      } catch {
        return null;
      }
      if (subEx.note === 'Nessuna soluzione reale' || (!subEx.answers.length && !subEx.steps.length)) {
        return finiteExercise(original, 'Equazione goniometrica omogenea di 2° grado (radianti)', collector, []);
      }
      collector.pushExternalSteps(subEx.steps, 'Equazione in t', true);

      const tRoots = subEx.answers.map(v => clean(parse(v, fieldRing)));
      tRoots.forEach((tv, idx) => {
        const lbl = tRoots.length > 1 ? `Ramo t${unicodeSubscript(idx + 1)}` : 'Ritorno a x';
        const rem = appendRemarkableTrigBranch(collector, 'tan', a0, b0, Q0, tv, lbl);
        if (rem && rem !== 'out_of_range') {
          familyLines.push(...rem);
        } else {
          const arctanTex = `\\arctan\\!\\left(${fLatex(tv)}\\right)`;
          const line = eq(a0, Q1) && zero(b0) ? `x=${arctanTex}+k\\pi` : `x=\\dfrac{${arctanTex}-(${qLatex(b0)})+k\\pi}{${qLatex(a0)}}`;
          collector.guide(
            `Per t = ${fText(tv)} esprimo la famiglia tramite arcotangente.`,
            `\\tan\\!\\left(${argTex}\\right)=${fLatex(tv)}\\implies ${line}`,
          );
          familyLines.push(line);
        }
      });
      return symbolicExercise(original, 'Equazione goniometrica omogenea di 2° grado (radianti)', collector, formatFamiliesSolution(familyLines));
    }
  }

  return null;
}

/** 3D. Equazioni algebriche per sostituzione t = sin(θ), t = cos(θ) o t = tan(θ) */
function tryTrigPolynomialSubstitution(
  original: string,
  sourceEquation: string,
  kind: TrigKind,
  a0: Q,
  b0: Q,
  argPoly: Poly,
  solveReal: RealSolver,
  existingCollector?: StepCollector,
  phiPi0: Q = Q0,
): Exercise | null {
  const atoms = scanTrigCalls(sourceEquation);
  if (!atoms || !atoms.length) return null;
  const s = normalise(sourceEquation.replace(/π/g, 'pi'));
  let masked = '';
  let last = 0;
  for (const occ of atoms) {
    masked += s.slice(last, occ.start) + '(x)';
    last = occ.end;
  }
  masked += s.slice(last);
  if (/[a-zA-Z]/.test(masked.replace(/[xX]|sqrt|root-?\d+/gi, ''))) return null;

  let subEx: Exercise;
  try {
    subEx = solveReal(masked);
  } catch {
    return null;
  }

  const collector = existingCollector || new StepCollector();
  const argTex = formatTrigArgLatex(a0, b0, phiPi0);
  const funcTex = `\\${kind}\\!\\left(${argTex}\\right)`;
  const eqInTLatex = replaceXWithT(equationToLatex(masked));

  if (kind === 'tan') {
    collector.guide('Conservo la condizione di esistenza della tangente.', `\\cos\\!\\left(${argTex}\\right)\\ne 0`);
  }
  const boundInfo = kind === 'tan' ? '' : ',\\quad -1\\le t\\le 1';
  collector.guide('Pongo t uguale alla funzione goniometrica e risolvo l’equazione algebrica in t.', `t=${funcTex}${boundInfo},\\qquad ${eqInTLatex}`);

  if (subEx.note === 'Nessuna soluzione reale') {
    collector.pushExternalSteps(subEx.steps, 'Equazione in t', true);
    return finiteExercise(original, 'Equazione goniometrica per sostituzione (radianti)', collector, []);
  }
  if (!subEx.answers.length) return null;

  collector.pushExternalSteps(subEx.steps, 'Equazione in t', true);

  const tRoots = subEx.answers.map(v => clean(parse(v, fieldRing)));
  const excludedGuides: StepGuidance[] = [...(subEx.finalGuide || []).map(g => ({ text: replaceXWithT(g.text), ...(g.latex ? { latex: replaceXWithT(g.latex) } : {}) }))];
  const familyLines: string[] = [];

  for (let idx = 0; idx < tRoots.length; idx++) {
    const tv = tRoots[idx];
    const lbl = tRoots.length > 1 ? `Ramo t${unicodeSubscript(idx + 1)}` : 'Ritorno a x';
    const rem = appendRemarkableTrigBranch(collector, kind, a0, b0, phiPi0, tv, lbl);
    if (rem === 'out_of_range') {
      excludedGuides.push({
        text: `Il valore t = ${fText(tv)} è fuori dall’intervallo [−1, 1] e va escluso.`,
        latex: `t=${fLatex(tv)}\\notin[-1,1]\\quad\\text{da escludere}`,
      });
      continue;
    }
    if (rem) {
      familyLines.push(...rem);
    } else if (kind === 'tan' && collector.steps.length > 0) {
      const arctanTex = `\\arctan\\!\\left(${fLatex(tv)}\\right)`;
      const line = eq(a0, Q1) && zero(b0) ? `x=${arctanTex}+k\\pi` : `x=\\dfrac{${arctanTex}-(${qLatex(b0)})+k\\pi}{${qLatex(a0)}}`;
      collector.guide(`Per t = ${fText(tv)} scrivo la famiglia tramite arcotangente.`, `${funcTex}=${fLatex(tv)}\\implies ${line}`);
      familyLines.push(line);
    } else {
      return null;
    }
  }

  if (!familyLines.length) {
    return finiteExercise(original, 'Equazione goniometrica per sostituzione (radianti)', collector, [], excludedGuides);
  }
  return symbolicExercise(original, 'Equazione goniometrica per sostituzione (radianti)', collector, formatFamiliesSolution(familyLines), excludedGuides);
}

/** 3E. Duplicazione cos(2θ) o sin(2θ) combinata con sin(θ)/cos(θ) */
function tryTrigDuplication(original: string, atoms: TrigCallAtom[], solveReal: RealSolver): Exercise | null {
  if (atoms.some(a => !zero(a.phiPi))) return null;
  const uniqArgs: { a: Q; b: Q; poly: Poly; argStr: string }[] = [];
  for (const at of atoms) {
    if (!uniqArgs.some(u => eq(u.a, at.a) && eq(u.b, at.b))) {
      uniqArgs.push({ a: at.a, b: at.b, poly: at.argPoly, argStr: at.argStr });
    }
  }
  if (uniqArgs.length !== 2) return null;
  let baseArg = uniqArgs[0], dblArg = uniqArgs[1];
  if (eq(uniqArgs[0].a, mul(uniqArgs[1].a, q(2))) && eq(uniqArgs[0].b, mul(uniqArgs[1].b, q(2)))) {
    baseArg = uniqArgs[1];
    dblArg = uniqArgs[0];
  } else if (!(eq(dblArg.a, mul(baseArg.a, q(2))) && eq(dblArg.b, mul(baseArg.b, q(2))))) {
    return null;
  }

  const dblAtoms = atoms.filter(at => eq(at.a, dblArg.a) && eq(at.b, dblArg.b));
  const baseAtoms = atoms.filter(at => eq(at.a, baseArg.a) && eq(at.b, baseArg.b));
  if (!dblAtoms.length || !baseAtoms.length) return null;

  // Caso cos(2θ) con solo cos(θ) oppure solo sin(θ)
  if (dblAtoms.every(at => at.kind === 'cos')) {
    const onlyCos = baseAtoms.every(at => at.kind === 'cos');
    const onlySin = baseAtoms.every(at => at.kind === 'sin');
    if (onlyCos || onlySin) {
      const targetKind: TrigKind = onlyCos ? 'cos' : 'sin';
      const repl = onlyCos ? `(2*(cos(${baseArg.argStr}))^2-1)` : `(1-2*(sin(${baseArg.argStr}))^2)`;
      const s = normalise(original);
      let rewritten = '';
      let last = 0;
      for (const at of atoms) {
        rewritten += s.slice(last, at.start);
        rewritten += eq(at.a, dblArg.a) && eq(at.b, dblArg.b) ? repl : at.raw;
        last = at.end;
      }
      rewritten += s.slice(last);
      const collector = new StepCollector();
      const thetaTex = polyLatex(baseArg.poly);
      const dblTex = polyLatex(dblArg.poly);
      collector.guide(
        'Applico la formula di duplicazione del coseno.',
        onlyCos
          ? `\\cos\\!\\left(${dblTex}\\right)=2\\cos^{2}\\!\\left(${thetaTex}\\right)-1`
          : `\\cos\\!\\left(${dblTex}\\right)=1-2\\sin^{2}\\!\\left(${thetaTex}\\right)`,
      );
      return tryTrigPolynomialSubstitution(original, rewritten, targetKind, baseArg.a, baseArg.b, baseArg.poly, solveReal, collector);
    }
  }

  return null;
}

function solveFourthYearTrig(original: string, solveReal: RealSolver): Exercise | null {
  const atoms = scanTrigCalls(original);
  if (!atoms || !atoms.length) return null;

  // 1. Elementare o isolabile affinemente
  const elem = tryAffineRemarkableTrig(original, atoms);
  if (elem) return elem;

  // 2. Confronto f1(α1) = ± f2(α2)
  const comp = tryTrigComparison(original, atoms);
  if (comp) return comp;

  // 3. Sostituzione algebrica nella stessa funzione goniometrica (es. 2*sin(x)^2 - sin(x) - 1 = 0, tan(x)^2 - 3 = 0)
  const uniqRaws = [...new Set(atoms.map(a => `${a.kind}:${qText(a.a)}:${qText(a.b)}:${qText(a.phiPi)}`))];
  if (uniqRaws.length === 1) {
    const subst = tryTrigPolynomialSubstitution(original, original, atoms[0].kind, atoms[0].a, atoms[0].b, atoms[0].argPoly, solveReal, undefined, atoms[0].phiPi);
    if (subst) return subst;
  }

  // 4. Stesso argomento con sin e cos: lineare (angolo aggiunto), pitagorica o omogenea di 1°/2° grado
  const sameArg = trySameAngleSinCos(original, atoms, solveReal);
  if (sameArg) return sameArg;

  // 5. Duplicazione
  const dupl = tryTrigDuplication(original, atoms, solveReal);
  if (dupl) return dupl;

  return null;
}

/* ============================================================================
 * ENTRYPOINT PUBBLICO DEL MODULO 4° ANNO
 * ============================================================================ */

/** Converte scritture scolastiche come sin^2(x), sen²(x), cos^2(2*x), ln^2(x), log2^2(x)
 * nella forma esplicita ((fn(arg))^k) mantenendo intatto il testo originale per la UI. */
function expandFunctionPowers(input: string): string {
  const supMap: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
  };
  let cur = input.replace(
    /\b(sin|sen|cos|tan|tg|ln|log\d*)([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*\(/gi,
    (_m, fn: string, sup: string) => `${fn}^(${[...sup].map(c => supMap[c] ?? '').join('')})(`,
  );
  for (let pass = 0; pass < 6; pass++) {
    const re = /\b(sin|sen|cos|tan|tg|ln|log\d*)\s*\^\s*(?:\(\s*([+-]?\d+)\s*\)|(\d+))\s*\(/gi;
    const m = re.exec(cur);
    if (!m) break;
    const fnName = m[1];
    const expStr = m[2] ?? m[3];
    const openParen = m.index + m[0].length - 1;
    const closeParen = endBalancedGroup(cur, openParen);
    if (closeParen < 0) break;
    const argInside = cur.slice(openParen + 1, closeParen - 1);
    const replacement = `((${fnName}(${argInside}))^(${expStr}))`;
    cur = cur.slice(0, m.index) + replacement + cur.slice(closeParen);
  }
  return cur;
}

export function solveNumericFourthYear(original: string, solveReal: RealSolver): Exercise | null {
  if (!original || !original.includes('=') || original.includes(';')) return null;
  const expanded = expandFunctionPowers(original);
  const withOrig = (ex: Exercise | null): Exercise | null => (ex ? { ...ex, original } : null);
  try {
    const trig = withOrig(solveFourthYearTrig(expanded, solveReal));
    if (trig) return trig;
  } catch {
    /* prosegue sugli altri solutori */
  }
  try {
    const log = withOrig(solveFourthYearLogarithm(expanded, solveReal));
    if (log) return log;
  } catch {
    /* prosegue sugli altri solutori */
  }
  try {
    const exp = withOrig(solveFourthYearExponential(expanded, solveReal));
    if (exp) return exp;
  } catch {
    /* nessun percorso dedicato disponibile */
  }
  return null;
}
