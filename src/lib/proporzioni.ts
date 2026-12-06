/** Motore matematico deterministico in aritmetica razionale esatta per PROPORZIONI
 * (una e due incognite), incluse proporzioni inizialmente NON ridotte in forma normale,
 * con scelta esplicita della proprietà risolutiva e modalità a risposta libera senza
 * feedback immediato (ricalcolo dinamico dei box sui risultati anche errati dell'utente). */

import {
  calculateNumber,
  numericAnswer,
  type Exercise,
  type StepGuidance,
} from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import {
  FRACTION_PROMPT,
  FRACTION_RESULT_TOKEN,
} from './guidedFractionSums';
import { normalizeKeyboardNotation } from './keyboardNotation';
import { wrapRedLatex, type PreBoxHighlightPill } from './equationPreBoxPill';
import {
  astToLatex,
  bigAbs,
  bigGcd,
  canAcceptFreeNumericInput,
  divOperationLatex,
  evaluateAstExact,
  mulOperationLatex,
  parseTermAst,
  parseUserRatValue,
  polyAdd,
  polyCoeff,
  polyConst,
  polyFormToAst,
  polyIsConst,
  polyIsZero,
  polyLatex,
  polyMaxDegree,
  polyMul,
  polyNeg,
  polyRatioTermLatex,
  polyScale,
  polySub,
  polyVar,
  R0,
  R1,
  rat,
  rAbs,
  rAdd,
  rAtomLatex,
  rDiv,
  reduceTermAstToNormalForm,
  rEq,
  rExactRoot,
  rFactorLatex,
  rIsZero,
  rLatex,
  RM1,
  rMul,
  rNeg,
  rRatioTermLatexFromRat,
  rSub,
  rText,
  StepRecorder,
  sumOperationLatex,
  type PolyForm,
  type ProportionStep,
  type Rat,
  type TermAst,
} from './proportionAst';
import {
  canAcceptFreeRuleInput,
  canCheckInkRule,
  formatComporreScomporreExpectedPlain,
  formatFondamentaleExpectedPlain,
  formatFourPolysProportionPlain,
  polyPlainText,
  serializeFourPolys,
  tryParseEqualitySides,
  tryParseFourTermProportion,
  tryParsePolyInput,
  validateProportionRuleSpec,
  type ComporreTarget,
  type PermutareVariant,
  type ProportionRuleSpec,
} from './proportionPropertySteps';

export {
  rat,
  rText,
  rLatex,
  parseUserRatValue,
  canAcceptFreeNumericInput,
  canAcceptFreeRuleInput,
  canCheckInkRule,
  validateProportionRuleSpec,
  type Rat,
  type ProportionStep,
  type ProportionRuleSpec,
};

export type ProportionProperty =
  | 'fondamentale'
  | 'invertire'
  | 'permutare'
  | 'comporre'
  | 'scomporre';

export type ProportionPropertyInfo = {
  id: ProportionProperty;
  label: string;
  tableName: string;
  statement: string;
};

/** Tabella fedele all'allegato «Proprietà delle proporzioni». */
export const PROPORTION_PROPERTIES: readonly ProportionPropertyInfo[] = [
  {
    id: 'fondamentale',
    label: 'PROPRIETÀ FONDAMENTALE',
    tableName: 'Proprietà fondamentale',
    statement: 'Il prodotto dei medi è uguale al prodotto degli estremi.',
  },
  {
    id: 'invertire',
    label: "PROPRIETÀ DELL'INVERTIRE",
    tableName: "Proprietà dell'invertire",
    statement: "Se si scambia ogni antecedente con il proprio conseguente si ottiene un'altra proporzione.",
  },
  {
    id: 'permutare',
    label: 'PROPRIETÀ DEL PERMUTARE',
    tableName: 'Proprietà del permutare',
    statement: 'Se si scambiano tra loro i medi, o gli estremi, o entrambi, si ottengono altre proporzioni.',
  },
  {
    id: 'comporre',
    label: 'PROPRIETÀ DEL COMPORRE',
    tableName: 'Proprietà del comporre',
    statement:
      'La somma dei primi due termini sta al primo oppure al secondo termine come la somma degli ultimi due termini sta al terzo oppure al quarto termine.',
  },
  {
    id: 'scomporre',
    label: 'PROPRIETÀ DELLO SCOMPORRE',
    tableName: 'Proprietà dello scomporre',
    statement:
      'La differenza dei primi due termini sta al primo oppure al secondo termine come la differenza degli ultimi due termini sta al terzo oppure al quarto termine.',
  },
] as const;

export function getPropertyInfo(prop: ProportionProperty): ProportionPropertyInfo {
  return PROPORTION_PROPERTIES.find(p => p.id === prop) ?? PROPORTION_PROPERTIES[0];
}

export type ProportionBuildOptions = {
  allowWrongAnswers?: boolean;
  customAnswers?: string[];
  userValues?: string[];
  initialStepsCount?: number;
  problemText?: string;
  aiExplanation?: string;
};

export type ProportionExercise = Omit<Exercise, 'steps'> & {
  selectedProperty: ProportionProperty;
  selectedPropertyLabel: string;
  twoUnknowns?: boolean;
  allowWrongAnswers?: boolean;
  initialStepsCount: number;
  problemText?: string;
  aiExplanation?: string;
  steps: ProportionStep[];
};

export const PROPORTION_ENGINE_VERSION = 3;

// ============================================================================
// 1. Riconoscimento struttura proporzione (anche non in forma normale o frazionaria)
// ============================================================================
function splitTopLevelChar(input: string, targets: string[]): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && targets.includes(ch)) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
}

function hasTopLevelAddOrSub(side: string): boolean {
  let depth = 0;
  for (let i = 0; i < side.length; i++) {
    const ch = side[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (ch === '+' || ch === '-' || ch === '−')) {
      // Un segno iniziale unario seguito da una sola frazione es. -(x+1)/3 non è somma/differenza top-level
      if (i === 0) continue;
      const prev = side.slice(0, i).trimEnd().slice(-1);
      if (prev === '*' || prev === '/' || prev === ':' || prev === '^') continue;
      return true;
    }
  }
  return false;
}

export type ParsedProportionInput = {
  canonicalOriginal: string;
  rawTerms: [string, string, string, string];
  fromFractionRatioForm?: boolean;
  extraCondition?: { rawLeft: string; rawRight: string; rawClause: string };
};

