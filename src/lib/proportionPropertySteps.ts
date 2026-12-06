/**
 * proportionPropertySteps.ts — Specifiche serializzabili in JSON e validazione
 * deterministica esatta per i box della Pagina 3 che guidano lo studente
 * all'APPLICAZIONE delle proprietà delle proporzioni (fondamentale, invertire,
 * permutare, comporre, scomporre) e alle sostituzioni algebriche intermedie,
 * senza mai applicare le proprietà automaticamente al posto dell'utente.
 */

import { numericAnswer } from './equazioni';
import { normalizeKeyboardNotation } from './keyboardNotation';
import {
  bigAbs,
  canAcceptFreeNumericInput,
  evaluateAstExact,
  monomialDegree,
  parseTermAst,
  parseUserRatValue,
  polyAdd,
  polyCoeff,
  polyConst,
  polyIsConst,
  polyIsZero,
  polyMul,
  polySub,
  R0,
  R1,
  rAbs,
  rDiv,
  rEq,
  rIsZero,
  RM1,
  rMul,
  rText,
  type PolyForm,
  type Rat,
  type TermAst,
} from './proportionAst';

export type PermutareVariant = 'medi' | 'estremi' | 'entrambi';
export type ComporreTarget = 'first-third' | 'second-fourth';
export type FondamentaleMode = 'equality' | 'isolated';

export type ProportionRuleSpec =
  | {
      kind: 'rewrite-fraction-proportion';
      terms: [string, string, string, string];
      varOrder: string[];
    }
  | {
      kind: 'apply-invertire';
      sourceTerms: [string, string, string, string];
      varOrder: string[];
    }
  | {
      kind: 'apply-permutare';
      sourceTerms: [string, string, string, string];
      allowedVariants: PermutareVariant[];
      varOrder: string[];
    }
  | {
      kind: 'apply-comporre-scomporre';
      sourceTerms: [string, string, string, string];
      isComporre: boolean;
      allowedTargets: ComporreTarget[];
      varOrder: string[];
    }
  | {
      kind: 'apply-fondamentale';
      sourceTerms: [string, string, string, string];
      varOrder: string[];
      singleUnknownSlot?: 0 | 1 | 2 | 3;
    }
  | {
      kind: 'substitute-sum-diff';
      expectedValue: string;
      fullSubstitutedProportion: string;
      varOrder: string[];
    }
  | {
      kind: 'poly-result';
      expectedPoly: string;
      lhsVar?: string;
      varOrder: string[];
    }
  | {
      kind: 'substitute-proportion';
      expectedTerms: [string, string, string, string];
      subVar: string;
      keepVar: string;
    };

export type RuleValidationResult = {
  verdict: 'correct' | 'incomplete' | 'wrong' | 'unverifiable';
  feedback?: string;
  permutareVariant?: PermutareVariant;
  comporreTarget?: ComporreTarget;
  fondamentaleMode?: FondamentaleMode;
  swappedSides?: boolean;
};

// ============================================================================
// 1. Uguaglianza e serializzazione canonica tra PolyForm
// ============================================================================
export function polyEq(a: PolyForm, b: PolyForm): boolean {
  if (!rEq(a.c0, b.c0)) return false;
  if (a.terms.size !== b.terms.size) return false;
  for (const [k, v] of a.terms) {
    const bv = b.terms.get(k);
    if (!bv || !rEq(v, bv)) return false;
  }
  return true;
}

export function polyItemCount(p: PolyForm): number {
  return (rIsZero(p.c0) ? 0 : 1) + p.terms.size;
}

function monomialKeyPlain(key: string): string {
  if (!key) return '';
  return key
    .split('*')
    .map(part => {
      const [v, expStr] = part.split('^');
      return expStr ? `${v}^${expStr}` : v;
    })
    .join('*');
}

function ratCoeffPlain(absC: Rat, keyPlain: string): string {
  if (!keyPlain) return rText(absC);
  if (rEq(absC, R1)) return keyPlain;
  if (absC.d > 1n) return `(${rText(absC)})*${keyPlain}`;
  return `${absC.n}*${keyPlain}`;
}