function normalizeMultiClauseSeparators(raw: string): string {
  let s = raw.trim();
  if (!s) throw new Error('Scrivi prima una proporzione (per esempio 3 : x = 6 : 8).');
  if (s.includes('?')) {
    throw new Error('Nella trascrizione è rimasto un simbolo incerto (?): correggilo con la matita o la tastiera.');
  }
  s = s.replace(/[\r\n]+/g, ';');
  s = s.replace(/(=\s*[^;=]+?)\s+\b(?:con|essendo|sapendo\s+che|dove|e)\b\s+(?=[^;=]+=[^;=]+)/gi, '$1;');
  s = s.replace(/(=\s*[^;=]+?),(?=\s*[a-zA-Z(\[+-][^;=]*=)/g, '$1;');
  return s;
}

function trySplitProportionClause(
  clause: string,
): { terms: [string, string, string, string]; fromFractionRatioForm?: boolean } | null {
  const eqParts = splitTopLevelChar(clause, ['=']);
  if (eqParts.length !== 2) return null;
  const [leftSide, rightSide] = eqParts.map(p => p.trim());
  if (!leftSide || !rightSide) return null;

  const leftColons = splitTopLevelChar(leftSide, [':', '÷']).map(p => p.trim());
  const rightColons = splitTopLevelChar(rightSide, [':', '÷']).map(p => p.trim());
  if (leftColons.length === 2 && rightColons.length === 2) {
    if (leftColons.some(t => !t) || rightColons.some(t => !t)) return null;
    return { terms: [leftColons[0], leftColons[1], rightColons[0], rightColons[1]] };
  }

  // Supportiamo anche la proporzione scritta come uguaglianza tra due rapporti frazionari A / B = C / D
  if (
    leftColons.length === 1 &&
    rightColons.length === 1 &&
    !hasTopLevelAddOrSub(leftSide) &&
    !hasTopLevelAddOrSub(rightSide)
  ) {
    const leftSlash = splitTopLevelChar(leftSide, ['/', '⁄']).map(p => p.trim());
    const rightSlash = splitTopLevelChar(rightSide, ['/', '⁄']).map(p => p.trim());
    if (
      leftSlash.length === 2 &&
      rightSlash.length === 2 &&
      leftSlash.every(Boolean) &&
      rightSlash.every(Boolean)
    ) {
      return {
        terms: [leftSlash[0], leftSlash[1], rightSlash[0], rightSlash[1]],
        fromFractionRatioForm: true,
      };
    }
  }

  return null;
}

export function parseProportionStructure(rawInput: string): ParsedProportionInput {
  const cleaned = normalizeMultiClauseSeparators(rawInput);
  const clauses = cleaned
    .split(';')
    .map(c => c.trim())
    .filter(Boolean);

  if (clauses.length === 0) {
    throw new Error('Scrivi prima una proporzione nella forma A : B = C : D.');
  }
  if (clauses.length > 2) {
    throw new Error(
      'Inserisci una sola proporzione (eventualmente seguita da ; e dalla relazione tra le due incognite, es. x : y = 3 : 5; x + y = 24).',
    );
  }

  if (clauses.length === 1) {
    const clause = normalizeKeyboardNotation(clauses[0]);
    const eqCheck = splitTopLevelChar(clause, ['=']);
    if (eqCheck.length !== 2) {
      throw new Error('Una proporzione deve contenere il segno «=» tra i due rapporti (esempio: 3 : x = 6 : 8).');
    }
    const leftColons = splitTopLevelChar(eqCheck[0], [':', '÷']);
    const rightColons = splitTopLevelChar(eqCheck[1], [':', '÷']);
    if (leftColons.length > 2 || rightColons.length > 2) {
      throw new Error(
        'In uno dei membri compaiono più simboli «:» fuori parentesi: racchiudi tra parentesi eventuali divisioni interne a un termine, ad es. (3/4 : 1/2) : x = 5 : 2.',
      );
    }
    const splitRes = trySplitProportionClause(clause);
    if (!splitRes) {
      throw new Error(
        'Questa calcolatrice risolve solo proporzioni nella forma A : B = C : D (usa i due punti «:» in entrambi i membri, per esempio 3 : x = 6 : 8).',
      );
    }
    const [t0, t1, t2, t3] = splitRes.terms;
    const canonicalOriginal = splitRes.fromFractionRatioForm
      ? `(${t0})/(${t1})=(${t2})/(${t3})`
      : `${t0}:${t1}=${t2}:${t3}`;
    return {
      canonicalOriginal: splitRes.fromFractionRatioForm ? clause : canonicalOriginal,
      rawTerms: splitRes.terms,
      ...(splitRes.fromFractionRatioForm ? { fromFractionRatioForm: true } : {}),
    };
  }

  const norm0 = normalizeKeyboardNotation(clauses[0]);
  const norm1 = normalizeKeyboardNotation(clauses[1]);
  const p0 = trySplitProportionClause(norm0);
  const p1 = trySplitProportionClause(norm1);

  let splitRes: { terms: [string, string, string, string]; fromFractionRatioForm?: boolean } | null = null;
  let propRawClause = '';
  let condClause = '';
  if (p0 && !p1) {
    splitRes = p0;
    propRawClause = norm0;
    condClause = norm1;
  } else if (p1 && !p0) {
    splitRes = p1;
    propRawClause = norm1;
    condClause = norm0;
  } else if (p0 && p1) {
    throw new Error(
      'Per le proporzioni a due incognite inserisci una proporzione e la relazione tra le due incognite (esempio: x : y = 3 : 5; x + y = 24).',
    );
  } else {
    throw new Error(
      'Questa calcolatrice risolve solo proporzioni: scrivi A : B = C : D seguito da ; e dalla relazione tra le due incognite (es. x : y = 3 : 5; x + y = 24).',
    );
  }

  const condEq = splitTopLevelChar(condClause, ['=']);
  if (condEq.length !== 2 || !condEq[0].trim() || !condEq[1].trim()) {
    throw new Error(
      'Dopo il punto e virgola (;) scrivi un’uguaglianza valida per le due incognite, per esempio x + y = 24 oppure x - y = 16.',
    );
  }

  const [t0, t1, t2, t3] = splitRes.terms;
  const propCanon = splitRes.fromFractionRatioForm ? propRawClause : `${t0}:${t1}=${t2}:${t3}`;
  const condCanon = `${condEq[0].trim()}=${condEq[1].trim()}`;
  return {
    canonicalOriginal: `${propCanon};${condCanon}`,
    rawTerms: splitRes.terms,
    ...(splitRes.fromFractionRatioForm ? { fromFractionRatioForm: true } : {}),
    extraCondition: {
      rawLeft: condEq[0].trim(),
      rawRight: condEq[1].trim(),
      rawClause: condCanon,
    },
  };
}

// ============================================================================
// 2. Utilità polinomiali e condizioni di esistenza
// ============================================================================
function collectAstVariables(node: TermAst, out: Set<string>): void {
  switch (node.kind) {
    case 'num':
      return;
    case 'var':
      out.add(node.name);
      return;
    case 'paren':
    case 'neg':
      collectAstVariables(node.child, out);
      return;
    case 'pow':
      collectAstVariables(node.base, out);
      return;
    case 'root':
      collectAstVariables(node.arg, out);
      return;
    case 'add':
      for (const it of node.items) collectAstVariables(it.node, out);
      return;
    case 'mul':
      for (const f of node.factors) collectAstVariables(f.node, out);
      return;
  }
}

function formatProportionPolysLatex(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  varOrder?: string[],
): string {
  return terms.map(t => polyRatioTermLatex(t, varOrder)).join(' : ').replace(' : ', ' : ').replace(/^([^:]+ : [^:]+) : /, '$1 = ');
}

function formatFourPolyRatioLatex(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  varOrder?: string[],
): string {
  return `${polyRatioTermLatex(terms[0], varOrder)} : ${polyRatioTermLatex(terms[1], varOrder)} = ${polyRatioTermLatex(terms[2], varOrder)} : ${polyRatioTermLatex(terms[3], varOrder)}`;
}

function collectForbiddenValuesOneUnknown(
  polys: PolyForm[],
  varName: string,
): { forbidden: Rat[]; ceLatex: string; zeroConstFound: boolean } {
  const forbidden: Rat[] = [];
  let zeroConstFound = false;
  const addBad = (r: Rat) => {
    if (!forbidden.some(f => rEq(f, r))) forbidden.push(r);
  };
  for (const p of polys) {
    if (polyIsConst(p)) {
      if (rIsZero(p.c0)) zeroConstFound = true;
      continue;
    }
    const deg = polyMaxDegree(p);
    if (deg === 1) {
      const a = polyCoeff(p, varName);
      if (!rIsZero(a)) addBad(rDiv(rNeg(p.c0), a));
    } else if (deg === 2) {
      const a2 = polyCoeff(p, `${varName}^2`);
      const b1 = polyCoeff(p, varName);
      const c0 = p.c0;
      const delta = rSub(rMul(b1, b1), rMul(rat(4), rMul(a2, c0)));
      if (rIsZero(delta)) {
        addBad(rDiv(rNeg(b1), rMul(rat(2), a2)));
      } else if (delta.n > 0n) {
        const sr = rExactRoot(delta, 2);
        if (sr) {
          addBad(rDiv(rSub(rNeg(b1), sr), rMul(rat(2), a2)));
          addBad(rDiv(rAdd(rNeg(b1), sr), rMul(rat(2), a2)));
        }
      }
    }
  }
  return {
    forbidden,
    ceLatex: forbidden.map(f => `${varName} \\neq ${rLatex(f)}`).join(',\\; '),
    zeroConstFound,
  };
}

/** Combina due PolyForm (somma per comporre, differenza per scomporre) in 1 o 2 incognite,
 * aprendo box per i coefficienti numerici / simili non opposti. */
function combineTwoTermsForProperty(params: {
  first: PolyForm;
  second: PolyForm;
  isComporre: boolean;
  varOrder: string[];
  sideLabel: string;
  renderCombinedProportionCtx: (combinedSlotLatex: string) => string;
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
}): PolyForm {
  const { first, second, isComporre, varOrder, sideLabel, renderCombinedProportionCtx, recorder, pendingGuides } =
    params;
  const keysToCheck = [...varOrder.map(v => `${v}^2`), ...varOrder, ''];
  const resultMap = new Map<string, Rat>();
  let resultC0 = R0;

  type PendingBoxItem = { key: string; c1: Rat; rawC2: Rat; expected: Rat };
  const boxesNeeded: PendingBoxItem[] = [];
  let hadOppositeCancel = false;

  for (const k of keysToCheck) {
    const c1 = polyCoeff(first, k);
    const rawC2 = polyCoeff(second, k);
    const signedC2 = isComporre ? rawC2 : rNeg(rawC2);
    const expected = rAdd(c1, signedC2);
    const oppositeVariableCancel = k !== '' && !rIsZero(c1) && !rIsZero(rawC2) && rIsZero(expected);
    if (oppositeVariableCancel) {
      hadOppositeCancel = true;
    }
    if (rIsZero(c1) || rIsZero(rawC2) || oppositeVariableCancel) {
      if (k === '') resultC0 = expected;
      else if (!rIsZero(expected)) resultMap.set(k, expected);
    } else {
      boxesNeeded.push({ key: k, c1, rawC2, expected });
    }
  }

  // Se l'applicazione della proprietà richiede solo l'elisione di termini opposti
  // (es. (5/3 - x) + x = 5/3 in Problema 1), guidiamo comunque lo studente con un box di semplificazione!
  if (boxesNeeded.length === 0 && hadOppositeCancel) {
    const signSym = isComporre ? '+' : '-';
    const opExprLatex = `${polyRatioTermLatex(first, varOrder)} ${signSym} ${polyRatioTermLatex(second, varOrder)}`;
    const simplifiedPoly: PolyForm = { c0: resultC0, terms: new Map(resultMap) };
    if (polyIsConst(simplifiedPoly)) {
      const actualC0 = recorder.emitRatBox({
        title: `${isComporre ? 'Calcolo della somma' : 'Calcolo della differenza'} (${sideLabel})`,
        prompt: `Semplifica i termini opposti nel ${sideLabel} e scrivi il valore ottenuto.`,
        operationLatex: opExprLatex,
        expectedRat: resultC0,
        contextTemplateLatex: renderCombinedProportionCtx(`\\left(@@RED@@\\right)`),
        buildBluePillLatex: r => renderCombinedProportionCtx(rRatioTermLatexFromRat(r)),
        guideBefore: pendingGuides.splice(0, pendingGuides.length),
      });
      return polyConst(actualC0);
    }
    const spec: ProportionRuleSpec = {
      kind: 'poly-result',
      expectedPoly: polyPlainText(simplifiedPoly, varOrder),
      varOrder,
    };
    const rawUser = recorder.emitRuleBox({
      title: `${isComporre ? 'Semplificazione della somma' : 'Semplificazione della differenza'} (${sideLabel})`,
      prompt: `Riduci i termini opposti nel ${sideLabel} e scrivi l’espressione semplificata.`,
      operationLatex: opExprLatex,
      solvedLeftLatex: opExprLatex,
      expectedText: polyPlainText(simplifiedPoly, varOrder),
      ruleSpec: spec,
      acceptUserText: makeRuleAcceptFn(recorder, spec),
      contextTemplateLatex: renderCombinedProportionCtx(`\\left(@@RED@@\\right)`),
      buildBluePillLatex: userTxt => {
        const parsed = userTxt ? tryParsePolyInput(userTxt) : null;
        const p = parsed ? parsed.poly : simplifiedPoly;
        return renderCombinedProportionCtx(polyRatioTermLatex(p, varOrder));
      },
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      inputPlaceholder: `Esempio: ${polyPlainText(simplifiedPoly, varOrder)}`,
    });
    const parsedUser = rawUser ? tryParsePolyInput(rawUser) : null;
    return parsedUser ? parsedUser.poly : simplifiedPoly;
  }

  const formatKeyLat = (k: string) => (k.endsWith('^2') ? `${k.slice(0, -2)}^{2}` : k);

  for (let bIdx = 0; bIdx < boxesNeeded.length; bIdx++) {
    const item = boxesNeeded[bIdx];
    const { opLatex, isFracSum } = sumOperationLatex(item.c1, item.rawC2, !isComporre);
    const kLat = formatKeyLat(item.key);

    const buildCurrentPoly = (valForCurrent?: Rat): PolyForm => {
      const m = new Map<string, Rat>(resultMap);
      let c0 = resultC0;
      if (valForCurrent !== undefined) {
        if (item.key === '') c0 = valForCurrent;
        else if (!rIsZero(valForCurrent)) m.set(item.key, valForCurrent);
        else m.delete(item.key);
      }
      return { c0, terms: m };
    };

    const donePoly = buildCurrentPoly();
    const hasOtherTerms = !polyIsZero(donePoly) || bIdx < boxesNeeded.length - 1;
    const redPiece = kLat ? `\\left(@@RED@@\\right)${kLat}` : `\\left(@@RED@@\\right)`;
    const prefixDone = !polyIsZero(donePoly) ? `${polyLatex(donePoly, varOrder)} + ` : '';
    const futureRest = boxesNeeded
      .slice(bIdx + 1)
      .map(fut => {
        const fk = formatKeyLat(fut.key);
        const signSym = isComporre ? '+' : '-';
        return ` + \\left(${rLatex(fut.c1)} ${signSym} ${rAtomLatex(fut.rawC2)}\\right)${fk}`;
      })
      .join('');
    const templateSlot = hasOtherTerms ? `\\left(${prefixDone}${redPiece}${futureRest}\\right)` : redPiece;

    const actual = recorder.emitRatBox({
      title: kLat
        ? `${isComporre ? 'Somma' : 'Differenza'} dei termini in ${kLat} (${sideLabel})`
        : `${isComporre ? 'Somma' : 'Differenza'} dei termini (${sideLabel})`,
      prompt: isComporre
        ? `Calcolo la somma dei coefficienti (${sideLabel}).`
        : `Calcolo la differenza dei coefficienti (${sideLabel}).`,
      operationLatex: opLatex,
      expectedRat: item.expected,
      contextTemplateLatex: renderCombinedProportionCtx(templateSlot),
      buildBluePillLatex: r => {
        const updatedPoly = buildCurrentPoly(r);
        if (bIdx === boxesNeeded.length - 1) {
          return renderCombinedProportionCtx(polyRatioTermLatex(updatedPoly, varOrder));
        }
        const upStr = polyIsZero(updatedPoly) ? '' : polyLatex(updatedPoly, varOrder);
        return renderCombinedProportionCtx(`\\left(${upStr}${futureRest}\\right)`);
      },
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      fractionSum: isFracSum,
    });

    if (item.key === '') resultC0 = actual;
    else if (!rIsZero(actual)) resultMap.set(item.key, actual);
    else resultMap.delete(item.key);
  }

  return { c0: resultC0, terms: resultMap };
}

function makeRuleAcceptFn(recorder: StepRecorder, ruleSpec: ProportionRuleSpec): (raw: string) => boolean {
  return (raw: string) =>
    recorder.allowWrongAnswers
      ? canAcceptFreeRuleInput(ruleSpec, raw)
      : validateProportionRuleSpec(ruleSpec, raw).verdict === 'correct';
}

function emitGuidedInvertireStep(params: {
  workTerms: [PolyForm, PolyForm, PolyForm, PolyForm];
  varOrder: string[];
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  wrapCtx?: (innerLatex: string) => string;
  customPrompt?: string;
}): [PolyForm, PolyForm, PolyForm, PolyForm] {
  const { workTerms, varOrder, recorder, pendingGuides } = params;
  const wrapCtx = params.wrapCtx ?? (s => s);
  const propLat = formatFourPolyRatioLatex(workTerms, varOrder);
  const defaultInv: [PolyForm, PolyForm, PolyForm, PolyForm] = [
    workTerms[1],
    workTerms[0],
    workTerms[3],
    workTerms[2],
  ];
  const expectedText = formatFourPolysProportionPlain(defaultInv, varOrder);
  const spec: ProportionRuleSpec = {
    kind: 'apply-invertire',
    sourceTerms: serializeFourPolys(workTerms, varOrder),
    varOrder,
  };
  const rawUser = recorder.emitRuleBox({
    title: "Applicazione della proprietà dell’invertire",
    prompt:
      params.customPrompt ??
      'Applica la proprietà dell’invertire: scambia primo con secondo e terzo con quarto (B : A = D : C).',
    operationLatex: propLat,
    expectedText,
    ruleSpec: spec,
    acceptUserText: makeRuleAcceptFn(recorder, spec),
    formulaLabel: "PROPRIETÀ DELL’INVERTIRE",
    formula: 'A : B = C : D \\;\\Longrightarrow\\; B : A = D : C',
    contextTemplateLatex: wrapCtx('@@RED@@'),
    buildBluePillLatex: userTxt => {
      const parsed = userTxt ? tryParseFourTermProportion(userTxt) : null;
      const chosen = parsed && parsed.ok ? parsed.data.polys : defaultInv;
      return wrapCtx(formatFourPolyRatioLatex(chosen, varOrder));
    },
    guideBefore: pendingGuides.splice(0, pendingGuides.length),
    inputPlaceholder: `Esempio: ${expectedText}`,
  });
  if (rawUser) {
    const parsed = tryParseFourTermProportion(rawUser);
    if (parsed.ok) return parsed.data.polys;
  }
  return defaultInv;
}

function emitGuidedPermutareStep(params: {
  workTerms: [PolyForm, PolyForm, PolyForm, PolyForm];
  varOrder: string[];
  allowedVariants: PermutareVariant[];
  preferExtremes?: boolean;
  customPrompt?: string;
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  wrapCtx?: (innerLatex: string) => string;
}): [PolyForm, PolyForm, PolyForm, PolyForm] {
  const { workTerms, varOrder, allowedVariants, preferExtremes, recorder, pendingGuides } = params;
  const wrapCtx = params.wrapCtx ?? (s => s);
  const propLat = formatFourPolyRatioLatex(workTerms, varOrder);

  const buildVariant = (v: PermutareVariant): [PolyForm, PolyForm, PolyForm, PolyForm] => {
    if (v === 'estremi') return [workTerms[3], workTerms[1], workTerms[2], workTerms[0]];
    if (v === 'entrambi') return [workTerms[3], workTerms[2], workTerms[1], workTerms[0]];
    return [workTerms[0], workTerms[2], workTerms[1], workTerms[3]];
  };

  const defaultVariant: PermutareVariant =
    preferExtremes && allowedVariants.includes('estremi')
      ? 'estremi'
      : allowedVariants.includes('medi')
        ? 'medi'
        : allowedVariants[0] ?? 'medi';
  const defaultTerms = buildVariant(defaultVariant);
  const expectedText = formatFourPolysProportionPlain(defaultTerms, varOrder);
  const spec: ProportionRuleSpec = {
    kind: 'apply-permutare',
    sourceTerms: serializeFourPolys(workTerms, varOrder),
    allowedVariants,
    varOrder,
  };

  const rawUser = recorder.emitRuleBox({
    title: 'Applicazione della proprietà del permutare',
    prompt:
      params.customPrompt ??
      'Applica la proprietà del permutare: scambia i due medi (A : C = B : D) oppure i due estremi (D : B = C : A).',
    operationLatex: propLat,
    expectedText,
    ruleSpec: spec,
    acceptUserText: makeRuleAcceptFn(recorder, spec),
    formulaLabel: 'PROPRIETÀ DEL PERMUTARE',
    formula: 'A : B = C : D \\;\\Longrightarrow\\; A : C = B : D \\quad \\text{oppure} \\quad D : B = C : A',
    contextTemplateLatex: wrapCtx('@@RED@@'),
    buildBluePillLatex: userTxt => {
      const parsed = userTxt ? tryParseFourTermProportion(userTxt) : null;
      const chosen = parsed && parsed.ok ? parsed.data.polys : defaultTerms;
      return wrapCtx(formatFourPolyRatioLatex(chosen, varOrder));
    },
    guideBefore: pendingGuides.splice(0, pendingGuides.length),
    inputPlaceholder: `Esempio: ${expectedText}`,
  });

  if (rawUser) {
    const parsed = tryParseFourTermProportion(rawUser);
    if (parsed.ok) return parsed.data.polys;
  }
  return defaultTerms;
}

type GuidedComporreOutcome =
  | { mode: 'standard'; useFirstThird: boolean }
  | { mode: 'custom-free'; asts: [TermAst, TermAst, TermAst, TermAst] };

function emitGuidedComporreScomporreStep(params: {
  workTerms: [PolyForm, PolyForm, PolyForm, PolyForm];
  isComporre: boolean;
  allowedTargets: ComporreTarget[];
  defaultUseFirstThird: boolean;
  varOrder: string[];
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  wrapCtx?: (innerLatex: string) => string;
  customPrompt?: string;
}): GuidedComporreOutcome {
  const { workTerms, isComporre, allowedTargets, defaultUseFirstThird, varOrder, recorder, pendingGuides } = params;
  const wrapCtx = params.wrapCtx ?? (s => s);
  const propLat = formatFourPolyRatioLatex(workTerms, varOrder);
  const signSym = isComporre ? '+' : '-';

  const buildStandardAppliedLatex = (useFirstThird: boolean): string => {
    const denL = useFirstThird ? workTerms[0] : workTerms[1];
    const denR = useFirstThird ? workTerms[2] : workTerms[3];
    const rawL = `\\left(${polyLatex(workTerms[0], varOrder)} ${signSym} ${polyRatioTermLatex(workTerms[1], varOrder)}\\right)`;
    const rawR = `\\left(${polyLatex(workTerms[2], varOrder)} ${signSym} ${polyRatioTermLatex(workTerms[3], varOrder)}\\right)`;
    return `${rawL} : ${polyRatioTermLatex(denL, varOrder)} = ${rawR} : ${polyRatioTermLatex(denR, varOrder)}`;
  };

  const expectedText = formatComporreScomporreExpectedPlain(
    workTerms,
    isComporre,
    defaultUseFirstThird,
    varOrder,
  );
  const spec: ProportionRuleSpec = {
    kind: 'apply-comporre-scomporre',
    sourceTerms: serializeFourPolys(workTerms, varOrder),
    isComporre,
    allowedTargets,
    varOrder,
  };

  const rawUser = recorder.emitRuleBox({
    title: isComporre
      ? 'Applicazione della proprietà del comporre'
      : 'Applicazione della proprietà dello scomporre',
    prompt:
      params.customPrompt ??
      (isComporre
        ? 'Applica la proprietà del comporre scrivendo le somme tra parentesi, senza fare ancora i conti.'
        : 'Applica la proprietà dello scomporre scrivendo le differenze tra parentesi, senza fare ancora i conti.'),
    operationLatex: propLat,
    expectedText,
    ruleSpec: spec,
    acceptUserText: makeRuleAcceptFn(recorder, spec),
    formulaLabel: isComporre ? 'PROPRIETÀ DEL COMPORRE' : 'PROPRIETÀ DELLO SCOMPORRE',
    formula: isComporre
      ? 'A : B = C : D \\;\\Longrightarrow\\; (A + B) : A = (C + D) : C \\quad \\text{oppure} \\quad (A + B) : B = (C + D) : D'
      : 'A : B = C : D \\;\\Longrightarrow\\; (A - B) : A = (C - D) : C \\quad \\text{oppure} \\quad (A - B) : B = (C - D) : D',
    contextTemplateLatex: wrapCtx('@@RED@@'),
    buildBluePillLatex: userTxt => {
      if (userTxt) {
        const vRes = validateProportionRuleSpec(spec, userTxt);
        if (vRes.verdict === 'correct' && vRes.comporreTarget) {
          return wrapCtx(buildStandardAppliedLatex(vRes.comporreTarget === 'first-third'));
        }
        const parsed = tryParseFourTermProportion(userTxt);
        if (parsed.ok) {
          return wrapCtx(
            `${astToLatex(parsed.data.asts[0], undefined, true)} : ${astToLatex(parsed.data.asts[1], undefined, true)} = ${astToLatex(parsed.data.asts[2], undefined, true)} : ${astToLatex(parsed.data.asts[3], undefined, true)}`,
          );
        }
      }
      return wrapCtx(buildStandardAppliedLatex(defaultUseFirstThird));
    },
    guideBefore: pendingGuides.splice(0, pendingGuides.length),
    inputPlaceholder: `Esempio: ${expectedText}`,
  });

  if (rawUser) {
    const vRes = validateProportionRuleSpec(spec, rawUser);
    if (vRes.verdict === 'correct' && vRes.comporreTarget) {
      return { mode: 'standard', useFirstThird: vRes.comporreTarget === 'first-third' };
    }
    if (recorder.allowWrongAnswers) {
      const parsed = tryParseFourTermProportion(rawUser);
      if (parsed.ok) {
        return { mode: 'custom-free', asts: parsed.data.asts };
      }
    }
  }
  return { mode: 'standard', useFirstThird: defaultUseFirstThird };
}

// ============================================================================
// 3. Risoluzione quando l'incognita compare in UN SOLO termine lineare semplice
// ============================================================================
function solveSingleLinearTermFromProportion(params: {
  terms: [PolyForm, PolyForm, PolyForm, PolyForm];
  unknownIdx: 0 | 1 | 2 | 3;
  varName: string;
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  contextWrapper?: (innerEquationLatex: string) => string;
}): { root?: Rat; divisionByZeroNote?: string } {
  const { terms, unknownIdx, varName, recorder } = params;
  const guides = params.pendingGuides;
  const wrapCtx = params.contextWrapper ?? (s => s);

  const uTerm = terms[unknownIdx];
  const a = polyCoeff(uTerm, varName);
  const b = uTerm.c0;
  const uLatex = polyLatex(uTerm, [varName]);

  const isExtreme = unknownIdx === 0 || unknownIdx === 3;
  const p1 = isExtreme ? terms[1].c0 : terms[0].c0;
  const p2 = isExtreme ? terms[2].c0 : terms[3].c0;
  const qKnown = terms[3 - unknownIdx].c0;

  if (rIsZero(qKnown)) {
    return {
      divisionByZeroNote:
        'Con i risultati inseriti il divisore nella proporzione risulta uguale a zero: non è possibile dividere per zero.',
    };
  }

  const isPureSingleVar = rEq(a, R1) && rIsZero(b);
  const prodFormula = `${rAtomLatex(p1)} \\cdot ${rAtomLatex(p2)}`;
  const setupFormula = rEq(qKnown, R1)
    ? `${uLatex} = ${prodFormula}`
    : `${uLatex} = \\dfrac{${prodFormula}}{${rLatex(qKnown)}}`;
  const qUExpr = polyLatex(polyMul(polyConst(qKnown), uTerm), [varName]);

  const propLat = formatFourPolyRatioLatex(terms, [varName]);
  const expectedFondText = formatFondamentaleExpectedPlain(terms, [varName]);
  const fondSpec: ProportionRuleSpec = {
    kind: 'apply-fondamentale',
    sourceTerms: serializeFourPolys(terms, [varName]),
    varOrder: [varName],
    ...(isPureSingleVar ? { singleUnknownSlot: unknownIdx } : {}),
  };

  const rawFondUser = recorder.emitRuleBox({
    title: 'Applicazione della proprietà fondamentale',
    prompt: isPureSingleVar
      ? 'Applica la proprietà fondamentale: prodotto dei medi uguale prodotto degli estremi (oppure incognita = prodotto diviso il termine noto), senza fare ancora i conti.'
      : 'Applica la proprietà fondamentale: prodotto dei medi uguale prodotto degli estremi (B · C = A · D), senza fare ancora i conti.',
    operationLatex: wrapCtx(propLat),
    expectedText: expectedFondText,
    ruleSpec: fondSpec,
    acceptUserText: makeRuleAcceptFn(recorder, fondSpec),
    formulaLabel: 'PROPRIETÀ FONDAMENTALE',
    formula: 'A : B = C : D \\;\\Longrightarrow\\; B \\cdot C = A \\cdot D',
    contextTemplateLatex: wrapCtx('@@RED@@'),
    buildBluePillLatex: userTxt => {
      if (userTxt) {
        const vRes = validateProportionRuleSpec(fondSpec, userTxt);
        if (vRes.verdict === 'correct') {
          if (vRes.fondamentaleMode === 'isolated') return wrapCtx(setupFormula);
          const uInMedi = unknownIdx === 1 || unknownIdx === 2;
          const uLeft = vRes.swappedSides ? !uInMedi : uInMedi;
          return uLeft ? wrapCtx(`${qUExpr} = ${prodFormula}`) : wrapCtx(`${prodFormula} = ${qUExpr}`);
        }
        const eqSides = tryParseEqualitySides(userTxt);
        if (eqSides) {
          return wrapCtx(
            `${astToLatex(eqSides.astL, undefined, false)} = ${astToLatex(eqSides.astR, undefined, false)}`,
          );
        }
      }
      const uInMedi = unknownIdx === 1 || unknownIdx === 2;
      return uInMedi ? wrapCtx(`${qUExpr} = ${prodFormula}`) : wrapCtx(`${prodFormula} = ${qUExpr}`);
    },
    guideBefore: guides.splice(0, guides.length),
    inputPlaceholder: `Esempio: ${expectedFondText}`,
  });

  if (rawFondUser && recorder.allowWrongAnswers) {
    const vRes = validateProportionRuleSpec(fondSpec, rawFondUser);
    if (vRes.verdict !== 'correct') {
      const eqSides = tryParseEqualitySides(rawFondUser);
      if (eqSides) {
        const customSolved = solveEqualityAstsOneUnknown({
          astL: eqSides.astL,
          astR: eqSides.astR,
          leftLabel: 'primo membro',
          rightLabel: 'secondo membro',
          varName,
          ceForbidden: [],
          recorder,
          pendingGuides: guides,
          allowWrongAnswers: true,
        });
        if (customSolved.rootsRat?.length) {
          return { root: customSolved.rootsRat[0] };
        }
        return {
          divisionByZeroNote:
            customSolved.note ?? 'Con l’uguaglianza inserita non è possibile ricavare un valore razionale.',
        };
      }
    }
  }

  const vFond = rawFondUser ? validateProportionRuleSpec(fondSpec, rawFondUser) : null;
  const isIsolated = vFond?.fondamentaleMode === 'isolated';
  const uInMedi = unknownIdx === 1 || unknownIdx === 2;
  const uOnLeft = isIsolated ? true : vFond?.swappedSides ? !uInMedi : uInMedi;

  const expectedProd = rMul(p1, p2);
  const needMulBox = !rIsZero(p1) && !rIsZero(p2) && !rEq(p1, R1) && !rEq(p2, R1);

  let prod = expectedProd;
  if (needMulBox) {
    const op = mulOperationLatex(p1, p2);
    const ctxTemplate = isIsolated
      ? rEq(qKnown, R1)
        ? wrapCtx(`${uLatex} = @@RED@@`)
        : wrapCtx(`${uLatex} = \\dfrac{@@RED@@}{${rLatex(qKnown)}}`)
      : uOnLeft
        ? wrapCtx(`${qUExpr} = @@RED@@`)
        : wrapCtx(`@@RED@@ = ${qUExpr}`);
    prod = recorder.emitRatBox({
      title: isExtreme ? 'Prodotto dei medi' : 'Prodotto degli estremi',
      prompt: isExtreme ? 'Moltiplico tra loro i due medi.' : 'Moltiplico tra loro i due estremi.',
      operationLatex: op,
      expectedRat: expectedProd,
      contextTemplateLatex: ctxTemplate,
      buildBluePillLatex: r =>
        isIsolated
          ? rEq(qKnown, R1)
            ? wrapCtx(`${uLatex} = ${rLatex(r)}`)
            : wrapCtx(`${uLatex} = \\dfrac{${rLatex(r)}}{${rLatex(qKnown)}}`)
          : uOnLeft
            ? wrapCtx(`${qUExpr} = ${rLatex(r)}`)
            : wrapCtx(`${rLatex(r)} = ${qUExpr}`),
      guideBefore: guides.splice(0, guides.length),
    });
  }

  const expectedRhs = rDiv(prod, qKnown);
  let currentRhs = expectedRhs;
  if (!rEq(qKnown, R1)) {
    const { opLatex, requireReduced } = divOperationLatex(prod, qKnown);
    currentRhs = recorder.emitRatBox({
      title: isPureSingleVar ? `Calcolo di ${varName}` : 'Divisione per il termine noto',
      prompt:
        qKnown.d > 1n
          ? 'Divido il prodotto ottenuto per la frazione nota (moltiplico per la sua reciproca) e riduco ai minimi termini.'
          : requireReduced
            ? 'Divido o semplifico la frazione ai minimi termini.'
            : 'Eseguo la divisione per il termine noto.',
      operationLatex: opLatex,
      ...(isPureSingleVar ? { solvedLeftLatex: varName } : {}),
      expectedRat: expectedRhs,
      contextTemplateLatex: wrapCtx(`${uLatex} = @@RED@@`),
      buildBluePillLatex: r => wrapCtx(`${uLatex} = ${rLatex(r)}`),
      guideBefore: guides.splice(0, guides.length),
      requireReduced,
    });
  }

  if (!rIsZero(b)) {
    const expectedNextRhs = rSub(currentRhs, b);
    const axLatex = polyLatex(polyVar(varName, a), [varName]);
    const { opLatex, isFracSum } = sumOperationLatex(currentRhs, b, true);
    currentRhs = recorder.emitRatBox({
      title: 'Isolamento del termine con l’incognita',
      prompt: isFracSum
        ? `${FRACTION_PROMPT} La semplificazione è facoltativa.`
        : 'Porto il termine noto dall’altra parte dell’uguale cambiando il segno ed eseguo il calcolo.',
      operationLatex: opLatex,
      expectedRat: expectedNextRhs,
      contextTemplateLatex: wrapCtx(`${axLatex} = @@RED@@`),
      buildBluePillLatex: r => wrapCtx(`${axLatex} = ${rLatex(r)}`),
      guideBefore: guides.splice(0, guides.length),
      fractionSum: isFracSum,
      ...(isFracSum
        ? { fractionProgressTemplateLatex: wrapCtx(`${axLatex} = ${FRACTION_RESULT_TOKEN}`) }
        : {}),
    });
  }

  if (rIsZero(a)) {
    return {
      divisionByZeroNote: rIsZero(currentRhs)
        ? 'Con i risultati inseriti la proporzione diventa un’identità indeterminata (0 = 0).'
        : `Con i risultati inseriti l’equazione diventa impossibile (0 = ${rText(currentRhs)}).`,
    };
  }

  const expectedFinalRoot = rDiv(currentRhs, a);
  let finalRoot = expectedFinalRoot;
  if (!rEq(a, R1)) {
    if (rEq(a, RM1)) {
      const op = `-\\left(${rLatex(currentRhs)}\\right)`;
      finalRoot = recorder.emitRatBox({
        title: `Segno di ${varName}`,
        prompt: `Cambio il segno a entrambi i membri per ricavare ${varName}.`,
        operationLatex: op,
        solvedLeftLatex: varName,
        expectedRat: expectedFinalRoot,
        contextTemplateLatex: wrapCtx(`${varName} = @@RED@@`),
        buildBluePillLatex: r => wrapCtx(`${varName} = ${rLatex(r)}`),
        guideBefore: guides.splice(0, guides.length),
      });
    } else {
      const { opLatex, requireReduced } = divOperationLatex(currentRhs, a);
      finalRoot = recorder.emitRatBox({
        title: `Calcolo di ${varName}`,
        prompt: `Divido per il coefficiente di ${varName} e riduco ai minimi termini.`,
        operationLatex: opLatex,
        solvedLeftLatex: varName,
        expectedRat: expectedFinalRoot,
        contextTemplateLatex: wrapCtx(`${varName} = @@RED@@`),
        buildBluePillLatex: r => wrapCtx(`${varName} = ${rLatex(r)}`),
        guideBefore: guides.splice(0, guides.length),
        requireReduced,
      });
    }
  }

  return { root: finalRoot };
}

// ============================================================================
// 4. Risoluzione generale per prodotti incrociati (1 incognita, grado 1 o 2)
// ============================================================================
function solveCrossMultipliedOneUnknown(params: {
  terms: [PolyForm, PolyForm, PolyForm, PolyForm];
  varName: string;
  ceForbidden: Rat[];
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  allowWrongAnswers: boolean;
}): {
  answers: string[];
  answerLatex: string[];
  rootsRat?: Rat[];
  solutionLatex?: string;
  solutionRows?: string[];
  note?: string;
} {
  const { terms, varName, ceForbidden, recorder, allowWrongAnswers } = params;
  const guides = params.pendingGuides;

  const exactCheckDiff = polySub(polyMul(terms[1], terms[2]), polyMul(terms[0], terms[3]));
  if (polyMaxDegree(exactCheckDiff) > 2) {
    throw new Error(
      'Dopo la riduzione, il prodotto dei medi e degli estremi porta a un’equazione di grado superiore al secondo non supportata.',
    );
  }

  const defaultMediAst: TermAst = {
    kind: 'mul',
    factors: [
      { op: '*', node: polyFormToAst(terms[1], [varName]) },
      { op: '*', node: polyFormToAst(terms[2], [varName]) },
    ],
  };
  const defaultEstremiAst: TermAst = {
    kind: 'mul',
    factors: [
      { op: '*', node: polyFormToAst(terms[0], [varName]) },
      { op: '*', node: polyFormToAst(terms[3], [varName]) },
    ],
  };

  const propLat = formatFourPolyRatioLatex(terms, [varName]);
  const expectedFondText = formatFondamentaleExpectedPlain(terms, [varName]);
  const rawCrossLatex = `${polyRatioTermLatex(terms[1], [varName])} \\cdot ${polyRatioTermLatex(terms[2], [varName])} = ${polyRatioTermLatex(terms[0], [varName])} \\cdot ${polyRatioTermLatex(terms[3], [varName])}`;
  const swappedCrossLatex = `${polyRatioTermLatex(terms[0], [varName])} \\cdot ${polyRatioTermLatex(terms[3], [varName])} = ${polyRatioTermLatex(terms[1], [varName])} \\cdot ${polyRatioTermLatex(terms[2], [varName])}`;
  const fondSpec: ProportionRuleSpec = {
    kind: 'apply-fondamentale',
    sourceTerms: serializeFourPolys(terms, [varName]),
    varOrder: [varName],
  };

  const rawFondUser = recorder.emitRuleBox({
    title: 'Applicazione della proprietà fondamentale',
    prompt:
      'Applica la proprietà fondamentale: prodotto dei medi uguale prodotto degli estremi (B · C = A · D), senza fare ancora i conti.',
    operationLatex: propLat,
    expectedText: expectedFondText,
    ruleSpec: fondSpec,
    acceptUserText: makeRuleAcceptFn(recorder, fondSpec),
    formulaLabel: 'PROPRIETÀ FONDAMENTALE',
    formula: 'A : B = C : D \\;\\Longrightarrow\\; B \\cdot C = A \\cdot D',
    contextTemplateLatex: '@@RED@@',
    buildBluePillLatex: userTxt => {
      if (userTxt) {
        const vRes = validateProportionRuleSpec(fondSpec, userTxt);
        if (vRes.verdict === 'correct') {
          return vRes.swappedSides ? swappedCrossLatex : rawCrossLatex;
        }
        const eqSides = tryParseEqualitySides(userTxt);
        if (eqSides) {
          return `${astToLatex(eqSides.astL, undefined, false)} = ${astToLatex(eqSides.astR, undefined, false)}`;
        }
      }
      return rawCrossLatex;
    },
    guideBefore: guides.splice(0, guides.length),
    inputPlaceholder: `Esempio: ${expectedFondText}`,
  });

  let astL: TermAst = defaultMediAst;
  let astR: TermAst = defaultEstremiAst;
  let leftLabel = 'prodotto dei medi';
  let rightLabel = 'prodotto degli estremi';

  if (rawFondUser) {
    const vRes = validateProportionRuleSpec(fondSpec, rawFondUser);
    if (vRes.verdict === 'correct' && vRes.swappedSides) {
      astL = defaultEstremiAst;
      astR = defaultMediAst;
      leftLabel = 'prodotto degli estremi';
      rightLabel = 'prodotto dei medi';
    } else if (allowWrongAnswers && vRes.verdict !== 'correct') {
      const eqSides = tryParseEqualitySides(rawFondUser);
      if (eqSides) {
        const customDiff = polySub(eqSides.polyL, eqSides.polyR);
        if (polyMaxDegree(customDiff) <= 2) {
          astL = eqSides.astL;
          astR = eqSides.astR;
          leftLabel = 'primo membro';
          rightLabel = 'secondo membro';
        }
      }
    }
  }

  return solveEqualityAstsOneUnknown({
    astL,
    astR,
    leftLabel,
    rightLabel,
    varName,
    ceForbidden,
    recorder,
    pendingGuides: guides,
    allowWrongAnswers,
  });
}

function solveEqualityAstsOneUnknown(params: {
  astL: TermAst;
  astR: TermAst;
  leftLabel: string;
  rightLabel: string;
  varName: string;
  ceForbidden: Rat[];
  recorder: StepRecorder;
  pendingGuides: StepGuidance[];
  allowWrongAnswers: boolean;
}): {
  answers: string[];
  answerLatex: string[];
  rootsRat?: Rat[];
  solutionLatex?: string;
  solutionRows?: string[];
  note?: string;
} {
  const { astL, astR, leftLabel, rightLabel, varName, ceForbidden, recorder, allowWrongAnswers } = params;
  const guides = params.pendingGuides;

  let rightDisp = astToLatex(astR, undefined, false);

  const redMedi = reduceTermAstToNormalForm({
    ast: astL,
    termLabel: leftLabel,
    renderSlotContext: slot => `${slot} = ${rightDisp}`,
    recorder,
    pendingGuides: guides,
    varOrder: [varName],
    isRatioSlotTop: false,
  });
  if (redMedi.zeroDivError) {
    return { answers: [], answerLatex: [], note: redMedi.zeroDivError };
  }
  const mediPoly = redMedi.poly;
  const leftDisp = polyLatex(mediPoly, [varName]);

  const redEstremi = reduceTermAstToNormalForm({
    ast: astR,
    termLabel: rightLabel,
    renderSlotContext: slot => `${leftDisp} = ${slot}`,
    recorder,
    pendingGuides: guides,
    varOrder: [varName],
    isRatioSlotTop: false,
  });
  if (redEstremi.zeroDivError) {
    return { answers: [], answerLatex: [], note: redEstremi.zeroDivError };
  }
  const estremiPoly = redEstremi.poly;
  rightDisp = polyLatex(estremiPoly, [varName]);

  const sqKey = `${varName}^2`;
  const l2 = polyCoeff(mediPoly, sqKey);
  const l1 = polyCoeff(mediPoly, varName);
  const l0 = mediPoly.c0;
  const r2 = polyCoeff(estremiPoly, sqKey);
  const r1 = polyCoeff(estremiPoly, varName);
  const r0 = estremiPoly.c0;

  // Funzione interna per risolvere l'equazione lineare L1*x + L0 = R1*x + R0
  const solveLinearStage = (linL1: Rat, linL0: Rat, linR1: Rat, linR0: Rat) => {
    let aDiff = rSub(linL1, linR1);
    if (!rIsZero(linL1) && !rIsZero(linR1)) {
      const { opLatex, isFracSum } = sumOperationLatex(linL1, linR1, true);
      const rhsAfter = rIsZero(linL0)
        ? rLatex(linR0)
        : `${rLatex(linR0)} ${linL0.n < 0n ? '+' : '-'} ${rLatex(rAbs(linL0))}`;
      aDiff = recorder.emitRatBox({
        title: `Somma dei coefficienti di ${varName}`,
        prompt: `Porto i termini con ${varName} al primo membro e sommo i loro coefficienti.`,
        operationLatex: opLatex,
        expectedRat: rSub(linL1, linR1),
        contextTemplateLatex: `\\left(@@RED@@\\right)${varName} = ${rhsAfter}`,
        buildBluePillLatex: r => `${polyLatex(polyVar(varName, r), [varName])} = ${rhsAfter}`,
        guideBefore: guides.splice(0, guides.length),
        fractionSum: isFracSum,
      });
    }

    let cDiff = rSub(linR0, linL0);
    if (!rIsZero(linL0) && !rIsZero(linR0)) {
      const { opLatex, isFracSum } = sumOperationLatex(linR0, linL0, true);
      const lhsNow = polyLatex(polyVar(varName, aDiff), [varName]);
      cDiff = recorder.emitRatBox({
        title: 'Somma dei termini noti',
        prompt: 'Porto i termini noti al secondo membro cambiando il segno e calcolo il risultato.',
        operationLatex: opLatex,
        expectedRat: rSub(linR0, linL0),
        contextTemplateLatex: `${lhsNow} = @@RED@@`,
        buildBluePillLatex: r => `${lhsNow} = ${rLatex(r)}`,
        guideBefore: guides.splice(0, guides.length),
        fractionSum: isFracSum,
      });
    }

    if (rIsZero(aDiff)) {
      if (rIsZero(cDiff)) {
        const excl = ceForbidden.map(v => `${varName} \\neq ${rLatex(v)}`).join(',\\; ');
        return {
          answers: [],
          answerLatex: [],
          note: excl
            ? `Proporzione indeterminata: verificata per ogni valore reale con ${excl.replace(/\\neq/g, '≠')}.`
            : 'Proporzione indeterminata: verificata per ogni valore reale.',
        };
      }
      return {
        answers: [],
        answerLatex: [],
        note: 'Proporzione impossibile: nessun valore dell’incognita rende uguali i due rapporti.',
      };
    }

    const expectedRoot = rDiv(cDiff, aDiff);
    let root = expectedRoot;
    if (!rEq(aDiff, R1)) {
      if (rEq(aDiff, RM1)) {
        root = recorder.emitRatBox({
          title: `Segno di ${varName}`,
          prompt: `Cambio il segno a entrambi i membri per ricavare ${varName}.`,
          operationLatex: `-\\left(${rLatex(cDiff)}\\right)`,
          expectedRat: expectedRoot,
          contextTemplateLatex: `${varName} = @@RED@@`,
          buildBluePillLatex: r => `${varName} = ${rLatex(r)}`,
          guideBefore: guides.splice(0, guides.length),
        });
      } else {
        const { opLatex, requireReduced } = divOperationLatex(cDiff, aDiff);
        root = recorder.emitRatBox({
          title: `Calcolo di ${varName}`,
          prompt: `Divido per il coefficiente di ${varName} e riduco ai minimi termini.`,
          operationLatex: opLatex,
          expectedRat: expectedRoot,
          contextTemplateLatex: `${varName} = @@RED@@`,
          buildBluePillLatex: r => `${varName} = ${rLatex(r)}`,
          guideBefore: guides.splice(0, guides.length),
          requireReduced,
        });
      }
    } else if (recorder.steps.length === 0) {
      root = recorder.emitRatBox({
        title: `Calcolo di ${varName}`,
        prompt: 'Eseguo il calcolo del termine noto.',
        operationLatex: `${rLatex(cDiff)} + 0`,
        expectedRat: expectedRoot,
        contextTemplateLatex: `${varName} = @@RED@@`,
        buildBluePillLatex: r => `${varName} = ${rLatex(r)}`,
        guideBefore: guides.splice(0, guides.length),
      });
    }

    if (!allowWrongAnswers && ceForbidden.some(f => rEq(f, root))) {
      return {
        answers: [],
        answerLatex: [],
        note: `Nessuna soluzione accettabile: il valore ${varName} = ${rText(root)} annulla un conseguente della proporzione (violazione delle C.E.).`,
      };
    }

    return {
      answers: [rText(root)],
      answerLatex: [rLatex(root)],
      rootsRat: [root],
      solutionLatex: `${varName} = ${rLatex(root)}`,
    };
  };

  // Se i termini di 2° grado sono assenti o uguali nei due membri (es. x² + 5x + 6 = x² + 6x + 5)
  if (rEq(l2, r2)) {
    if (!rIsZero(l2)) {
      const linLeft = polyLatex({ c0: l0, terms: rIsZero(l1) ? new Map() : new Map([[varName, l1]]) }, [varName]);
      const linRight = polyLatex({ c0: r0, terms: rIsZero(r1) ? new Map() : new Map([[varName, r1]]) }, [varName]);
      guides.push({
        text: `Elido i termini uguali in ${varName}² presenti in entrambi i membri:`,
        latex: `${linLeft} = ${linRight}`,
      });
    }
    return solveLinearStage(l1, l0, r1, r0);
  }

  // Termini di 2° grado presenti e diversi: portiamo il termine in x² a sinistra
  let a2 = rSub(l2, r2);
  if (!rIsZero(l2) && !rIsZero(r2)) {
    const { opLatex, isFracSum } = sumOperationLatex(l2, r2, true);
    const restLeft = polyLatex({ c0: l0, terms: rIsZero(l1) ? new Map() : new Map([[varName, l1]]) }, [varName]);
    const restRight = polyLatex({ c0: r0, terms: rIsZero(r1) ? new Map() : new Map([[varName, r1]]) }, [varName]);
    const suffixL = restLeft === '0' ? '' : restLeft.startsWith('-') ? ` ${restLeft}` : ` + ${restLeft}`;
    a2 = recorder.emitRatBox({
      title: `Somma dei coefficienti di ${varName}²`,
      prompt: `Porto i termini in ${varName}² al primo membro e sommo i coefficienti.`,
      operationLatex: opLatex,
      expectedRat: rSub(l2, r2),
      contextTemplateLatex: `\\left(@@RED@@\\right)${varName}^{2}${suffixL} = ${restRight}`,
      buildBluePillLatex: r => {
        const pL = polyAdd(polyVar(sqKey, r), { c0: l0, terms: rIsZero(l1) ? new Map() : new Map([[varName, l1]]) });
        return `${polyLatex(pL, [varName])} = ${restRight}`;
      },
      guideBefore: guides.splice(0, guides.length),
      fractionSum: isFracSum,
    });
    if (rIsZero(a2)) {
      return solveLinearStage(l1, l0, r1, r0);
    }
  }

  // Controlliamo se ci sono termini di 1° grado
  let b1 = rSub(l1, r1);
  if (!rIsZero(l1) && !rIsZero(r1)) {
    const { opLatex, isFracSum } = sumOperationLatex(l1, r1, true);
    const sqPart = polyLatex(polyVar(sqKey, a2), [varName]);
    const cPartL = rIsZero(l0) ? '' : l0.n < 0n ? ` - ${rLatex(rAbs(l0))}` : ` + ${rLatex(l0)}`;
    b1 = recorder.emitRatBox({
      title: `Somma dei coefficienti di ${varName}`,
      prompt: `Porto i termini con ${varName} al primo membro e sommo i coefficienti.`,
      operationLatex: opLatex,
      expectedRat: rSub(l1, r1),
      contextTemplateLatex: `${sqPart} + \\left(@@RED@@\\right)${varName}${cPartL} = ${rLatex(r0)}`,
      buildBluePillLatex: r => {
        const m = new Map<string, Rat>([[sqKey, a2]]);
        if (!rIsZero(r)) m.set(varName, r);
        return `${polyLatex({ c0: l0, terms: m }, [varName])} = ${rLatex(r0)}`;
      },
      guideBefore: guides.splice(0, guides.length),
      fractionSum: isFracSum,
    });
  }

  // Caso quadratica pura: b1 == 0 (inclusa la proporzione continua A : x = x : D!)
  if (rIsZero(b1)) {
    let rhsProd = rSub(r0, l0);
    if (!rIsZero(l0) && !rIsZero(r0)) {
      const { opLatex, isFracSum } = sumOperationLatex(r0, l0, true);
      const sqPart = polyLatex(polyVar(sqKey, a2), [varName]);
      rhsProd = recorder.emitRatBox({
        title: 'Somma dei termini noti',
        prompt: 'Porto i termini noti al secondo membro cambiando il segno.',
        operationLatex: opLatex,
        expectedRat: rSub(r0, l0),
        contextTemplateLatex: `${sqPart} = @@RED@@`,
        buildBluePillLatex: r => `${sqPart} = ${rLatex(r)}`,
        guideBefore: guides.splice(0, guides.length),
        fractionSum: isFracSum,
      });
    }

    if (a2.n < 0n) {
      a2 = rNeg(a2);
      rhsProd = rNeg(rhsProd);
      guides.push({
        text: 'Cambio il segno a entrambi i membri dell’uguaglianza:',
        latex: `${polyLatex(polyVar(sqKey, a2), [varName])} = ${rLatex(rhsProd)}`,
      });
    }

    let kSq = rDiv(rhsProd, a2);
    if (!rEq(a2, R1)) {
      const { opLatex, requireReduced } = divOperationLatex(rhsProd, a2);
      kSq = recorder.emitRatBox({
        title: `Isolamento di ${varName}²`,
        prompt: `Divido per il coefficiente di ${varName}².`,
        operationLatex: opLatex,
        expectedRat: rDiv(rhsProd, a2),
        contextTemplateLatex: `${varName}^{2} = @@RED@@`,
        buildBluePillLatex: r => `${varName}^{2} = ${rLatex(r)}`,
        guideBefore: guides.splice(0, guides.length),
        requireReduced,
      });
    }

    if (kSq.n < 0n) {
      return {
        answers: [],
        answerLatex: [],
        note: `Nessuna soluzione reale: ${varName}² non può essere uguale a un numero negativo (${rText(kSq)}).`,
      };
    }
    if (rIsZero(kSq)) {
      if (!allowWrongAnswers && ceForbidden.some(f => rIsZero(f))) {
        return {
          answers: [],
          answerLatex: [],
          note: `Nessuna soluzione accettabile: ${varName} = 0 annulla un conseguente della proporzione.`,
        };
      }
      return {
        answers: ['0'],
        answerLatex: ['0'],
        rootsRat: [R0],
        solutionLatex: `${varName} = 0`,
      };
    }

    const exactR = rExactRoot(kSq, 2);
    if (exactR) {
      const chosenR = recorder.emitRatBox({
        title: 'Estrazione della radice quadrata (medio proporzionale)',
        prompt: 'Estraggo la radice quadrata positiva per trovare il valore del medio proporzionale.',
        operationLatex: `\\sqrt{${rLatex(kSq)}}`,
        expectedRat: exactR,
        contextTemplateLatex: `${varName} = \\pm @@RED@@`,
        buildBluePillLatex: r => `${varName} = \\pm ${rLatex(rAbs(r))}`,
        guideBefore: guides.splice(0, guides.length),
      });
      const posVal = rAbs(chosenR);
      const negVal = rNeg(posVal);
      if (!allowWrongAnswers) {
        const posOk = !ceForbidden.some(f => rEq(f, posVal));
        const negOk = !ceForbidden.some(f => rEq(f, negVal));
        if (!posOk && !negOk) {
          return {
            answers: [],
            answerLatex: [],
            note: 'Nessuna soluzione accettabile per le condizioni di esistenza dei conseguenti.',
          };
        }
        if (!posOk || !negOk) {
          const single = posOk ? posVal : negVal;
          return {
            answers: [rText(single)],
            answerLatex: [rLatex(single)],
            rootsRat: [single],
            solutionLatex: `${varName} = ${rLatex(single)}`,
          };
        }
      }
      return {
        answers: [rText(posVal), rText(negVal)],
        answerLatex: [rLatex(posVal), rLatex(negVal)],
        rootsRat: [posVal, negVal],
        solutionRows: [
          `${varName}_{1} = ${rLatex(posVal)} \\quad \\text{(medio proporzionale positivo)}`,
          `${varName}_{2} = ${rLatex(negVal)} \\quad \\text{(soluzione opposta nei numeri reali)}`,
        ],
      };
    }

    const rootExpected = calculateNumber(`sqrt(${rText(kSq)})`);
    const gen = recorder.emitGeneralLastBox({
      title: 'Estrazione della radice quadrata (medio proporzionale)',
      prompt: 'Estraggo la radice quadrata positiva per trovare il valore del medio proporzionale.',
      operationLatex: `\\sqrt{${rLatex(kSq)}}`,
      expectedText: rootExpected,
      contextTemplateLatex: `${varName} = \\pm @@RED@@`,
      buildBluePillLatex: lat => `${varName} = \\pm ${lat}`,
      guideBefore: guides.splice(0, guides.length),
    });
    return {
      answers: [gen.actualText, `-(${gen.actualText})`],
      answerLatex: [gen.actualLatex, `-${gen.actualLatex}`],
      solutionRows: [
        `${varName}_{1} = ${gen.actualLatex} \\quad \\text{(medio proporzionale positivo)}`,
        `${varName}_{2} = -${gen.actualLatex} \\quad \\text{(soluzione opposta nei numeri reali)}`,
      ],
    };
  }

  // Caso C: Equazione di secondo grado completa a2*x² + b1*x + c0 = 0
  let c0 = rSub(l0, r0);
  if (!rIsZero(l0) && !rIsZero(r0)) {
    const { opLatex, isFracSum } = sumOperationLatex(l0, r0, true);
    const quadPrefix = polyLatex(
      { c0: R0, terms: new Map([[sqKey, a2], [varName, b1]]) },
      [varName],
    );
    c0 = recorder.emitRatBox({
      title: 'Riduzione del termine noto',
      prompt: 'Porto il termine noto al primo membro per ottenere la forma normale ax² + bx + c = 0.',
      operationLatex: opLatex,
      expectedRat: rSub(l0, r0),
      contextTemplateLatex: `${quadPrefix} + \\left(@@RED@@\\right) = 0`,
      buildBluePillLatex: r =>
        `${polyLatex({ c0: r, terms: new Map([[sqKey, a2], [varName, b1]]) }, [varName])} = 0`,
      guideBefore: guides.splice(0, guides.length),
      fractionSum: isFracSum,
    });
  }

  if (a2.n < 0n) {
    a2 = rNeg(a2);
    b1 = rNeg(b1);
    c0 = rNeg(c0);
  }

  const eqStdLatex = `${polyLatex({ c0, terms: new Map([[sqKey, a2], [varName, b1]]) }, [varName])} = 0`;
  guides.push({
    text: 'Equazione di secondo grado ridotta in forma normale ax² + bx + c = 0:',
    latex: eqStdLatex,
  });

  const expectedDelta = rSub(rMul(b1, b1), rMul(rat(4), rMul(a2, c0)));
  const deltaOp = `${rFactorLatex(b1)}^{2} - 4 \\cdot ${rFactorLatex(a2)} \\cdot ${rFactorLatex(c0)}`;
  const delta = recorder.emitRatBox({
    title: 'Calcolo del discriminante Δ',
    prompt: 'Calcolo Δ = b² − 4·a·c facendo attenzione ai segni.',
    operationLatex: deltaOp,
    solvedLeftLatex: '\\Delta',
    formula: '\\Delta = b^{2} - 4ac',
    formulaLabel: 'FORMULA DI RIFERIMENTO',
    expectedRat: expectedDelta,
    contextTemplateLatex: `\\Delta = @@RED@@`,
    buildBluePillLatex: r => `\\Delta = ${rLatex(r)}`,
    guideBefore: guides.splice(0, guides.length),
  });

  if (delta.n < 0n) {
    return {
      answers: [],
      answerLatex: [],
      note: 'Poiché Δ < 0, la proporzione non ammette soluzioni reali.',
    };
  }

  if (rIsZero(delta)) {
    const expectedRoot = rDiv(rNeg(b1), rMul(rat(2), a2));
    const root = recorder.emitRatBox({
      title: `Calcolo di ${varName}`,
      prompt: 'Poiché Δ = 0, calcolo l’unica soluzione con −b / (2a).',
      operationLatex: `\\dfrac{-(${rLatex(b1)})}{2 \\cdot ${rFactorLatex(a2)}}`,
      solvedLeftLatex: varName,
      expectedRat: expectedRoot,
      contextTemplateLatex: `${varName} = @@RED@@`,
      buildBluePillLatex: r => `${varName} = ${rLatex(r)}`,
    });
    if (!allowWrongAnswers && ceForbidden.some(f => rEq(f, root))) {
      return {
        answers: [],
        answerLatex: [],
        note: `Nessuna soluzione accettabile: ${varName} = ${rText(root)} è escluso dalle condizioni di esistenza.`,
      };
    }
    return {
      answers: [rText(root)],
      answerLatex: [rLatex(root)],
      rootsRat: [root],
      solutionLatex: `${varName} = ${rLatex(root)}`,
    };
  }

  const exactSqrtDelta = rExactRoot(delta, 2);
  if (!exactSqrtDelta) {
    const x1Expr = `(-(${rText(b1)}) - sqrt(${rText(delta)}))/(2*(${rText(a2)}))`;
    const x2Expr = `(-(${rText(b1)}) + sqrt(${rText(delta)}))/(2*(${rText(a2)}))`;
    const x1Val = calculateNumber(x1Expr);
    const x2Val = calculateNumber(x2Expr);
    const g1 = recorder.emitGeneralLastBox({
      title: `Calcolo di ${varName}₁`,
      prompt: 'Applico la formula risolutiva con il segno meno davanti alla radice.',
      operationLatex: `\\dfrac{-(${rLatex(b1)}) - \\sqrt{${rLatex(delta)}}}{2 \\cdot ${rFactorLatex(a2)}}`,
      solvedLeftLatex: `${varName}_{1}`,
      expectedText: x1Val,
      contextTemplateLatex: `${varName}_{1} = @@RED@@`,
      buildBluePillLatex: lat => `${varName}_{1} = ${lat}`,
    });
    const g2 = recorder.emitGeneralLastBox({
      title: `Calcolo di ${varName}₂`,
      prompt: 'Applico la formula risolutiva con il segno più davanti alla radice.',
      operationLatex: `\\dfrac{-(${rLatex(b1)}) + \\sqrt{${rLatex(delta)}}}{2 \\cdot ${rFactorLatex(a2)}}`,
      solvedLeftLatex: `${varName}_{2}`,
      expectedText: x2Val,
      contextTemplateLatex: `${varName}_{2} = @@RED@@`,
      buildBluePillLatex: lat => `${varName}_{2} = ${lat}`,
    });
    return {
      answers: [g1.actualText, g2.actualText],
      answerLatex: [g1.actualLatex, g2.actualLatex],
      solutionRows: [`${varName}_{1} = ${g1.actualLatex}`, `${varName}_{2} = ${g2.actualLatex}`],
    };
  }

  const twoA = rMul(rat(2), a2);
  const expR1 = rDiv(rSub(rNeg(b1), exactSqrtDelta), twoA);
  const expR2 = rDiv(rAdd(rNeg(b1), exactSqrtDelta), twoA);
  const r1Val = recorder.emitRatBox({
    title: `Calcolo di ${varName}₁`,
    prompt: 'Calcolo la prima soluzione (−b − √Δ) / (2a).',
    operationLatex: `\\dfrac{-(${rLatex(b1)}) - ${rLatex(exactSqrtDelta)}}{2 \\cdot ${rFactorLatex(a2)}}`,
    solvedLeftLatex: `${varName}_{1}`,
    expectedRat: expR1,
    contextTemplateLatex: `${varName}_{1} = @@RED@@`,
    buildBluePillLatex: r => `${varName}_{1} = ${rLatex(r)}`,
  });
  const r2Val = recorder.emitRatBox({
    title: `Calcolo di ${varName}₂`,
    prompt: 'Calcolo la seconda soluzione (−b + √Δ) / (2a).',
    operationLatex: `\\dfrac{-(${rLatex(b1)}) + ${rLatex(exactSqrtDelta)}}{2 \\cdot ${rFactorLatex(a2)}}`,
    solvedLeftLatex: `${varName}_{2}`,
    expectedRat: expR2,
    contextTemplateLatex: `${varName}_{2} = @@RED@@`,
    buildBluePillLatex: r => `${varName}_{2} = ${rLatex(r)}`,
  });

  const roots = allowWrongAnswers
    ? [r1Val, r2Val]
    : [r1Val, r2Val].filter(r => !ceForbidden.some(f => rEq(f, r)));
  if (!roots.length) {
    return {
      answers: [],
      answerLatex: [],
      note: 'Nessuna soluzione accettabile: i valori trovati annullano un conseguente della proporzione.',
    };
  }
  if (roots.length === 1) {
    return {
      answers: [rText(roots[0])],
      answerLatex: [rLatex(roots[0])],
      rootsRat: [roots[0]],
      solutionLatex: `${varName} = ${rLatex(roots[0])}`,
    };
  }
  return {
    answers: roots.map(rText),
    answerLatex: roots.map(rLatex),
    rootsRat: roots,
    solutionRows: roots.map((r, i) => `${varName}_${i + 1} = ${rLatex(r)}`),
  };
}

// ============================================================================
// 5. Percorso completo per UNA INCOGNITA (anche non in forma normale)
// ============================================================================
function buildOneUnknownProportion(params: {
  canonicalOriginal: string;
  termAsts: [TermAst, TermAst, TermAst, TermAst];
  varName: string;
  property: ProportionProperty;
  fromFractionRatioForm?: boolean;
  allowWrongAnswers: boolean;
  customAnswers: string[];
}): Omit<ProportionExercise, 'initialStepsCount'> {
  const { canonicalOriginal, termAsts, varName, property, fromFractionRatioForm, allowWrongAnswers, customAnswers } =
    params;
  const propInfo = getPropertyInfo(property);
  const recorder = new StepRecorder(allowWrongAnswers, customAnswers);
  const pendingGuides: StepGuidance[] = [];

  // Valutazione strutturale iniziale sui conseguenti
  const exactInitialPolys = termAsts.map(evaluateAstExact) as [PolyForm, PolyForm, PolyForm, PolyForm];
  for (const idx of [1, 3] as const) {
    if (polyIsConst(exactInitialPolys[idx]) && rIsZero(exactInitialPolys[idx].c0)) {
      throw new Error('In una proporzione il secondo e il quarto termine (conseguenti) non possono essere zero.');
    }
  }

  const slotDisplays: [string, string, string, string] = [
    astToLatex(termAsts[0], undefined, true),
    astToLatex(termAsts[1], undefined, true),
    astToLatex(termAsts[2], undefined, true),
    astToLatex(termAsts[3], undefined, true),
  ];

  if (fromFractionRatioForm) {
    pendingGuides.push({
      text: 'Riscrivo l’uguaglianza tra due rapporti nella forma di proporzione A : B = C : D:',
      latex: `${slotDisplays[0]} : ${slotDisplays[1]} = ${slotDisplays[2]} : ${slotDisplays[3]}`,
    });
  }

  // Fase preliminare: riduciamo in forma normale ciascuno dei 4 termini se non lo è già!
  const termNames = ['primo termine', 'secondo termine', 'terzo termine', 'quarto termine'] as const;
  const reducedPolys: PolyForm[] = [];
  for (let i = 0; i < 4; i++) {
    const renderCtx = (slot: string) => {
      const copy = [...slotDisplays] as [string, string, string, string];
      copy[i] = slot;
      return `${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`;
    };
    const red = reduceTermAstToNormalForm({
      ast: termAsts[i],
      termLabel: termNames[i],
      renderSlotContext: renderCtx,
      recorder,
      pendingGuides,
      varOrder: [varName],
      isRatioSlotTop: true,
    });
    if (red.zeroDivError) {
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: red.zeroDivError,
      };
    }
    reducedPolys.push(red.poly);
    slotDisplays[i] = red.finalSlotLatex;
  }

  let workTerms = reducedPolys as [PolyForm, PolyForm, PolyForm, PolyForm];
  const { forbidden, ceLatex, zeroConstFound } = collectForbiddenValuesOneUnknown(
    [workTerms[1], workTerms[3]],
    varName,
  );
  if (zeroConstFound) {
    if (!allowWrongAnswers) {
      throw new Error('In una proporzione il secondo e il quarto termine (conseguenti) non possono essere zero.');
    }
    return {
      original: canonicalOriginal,
      family: `proporzione-1-incognita-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note: 'Con i risultati inseriti uno dei conseguenti della proporzione diventa zero: non è possibile dividere per zero.',
    };
  }

  if (ceLatex) {
    pendingGuides.push({
      text: 'Condizioni di esistenza (i conseguenti della proporzione devono essere diversi da zero):',
      latex: ceLatex,
    });
  }

  // Guidiamo lo studente nell'applicazione della proprietà scelta (mai automatica!)
  if (property === 'invertire') {
    if (polyIsZero(workTerms[0]) || polyIsZero(workTerms[2])) {
      if (!allowWrongAnswers) {
        throw new Error(
          "Non è possibile applicare la proprietà dell'invertire perché un antecedente vale zero e diventerebbe un conseguente nullo. Scegli la PROPRIETÀ FONDAMENTALE.",
        );
      }
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: "Con i risultati inseriti un antecedente è zero, quindi applicando l'invertire un conseguente diventa nullo.",
      };
    }
    workTerms = emitGuidedInvertireStep({
      workTerms,
      varOrder: [varName],
      recorder,
      pendingGuides,
    });
    const invCe = collectForbiddenValuesOneUnknown([workTerms[1], workTerms[3]], varName);
    for (const f of invCe.forbidden) {
      if (!forbidden.some(x => rEq(x, f))) forbidden.push(f);
    }
  } else if (property === 'permutare') {
    const hasVar = (t: PolyForm) => !polyIsConst(t);
    const canSwapMeans = !polyIsZero(workTerms[2]);
    const canSwapExtremes = !polyIsZero(workTerms[0]);
    const allowedVariants: PermutareVariant[] = [];
    if (canSwapMeans) allowedVariants.push('medi');
    if (canSwapExtremes) allowedVariants.push('estremi');
    if (canSwapMeans && canSwapExtremes) allowedVariants.push('entrambi');

    if (!allowedVariants.length) {
      if (!allowWrongAnswers) {
        throw new Error(
          'Non è possibile applicare la proprietà del permutare perché si otterrebbe un conseguente uguale a zero. Scegli la PROPRIETÀ FONDAMENTALE.',
        );
      }
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: 'Con i risultati inseriti lo scambio dei termini porta a un conseguente uguale a zero.',
      };
    }

    const preferExtremes =
      hasVar(workTerms[3]) &&
      !hasVar(workTerms[0]) &&
      !hasVar(workTerms[1]) &&
      !hasVar(workTerms[2]) &&
      canSwapExtremes;

    workTerms = emitGuidedPermutareStep({
      workTerms,
      varOrder: [varName],
      allowedVariants,
      preferExtremes,
      recorder,
      pendingGuides,
    });
    const permCe = collectForbiddenValuesOneUnknown([workTerms[1], workTerms[3]], varName);
    for (const f of permCe.forbidden) {
      if (!forbidden.some(x => rEq(x, f))) forbidden.push(f);
    }
  } else if (property === 'comporre' || property === 'scomporre') {
    const isComp = property === 'comporre';
    const previewL = isComp ? polyAdd(workTerms[0], workTerms[1]) : polySub(workTerms[0], workTerms[1]);
    const previewR = isComp ? polyAdd(workTerms[2], workTerms[3]) : polySub(workTerms[2], workTerms[3]);

    const scoreOption = (denL: PolyForm, denR: PolyForm): number => {
      if (polyIsZero(denL) || polyIsZero(denR)) return 999;
      const list = [previewL, denL, previewR, denR];
      const varCount = list.filter(t => !polyIsConst(t)).length;
      const multiCount = list.filter(t => !polyIsConst(t) && !rIsZero(t.c0)).length;
      return varCount * 10 + multiCount;
    };
    const scoreFirstThird = scoreOption(workTerms[0], workTerms[2]);
    const scoreSecondFourth = scoreOption(workTerms[1], workTerms[3]);
    const allowedTargets: ComporreTarget[] = [];
    if (scoreFirstThird < 999) allowedTargets.push('first-third');
    if (scoreSecondFourth < 999) allowedTargets.push('second-fourth');

    if (!allowedTargets.length) {
      if (!allowWrongAnswers) {
        throw new Error(
          `Non è possibile applicare la ${propInfo.tableName.toLowerCase()} perché i conseguenti risulterebbero nulli.`,
        );
      }
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: `Con i risultati inseriti non è possibile applicare la ${propInfo.tableName.toLowerCase()} senza annullare un conseguente.`,
      };
    }

    const defaultUseFirstThird = scoreFirstThird <= scoreSecondFourth;
    const compOutcome = emitGuidedComporreScomporreStep({
      workTerms,
      isComporre: isComp,
      allowedTargets,
      defaultUseFirstThird,
      varOrder: [varName],
      recorder,
      pendingGuides,
    });

    if (compOutcome.mode === 'custom-free') {
      const customDisps: [string, string, string, string] = [
        astToLatex(compOutcome.asts[0], undefined, true),
        astToLatex(compOutcome.asts[1], undefined, true),
        astToLatex(compOutcome.asts[2], undefined, true),
        astToLatex(compOutcome.asts[3], undefined, true),
      ];
      const customReduced: PolyForm[] = [];
      for (let i = 0; i < 4; i++) {
        const red = reduceTermAstToNormalForm({
          ast: compOutcome.asts[i],
          termLabel: termNames[i],
          renderSlotContext: slot => {
            const copy = [...customDisps] as [string, string, string, string];
            copy[i] = slot;
            return `${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`;
          },
          recorder,
          pendingGuides,
          varOrder: [varName],
          isRatioSlotTop: true,
        });
        if (red.zeroDivError) {
          return {
            original: canonicalOriginal,
            family: `proporzione-1-incognita-${property}`,
            selectedProperty: property,
            selectedPropertyLabel: propInfo.label,
            allowWrongAnswers,
            numericPathVersion: PROPORTION_ENGINE_VERSION,
            progressPillVersion: PROPORTION_ENGINE_VERSION,
            steps: recorder.steps,
            answers: [],
            answerLatex: [],
            note: red.zeroDivError,
          };
        }
        customReduced.push(red.poly);
        customDisps[i] = red.finalSlotLatex;
      }
      workTerms = customReduced as [PolyForm, PolyForm, PolyForm, PolyForm];
    } else {
      const useFirstThird = compOutcome.useFirstThird;
      const denL = useFirstThird ? workTerms[0] : workTerms[1];
      const denR = useFirstThird ? workTerms[2] : workTerms[3];
      const signSym = isComp ? '+' : '-';
      const rawRightExpr = `\\left(${polyLatex(workTerms[2], [varName])} ${signSym} ${polyRatioTermLatex(workTerms[3], [varName])}\\right)`;

      const combL = combineTwoTermsForProperty({
        first: workTerms[0],
        second: workTerms[1],
        isComporre: isComp,
        varOrder: [varName],
        sideLabel: 'primo rapporto',
        renderCombinedProportionCtx: slot =>
          `${slot} : ${polyRatioTermLatex(denL, [varName])} = ${rawRightExpr} : ${polyRatioTermLatex(denR, [varName])}`,
        recorder,
        pendingGuides,
      });

      const leftFinalDisp = polyRatioTermLatex(combL, [varName]);
      const combR = combineTwoTermsForProperty({
        first: workTerms[2],
        second: workTerms[3],
        isComporre: isComp,
        varOrder: [varName],
        sideLabel: 'secondo rapporto',
        renderCombinedProportionCtx: slot =>
          `${leftFinalDisp} : ${polyRatioTermLatex(denL, [varName])} = ${slot} : ${polyRatioTermLatex(denR, [varName])}`,
        recorder,
        pendingGuides,
      });

      workTerms = [combL, denL, combR, denR];
    }
  }

  // Se l'incognita compare da sola in un unico termine (es. 3 : x = 6 : 8), guidiamo la proprietà fondamentale diretta
  const varIndices = ([0, 1, 2, 3] as const).filter(idx => !polyIsConst(workTerms[idx]));
  if (
    varIndices.length === 1 &&
    polyMaxDegree(workTerms[varIndices[0]]) === 1 &&
    rEq(polyCoeff(workTerms[varIndices[0]], varName), R1) &&
    rIsZero(workTerms[varIndices[0]].c0)
  ) {
    const solved = solveSingleLinearTermFromProportion({
      terms: workTerms,
      unknownIdx: varIndices[0],
      varName,
      recorder,
      pendingGuides,
    });
    if (solved.divisionByZeroNote || !solved.root) {
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: solved.divisionByZeroNote ?? 'Impossibile completare la divisione.',
      };
    }
    if (!allowWrongAnswers && forbidden.some(f => rEq(f, solved.root!))) {
      return {
        original: canonicalOriginal,
        family: `proporzione-1-incognita-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: `Nessuna soluzione accettabile: il valore ${varName} = ${rText(solved.root)} annulla un conseguente della proporzione.`,
      };
    }
    return {
      original: canonicalOriginal,
      family: `proporzione-1-incognita-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [rText(solved.root)],
      answerLatex: [rLatex(solved.root)],
      solutionLatex: `${varName} = ${rLatex(solved.root)}`,
    };
  }

  const cross = solveCrossMultipliedOneUnknown({
    terms: workTerms,
    varName,
    ceForbidden: forbidden,
    recorder,
    pendingGuides,
    allowWrongAnswers,
  });

  return {
    original: canonicalOriginal,
    family: `proporzione-1-incognita-${property}`,
    selectedProperty: property,
    selectedPropertyLabel: propInfo.label,
    allowWrongAnswers,
    numericPathVersion: PROPORTION_ENGINE_VERSION,
    progressPillVersion: PROPORTION_ENGINE_VERSION,
    steps: recorder.steps,
    answers: cross.answers,
    answerLatex: cross.answerLatex,
    ...(cross.solutionLatex ? { solutionLatex: cross.solutionLatex } : {}),
    ...(cross.solutionRows ? { solutionRows: cross.solutionRows } : {}),
    ...(cross.note ? { note: cross.note } : {}),
  };
}

// ============================================================================
// 6. Percorso completo per DUE INCOGNITE (anche non in forma normale)
// ============================================================================
function buildTwoUnknownsProportion(params: {
  canonicalOriginal: string;
  termAsts: [TermAst, TermAst, TermAst, TermAst];
  condLeftAst: TermAst;
  condRightAst: TermAst;
  vars: [string, string];
  property: ProportionProperty;
  fromFractionRatioForm?: boolean;
  allowWrongAnswers: boolean;
  customAnswers: string[];
}): Omit<ProportionExercise, 'initialStepsCount'> {
  const {
    canonicalOriginal,
    termAsts,
    condLeftAst,
    condRightAst,
    vars,
    property,
    fromFractionRatioForm,
    allowWrongAnswers,
    customAnswers,
  } = params;
  const propInfo = getPropertyInfo(property);
  const [uVar, vVar] = vars;
  const recorder = new StepRecorder(allowWrongAnswers, customAnswers);
  const pendingGuides: StepGuidance[] = [];

  // Verifica strutturale sui gradi prima di iniziare
  const exactInitialTerms = termAsts.map(evaluateAstExact) as [PolyForm, PolyForm, PolyForm, PolyForm];
  for (const idx of [1, 3] as const) {
    if (polyIsConst(exactInitialTerms[idx]) && rIsZero(exactInitialTerms[idx].c0)) {
      throw new Error('In una proporzione il secondo e il quarto termine (conseguenti) non possono essere zero.');
    }
  }
  const exactCondL = evaluateAstExact(condLeftAst);
  const exactCondR = evaluateAstExact(condRightAst);
  if (polyMaxDegree(exactCondL) > 1 || polyMaxDegree(exactCondR) > 1) {
    throw new Error('La seconda relazione tra le due incognite deve essere di primo grado (lineare).');
  }

  const slotDisplays: [string, string, string, string] = [
    astToLatex(termAsts[0], undefined, true),
    astToLatex(termAsts[1], undefined, true),
    astToLatex(termAsts[2], undefined, true),
    astToLatex(termAsts[3], undefined, true),
  ];
  let condLeftDisp = astToLatex(condLeftAst, undefined, false);
  let condRightDisp = astToLatex(condRightAst, undefined, false);

  const renderSystem = (propRow: string, condRow: string) =>
    `\\begin{cases}${propRow}\\\\${condRow}\\end{cases}`;

  if (fromFractionRatioForm) {
    pendingGuides.push({
      text: 'Riscrivo il sistema con la proporzione nella forma A : B = C : D:',
      latex: renderSystem(
        `${slotDisplays[0]} : ${slotDisplays[1]} = ${slotDisplays[2]} : ${slotDisplays[3]}`,
        `${condLeftDisp} = ${condRightDisp}`,
      ),
    });
  }

  // 1) Riduciamo in forma normale ciascuno dei 4 termini della proporzione
  const termNames = ['primo termine', 'secondo termine', 'terzo termine', 'quarto termine'] as const;
  const reducedTerms: PolyForm[] = [];
  for (let i = 0; i < 4; i++) {
    const red = reduceTermAstToNormalForm({
      ast: termAsts[i],
      termLabel: termNames[i],
      renderSlotContext: slot => {
        const copy = [...slotDisplays] as [string, string, string, string];
        copy[i] = slot;
        return renderSystem(`${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`, `${condLeftDisp} = ${condRightDisp}`);
      },
      recorder,
      pendingGuides,
      varOrder: vars,
      isRatioSlotTop: true,
    });
    if (red.zeroDivError) {
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: red.zeroDivError,
      };
    }
    reducedTerms.push(red.poly);
    slotDisplays[i] = red.finalSlotLatex;
  }

  let workTerms = reducedTerms as [PolyForm, PolyForm, PolyForm, PolyForm];
  const currentPropLatex = () => formatFourPolyRatioLatex(workTerms, vars);

  // 2) Riduciamo in forma normale i due membri della seconda uguaglianza
  const redCondL = reduceTermAstToNormalForm({
    ast: condLeftAst,
    termLabel: 'primo membro della seconda uguaglianza',
    renderSlotContext: slot => renderSystem(currentPropLatex(), `${slot} = ${condRightDisp}`),
    recorder,
    pendingGuides,
    varOrder: vars,
    isRatioSlotTop: false,
  });
  if (redCondL.zeroDivError) {
    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note: redCondL.zeroDivError,
    };
  }
  let condLPoly = redCondL.poly;
  condLeftDisp = polyLatex(condLPoly, vars);

  const redCondR = reduceTermAstToNormalForm({
    ast: condRightAst,
    termLabel: 'secondo membro della seconda uguaglianza',
    renderSlotContext: slot => renderSystem(currentPropLatex(), `${condLeftDisp} = ${slot}`),
    recorder,
    pendingGuides,
    varOrder: vars,
    isRatioSlotTop: false,
  });
  if (redCondR.zeroDivError) {
    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note: redCondR.zeroDivError,
    };
  }
  let condRPoly = redCondR.poly;

  // Portiamo la seconda uguaglianza nella forma normale alpha*u + beta*v = gamma (aprendo box se necessario!)
  let alpha = rSub(polyCoeff(condLPoly, uVar), polyCoeff(condRPoly, uVar));
  if (!rIsZero(polyCoeff(condLPoly, uVar)) && !rIsZero(polyCoeff(condRPoly, uVar))) {
    const cL = polyCoeff(condLPoly, uVar);
    const cR = polyCoeff(condRPoly, uVar);
    const { opLatex, isFracSum } = sumOperationLatex(cL, cR, true);
    const restV = polySub(
      { c0: condLPoly.c0, terms: rIsZero(polyCoeff(condLPoly, vVar)) ? new Map() : new Map([[vVar, polyCoeff(condLPoly, vVar)]]) },
      polyConst(R0),
    );
    const restR = { c0: condRPoly.c0, terms: rIsZero(polyCoeff(condRPoly, vVar)) ? new Map() : new Map([[vVar, polyCoeff(condRPoly, vVar)]]) };
    const sufL = polyIsZero(restV) ? '' : polyLatex(restV, vars).startsWith('-') ? ` ${polyLatex(restV, vars)}` : ` + ${polyLatex(restV, vars)}`;
    alpha = recorder.emitRatBox({
      title: `Riduzione dei termini in ${uVar} nella seconda relazione`,
      prompt: `Porto i termini in ${uVar} al primo membro nella seconda relazione.`,
      operationLatex: opLatex,
      expectedRat: rSub(cL, cR),
      contextTemplateLatex: renderSystem(currentPropLatex(), `\\left(@@RED@@\\right)${uVar}${sufL} = ${polyLatex(restR, vars)}`),
      buildBluePillLatex: r => {
        const nextL = polyAdd(polyVar(uVar, r), restV);
        return renderSystem(currentPropLatex(), `${polyLatex(nextL, vars)} = ${polyLatex(restR, vars)}`);
      },
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      fractionSum: isFracSum,
    });
  }

  let beta = rSub(polyCoeff(condLPoly, vVar), polyCoeff(condRPoly, vVar));
  if (!rIsZero(polyCoeff(condLPoly, vVar)) && !rIsZero(polyCoeff(condRPoly, vVar))) {
    const cL = polyCoeff(condLPoly, vVar);
    const cR = polyCoeff(condRPoly, vVar);
    const { opLatex, isFracSum } = sumOperationLatex(cL, cR, true);
    const prefixU = rIsZero(alpha) ? '' : `${polyLatex(polyVar(uVar, alpha), vars)} + `;
    const cPartL = rIsZero(condLPoly.c0) ? '' : condLPoly.c0.n < 0n ? ` - ${rLatex(rAbs(condLPoly.c0))}` : ` + ${rLatex(condLPoly.c0)}`;
    beta = recorder.emitRatBox({
      title: `Riduzione dei termini in ${vVar} nella seconda relazione`,
      prompt: `Porto i termini in ${vVar} al primo membro nella seconda relazione.`,
      operationLatex: opLatex,
      expectedRat: rSub(cL, cR),
      contextTemplateLatex: renderSystem(currentPropLatex(), `${prefixU}\\left(@@RED@@\\right)${vVar}${cPartL} = ${rLatex(condRPoly.c0)}`),
      buildBluePillLatex: r => {
        const m = new Map<string, Rat>();
        if (!rIsZero(alpha)) m.set(uVar, alpha);
        if (!rIsZero(r)) m.set(vVar, r);
        return renderSystem(currentPropLatex(), `${polyLatex({ c0: condLPoly.c0, terms: m }, vars)} = ${rLatex(condRPoly.c0)}`);
      },
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      fractionSum: isFracSum,
    });
  }

  let gamma = rSub(condRPoly.c0, condLPoly.c0);
  if (!rIsZero(condLPoly.c0) && !rIsZero(condRPoly.c0)) {
    const { opLatex, isFracSum } = sumOperationLatex(condRPoly.c0, condLPoly.c0, true);
    const m = new Map<string, Rat>();
    if (!rIsZero(alpha)) m.set(uVar, alpha);
    if (!rIsZero(beta)) m.set(vVar, beta);
    const lhsVars = polyLatex({ c0: R0, terms: m }, vars);
    gamma = recorder.emitRatBox({
      title: 'Termine noto della seconda relazione',
      prompt: 'Porto i termini noti al secondo membro nella seconda relazione.',
      operationLatex: opLatex,
      expectedRat: rSub(condRPoly.c0, condLPoly.c0),
      contextTemplateLatex: renderSystem(currentPropLatex(), `${lhsVars} = @@RED@@`),
      buildBluePillLatex: r => renderSystem(currentPropLatex(), `${lhsVars} = ${rLatex(r)}`),
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      fractionSum: isFracSum,
    });
  }

  if (rIsZero(alpha) && rIsZero(beta)) {
    if (!allowWrongAnswers) {
      throw new Error('La seconda uguaglianza non contiene le due incognite della proporzione.');
    }
    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note: 'Con i risultati inseriti nella seconda relazione scompaiono entrambe le incognite.',
    };
  }

  if (alpha.n < 0n && beta.n <= 0n) {
    alpha = rNeg(alpha);
    beta = rNeg(beta);
    gamma = rNeg(gamma);
  }

  // Se la condizione è del tipo k*x + k*y = gamma (es. 2x + 2y = 48), dividiamo per k per ricondurla a x + y = S!
  if (!rIsZero(alpha) && rEq(rAbs(alpha), rAbs(beta)) && !rEq(rAbs(alpha), R1)) {
    const commonK = rAbs(alpha);
    const nextAlpha = rDiv(alpha, commonK);
    const nextBeta = rDiv(beta, commonK);
    const mNext = new Map<string, Rat>([[uVar, nextAlpha], [vVar, nextBeta]]);
    const lhsSimple = polyLatex({ c0: R0, terms: mNext }, vars);
    const { opLatex, requireReduced } = divOperationLatex(gamma, commonK);
    gamma = recorder.emitRatBox({
      title: 'Semplificazione della seconda relazione',
      prompt: `Divido entrambi i membri della seconda relazione per ${rText(commonK)}.`,
      operationLatex: opLatex,
      expectedRat: rDiv(gamma, commonK),
      contextTemplateLatex: renderSystem(currentPropLatex(), `${lhsSimple} = @@RED@@`),
      buildBluePillLatex: r => renderSystem(currentPropLatex(), `${lhsSimple} = ${rLatex(r)}`),
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      requireReduced,
    });
    alpha = nextAlpha;
    beta = nextBeta;
  }

  const isSumCondition = rEq(alpha, R1) && rEq(beta, R1);
  const isDiffConditionUV = rEq(alpha, R1) && rEq(beta, RM1);
  const isDiffConditionVU = rEq(alpha, RM1) && rEq(beta, R1);

  const condNormMap = new Map<string, Rat>();
  if (!rIsZero(alpha)) condNormMap.set(uVar, alpha);
  if (!rIsZero(beta)) condNormMap.set(vVar, beta);
  const condNormLatex = `${polyLatex({ c0: R0, terms: condNormMap }, vars)} = ${rLatex(gamma)}`;
  const sysLatex = (propRow: string) => renderSystem(propRow, condNormLatex);

  const singleMonomialVar = (t: PolyForm): { v: string; k: Rat } | null => {
    if (!rIsZero(t.c0) || t.terms.size !== 1) return null;
    const [[key, k]] = [...t.terms.entries()];
    if (key !== uVar && key !== vVar) return null;
    return { v: key, k };
  };

  if (property === 'invertire') {
    if (polyIsZero(workTerms[0]) || polyIsZero(workTerms[2])) {
      if (!allowWrongAnswers) {
        throw new Error("Non si può applicare la proprietà dell'invertire perché un antecedente vale zero.");
      }
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: "Con i risultati inseriti un antecedente vale zero e non consente la proprietà dell'invertire.",
      };
    }
    workTerms = emitGuidedInvertireStep({
      workTerms,
      varOrder: vars,
      recorder,
      pendingGuides,
      wrapCtx: sysLatex,
    });
  } else if (property === 'permutare') {
    const allowedVariants: PermutareVariant[] = [];
    if (!polyIsZero(workTerms[2])) allowedVariants.push('medi');
    if (!polyIsZero(workTerms[0])) allowedVariants.push('estremi');
    if (!polyIsZero(workTerms[0]) && !polyIsZero(workTerms[2])) allowedVariants.push('entrambi');
    if (!allowedVariants.length) {
      throw new Error('Non si può applicare la proprietà del permutare senza annullare un conseguente.');
    }
    workTerms = emitGuidedPermutareStep({
      workTerms,
      varOrder: vars,
      allowedVariants,
      recorder,
      pendingGuides,
      wrapCtx: sysLatex,
    });
  }

  let comporreAlreadyHandled = false;

  // Percorso classico scolastico COMPORRE / SCOMPORRE a due incognite (es. Problema 2)
  if (
    (property === 'comporre' && isSumCondition) ||
    (property === 'scomporre' && (isDiffConditionUV || isDiffConditionVU))
  ) {
    const useComporre = property === 'comporre';
    let prepTerms: [PolyForm, PolyForm, PolyForm, PolyForm] = [...workTerms];

    const m0 = singleMonomialVar(prepTerms[0]);
    const m1 = singleMonomialVar(prepTerms[1]);
    const m2 = singleMonomialVar(prepTerms[2]);
    const m3 = singleMonomialVar(prepTerms[3]);

    if (
      (m0 && m2 && polyIsConst(prepTerms[1]) && polyIsConst(prepTerms[3]) && m0.v !== m2.v) ||
      (m1 && m3 && polyIsConst(prepTerms[0]) && polyIsConst(prepTerms[2]) && m1.v !== m3.v)
    ) {
      const permAllowed: PermutareVariant[] = [];
      if (!polyIsZero(prepTerms[2])) permAllowed.push('medi');
      if (!polyIsZero(prepTerms[0])) permAllowed.push('estremi');
      if (permAllowed.length) {
        prepTerms = emitGuidedPermutareStep({
          workTerms: prepTerms,
          varOrder: vars,
          allowedVariants: permAllowed,
          customPrompt:
            'Applica la proprietà del permutare scambiando tra loro i due medi (oppure i due estremi) così da raccogliere le due incognite nello stesso rapporto.',
          recorder,
          pendingGuides,
          wrapCtx: sysLatex,
        });
        workTerms = [...prepTerms];
      }
    }

    const leftPureVars =
      singleMonomialVar(prepTerms[0]) &&
      singleMonomialVar(prepTerms[1]) &&
      rEq(singleMonomialVar(prepTerms[0])!.k, R1) &&
      rEq(singleMonomialVar(prepTerms[1])!.k, R1) &&
      singleMonomialVar(prepTerms[0])!.v !== singleMonomialVar(prepTerms[1])!.v &&
      polyIsConst(prepTerms[2]) &&
      polyIsConst(prepTerms[3]);

    const rightPureVars =
      singleMonomialVar(prepTerms[2]) &&
      singleMonomialVar(prepTerms[3]) &&
      rEq(singleMonomialVar(prepTerms[2])!.k, R1) &&
      rEq(singleMonomialVar(prepTerms[3])!.k, R1) &&
      singleMonomialVar(prepTerms[2])!.v !== singleMonomialVar(prepTerms[3])!.v &&
      polyIsConst(prepTerms[0]) &&
      polyIsConst(prepTerms[1]);

    if (leftPureVars || rightPureVars) {
      if (rightPureVars) {
        prepTerms = [prepTerms[2], prepTerms[3], prepTerms[0], prepTerms[1]];
      }
      let var1 = singleMonomialVar(prepTerms[0])!.v;
      let var2 = singleMonomialVar(prepTerms[1])!.v;
      let numA = prepTerms[2].c0;
      let numB = prepTerms[3].c0;

      if (!useComporre) {
        const condFirstVar = isDiffConditionUV ? uVar : vVar;
        if (var1 !== condFirstVar) {
          if (rIsZero(numA)) {
            throw new Error("Non si può invertire la proporzione perché un antecedente è zero.");
          }
          prepTerms = emitGuidedInvertireStep({
            workTerms: prepTerms,
            varOrder: vars,
            customPrompt: `Applica prima la proprietà dell’invertire (B : A = D : C) per allineare l’ordine delle incognite alla differenza nota ${condFirstVar} − ${var1}.`,
            recorder,
            pendingGuides,
            wrapCtx: sysLatex,
          });
          workTerms = [...prepTerms];
          if (
            singleMonomialVar(prepTerms[0]) &&
            singleMonomialVar(prepTerms[1]) &&
            polyIsConst(prepTerms[2]) &&
            polyIsConst(prepTerms[3])
          ) {
            var1 = singleMonomialVar(prepTerms[0])!.v;
            var2 = singleMonomialVar(prepTerms[1])!.v;
            numA = prepTerms[2].c0;
            numB = prepTerms[3].c0;
          }
        }
      }

      const signSym = useComporre ? '+' : '-';
      const expectedCombNum = useComporre ? rAdd(numA, numB) : rSub(numA, numB);
      if (rIsZero(expectedCombNum) && !allowWrongAnswers) {
        throw new Error(
          `Applicando la ${propInfo.tableName.toLowerCase()}, ${rText(numA)} ${signSym} ${rText(numB)} = 0 e la proporzione risulterebbe impossibile o indeterminata.`,
        );
      }

      const allowedTargets: ComporreTarget[] = [];
      if (!rIsZero(numA)) allowedTargets.push('first-third');
      if (!rIsZero(numB)) allowedTargets.push('second-fourth');

      const compOutcome = emitGuidedComporreScomporreStep({
        workTerms: prepTerms,
        isComporre: useComporre,
        allowedTargets,
        defaultUseFirstThird: !rIsZero(numA),
        varOrder: vars,
        recorder,
        pendingGuides,
        wrapCtx: sysLatex,
      });
      comporreAlreadyHandled = true;

      if (compOutcome.mode === 'custom-free') {
        const customDisps: [string, string, string, string] = [
          astToLatex(compOutcome.asts[0], undefined, true),
          astToLatex(compOutcome.asts[1], undefined, true),
          astToLatex(compOutcome.asts[2], undefined, true),
          astToLatex(compOutcome.asts[3], undefined, true),
        ];
        const customReduced: PolyForm[] = [];
        for (let i = 0; i < 4; i++) {
          const red = reduceTermAstToNormalForm({
            ast: compOutcome.asts[i],
            termLabel: termNames[i],
            renderSlotContext: slot => {
              const copy = [...customDisps] as [string, string, string, string];
              copy[i] = slot;
              return sysLatex(`${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`);
            },
            recorder,
            pendingGuides,
            varOrder: vars,
            isRatioSlotTop: true,
          });
          if (red.zeroDivError) {
            return {
              original: canonicalOriginal,
              family: `proporzione-2-incognite-${property}`,
              selectedProperty: property,
              selectedPropertyLabel: propInfo.label,
              twoUnknowns: true,
              allowWrongAnswers,
              numericPathVersion: PROPORTION_ENGINE_VERSION,
              progressPillVersion: PROPORTION_ENGINE_VERSION,
              steps: recorder.steps,
              answers: [],
              answerLatex: [],
              note: red.zeroDivError,
            };
          }
          customReduced.push(red.poly);
          customDisps[i] = red.finalSlotLatex;
        }
        workTerms = customReduced as [PolyForm, PolyForm, PolyForm, PolyForm];
      } else {
        const chosenFirstThird = compOutcome.useFirstThird;
        const denVar = chosenFirstThird ? var1 : var2;
        const otherVar = chosenFirstThird ? var2 : var1;
        const denNum = chosenFirstThird ? numA : numB;

        const fullSubstPlain = `${rText(gamma)} : ${denVar} = (${rText(numA)} ${signSym} ${rText(numB)}) : ${rText(denNum)}`;
        const subSpec: ProportionRuleSpec = {
          kind: 'substitute-sum-diff',
          expectedValue: rText(gamma),
          fullSubstitutedProportion: fullSubstPlain,
          varOrder: vars,
        };
        const rawSubUser = recorder.emitRuleBox({
          title: useComporre
            ? `Sostituzione della somma nota ${var1} + ${var2}`
            : `Sostituzione della differenza nota ${var1} − ${var2}`,
          prompt: useComporre
            ? `Sostituisci al posto di ${var1} + ${var2} il suo valore noto indicato nella seconda relazione.`
            : `Sostituisci al posto di ${var1} − ${var2} il suo valore noto indicato nella seconda relazione.`,
          operationLatex: `${var1} ${signSym} ${var2}`,
          solvedLeftLatex: `${var1} ${signSym} ${var2}`,
          expectedText: rText(gamma),
          ruleSpec: subSpec,
          acceptUserText: makeRuleAcceptFn(recorder, subSpec),
          contextTemplateLatex: sysLatex(
            `\\left(@@RED@@\\right) : ${denVar} = \\left(${rLatex(numA)} ${signSym} ${rAtomLatex(numB)}\\right) : ${rRatioTermLatexFromRat(denNum)}`,
          ),
          buildBluePillLatex: userTxt => {
            let gVal = gamma;
            if (userTxt) {
              const ur = parseUserRatValue(userTxt);
              if (ur !== null) gVal = ur;
              else {
                const pp = tryParseFourTermProportion(userTxt);
                if (pp.ok && polyIsConst(pp.data.polys[0])) gVal = pp.data.polys[0].c0;
              }
            }
            return `${rRatioTermLatexFromRat(gVal)} : ${denVar} = \\left(${rLatex(numA)} ${signSym} ${rAtomLatex(numB)}\\right) : ${rRatioTermLatexFromRat(denNum)}`;
          },
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
          inputPlaceholder: `Esempio: ${rText(gamma)}`,
        });

        let substGamma = gamma;
        if (rawSubUser) {
          const ur = parseUserRatValue(rawSubUser);
          if (ur !== null) substGamma = ur;
          else {
            const pp = tryParseFourTermProportion(rawSubUser);
            if (pp.ok && polyIsConst(pp.data.polys[0])) substGamma = pp.data.polys[0].c0;
          }
        }

        const { opLatex: opComb, isFracSum: fracComb } = sumOperationLatex(numA, numB, !useComporre);
        const combNum = recorder.emitRatBox({
          title: useComporre ? 'Somma dei termini noti del rapporto' : 'Differenza dei termini noti del rapporto',
          prompt: useComporre
            ? 'Calcolo la somma dei due termini numerici corrispondenti.'
            : 'Calcolo la differenza dei due termini numerici corrispondenti.',
          operationLatex: opComb,
          expectedRat: expectedCombNum,
          contextTemplateLatex: `${rRatioTermLatexFromRat(substGamma)} : ${denVar} = \\left(@@RED@@\\right) : ${rRatioTermLatexFromRat(denNum)}`,
          buildBluePillLatex: r =>
            `${rRatioTermLatexFromRat(substGamma)} : ${denVar} = ${rRatioTermLatexFromRat(r)} : ${rRatioTermLatexFromRat(denNum)}`,
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
          fractionSum: fracComb,
        });

        const solvedFirst = solveSingleLinearTermFromProportion({
          terms: [polyConst(substGamma), polyVar(denVar), polyConst(combNum), polyConst(denNum)],
          unknownIdx: 1,
          varName: denVar,
          recorder,
          pendingGuides,
        });
        if (solvedFirst.divisionByZeroNote || !solvedFirst.root) {
          return {
            original: canonicalOriginal,
            family: `proporzione-2-incognite-${property}`,
            selectedProperty: property,
            selectedPropertyLabel: propInfo.label,
            twoUnknowns: true,
            allowWrongAnswers,
            numericPathVersion: PROPORTION_ENGINE_VERSION,
            progressPillVersion: PROPORTION_ENGINE_VERSION,
            steps: recorder.steps,
            answers: [],
            answerLatex: [],
            note: solvedFirst.divisionByZeroNote ?? 'Impossibile completare la divisione per zero.',
          };
        }
        const valFound = solvedFirst.root;

        // Calcoliamo l'altra incognita dalla somma o differenza nota:
        // se useComporre: var1 + var2 = substGamma => otherVar = substGamma - valFound
        // se scomporre (var1 - var2 = substGamma):
        //   - se denVar === var1: var2 = var1 - substGamma
        //   - se denVar === var2: var1 = substGamma + var2
        const expectedOther = useComporre
          ? rSub(substGamma, valFound)
          : denVar === var1
            ? rSub(valFound, substGamma)
            : rAdd(substGamma, valFound);
        const { opLatex: opSecond, isFracSum: fracSecond } = useComporre
          ? sumOperationLatex(substGamma, valFound, true)
          : denVar === var1
            ? sumOperationLatex(valFound, substGamma, true)
            : sumOperationLatex(substGamma, valFound, false);
        const secondGuideFormula = useComporre
          ? `${otherVar} = ${rLatex(substGamma)} - ${rAtomLatex(valFound)}`
          : denVar === var1
            ? `${otherVar} = ${rLatex(valFound)} - ${rAtomLatex(substGamma)}`
            : `${otherVar} = ${rLatex(substGamma)} + ${rAtomLatex(valFound)}`;

        pendingGuides.push({
          text: useComporre
            ? `Ricavo la seconda incognita ${otherVar} dalla somma nota (${var1} + ${var2} = ${rText(substGamma)}):`
            : `Ricavo la seconda incognita ${otherVar} dalla differenza nota (${var1} − ${var2} = ${rText(substGamma)}):`,
          latex: secondGuideFormula,
        });

        const valOther = recorder.emitRatBox({
          title: `Calcolo di ${otherVar}`,
          prompt: `Eseguo il calcolo per trovare il valore di ${otherVar}.`,
          operationLatex: opSecond,
          solvedLeftLatex: otherVar,
          expectedRat: expectedOther,
          contextTemplateLatex: `${otherVar} = @@RED@@`,
          buildBluePillLatex: r =>
            `\\begin{cases}${denVar} = ${rLatex(valFound)}\\\\${otherVar} = ${rLatex(r)}\\end{cases}`,
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
          fractionSum: fracSecond,
        });

        const solMap = new Map<string, Rat>([
          [denVar, valFound],
          [otherVar, valOther],
        ]);
        const uSol = solMap.get(uVar)!;
        const vSol = solMap.get(vVar)!;

        const evalTwo = (t: PolyForm): Rat =>
          rAdd(t.c0, rAdd(rMul(polyCoeff(t, uVar), uSol), rMul(polyCoeff(t, vVar), vSol)));
        if (!allowWrongAnswers && (rIsZero(evalTwo(exactInitialTerms[1])) || rIsZero(evalTwo(exactInitialTerms[3])))) {
          return {
            original: canonicalOriginal,
            family: `proporzione-2-incognite-${property}`,
            selectedProperty: property,
            selectedPropertyLabel: propInfo.label,
            twoUnknowns: true,
            allowWrongAnswers,
            numericPathVersion: PROPORTION_ENGINE_VERSION,
            progressPillVersion: PROPORTION_ENGINE_VERSION,
            steps: recorder.steps,
            answers: [],
            answerLatex: [],
            note: 'Nessuna soluzione accettabile: i valori trovati annullano un conseguente della proporzione.',
          };
        }

        return {
          original: canonicalOriginal,
          family: `proporzione-2-incognite-${property}`,
          selectedProperty: property,
          selectedPropertyLabel: propInfo.label,
          twoUnknowns: true,
          allowWrongAnswers,
          numericPathVersion: PROPORTION_ENGINE_VERSION,
          progressPillVersion: PROPORTION_ENGINE_VERSION,
          steps: recorder.steps,
          answers: [rText(uSol), rText(vSol)],
          answerLatex: [rLatex(uSol), rLatex(vSol)],
          solutionRows: [`${uVar} = ${rLatex(uSol)}`, `${vVar} = ${rLatex(vSol)}`],
        };
      }
    }
  }

  // Se è stata scelta comporre o scomporre e non si ricade nel caso puro x : y = A : B con somma/differenza,
  // guidiamo comunque lo studente ad applicare e calcolare comporre o scomporre (es. Problema 1)!
  if ((property === 'comporre' || property === 'scomporre') && !comporreAlreadyHandled) {
    const isComp = property === 'comporre';
    const previewL = isComp ? polyAdd(workTerms[0], workTerms[1]) : polySub(workTerms[0], workTerms[1]);
    const previewR = isComp ? polyAdd(workTerms[2], workTerms[3]) : polySub(workTerms[2], workTerms[3]);

    const scoreDenOption = (denL: PolyForm, denR: PolyForm): number => {
      if (polyIsZero(denL) || polyIsZero(denR)) return 999;
      const list = [previewL, denL, previewR, denR];
      const varCount = list.filter(t => !polyIsConst(t)).length;
      const multiCount = list.filter(
        t => (rIsZero(t.c0) ? 0 : 1) + t.terms.size > 1,
      ).length;
      return varCount * 10 + multiCount * 5;
    };

    const scoreFirstThird = scoreDenOption(workTerms[0], workTerms[2]);
    const scoreSecondFourth = scoreDenOption(workTerms[1], workTerms[3]);
    const allowedTargets: ComporreTarget[] = [];
    if (scoreFirstThird < 999) allowedTargets.push('first-third');
    if (scoreSecondFourth < 999) allowedTargets.push('second-fourth');

    if (!allowedTargets.length) {
      if (!allowWrongAnswers) {
        throw new Error(
          `Non è possibile applicare la ${propInfo.tableName.toLowerCase()} perché i conseguenti risulterebbero nulli.`,
        );
      }
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: `Con i risultati inseriti non è possibile applicare la ${propInfo.tableName.toLowerCase()} senza annullare un conseguente.`,
      };
    }

    const defaultUseFirstThird = scoreFirstThird < scoreSecondFourth;
    const compOutcome = emitGuidedComporreScomporreStep({
      workTerms,
      isComporre: isComp,
      allowedTargets,
      defaultUseFirstThird,
      varOrder: vars,
      recorder,
      pendingGuides,
      wrapCtx: sysLatex,
    });

    if (compOutcome.mode === 'custom-free') {
      const customDisps: [string, string, string, string] = [
        astToLatex(compOutcome.asts[0], undefined, true),
        astToLatex(compOutcome.asts[1], undefined, true),
        astToLatex(compOutcome.asts[2], undefined, true),
        astToLatex(compOutcome.asts[3], undefined, true),
      ];
      const customReduced: PolyForm[] = [];
      for (let i = 0; i < 4; i++) {
        const red = reduceTermAstToNormalForm({
          ast: compOutcome.asts[i],
          termLabel: termNames[i],
          renderSlotContext: slot => {
            const copy = [...customDisps] as [string, string, string, string];
            copy[i] = slot;
            return sysLatex(`${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`);
          },
          recorder,
          pendingGuides,
          varOrder: vars,
          isRatioSlotTop: true,
        });
        if (red.zeroDivError) {
          return {
            original: canonicalOriginal,
            family: `proporzione-2-incognite-${property}`,
            selectedProperty: property,
            selectedPropertyLabel: propInfo.label,
            twoUnknowns: true,
            allowWrongAnswers,
            numericPathVersion: PROPORTION_ENGINE_VERSION,
            progressPillVersion: PROPORTION_ENGINE_VERSION,
            steps: recorder.steps,
            answers: [],
            answerLatex: [],
            note: red.zeroDivError,
          };
        }
        customReduced.push(red.poly);
        customDisps[i] = red.finalSlotLatex;
      }
      workTerms = customReduced as [PolyForm, PolyForm, PolyForm, PolyForm];
    } else {
      const useFirstThird = compOutcome.useFirstThird;
      const denL = useFirstThird ? workTerms[0] : workTerms[1];
      const denR = useFirstThird ? workTerms[2] : workTerms[3];
      const signSym = isComp ? '+' : '-';
      const rawRightExpr = `\\left(${polyLatex(workTerms[2], vars)} ${signSym} ${polyRatioTermLatex(workTerms[3], vars)}\\right)`;

      const combL = combineTwoTermsForProperty({
        first: workTerms[0],
        second: workTerms[1],
        isComporre: isComp,
        varOrder: vars,
        sideLabel: 'primo rapporto',
        renderCombinedProportionCtx: slot =>
          sysLatex(
            `${slot} : ${polyRatioTermLatex(denL, vars)} = ${rawRightExpr} : ${polyRatioTermLatex(denR, vars)}`,
          ),
        recorder,
        pendingGuides,
      });

      const leftFinalDisp = polyRatioTermLatex(combL, vars);
      const combR = combineTwoTermsForProperty({
        first: workTerms[2],
        second: workTerms[3],
        isComporre: isComp,
        varOrder: vars,
        sideLabel: 'secondo rapporto',
        renderCombinedProportionCtx: slot =>
          sysLatex(
            `${leftFinalDisp} : ${polyRatioTermLatex(denL, vars)} = ${slot} : ${polyRatioTermLatex(denR, vars)}`,
          ),
        recorder,
        pendingGuides,
      });

      workTerms = [combL, denL, combR, denR];
    }
  }

  // Caso generale a 2 incognite: controlliamo il grado del prodotto incrociato T1 · T2 - T0 · T3
  const exactCrossDiff = polySub(polyMul(workTerms[1], workTerms[2]), polyMul(workTerms[0], workTerms[3]));
  if (polyMaxDegree(exactCrossDiff) > 1) {
    // Se i singoli termini sono di primo grado in (uVar, vVar), guidiamo lo studente ad esplicitare
    // un'incognita dalla seconda relazione e a sostituirla nella proporzione (es. Problema 1)!
    if (workTerms.some(t => polyMaxDegree(t) > 1)) {
      throw new Error(
        'Nella proporzione a due incognite i singoli termini hanno grado superiore al primo e portano a un’equazione di grado superiore al secondo non supportata.',
      );
    }

    let subVar: string;
    let keepVar: string;
    let subSlope: Rat;
    let subConst: Rat;
    if (!rIsZero(alpha) && (rEq(rAbs(alpha), R1) || rIsZero(beta) || !rEq(rAbs(beta), R1))) {
      subVar = uVar;
      keepVar = vVar;
      subSlope = rDiv(rNeg(beta), alpha);
      subConst = rDiv(gamma, alpha);
    } else {
      subVar = vVar;
      keepVar = uVar;
      subSlope = rDiv(rNeg(alpha), beta);
      subConst = rDiv(gamma, beta);
    }

    let subPoly: PolyForm = {
      c0: subConst,
      terms: rIsZero(subSlope) ? new Map() : new Map([[keepVar, subSlope]]),
    };
    let subExprLatex = polyLatex(subPoly, [keepVar]);

    const alreadyIsolated =
      (subVar === uVar && rEq(alpha, R1) && rIsZero(beta)) ||
      (subVar === vVar && rEq(beta, R1) && rIsZero(alpha));

    if (!alreadyIsolated) {
      const currPropForIso = formatFourPolyRatioLatex(workTerms, vars);
      const isoExpectedPlain = `${subVar} = ${polyPlainText(subPoly, [keepVar])}`;
      const isoSpec: ProportionRuleSpec = {
        kind: 'poly-result',
        expectedPoly: polyPlainText(subPoly, [keepVar]),
        lhsVar: subVar,
        varOrder: [keepVar],
      };
      const rawIsoUser = recorder.emitRuleBox({
        title: `Esplicitazione di ${subVar} dalla seconda relazione`,
        prompt: `Dalla seconda relazione ricava ${subVar} in funzione di ${keepVar} (scrivi ad esempio ${isoExpectedPlain}).`,
        operationLatex: condNormLatex,
        solvedLeftLatex: subVar,
        expectedText: isoExpectedPlain,
        ruleSpec: isoSpec,
        acceptUserText: makeRuleAcceptFn(recorder, isoSpec),
        contextTemplateLatex: renderSystem(currPropForIso, '@@RED@@'),
        buildBluePillLatex: userTxt => {
          const parsed = userTxt ? tryParsePolyInput(userTxt, subVar) : null;
          const chosenPoly = parsed ? parsed.poly : subPoly;
          return renderSystem(currPropForIso, `${subVar} = ${polyLatex(chosenPoly, [keepVar])}`);
        },
        guideBefore: pendingGuides.splice(0, pendingGuides.length),
        inputPlaceholder: `Esempio: ${isoExpectedPlain}`,
      });
      if (rawIsoUser && allowWrongAnswers) {
        const parsed = tryParsePolyInput(rawIsoUser, subVar);
        if (
          parsed &&
          polyMaxDegree(parsed.poly) <= 1 &&
          rIsZero(polyCoeff(parsed.poly, subVar))
        ) {
          subPoly = parsed.poly;
          subSlope = polyCoeff(subPoly, keepVar);
          subConst = subPoly.c0;
          subExprLatex = polyLatex(subPoly, [keepVar]);
        }
      }
    }

    const buildSubstitutedTermAst = (p: PolyForm): TermAst => {
      const cSub = polyCoeff(p, subVar);
      const cKeep = polyCoeff(p, keepVar);
      const c0 = p.c0;
      const items: { sign: '+' | '-'; node: TermAst }[] = [];
      if (!rIsZero(cKeep)) {
        items.push({
          sign: cKeep.n < 0n ? '-' : '+',
          node: polyFormToAst(polyVar(keepVar, rAbs(cKeep)), [keepVar]),
        });
      }
      if (!rIsZero(cSub)) {
        const absSub = rAbs(cSub);
        const subAstInner: TermAst = {
          kind: 'paren',
          child: polyFormToAst(subPoly, [keepVar]),
        };
        const subFactorNode: TermAst = rEq(absSub, R1)
          ? subAstInner
          : {
              kind: 'mul',
              factors: [
                { op: '*', node: polyFormToAst(polyConst(absSub), [keepVar]) },
                { op: '*', node: subAstInner },
              ],
            };
        items.push({ sign: cSub.n < 0n ? '-' : '+', node: subFactorNode });
      }
      if (!rIsZero(c0)) {
        items.push({
          sign: c0.n < 0n ? '-' : '+',
          node: polyFormToAst(polyConst(rAbs(c0)), [keepVar]),
        });
      }
      if (!items.length) return polyFormToAst(polyConst(R0), [keepVar]);
      if (items.length === 1 && items[0].sign === '+') return items[0].node;
      return { kind: 'add', items };
    };

    let subAsts = workTerms.map(buildSubstitutedTermAst) as [TermAst, TermAst, TermAst, TermAst];
    const expectedSubPolys = subAsts.map(evaluateAstExact) as [PolyForm, PolyForm, PolyForm, PolyForm];
    const subSlotDisps: [string, string, string, string] = [
      astToLatex(subAsts[0], undefined, true),
      astToLatex(subAsts[1], undefined, true),
      astToLatex(subAsts[2], undefined, true),
      astToLatex(subAsts[3], undefined, true),
    ];

    const currPropBeforeSub = formatFourPolyRatioLatex(workTerms, vars);
    const expectedSubPropPlain = formatFourPolysProportionPlain(expectedSubPolys, [keepVar]);
    const subPropSpec: ProportionRuleSpec = {
      kind: 'substitute-proportion',
      expectedTerms: serializeFourPolys(expectedSubPolys, [keepVar]),
      subVar,
      keepVar,
    };

    const rawSubPropUser = recorder.emitRuleBox({
      title: `Sostituzione di ${subVar} nella proporzione`,
      prompt: `Sostituisci al posto di ${subVar} l’espressione ${subExprLatex.replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2')} nella proporzione (tra parentesi se composta), così da avere la sola incognita ${keepVar}.`,
      operationLatex: currPropBeforeSub,
      expectedText: expectedSubPropPlain,
      ruleSpec: subPropSpec,
      acceptUserText: makeRuleAcceptFn(recorder, subPropSpec),
      formulaLabel: 'RELAZIONE DA SOSTITUIRE',
      formula: `${subVar} = ${subExprLatex}`,
      contextTemplateLatex: renderSystem('@@RED@@', `${subVar} = ${subExprLatex}`),
      buildBluePillLatex: userTxt => {
        if (userTxt) {
          const pp = tryParseFourTermProportion(userTxt);
          if (pp.ok) {
            return `${astToLatex(pp.data.asts[0], undefined, true)} : ${astToLatex(pp.data.asts[1], undefined, true)} = ${astToLatex(pp.data.asts[2], undefined, true)} : ${astToLatex(pp.data.asts[3], undefined, true)}`;
          }
        }
        return `${subSlotDisps[0]} : ${subSlotDisps[1]} = ${subSlotDisps[2]} : ${subSlotDisps[3]}`;
      },
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      inputPlaceholder: `Esempio: ${expectedSubPropPlain}`,
    });

    let usedCustomSubProp = false;
    if (rawSubPropUser && allowWrongAnswers) {
      const pp = tryParseFourTermProportion(rawSubPropUser);
      if (pp.ok && pp.data.polys.every(p => rIsZero(polyCoeff(p, subVar)))) {
        subAsts = pp.data.asts;
        subSlotDisps[0] = astToLatex(subAsts[0], undefined, true);
        subSlotDisps[1] = astToLatex(subAsts[1], undefined, true);
        subSlotDisps[2] = astToLatex(subAsts[2], undefined, true);
        subSlotDisps[3] = astToLatex(subAsts[3], undefined, true);
        usedCustomSubProp = true;
      }
    }

    const subTerms: PolyForm[] = [];
    for (let i = 0; i < 4; i++) {
      if (!usedCustomSubProp) {
        const cSub = polyCoeff(workTerms[i], subVar);
        if (rIsZero(cSub)) {
          subTerms.push(workTerms[i]);
          subSlotDisps[i] = polyRatioTermLatex(workTerms[i], [keepVar]);
          continue;
        }
        if (rEq(cSub, R1) && rIsZero(workTerms[i].c0) && rIsZero(polyCoeff(workTerms[i], keepVar))) {
          subTerms.push(subPoly);
          subSlotDisps[i] = polyRatioTermLatex(subPoly, [keepVar]);
          continue;
        }
      }
      const redSub = reduceTermAstToNormalForm({
        ast: subAsts[i],
        termLabel: `${termNames[i]} dopo sostituzione`,
        renderSlotContext: slot => {
          const copy = [...subSlotDisps] as [string, string, string, string];
          copy[i] = slot;
          return `${copy[0]} : ${copy[1]} = ${copy[2]} : ${copy[3]}`;
        },
        recorder,
        pendingGuides,
        varOrder: [keepVar],
        isRatioSlotTop: true,
      });
      if (redSub.zeroDivError) {
        return {
          original: canonicalOriginal,
          family: `proporzione-2-incognite-${property}`,
          selectedProperty: property,
          selectedPropertyLabel: propInfo.label,
          twoUnknowns: true,
          allowWrongAnswers,
          numericPathVersion: PROPORTION_ENGINE_VERSION,
          progressPillVersion: PROPORTION_ENGINE_VERSION,
          steps: recorder.steps,
          answers: [],
          answerLatex: [],
          note: redSub.zeroDivError,
        };
      }
      subTerms.push(redSub.poly);
      subSlotDisps[i] = redSub.finalSlotLatex;
    }

    const oneVarTerms = subTerms as [PolyForm, PolyForm, PolyForm, PolyForm];
    const substPolyOneVar = (orig: PolyForm): PolyForm => {
      const cS = polyCoeff(orig, subVar);
      const cK = polyCoeff(orig, keepVar);
      const base = { c0: orig.c0, terms: rIsZero(cK) ? new Map<string, Rat>() : new Map([[keepVar, cK]]) };
      return rIsZero(cS) ? base : polyAdd(base, polyScale(subPoly, cS));
    };

    const ceCollect = collectForbiddenValuesOneUnknown(
      [oneVarTerms[1], oneVarTerms[3], substPolyOneVar(exactInitialTerms[1]), substPolyOneVar(exactInitialTerms[3])],
      keepVar,
    );
    if (ceCollect.zeroConstFound && !allowWrongAnswers) {
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: 'Dopo la sostituzione uno dei conseguenti della proporzione risulta uguale a zero.',
      };
    }

    const oneSolved = solveCrossMultipliedOneUnknown({
      terms: oneVarTerms,
      varName: keepVar,
      ceForbidden: ceCollect.forbidden,
      recorder,
      pendingGuides,
      allowWrongAnswers,
    });

    if (oneSolved.note || !oneSolved.rootsRat?.length) {
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: oneSolved.note ?? 'La proporzione non ammette soluzioni razionali.',
      };
    }

    const keepRoots = oneSolved.rootsRat;
    const pairs: { u: Rat; v: Rat }[] = [];

    for (let idx = 0; idx < keepRoots.length; idx++) {
      const kVal = keepRoots[idx];
      const suffix = keepRoots.length > 1 ? `_${idx + 1}` : '';
      const subLabel = keepRoots.length > 1 ? `${subVar}${idx === 0 ? '₁' : '₂'}` : subVar;
      const keepLabel = keepRoots.length > 1 ? `${keepVar}${idx === 0 ? '₁' : '₂'}` : keepVar;

      pendingGuides.push({
        text: `Sostituisco ${keepLabel} = ${rText(kVal)} nella relazione ${subVar} = ${subExprLatex} per ricavare ${subLabel}:`,
        latex: `${subVar}${suffix} = ${rEq(subSlope, R1) ? rLatex(kVal) : rIsZero(subSlope) ? '0' : `${rAtomLatex(subSlope)} \\cdot ${rAtomLatex(kVal)}`}${
          rIsZero(subConst) ? '' : subConst.n < 0n ? ` - ${rLatex(rAbs(subConst))}` : ` + ${rLatex(subConst)}`
        }`,
      });

      let scaledPart = rMul(subSlope, kVal);
      if (!rIsZero(subSlope) && !rEq(subSlope, R1)) {
        const opMul = mulOperationLatex(subSlope, kVal);
        const restConstLat = rIsZero(subConst)
          ? ''
          : subConst.n < 0n
            ? ` - ${rLatex(rAbs(subConst))}`
            : ` + ${rLatex(subConst)}`;
        scaledPart = recorder.emitRatBox({
          title: rIsZero(subConst) ? `Calcolo di ${subLabel}` : `Prodotto in ${subLabel}`,
          prompt: `Moltiplico ${rText(subSlope)} per ${rText(kVal)}.`,
          operationLatex: opMul,
          ...(rIsZero(subConst) ? { solvedLeftLatex: `${subVar}${suffix}` } : {}),
          expectedRat: rMul(subSlope, kVal),
          contextTemplateLatex: `${subVar}${suffix} = @@RED@@${restConstLat}`,
          buildBluePillLatex: r =>
            rIsZero(subConst)
              ? `\\begin{cases}${subVar}${suffix} = ${rLatex(r)}\\\\${keepVar}${suffix} = ${rLatex(kVal)}\\end{cases}`
              : `${subVar}${suffix} = ${rLatex(r)}${restConstLat}`,
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
        });
      }

      let subVal = rAdd(scaledPart, subConst);
      if (!rIsZero(subConst)) {
        const { opLatex: sumOp, isFracSum: isF } = sumOperationLatex(scaledPart, subConst, false);
        subVal = recorder.emitRatBox({
          title: `Calcolo di ${subLabel}`,
          prompt: `Eseguo la somma per ottenere ${subLabel}.`,
          operationLatex: sumOp,
          solvedLeftLatex: `${subVar}${suffix}`,
          expectedRat: rAdd(scaledPart, subConst),
          contextTemplateLatex: `${subVar}${suffix} = @@RED@@`,
          buildBluePillLatex: r =>
            `\\begin{cases}${subVar}${suffix} = ${rLatex(r)}\\\\${keepVar}${suffix} = ${rLatex(kVal)}\\end{cases}`,
          guideBefore: pendingGuides.splice(0, pendingGuides.length),
          fractionSum: isF,
        });
      } else if (rEq(subSlope, R1)) {
        subVal = kVal;
      }

      const uVal = subVar === uVar ? subVal : kVal;
      const vVal = subVar === uVar ? kVal : subVal;
      pairs.push({ u: uVal, v: vVal });
    }

    const evalTwoPair = (t: PolyForm, p: { u: Rat; v: Rat }): Rat =>
      rAdd(t.c0, rAdd(rMul(polyCoeff(t, uVar), p.u), rMul(polyCoeff(t, vVar), p.v)));

    const validPairs = allowWrongAnswers
      ? pairs
      : pairs.filter(
          p => !rIsZero(evalTwoPair(exactInitialTerms[1], p)) && !rIsZero(evalTwoPair(exactInitialTerms[3], p)),
        );

    if (!validPairs.length) {
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: 'Nessuna soluzione accettabile: le coppie trovate annullano un conseguente della proporzione.',
      };
    }

    if (validPairs.length === 1) {
      const only = validPairs[0];
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [rText(only.u), rText(only.v)],
        answerLatex: [rLatex(only.u), rLatex(only.v)],
        solutionRows: [`${uVar} = ${rLatex(only.u)}`, `${vVar} = ${rLatex(only.v)}`],
      };
    }

    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: validPairs.flatMap(p => [rText(p.u), rText(p.v)]),
      answerLatex: validPairs.flatMap(p => [rLatex(p.u), rLatex(p.v)]),
      solutionRows: validPairs.map(
        (p, i) => `${uVar}_{${i + 1}} = ${rLatex(p.u)}, \\quad ${vVar}_{${i + 1}} = ${rLatex(p.v)}`,
      ),
    };
  }

  const rawCross = `${polyRatioTermLatex(workTerms[1], vars)} \\cdot ${polyRatioTermLatex(workTerms[2], vars)} = ${polyRatioTermLatex(workTerms[0], vars)} \\cdot ${polyRatioTermLatex(workTerms[3], vars)}`;
  const swappedRawCross = `${polyRatioTermLatex(workTerms[0], vars)} \\cdot ${polyRatioTermLatex(workTerms[3], vars)} = ${polyRatioTermLatex(workTerms[1], vars)} \\cdot ${polyRatioTermLatex(workTerms[2], vars)}`;
  const expectedTwoFondPlain = formatFondamentaleExpectedPlain(workTerms, vars);
  const twoFondSpec: ProportionRuleSpec = {
    kind: 'apply-fondamentale',
    sourceTerms: serializeFourPolys(workTerms, vars),
    varOrder: vars,
  };

  const rawTwoFondUser = recorder.emitRuleBox({
    title: 'Applicazione della proprietà fondamentale',
    prompt:
      'Applica la proprietà fondamentale: prodotto dei medi uguale prodotto degli estremi (B · C = A · D), senza fare ancora i conti.',
    operationLatex: formatFourPolyRatioLatex(workTerms, vars),
    expectedText: expectedTwoFondPlain,
    ruleSpec: twoFondSpec,
    acceptUserText: makeRuleAcceptFn(recorder, twoFondSpec),
    formulaLabel: 'PROPRIETÀ FONDAMENTALE',
    formula: 'A : B = C : D \\;\\Longrightarrow\\; B \\cdot C = A \\cdot D',
    contextTemplateLatex: sysLatex('@@RED@@'),
    buildBluePillLatex: userTxt => {
      if (userTxt) {
        const vRes = validateProportionRuleSpec(twoFondSpec, userTxt);
        if (vRes.verdict === 'correct') {
          return sysLatex(vRes.swappedSides ? swappedRawCross : rawCross);
        }
        const eqSides = tryParseEqualitySides(userTxt);
        if (eqSides) {
          return sysLatex(
            `${astToLatex(eqSides.astL, undefined, false)} = ${astToLatex(eqSides.astR, undefined, false)}`,
          );
        }
      }
      return sysLatex(rawCross);
    },
    guideBefore: pendingGuides.splice(0, pendingGuides.length),
    inputPlaceholder: `Esempio: ${expectedTwoFondPlain}`,
  });

  const defaultMediAst: TermAst = {
    kind: 'mul',
    factors: [
      { op: '*', node: polyFormToAst(workTerms[1], vars) },
      { op: '*', node: polyFormToAst(workTerms[2], vars) },
    ],
  };
  const defaultEstremiAst: TermAst = {
    kind: 'mul',
    factors: [
      { op: '*', node: polyFormToAst(workTerms[0], vars) },
      { op: '*', node: polyFormToAst(workTerms[3], vars) },
    ],
  };

  let mediAst: TermAst = defaultMediAst;
  let estremiAst: TermAst = defaultEstremiAst;
  if (rawTwoFondUser) {
    const vRes = validateProportionRuleSpec(twoFondSpec, rawTwoFondUser);
    if (vRes.verdict === 'correct' && vRes.swappedSides) {
      mediAst = defaultEstremiAst;
      estremiAst = defaultMediAst;
    } else if (allowWrongAnswers && vRes.verdict !== 'correct') {
      const eqSides = tryParseEqualitySides(rawTwoFondUser);
      if (eqSides && polyMaxDegree(polySub(eqSides.polyL, eqSides.polyR)) <= 1) {
        mediAst = eqSides.astL;
        estremiAst = eqSides.astR;
      }
    }
  }

  let crossRDisp = astToLatex(estremiAst, undefined, false);
  const redMedi = reduceTermAstToNormalForm({
    ast: mediAst,
    termLabel: 'prodotto dei medi',
    renderSlotContext: slot => sysLatex(`${slot} = ${crossRDisp}`),
    recorder,
    pendingGuides,
    varOrder: vars,
    isRatioSlotTop: false,
  });
  const mediL = redMedi.poly;
  const crossLDisp = polyLatex(mediL, vars);

  const redEstremi = reduceTermAstToNormalForm({
    ast: estremiAst,
    termLabel: 'prodotto degli estremi',
    renderSlotContext: slot => sysLatex(`${crossLDisp} = ${slot}`),
    recorder,
    pendingGuides,
    varOrder: vars,
    isRatioSlotTop: false,
  });
  const estremiR = redEstremi.poly;

  const pU = rSub(polyCoeff(mediL, uVar), polyCoeff(estremiR, uVar));
  const pV = rSub(polyCoeff(mediL, vVar), polyCoeff(estremiR, vVar));
  const pGamma = rSub(estremiR.c0, mediL.c0);

  // Sistema 2x2:
  // (1) pU * u + pV * v = pGamma
  // (2) alpha * u + beta * v = gamma
  const det = rSub(rMul(pU, beta), rMul(pV, alpha));
  const detU = rSub(rMul(pGamma, beta), rMul(pV, gamma));
  const detV = rSub(rMul(pU, gamma), rMul(pGamma, alpha));

  if (rIsZero(det)) {
    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note:
        rIsZero(detU) && rIsZero(detV)
          ? 'Il sistema associato alla proporzione è indeterminato (infinite coppie di soluzioni).'
          : 'Il sistema associato alla proporzione è impossibile (nessuna soluzione).',
    };
  }

  let uSol: Rat;
  let vSol: Rat;

  if (rIsZero(pGamma) && !rIsZero(pU) && !rIsZero(pV)) {
    const ratioK = rDiv(rNeg(pV), pU);
    pendingGuides.push({
      text: `Dall’uguaglianza dei prodotti esprimo ${uVar} in funzione di ${vVar} e sostituisco nella seconda relazione:`,
      latex: `${uVar} = ${rLatex(ratioK)}${vVar} \\;\\Longrightarrow\\; ${rAtomLatex(alpha)} \\cdot \\left(${rLatex(ratioK)}${vVar}\\right) + ${rAtomLatex(beta)}${vVar} = ${rLatex(gamma)}`,
    });

    const expectedCoeffV = rAdd(rMul(alpha, ratioK), beta);
    const { opLatex: sumCoeffOp, isFracSum: fracCoeff } = sumOperationLatex(rMul(alpha, ratioK), beta, false);
    const coeffV = recorder.emitRatBox({
      title: `Coefficiente di ${vVar}`,
      prompt: `Calcolo il coefficiente complessivo di ${vVar} dopo la sostituzione.`,
      operationLatex: sumCoeffOp,
      expectedRat: expectedCoeffV,
      contextTemplateLatex: `\\left(@@RED@@\\right)${vVar} = ${rLatex(gamma)}`,
      buildBluePillLatex: r => `${polyLatex(polyVar(vVar, r), vars)} = ${rLatex(gamma)}`,
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      fractionSum: fracCoeff,
    });

    if (rIsZero(coeffV)) {
      return {
        original: canonicalOriginal,
        family: `proporzione-2-incognite-${property}`,
        selectedProperty: property,
        selectedPropertyLabel: propInfo.label,
        twoUnknowns: true,
        allowWrongAnswers,
        numericPathVersion: PROPORTION_ENGINE_VERSION,
        progressPillVersion: PROPORTION_ENGINE_VERSION,
        steps: recorder.steps,
        answers: [],
        answerLatex: [],
        note: `Con il coefficiente zero inserito per ${vVar}, non è possibile dividere per ricavare ${vVar}.`,
      };
    }

    const expectedVSol = rDiv(gamma, coeffV);
    if (!rEq(coeffV, R1)) {
      const { opLatex: divVOp, requireReduced } = divOperationLatex(gamma, coeffV);
      vSol = recorder.emitRatBox({
        title: `Calcolo di ${vVar}`,
        prompt: `Divido ${rText(gamma)} per il coefficiente di ${vVar} e riduco ai minimi termini.`,
        operationLatex: divVOp,
        solvedLeftLatex: vVar,
        expectedRat: expectedVSol,
        contextTemplateLatex: `${vVar} = @@RED@@`,
        buildBluePillLatex: r => `${vVar} = ${rLatex(r)}`,
        requireReduced,
      });
    } else {
      vSol = expectedVSol;
    }

    const expectedUSol = rMul(ratioK, vSol);
    const opU = mulOperationLatex(ratioK, vSol);
    uSol = recorder.emitRatBox({
      title: `Calcolo di ${uVar}`,
      prompt: `Sostituisco ${vVar} = ${rText(vSol)} nella relazione ${uVar} = (${rText(ratioK)})·${vVar}.`,
      operationLatex: opU,
      solvedLeftLatex: uVar,
      expectedRat: expectedUSol,
      contextTemplateLatex: `\\begin{cases}${uVar} = @@RED@@\\\\${vVar} = ${rLatex(vSol)}\\end{cases}`,
      buildBluePillLatex: r => `\\begin{cases}${uVar} = ${rLatex(r)}\\\\${vVar} = ${rLatex(vSol)}\\end{cases}`,
    });
  } else {
    const eq1Map = new Map<string, Rat>();
    if (!rIsZero(pU)) eq1Map.set(uVar, pU);
    if (!rIsZero(pV)) eq1Map.set(vVar, pV);
    pendingGuides.push({
      text: `Risolvo il sistema lineare nelle due incognite ${uVar} e ${vVar}:`,
      latex: sysLatex(`${polyLatex({ c0: R0, terms: eq1Map }, vars)} = ${rLatex(pGamma)}`),
    });

    const expectedUSol = rDiv(detU, det);
    const { opLatex: opU, requireReduced: reqU } = divOperationLatex(detU, det);
    uSol = recorder.emitRatBox({
      title: `Calcolo di ${uVar}`,
      prompt: `Calcolo il valore della prima incognita ${uVar}.`,
      operationLatex:
        `${rAtomLatex(pGamma)} \\cdot ${rAtomLatex(beta)} - ${rAtomLatex(pV)} \\cdot ${rAtomLatex(gamma)}` !==
        `${rLatex(detU)}`
          ? `\\dfrac{${rAtomLatex(pGamma)} \\cdot ${rAtomLatex(beta)} - ${rAtomLatex(pV)} \\cdot ${rAtomLatex(gamma)}}{${rLatex(det)}}`
          : opU,
      solvedLeftLatex: uVar,
      expectedRat: expectedUSol,
      contextTemplateLatex: `${uVar} = @@RED@@`,
      buildBluePillLatex: r => `${uVar} = ${rLatex(r)}`,
      guideBefore: pendingGuides.splice(0, pendingGuides.length),
      requireReduced: reqU,
    });

    // Ricaviamo la seconda incognita sostituendo uSol nella relazione con coefficiente non nullo
    const useSecondEq = !rIsZero(beta);
    const eqCoeffU = useSecondEq ? alpha : pU;
    const eqCoeffV = useSecondEq ? beta : pV;
    const eqRhs = useSecondEq ? gamma : pGamma;
    const expectedSubRhs = rSub(eqRhs, rMul(eqCoeffU, uSol));
    const expectedVSol = rDiv(expectedSubRhs, eqCoeffV);
    const { opLatex: opV, requireReduced: reqV } = divOperationLatex(expectedSubRhs, eqCoeffV);
    const fullExprV = rEq(eqCoeffV, R1)
      ? `${rLatex(eqRhs)} - ${rAtomLatex(rMul(eqCoeffU, uSol))}`
      : `\\dfrac{${rLatex(eqRhs)} - ${rAtomLatex(eqCoeffU)} \\cdot ${rAtomLatex(uSol)}}{${rLatex(eqCoeffV)}}`;

    vSol = recorder.emitRatBox({
      title: `Calcolo di ${vVar}`,
      prompt: `Sostituisco ${uVar} = ${rText(uSol)} e calcolo il valore della seconda incognita ${vVar}.`,
      operationLatex: rIsZero(eqCoeffU) ? opV : fullExprV,
      solvedLeftLatex: vVar,
      expectedRat: expectedVSol,
      contextTemplateLatex: `\\begin{cases}${uVar} = ${rLatex(uSol)}\\\\${vVar} = @@RED@@\\end{cases}`,
      buildBluePillLatex: r => `\\begin{cases}${uVar} = ${rLatex(uSol)}\\\\${vVar} = ${rLatex(r)}\\end{cases}`,
      requireReduced: reqV,
    });
  }

  const evalTwo = (t: PolyForm): Rat =>
    rAdd(t.c0, rAdd(rMul(polyCoeff(t, uVar), uSol), rMul(polyCoeff(t, vVar), vSol)));
  if (!allowWrongAnswers && (rIsZero(evalTwo(exactInitialTerms[1])) || rIsZero(evalTwo(exactInitialTerms[3])))) {
    return {
      original: canonicalOriginal,
      family: `proporzione-2-incognite-${property}`,
      selectedProperty: property,
      selectedPropertyLabel: propInfo.label,
      twoUnknowns: true,
      allowWrongAnswers,
      numericPathVersion: PROPORTION_ENGINE_VERSION,
      progressPillVersion: PROPORTION_ENGINE_VERSION,
      steps: recorder.steps,
      answers: [],
      answerLatex: [],
      note: 'Nessuna soluzione accettabile: i valori trovati annullano un conseguente della proporzione.',
    };
  }

  return {
    original: canonicalOriginal,
    family: `proporzione-2-incognite-${property}`,
    selectedProperty: property,
    selectedPropertyLabel: propInfo.label,
    twoUnknowns: true,
    allowWrongAnswers,
    numericPathVersion: PROPORTION_ENGINE_VERSION,
    progressPillVersion: PROPORTION_ENGINE_VERSION,
    steps: recorder.steps,
    answers: [rText(uSol), rText(vSol)],
    answerLatex: [rLatex(uSol), rLatex(vSol)],
    solutionRows: [`${uVar} = ${rLatex(uSol)}`, `${vVar} = ${rLatex(vSol)}`],
  };
}