/** Converte un PolyForm in notazione lineare da tastiera (es. "5/3 - x", "2*y + 1/2", "(3/5)*y"). */
export function polyPlainText(p: PolyForm, varOrder?: string[]): string {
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
    parts.push({ sign: p.c0.n < 0n ? '-' : '+', body: rText(rAbs(p.c0)) });
  };
  const pushTerms = () => {
    for (const k of keys) {
      const c = p.terms.get(k)!;
      if (rIsZero(c)) continue;
      const kp = monomialKeyPlain(k);
      parts.push({ sign: c.n < 0n ? '-' : '+', body: ratCoeffPlain(rAbs(c), kp) });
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
    .map((pt, i) =>
      i === 0 ? (pt.sign === '-' ? `-${pt.body}` : pt.body) : `${pt.sign === '-' ? ' - ' : ' + '}${pt.body}`,
    )
    .join('');
}

/** Formatta un PolyForm come termine di una proporzione (racchiude tra parentesi somme/differenze o negativi). */
export function polyRatioPlain(p: PolyForm, varOrder?: string[]): string {
  const raw = polyPlainText(p, varOrder);
  const count = polyItemCount(p);
  if (count >= 2 || raw.startsWith('-')) return `(${raw})`;
  return raw;
}

/** Formatta un PolyForm come fattore di una moltiplicazione esplicita. */
export function polyFactorPlain(p: PolyForm, varOrder?: string[]): string {
  const raw = polyPlainText(p, varOrder);
  const count = polyItemCount(p);
  if (count >= 2 || raw.startsWith('-') || (polyIsConst(p) && p.c0.d > 1n)) {
    return `(${raw})`;
  }
  return raw;
}

export function serializeFourPolys(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  varOrder?: string[],
): [string, string, string, string] {
  return [
    polyPlainText(terms[0], varOrder),
    polyPlainText(terms[1], varOrder),
    polyPlainText(terms[2], varOrder),
    polyPlainText(terms[3], varOrder),
  ];
}

export function formatFourPolysProportionPlain(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  varOrder?: string[],
): string {
  return `${polyRatioPlain(terms[0], varOrder)} : ${polyRatioPlain(terms[1], varOrder)} = ${polyRatioPlain(terms[2], varOrder)} : ${polyRatioPlain(terms[3], varOrder)}`;
}

export function formatComporreScomporreExpectedPlain(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  isComporre: boolean,
  useFirstThird: boolean,
  varOrder?: string[],
): string {
  const sign = isComporre ? '+' : '-';
  const denL = useFirstThird ? terms[0] : terms[1];
  const denR = useFirstThird ? terms[2] : terms[3];
  const leftComb = `(${polyRatioPlain(terms[0], varOrder)} ${sign} ${polyRatioPlain(terms[1], varOrder)})`;
  const rightComb = `(${polyRatioPlain(terms[2], varOrder)} ${sign} ${polyRatioPlain(terms[3], varOrder)})`;
  return `${leftComb} : ${polyRatioPlain(denL, varOrder)} = ${rightComb} : ${polyRatioPlain(denR, varOrder)}`;
}

export function formatFondamentaleExpectedPlain(
  terms: [PolyForm, PolyForm, PolyForm, PolyForm],
  varOrder?: string[],
): string {
  const formatProd = (a: PolyForm, b: PolyForm): string => {
    // Ordine naturale es. 6 * x invece di x * 6 quando uno è costante e l'altro ha l'incognita
    if (!polyIsConst(a) && polyIsConst(b)) {
      return `${polyFactorPlain(b, varOrder)} * ${polyFactorPlain(a, varOrder)}`;
    }
    return `${polyFactorPlain(a, varOrder)} * ${polyFactorPlain(b, varOrder)}`;
  };
  return `${formatProd(terms[1], terms[2])} = ${formatProd(terms[0], terms[3])}`;
}

// ============================================================================
// 2. Parsing strutturale di proporzioni ed equazioni scritte dallo studente
// ============================================================================
function splitTopLevel(input: string, targets: string[]): string[] {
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

export type ParsedFourTermProportion = {
  rawTerms: [string, string, string, string];
  asts: [TermAst, TermAst, TermAst, TermAst];
  polys: [PolyForm, PolyForm, PolyForm, PolyForm];
};

export function tryParseFourTermProportion(
  rawInput: string,
): { ok: true; data: ParsedFourTermProportion } | { ok: false; reason: 'fraction-ratio' | 'syntax' } {
  const cleaned = normalizeKeyboardNotation(rawInput.trim());
  if (!cleaned || cleaned.includes(';') || cleaned.includes('?')) {
    return { ok: false, reason: 'syntax' };
  }
  const eqParts = splitTopLevel(cleaned, ['=']);
  if (eqParts.length !== 2) return { ok: false, reason: 'syntax' };
  const [leftSide, rightSide] = eqParts.map(s => s.trim());
  if (!leftSide || !rightSide) return { ok: false, reason: 'syntax' };

  const leftColons = splitTopLevel(leftSide, [':', '÷']).map(s => s.trim());
  const rightColons = splitTopLevel(rightSide, [':', '÷']).map(s => s.trim());

  if (leftColons.length !== 2 || rightColons.length !== 2) {
    const leftSlash = splitTopLevel(leftSide, ['/', '⁄']);
    const rightSlash = splitTopLevel(rightSide, ['/', '⁄']);
    if (leftColons.length === 1 && rightColons.length === 1 && leftSlash.length === 2 && rightSlash.length === 2) {
      return { ok: false, reason: 'fraction-ratio' };
    }
    return { ok: false, reason: 'syntax' };
  }

  const rawTerms: [string, string, string, string] = [
    leftColons[0],
    leftColons[1],
    rightColons[0],
    rightColons[1],
  ];
  if (rawTerms.some(t => !t)) return { ok: false, reason: 'syntax' };

  try {
    const asts = rawTerms.map(t => parseTermAst(t)) as [TermAst, TermAst, TermAst, TermAst];
    const polys = asts.map(a => evaluateAstExact(a)) as [PolyForm, PolyForm, PolyForm, PolyForm];
    return { ok: true, data: { rawTerms, asts, polys } };
  } catch {
    return { ok: false, reason: 'syntax' };
  }
}

function collectVariablesInAst(node: TermAst, out: Set<string>): void {
  switch (node.kind) {
    case 'num':
      return;
    case 'var':
      out.add(node.name);
      return;
    case 'paren':
    case 'neg':
      collectVariablesInAst(node.child, out);
      return;
    case 'pow':
      collectVariablesInAst(node.base, out);
      return;
    case 'root':
      collectVariablesInAst(node.arg, out);
      return;
    case 'add':
      for (const it of node.items) collectVariablesInAst(it.node, out);
      return;
    case 'mul':
      for (const f of node.factors) collectVariablesInAst(f.node, out);
      return;
  }
}

/** Conta il numero di addendi elementari nell'AST (senza espandere prodotti),
 * per verificare che lo studente abbia effettivamente indicato la somma/differenza
 * prevista da comporre/scomporre invece di scrivere direttamente il risultato già calcolato. */
export function additiveLeafCount(node: TermAst): number {
  switch (node.kind) {
    case 'paren':
    case 'neg':
      return additiveLeafCount(node.child);
    case 'add':
      return node.items.reduce((acc, it) => acc + additiveLeafCount(it.node), 0);
    default:
      return 1;
  }
}

/** Ritorna true se il prodotto P * Q richiede un vero passaggio di calcolo nei box successivi
 * (es. 3 * 8, 19/10 * 3/4, 3 * (x - 1), (y + 1/6) * (2y + 1/2)),
 * mentre ritorna false per prodotti già in forma normale monomiale (es. 6 * x = 6x, 12 * 1 = 12, x * x = x^2). */
export function productRequiresCalculationStep(a: PolyForm, b: PolyForm): boolean {
  if (polyIsZero(a) || polyIsZero(b)) return true;
  const isOne = (p: PolyForm) => polyIsConst(p) && rEq(p.c0, R1);
  if (isOne(a) || isOne(b)) return false;

  // Costante != ±1 per costante != ±1 (es. 3 * 8 oppure -2 * 5 oppure 19/10 * 3/4)
  if (polyIsConst(a) && polyIsConst(b)) {
    if (rEq(a.c0, RM1) || rEq(b.c0, RM1)) return false;
    return true;
  }

  // Polinomio con 2+ termini moltiplicato per qualsiasi cosa != 1 (es. 3 * (x - 1))
  if (polyItemCount(a) >= 2 || polyItemCount(b) >= 2) {
    return true;
  }

  // Monomio per costante: es. 6 * x -> già monomio 6x; ma 2x * 3 -> 6x richiede prodotto 2*3!
  const singleMonoCoeff = (p: PolyForm): Rat | null => {
    if (!rIsZero(p.c0) || p.terms.size !== 1) return null;
    return [...p.terms.values()][0];
  };
  const ma = singleMonoCoeff(a);
  const mb = singleMonoCoeff(b);
  if (ma !== null && polyIsConst(b)) {
    return !rEq(rAbs(ma), R1) && !rEq(rAbs(b.c0), R1);
  }
  if (mb !== null && polyIsConst(a)) {
    return !rEq(rAbs(mb), R1) && !rEq(rAbs(a.c0), R1);
  }
  if (ma !== null && mb !== null) {
    // es. x * x = x^2 non richiede box numerico; 2x * 3x richiede 2 * 3
    return !rEq(rAbs(ma), R1) || !rEq(rAbs(mb), R1);
  }
  return false;
}

function astHasExplicitMulOrDiv(node: TermAst): boolean {
  switch (node.kind) {
    case 'paren':
    case 'neg':
      return astHasExplicitMulOrDiv(node.child);
    case 'mul': {
      // Una singola frazione atomica ridotta es. 57/40 è già kind='num', ma una frazione riducibile
      // come 6/8 ha 2 fattori interi con '/': per un vero prodotto serve '*' o ':' oppure >1 operando composto
      if (node.factors.some(f => f.op === '*')) {
        // Escludiamo il caso di un singolo monomio già calcolato come 6x (num * var) quando cercavamo prodotto tra costanti
        return node.factors.length >= 2;
      }
      return node.factors.some(f => f.op === ':' || f.op === '/');
    }
    case 'add':
      return node.items.some(it => astHasExplicitMulOrDiv(it.node));
    case 'pow':
      return node.exp >= 2 || astHasExplicitMulOrDiv(node.base);
    default:
      return false;
  }
}

function astHasUnexpandedProductForPair(sideAst: TermAst, f1: PolyForm, f2: PolyForm): boolean {
  if (!productRequiresCalculationStep(f1, f2)) return true;
  // Se il prodotto richiesto ha >=2 termini (es. 3*(x-1) = 3x - 3), nello stadio non espanso
  // non deve essere già ridotto alla somma finale 3x - 3 senza parentesi/fattori!
  const prodPoly = polyMul(f1, f2);
  let u = sideAst;
  while (u.kind === 'paren' || u.kind === 'neg') u = u.child;
  if (u.kind === 'pow' && u.exp >= 2) {
    return true;
  }
  if (polyItemCount(prodPoly) >= 2 && u.kind === 'add') {
    return false;
  }
  if (polyIsConst(prodPoly)) {
    // es. 3 * 8 = 24 oppure (19/10)*(3/4) = 57/40: se sideAst è un semplice 'num', l'utente ha già calcolato 24 o 57/40!
    if (u.kind === 'num') return false;
    if (
      u.kind === 'mul' &&
      u.factors.length === 2 &&
      u.factors[1].op === '/' &&
      u.factors[0].node.kind === 'num' &&
      u.factors[1].node.kind === 'num' &&
      u.factors[0].node.val.d === 1n &&
      u.factors[1].node.val.d === 1n &&
      f1.c0.d > 1n &&
      f2.c0.d > 1n
    ) {
      // es. ha scritto direttamente 57/40 o 114/80 invece di (19/10) * (3/4)
      return false;
    }
    return astHasExplicitMulOrDiv(u);
  }
  // Caso es. 2x * 3 = 6x oppure (y + 1/6) * (2y + 1/2): contiamo i gruppi moltiplicativi con op === '*'
  if (u.kind === 'mul') {
    const unwrapSimpleNum = (n: TermAst): boolean => {
      let cur = n;
      while (cur.kind === 'paren' || cur.kind === 'neg') cur = cur.child;
      if (cur.kind === 'num') return true;
      if (
        cur.kind === 'mul' &&
        cur.factors.length === 2 &&
        cur.factors[1].op === '/' &&
        cur.factors[0].node.kind === 'num' &&
        cur.factors[1].node.kind === 'num'
      ) {
        return true;
      }
      return false;
    };
    const starNumericGroups = u.factors.filter(f => f.op === '*' && unwrapSimpleNum(f.node));
    if (starNumericGroups.length >= 2) return true;
    const starCompoundGroups = u.factors.filter(f => {
      let cur = f.node;
      while (cur.kind === 'paren' || cur.kind === 'neg') cur = cur.child;
      return cur.kind === 'add' || (cur.kind === 'mul' && cur.factors.some(sf => sf.op === '*'));
    });
    if (starCompoundGroups.length >= 1) return true;
    return false;
  }
  return false;
}

function deserializeFourPolys(raw: [string, string, string, string]): [PolyForm, PolyForm, PolyForm, PolyForm] {
  return raw.map(s => evaluateAstExact(parseTermAst(s))) as [PolyForm, PolyForm, PolyForm, PolyForm];
}

// ============================================================================
// 3. Validazione deterministica di ciascuna regola della Pagina 3
// ============================================================================
export function validateProportionRuleSpec(spec: ProportionRuleSpec, rawInput: string): RuleValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('?')) {
    return { verdict: 'unverifiable' };
  }

  switch (spec.kind) {
    case 'rewrite-fraction-proportion': {
      const parsed = tryParseFourTermProportion(trimmed);
      if (!parsed.ok) {
        if (parsed.reason === 'fraction-ratio') {
          return {
            verdict: 'incomplete',
            feedback: 'Riscrivi la proporzione usando i due punti «:» tra i termini (forma A : B = C : D).',
          };
        }
        return {
          verdict: 'unverifiable',
          feedback: 'Scrivi una proporzione completa nella forma A : B = C : D.',
        };
      }
      const target = deserializeFourPolys(spec.terms);
      const allMatch = parsed.data.polys.every((p, i) => polyEq(p, target[i]));
      return allMatch
        ? { verdict: 'correct' }
        : {
            verdict: 'wrong',
            feedback: 'Controlla l’ordine dei quattro termini: numeratore : denominatore = numeratore : denominatore.',
          };
    }

    case 'apply-invertire': {
      const parsed = tryParseFourTermProportion(trimmed);
      if (!parsed.ok) {
        return {
          verdict: parsed.reason === 'fraction-ratio' ? 'incomplete' : 'unverifiable',
          feedback: "Scrivi la nuova proporzione nella forma B : A = D : C usando i due punti «:» e il segno «=».",
        };
      }
      const [A, B, C, D] = deserializeFourPolys(spec.sourceTerms);
      const [u0, u1, u2, u3] = parsed.data.polys;
      if (polyEq(u0, B) && polyEq(u1, A) && polyEq(u2, D) && polyEq(u3, C)) {
        return { verdict: 'correct' };
      }
      if (polyEq(u0, A) && polyEq(u1, B) && polyEq(u2, C) && polyEq(u3, D)) {
        return {
          verdict: 'wrong',
          feedback:
            "Hai riscritto la proporzione di partenza: per applicare la proprietà dell'invertire scambia ogni antecedente con il proprio conseguente (B : A = D : C).",
        };
      }
      if ((polyEq(u0, B) && polyEq(u1, A)) || (polyEq(u2, D) && polyEq(u3, C))) {
        return {
          verdict: 'wrong',
          feedback:
            "Hai invertito un solo membro: nella proprietà dell'invertire devi scambiare antecedente e conseguente in entrambi i rapporti.",
        };
      }
      return {
        verdict: 'wrong',
        feedback:
          "Non torna ancora: nella proprietà dell'invertire il primo rapporto diventa B : A e il secondo diventa D : C.",
      };
    }

    case 'apply-permutare': {
      const parsed = tryParseFourTermProportion(trimmed);
      if (!parsed.ok) {
        return {
          verdict: parsed.reason === 'fraction-ratio' ? 'incomplete' : 'unverifiable',
          feedback: 'Scrivi la proporzione permutata nella forma A : C = B : D (oppure D : B = C : A) usando «:» e «=».',
        };
      }
      const [A, B, C, D] = deserializeFourPolys(spec.sourceTerms);
      const [u0, u1, u2, u3] = parsed.data.polys;

      const isMedi = polyEq(u0, A) && polyEq(u1, C) && polyEq(u2, B) && polyEq(u3, D);
      const isEstremi = polyEq(u0, D) && polyEq(u1, B) && polyEq(u2, C) && polyEq(u3, A);
      const isEntrambi = polyEq(u0, D) && polyEq(u1, C) && polyEq(u2, B) && polyEq(u3, A);

      if (isMedi && spec.allowedVariants.includes('medi')) {
        return { verdict: 'correct', permutareVariant: 'medi' };
      }
      if (isEstremi && spec.allowedVariants.includes('estremi')) {
        return { verdict: 'correct', permutareVariant: 'estremi' };
      }
      if (isEntrambi && spec.allowedVariants.includes('entrambi')) {
        return { verdict: 'correct', permutareVariant: 'entrambi' };
      }
      if (polyEq(u0, A) && polyEq(u1, B) && polyEq(u2, C) && polyEq(u3, D)) {
        return {
          verdict: 'wrong',
          feedback: 'Hai riscritto la proporzione iniziale: scambia tra loro i due medi oppure i due estremi.',
        };
      }
      if (isMedi || isEstremi || isEntrambi) {
        return {
          verdict: 'incomplete',
          feedback:
            'Questa permutazione è formalmente vera, ma qui conviene scambiare tra loro i due medi (oppure i due estremi) così da raccogliere le due incognite nello stesso rapporto.',
        };
      }
      return {
        verdict: 'wrong',
        feedback:
          'Non torna ancora: nella proprietà del permutare scambia tra loro i due medi (A : C = B : D) oppure i due estremi (D : B = C : A).',
      };
    }

    case 'apply-comporre-scomporre': {
      const parsed = tryParseFourTermProportion(trimmed);
      if (!parsed.ok) {
        return {
          verdict: parsed.reason === 'fraction-ratio' ? 'incomplete' : 'unverifiable',
          feedback: spec.isComporre
            ? 'Scrivi la proporzione completa con la proprietà del comporre, es. (A + B) : A = (C + D) : C.'
            : 'Scrivi la proporzione completa con la proprietà dello scomporre, es. (A - B) : A = (C - D) : C.',
        };
      }
      const [A, B, C, D] = deserializeFourPolys(spec.sourceTerms);
      const [u0, u1, u2, u3] = parsed.data.polys;
      const [ast0, , ast2] = parsed.data.asts;

      const combL = spec.isComporre ? polyAdd(A, B) : polySub(A, B);
      const combR = spec.isComporre ? polyAdd(C, D) : polySub(C, D);
      const oppL = spec.isComporre ? polySub(A, B) : polyAdd(A, B);
      const oppR = spec.isComporre ? polySub(C, D) : polyAdd(C, D);

      const matchesFirstThird =
        polyEq(u0, combL) && polyEq(u1, A) && polyEq(u2, combR) && polyEq(u3, C);
      const matchesSecondFourth =
        polyEq(u0, combL) && polyEq(u1, B) && polyEq(u2, combR) && polyEq(u3, D);

      if (matchesFirstThird || matchesSecondFourth) {
        const chosenTarget: ComporreTarget = matchesFirstThird ? 'first-third' : 'second-fourth';
        if (!spec.allowedTargets.includes(chosenTarget)) {
          return {
            verdict: 'wrong',
            feedback: 'Con quella scelta uno dei conseguenti diventa zero: usa l’altra coppia di termini.',
          };
        }
        const needLeavesL = polyItemCount(A) + polyItemCount(B);
        const needLeavesR = polyItemCount(C) + polyItemCount(D);
        if (
          (!polyIsZero(A) && !polyIsZero(B) && additiveLeafCount(ast0) < needLeavesL) ||
          (!polyIsZero(C) && !polyIsZero(D) && additiveLeafCount(ast2) < needLeavesR)
        ) {
          return {
            verdict: 'incomplete',
            feedback: spec.isComporre
              ? 'Prima scrivi l’applicazione della proprietà del comporre lasciando indicate le somme tra parentesi, es. (A + B) : A = (C + D) : C; svolgeremo i calcoli nei box successivi.'
              : 'Prima scrivi l’applicazione della proprietà dello scomporre lasciando indicate le differenze tra parentesi, es. (A - B) : A = (C - D) : C; svolgeremo i calcoli nei box successivi.',
          };
        }
        return { verdict: 'correct', comporreTarget: chosenTarget };
      }

      if (polyEq(u0, oppL) && polyEq(u2, oppR)) {
        return {
          verdict: 'wrong',
          feedback: spec.isComporre
            ? 'Attenzione al segno: per la proprietà del COMPORRE devi SOMMARE antecedente e conseguente (+), non sottrarli.'
            : 'Attenzione al segno: per la proprietà dello SCOMPORRE devi SOTTRARRE il conseguente dall’antecedente (−), non sommarli.',
        };
      }

      if (polyEq(u0, combL) && polyEq(u2, combR)) {
        return {
          verdict: 'wrong',
          feedback:
            'Controlla i conseguenti: se a sinistra metti il primo termine (A), a destra devi mettere il terzo (C); se a sinistra metti il secondo (B), a destra devi mettere il quarto (D).',
        };
      }

      return {
        verdict: 'wrong',
        feedback: spec.isComporre
          ? 'Non torna ancora: applica (A + B) : A = (C + D) : C oppure (A + B) : B = (C + D) : D (ricorda le parentesi attorno alle somme).'
          : 'Non torna ancora: applica (A - B) : A = (C - D) : C oppure (A - B) : B = (C - D) : D (ricorda le parentesi attorno alle differenze).',
      };
    }

    case 'apply-fondamentale': {
      const cleaned = normalizeKeyboardNotation(trimmed);
      if (cleaned.includes(';')) return { verdict: 'unverifiable' };
      const eqParts = splitTopLevel(cleaned, ['=']);
      if (eqParts.length !== 2 || !eqParts[0].trim() || !eqParts[1].trim()) {
        return {
          verdict: 'unverifiable',
          feedback:
            'Scrivi un’uguaglianza con il segno «=» applicando la proprietà fondamentale (prodotto dei medi = prodotto degli estremi).',
        };
      }
      const [rawL, rawR] = eqParts.map(s => s.trim());
      const leftTopColons = splitTopLevel(rawL, [':', '÷']);
      const rightTopColons = splitTopLevel(rawR, [':', '÷']);
      if (leftTopColons.length >= 2 && rightTopColons.length >= 2) {
        return {
          verdict: 'wrong',
          feedback:
            'Hai scritto ancora una proporzione con «:» in entrambi i membri: applica la proprietà fondamentale uguagliando il prodotto dei medi e il prodotto degli estremi (usa «*» o «·»).',
        };
      }

      let astL: TermAst;
      let astR: TermAst;
      let polyL: PolyForm;
      let polyR: PolyForm;
      try {
        astL = parseTermAst(rawL);
        astR = parseTermAst(rawR);
        polyL = evaluateAstExact(astL);
        polyR = evaluateAstExact(astR);
      } catch {
        return {
          verdict: 'unverifiable',
          feedback: 'Controlla parentesi e simboli nell’uguaglianza scritta.',
        };
      }

      const [A, B, C, D] = deserializeFourPolys(spec.sourceTerms);
      const mediPoly = polyMul(B, C);
      const estremiPoly = polyMul(A, D);

      const directMatch = polyEq(polyL, mediPoly) && polyEq(polyR, estremiPoly);
      const swappedMatch = polyEq(polyL, estremiPoly) && polyEq(polyR, mediPoly);

      if (directMatch || swappedMatch) {
        const mediAst = directMatch ? astL : astR;
        const estremiAst = directMatch ? astR : astL;
        if (
          !astHasUnexpandedProductForPair(mediAst, B, C) ||
          !astHasUnexpandedProductForPair(estremiAst, A, D)
        ) {
          return {
            verdict: 'incomplete',
            feedback:
              'Prima imposta la proprietà fondamentale lasciando indicati i prodotti da calcolare (es. B · C = A · D); svolgeremo le moltiplicazioni nei box successivi.',
          };
        }
        return {
          verdict: 'correct',
          fondamentaleMode: 'equality',
          swappedSides: swappedMatch && !directMatch,
        };
      }

      // Forma isolata scolastica quando l'incognita compare da sola in uno dei 4 termini: es. x = (3 * 8) / 6 oppure x = (3 * 8) : 6
      if (spec.singleUnknownSlot !== undefined) {
        const idx = spec.singleUnknownSlot;
        const uTerm = [A, B, C, D][idx];
        const isExtreme = idx === 0 || idx === 3;
        const p1 = isExtreme ? B : A;
        const p2 = isExtreme ? C : D;
        const qKnown = [A, B, C, D][3 - idx];
        if (polyIsConst(p1) && polyIsConst(p2) && polyIsConst(qKnown) && !rIsZero(qKnown.c0)) {
          const isolatedVal = polyConst(rDiv(rMul(p1.c0, p2.c0), qKnown.c0));
          const leftIsU = polyEq(polyL, uTerm) && polyEq(polyR, isolatedVal);
          const rightIsU = polyEq(polyR, uTerm) && polyEq(polyL, isolatedVal);
          if (leftIsU || rightIsU) {
            const exprAst = leftIsU ? astR : astL;
            const needsCalc =
              productRequiresCalculationStep(p1, p2) || !rEq(qKnown.c0, R1);
            let uNode = exprAst;
            while (uNode.kind === 'paren') uNode = uNode.child;
            if (needsCalc && uNode.kind !== 'mul') {
              return {
                verdict: 'incomplete',
                feedback:
                  'Scrivi prima la formula della proprietà fondamentale lasciando indicati moltiplicazione e divisione (es. x = (A · D) / C); calcoleremo il risultato nei box successivi.',
              };
            }
            return {
              verdict: 'correct',
              fondamentaleMode: 'isolated',
            };
          }
        }
      }

      return {
        verdict: 'wrong',
        feedback:
          'Non torna ancora: per la proprietà fondamentale il prodotto dei due medi (2° e 3° termine) deve essere uguale al prodotto dei due estremi (1° e 4° termine).',
      };
    }

    case 'substitute-sum-diff': {
      if (numericAnswer(trimmed, spec.expectedValue) === 'correct') {
        return { verdict: 'correct' };
      }
      const parsedProp = tryParseFourTermProportion(trimmed);
      const expectedProp = tryParseFourTermProportion(spec.fullSubstitutedProportion);
      if (parsedProp.ok && expectedProp.ok) {
        const sameAll = parsedProp.data.polys.every((p, i) => polyEq(p, expectedProp.data.polys[i]));
        if (sameAll) return { verdict: 'correct' };
      }
      return {
        verdict: 'wrong',
        feedback: 'Controlla nei dati dell’esercizio il valore numerico noto da sostituire.',
      };
    }

    case 'poly-result': {
      const cleaned = normalizeKeyboardNotation(trimmed);
      let rhsText = cleaned;
      if (cleaned.includes('=')) {
        const parts = splitTopLevel(cleaned, ['=']).map(s => s.trim());
        if (parts.length !== 2 || !parts[0] || !parts[1]) {
          return { verdict: 'unverifiable' };
        }
        if (spec.lhsVar) {
          if (parts[0].toLowerCase() === spec.lhsVar.toLowerCase()) {
            rhsText = parts[1];
          } else if (parts[1].toLowerCase() === spec.lhsVar.toLowerCase()) {
            rhsText = parts[0];
          } else {
            return {
              verdict: 'wrong',
              feedback: `Esplicita l’incognita ${spec.lhsVar} (ad esempio ${spec.lhsVar} = ...).`,
            };
          }
        } else {
          return {
            verdict: 'unverifiable',
            feedback: 'Scrivi soltanto l’espressione semplificata, senza il segno «=».',
          };
        }
      }
      try {
        const userAst = parseTermAst(rhsText);
        const userPoly = evaluateAstExact(userAst);
        const expectedPoly = evaluateAstExact(parseTermAst(spec.expectedPoly));
        if (!polyEq(userPoly, expectedPoly)) {
          return {
            verdict: 'wrong',
            feedback: 'Non torna ancora: controlla i segni e la riduzione dei termini simili.',
          };
        }
        const expectedItems = Math.max(1, polyItemCount(expectedPoly));
        if (additiveLeafCount(userAst) > expectedItems) {
          return {
            verdict: 'incomplete',
            feedback: 'Riduci i termini simili per scrivere l’espressione in forma semplificata.',
          };
        }
        return { verdict: 'correct' };
      } catch {
        return { verdict: 'unverifiable' };
      }
    }

    case 'substitute-proportion': {
      const parsed = tryParseFourTermProportion(trimmed);
      if (!parsed.ok) {
        return {
          verdict: parsed.reason === 'fraction-ratio' ? 'incomplete' : 'unverifiable',
          feedback: 'Scrivi la proporzione completa nella forma A : B = C : D dopo la sostituzione.',
        };
      }
      const varsFound = new Set<string>();
      for (const a of parsed.data.asts) collectVariablesInAst(a, varsFound);
      if (varsFound.has(spec.subVar)) {
        return {
          verdict: 'incomplete',
          feedback: `Nella proporzione compare ancora ${spec.subVar}: sostituisci al posto di ${spec.subVar} l’espressione in funzione di ${spec.keepVar} (tra parentesi se composta).`,
        };
      }
      const target = deserializeFourPolys(spec.expectedTerms);
      const matches = parsed.data.polys.every((p, i) => polyEq(p, target[i]));
      return matches
        ? { verdict: 'correct' }
        : {
            verdict: 'wrong',
            feedback: `Controlla di aver sostituito correttamente l’espressione al posto di ${spec.subVar} lasciando invariati gli altri termini.`,
          };
    }
  }
}