// ============================================================================
// 7. Entrypoint pubblico: buildProportion + pillole pre-box e blu
// ============================================================================
export function buildProportion(
  rawInput: string,
  property: ProportionProperty = 'fondamentale',
  options?: ProportionBuildOptions,
): ProportionExercise {
  const allowWrongAnswers = Boolean(options?.allowWrongAnswers);
  const customAnswers = options?.customAnswers ?? options?.userValues ?? [];

  const parsedStruct = parseProportionStructure(rawInput);
  const termAsts = parsedStruct.rawTerms.map(t => parseTermAst(t)) as [
    TermAst,
    TermAst,
    TermAst,
    TermAst,
  ];

  const varSet = new Set<string>();
  for (const ast of termAsts) collectAstVariables(ast, varSet);

  let condLeftAst: TermAst | undefined;
  let condRightAst: TermAst | undefined;
  if (parsedStruct.extraCondition) {
    condLeftAst = parseTermAst(parsedStruct.extraCondition.rawLeft);
    condRightAst = parseTermAst(parsedStruct.extraCondition.rawRight);
    collectAstVariables(condLeftAst, varSet);
    collectAstVariables(condRightAst, varSet);
  }

  // Validiamo anche i termini con evaluateAstExact per segnalare subito eventuali radici non razionali interne o div per 0
  for (const ast of termAsts) evaluateAstExact(ast);
  if (condLeftAst) evaluateAstExact(condLeftAst);
  if (condRightAst) evaluateAstExact(condRightAst);

  const vars = [...varSet].sort();
  if (vars.length === 0) {
    throw new Error(
      'Nella proporzione inserita non compare alcuna incognita: scrivi una proporzione con una o due incognite (per esempio 3 : x = 6 : 8 oppure x : y = 3 : 5; x + y = 24).',
    );
  }
  if (vars.length > 2) {
    throw new Error('Questa calcolatrice risolve proporzioni con una oppure due incognite (es. x oppure x e y).');
  }

  if (vars.length === 2 && !parsedStruct.extraCondition) {
    throw new Error(
      `Hai inserito una proporzione con due incognite (${vars[0]} e ${vars[1]}): aggiungi dopo il punto e virgola (;) la loro somma, differenza o relazione lineare, per esempio ${vars[0]} : ${vars[1]} = 3 : 5; ${vars[0]} + ${vars[1]} = 24.`,
    );
  }
  if (vars.length === 1 && parsedStruct.extraCondition) {
    throw new Error(
      `La proporzione contiene una sola incognita (${vars[0]}): rimuovi la seconda uguaglianza dopo il punto e virgola oppure usa due incognite distinte (es. x e y).`,
    );
  }

  const runCore = (allowWrong: boolean, answersList: string[]) => {
    if (vars.length === 1) {
      return buildOneUnknownProportion({
        canonicalOriginal: parsedStruct.canonicalOriginal,
        termAsts,
        varName: vars[0],
        property,
        fromFractionRatioForm: parsedStruct.fromFractionRatioForm,
        allowWrongAnswers: allowWrong,
        customAnswers: answersList,
      });
    }
    return buildTwoUnknownsProportion({
      canonicalOriginal: parsedStruct.canonicalOriginal,
      termAsts,
      condLeftAst: condLeftAst!,
      condRightAst: condRightAst!,
      vars: [vars[0], vars[1]],
      property,
      fromFractionRatioForm: parsedStruct.fromFractionRatioForm,
      allowWrongAnswers: allowWrong,
      customAnswers: answersList,
    });
  };

  const built = runCore(allowWrongAnswers, customAnswers);
  const initialStepsCount =
    typeof options?.initialStepsCount === 'number'
      ? options.initialStepsCount
      : allowWrongAnswers && customAnswers.length > 0
        ? runCore(false, []).steps.length
        : built.steps.length;

  return {
    ...built,
    initialStepsCount,
    ...(options?.problemText?.trim() ? { problemText: options.problemText.trim() } : {}),
    ...(options?.aiExplanation?.trim() ? { aiExplanation: options.aiExplanation.trim() } : {}),
  };
}