/** Verifica se un input è sintatticamente accettabile in modalità senza feedback immediato (allowWrongAnswers). */
export function canAcceptFreeRuleInput(spec: ProportionRuleSpec | undefined, rawInput: string): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('?')) return false;
  if (!spec) return canAcceptFreeNumericInput(trimmed);

  switch (spec.kind) {
    case 'rewrite-fraction-proportion':
    case 'apply-invertire':
    case 'apply-permutare':
    case 'apply-comporre-scomporre':
    case 'substitute-proportion':
      return tryParseFourTermProportion(trimmed).ok;

    case 'apply-fondamentale': {
      const cleaned = normalizeKeyboardNotation(trimmed);
      const parts = splitTopLevel(cleaned, ['=']).map(s => s.trim());
      if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
      try {
        evaluateAstExact(parseTermAst(parts[0]));
        evaluateAstExact(parseTermAst(parts[1]));
        return true;
      } catch {
        return false;
      }
    }

    case 'substitute-sum-diff':
      return parseUserRatValue(trimmed) !== null || tryParseFourTermProportion(trimmed).ok;

    case 'poly-result': {
      return tryParsePolyInput(trimmed, spec.lhsVar) !== null;
    }
  }
}

/** Tenta di interpretare un'uguaglianza L = R restituendo AST e PolyForm dei due membri. */
export function tryParseEqualitySides(
  rawInput: string,
): { rawL: string; rawR: string; astL: TermAst; astR: TermAst; polyL: PolyForm; polyR: PolyForm } | null {
  const cleaned = normalizeKeyboardNotation(rawInput.trim());
  if (!cleaned || cleaned.includes(';') || cleaned.includes('?')) return null;
  const parts = splitTopLevel(cleaned, ['=']).map(s => s.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const leftColons = splitTopLevel(parts[0], [':', '÷']);
  const rightColons = splitTopLevel(parts[1], [':', '÷']);
  if (leftColons.length >= 2 && rightColons.length >= 2) return null;
  try {
    const astL = parseTermAst(parts[0]);
    const astR = parseTermAst(parts[1]);
    return {
      rawL: parts[0],
      rawR: parts[1],
      astL,
      astR,
      polyL: evaluateAstExact(astL),
      polyR: evaluateAstExact(astR),
    };
  } catch {
    return null;
  }
}

/** Tenta di interpretare un'espressione polinomiale (o x = expr) scritta dallo studente. */
export function tryParsePolyInput(
  rawInput: string,
  lhsVar?: string,
): { ast: TermAst; poly: PolyForm; rhsRaw: string } | null {
  const cleaned = normalizeKeyboardNotation(rawInput.trim());
  if (!cleaned || cleaned.includes(';') || cleaned.includes('?')) return null;
  let rhs = cleaned;
  if (cleaned.includes('=')) {
    const parts = splitTopLevel(cleaned, ['=']).map(s => s.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    if (lhsVar && parts[1].toLowerCase() === lhsVar.toLowerCase()) {
      rhs = parts[0];
    } else {
      rhs = parts[1];
    }
  }
  try {
    const ast = parseTermAst(rhs);
    const poly = evaluateAstExact(ast);
    return { ast, poly, rhsRaw: rhs };
  } catch {
    return null;
  }
}

/** Controlla che la trascrizione della lavagna per un box di proprietà/regola
 * sia sintatticamente leggibile (senza mai confrontarla con la risposta attesa). */
export function canCheckInkRule(rawInput: string): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 300 || trimmed.includes('?')) return false;
  if (tryParseFourTermProportion(trimmed).ok) return true;
  if (tryParseEqualitySides(trimmed) !== null) return true;
  if (tryParsePolyInput(trimmed) !== null) return true;
  return false;
}