/** Pillole pre-calcolo (rosse) per tutti i box di un ProportionExercise. */
export function buildProportionPreBoxPills(exercise: ProportionExercise): PreBoxHighlightPill[] {
  return exercise.steps.map(step => {
    if (step.preBoxPill) return step.preBoxPill;
    const op = step.operationLatex || equationToLatex(exercise.original);
    return { plain: op, highlighted: wrapRedLatex(op) };
  });
}

/** Pillole post-conferma (blu) per tutti i box di un ProportionExercise. */
export function buildProportionBluePills(
  exercise: ProportionExercise,
  answers?: { value: string }[],
): string[] {
  return exercise.steps.map((step, idx) => {
    const written = answers?.[idx]?.value;
    if (step.fractionSum && step.fractionProgressTemplateLatex && written) {
      return step.fractionProgressTemplateLatex.replace(FRACTION_RESULT_TOKEN, equationToLatex(written));
    }
    return step.bluePillLatex || step.equationProgressLatex || step.progressLatex || equationToLatex(exercise.original);
  });
}

/** Controlla che ogni singolo box dell'esercizio abbia risposta attesa autocoerente con il proprio validatore. */
export function verifyProportionStepsSelfConsistent(exercise: ProportionExercise): boolean {
  return exercise.steps.every(step =>
    step.ruleSpec
      ? validateProportionRuleSpec(step.ruleSpec, step.expected).verdict === 'correct'
      : numericAnswer(step.expected, step.expected) === 'correct',
  );
}

/** Confronta l'esito finale ottenuto dall'utente (anche in modalità a risposta libera)
 * con l'esito matematico esatto di riferimento. */
export function compareProportionFinalOutcome(
  actual: ProportionExercise,
  reference: ProportionExercise,
): boolean {
  if (reference.note || actual.note) {
    if (!reference.note || !actual.note) return false;
    const norm = (s: string) => s.toLowerCase();
    if (norm(reference.note).includes('indeterminata') && norm(actual.note).includes('indeterminata')) {
      return true;
    }
    if (
      (norm(reference.note).includes('impossibile') || norm(reference.note).includes('zero')) &&
      (norm(actual.note).includes('impossibile') || norm(actual.note).includes('zero'))
    ) {
      return true;
    }
    return actual.note === reference.note;
  }
  if (actual.answers.length !== reference.answers.length || reference.answers.length === 0) {
    return false;
  }
  if (reference.twoUnknowns && reference.answers.length === 4) {
    const eqPair = (a0: string, a1: string, b0: string, b1: string) =>
      numericAnswer(a0, b0) === 'correct' && numericAnswer(a1, b1) === 'correct';
    const direct =
      eqPair(actual.answers[0], actual.answers[1], reference.answers[0], reference.answers[1]) &&
      eqPair(actual.answers[2], actual.answers[3], reference.answers[2], reference.answers[3]);
    const swapped =
      eqPair(actual.answers[0], actual.answers[1], reference.answers[2], reference.answers[3]) &&
      eqPair(actual.answers[2], actual.answers[3], reference.answers[0], reference.answers[1]);
    return direct || swapped;
  }
  if (reference.twoUnknowns || reference.answers.length === 1) {
    return reference.answers.every(
      (refVal, idx) => numericAnswer(actual.answers[idx] ?? '', refVal) === 'correct',
    );
  }
  if (reference.answers.length === 2) {
    const direct =
      numericAnswer(actual.answers[0], reference.answers[0]) === 'correct' &&
      numericAnswer(actual.answers[1], reference.answers[1]) === 'correct';
    const swapped =
      numericAnswer(actual.answers[0], reference.answers[1]) === 'correct' &&
      numericAnswer(actual.answers[1], reference.answers[0]) === 'correct';
    return direct || swapped;
  }
  return false;
}
