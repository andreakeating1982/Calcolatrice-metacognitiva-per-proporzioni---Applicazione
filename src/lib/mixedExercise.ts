/**
 * mixedExercise.ts — Estrazione deterministica di proporzioni da testi misti
 * (frasi in italiano + formule matematiche, come nei problemi dei libri di testo),
 * raccomandazione della proprietà più indicata e lettura della proprietà dal
 * testo editabile confermato dall'utente.
 */

import {
  buildProportion,
  getPropertyInfo,
  parseProportionStructure,
  PROPORTION_PROPERTIES,
  type ProportionProperty,
} from './proporzioni';
import {
  evaluateAstExact,
  parseTermAst,
  polyCoeff,
  polyIsConst,
  R1,
  rEq,
  rIsZero,
  RM1,
  rNeg,
  type PolyForm,
  type TermAst,
} from './proportionAst';
import { normalizeKeyboardNotation, sanitizeLatexNotation } from './keyboardNotation';

export type ExtractedProportionInput = {
  /** Notazione matematica canonica pronta per buildProportion (es. "x:y=3/4:5/6;x+y=19/10"). */
  canonicalMath: string;
  /** True se l'input conteneva anche frasi/parole discorsive oltre alla pura formula. */
  hasNarrativeText: boolean;
  /** Testo discorsivo originale ripulito (presente quando hasNarrativeText è true). */
  problemText?: string;
};

export type ProportionSuggestion = {
  extractedMath: string;
  hasNarrativeText: boolean;
  problemText?: string;
  recommendedProperty: ProportionProperty;
  explanation: string;
};

const MATH_KEYWORD_REGEX = /^(?:sqrt|radq|rad\d+|root-?\d+|per|con|essendo|dove|sapendo|che|ovvero|cioe|cioè|e)$/i;

const ITALIAN_SMALL_NUMBERS: Record<string, number> = {
  zero: 0,
  uno: 1,
  una: 1,
  due: 2,
  tre: 3,
  tré: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
  dieci: 10,
  undici: 11,
  dodici: 12,
  tredici: 13,
  quattordici: 14,
  quindici: 15,
  sedici: 16,
  diciassette: 17,
  diciotto: 18,
  diciannove: 19,
  venti: 20,
  trenta: 30,
  quaranta: 40,
  cinquanta: 50,
  sessanta: 60,
  settanta: 70,
  ottanta: 80,
  novanta: 90,
  cento: 100,
};

const ITALIAN_TENS_STEMS: [string, number][] = [
  ['vent', 20],
  ['trent', 30],
  ['quarant', 40],
  ['cinquant', 50],
  ['sessant', 60],
  ['settant', 70],
  ['ottant', 80],
  ['novant', 90],
];

const ITALIAN_UNIT_SUFFIXES: Record<string, number> = {
  uno: 1,
  un: 1,
  due: 2,
  tre: 3,
  tré: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
};

const ITALIAN_DENOMINATORS: Record<string, number> = {
  mezzo: 2,
  mezzi: 2,
  terzo: 3,
  terzi: 3,
  quarto: 4,
  quarti: 4,
  quinto: 5,
  quinti: 5,
  sesto: 6,
  sesti: 6,
  settimo: 7,
  settimi: 7,
  ottavo: 8,
  ottavi: 8,
  nono: 9,
  noni: 9,
  decimo: 10,
  decimi: 10,
  undicesimo: 11,
  undicesimi: 11,
  dodicesimo: 12,
  dodicesimi: 12,
  tredicesimo: 13,
  tredicesimi: 13,
  quattordicesimo: 14,
  quattordicesimi: 14,
  quindicesimo: 15,
  quindicesimi: 15,
  sedicesimo: 16,
  sedicesimi: 16,
  diciassettesimo: 17,
  diciassettesimi: 17,
  diciottesimo: 18,
  diciottesimi: 18,
  diciannovesimo: 19,
  diciannovesimi: 19,
  ventesimo: 20,
  ventesimi: 20,
  trentesimo: 30,
  trentesimi: 30,
  quarantesimo: 40,
  quarantesimi: 40,
  cinquantesimo: 50,
  cinquantesimi: 50,
  centesimo: 100,
  centesimi: 100,
};

function parseItalianNumberWord(word: string): number | null {
  const w = word.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(ITALIAN_SMALL_NUMBERS, w)) {
    return ITALIAN_SMALL_NUMBERS[w];
  }
  for (const [stem, base] of ITALIAN_TENS_STEMS) {
    if (w.startsWith(stem)) {
      const rest = w.slice(stem.length);
      if (rest === 'i' || rest === 'a') return base;
      const cleanRest = rest.startsWith('i') || rest.startsWith('a') ? rest.slice(1) : rest;
      if (Object.prototype.hasOwnProperty.call(ITALIAN_UNIT_SUFFIXES, cleanRest)) {
        return base + ITALIAN_UNIT_SUFFIXES[cleanRest];
      }
    }
  }
  return null;
}

/** Converte parole matematiche dettate in italiano (numeri, frazioni come "tre quarti",
 * parentesi, incognite "ics"/"ipsilon", "sta a", "come", "più", "meno", "uguale")
 * in simboli matematici per consentire l'estrazione anche da dettato vocale letterale. */
export function convertSpokenItalianMathToSymbolic(input: string): string {
  let s = (input ?? '').trim();
  if (!s) return '';

  // Parentesi e potenze dettate a voce
  s = s
    .replace(/\baperta\s+(?:parentesi\s+)?tonda\b|\baperta\s+parentesi\b/gi, ' ( ')
    .replace(/\bchiusa\s+(?:parentesi\s+)?tonda\b|\bchiusa\s+parentesi\b/gi, ' ) ')
    .replace(/\baperta\s+(?:parentesi\s+)?quadra\b/gi, ' ( ')
    .replace(/\bchiusa\s+(?:parentesi\s+)?quadra\b/gi, ' ) ')
    .replace(/\balla\s+seconda\b|\bal\s+quadrato\b/gi, '^2 ')
    .replace(/\balla\s+terza\b|\bal\s+cubo\b/gi, '^3 ')
    .replace(/\bpunto\s+e\s+virgola\b/gi, ' ; ');

  // Nomi parlati delle lettere incognite
  s = s
    .replace(/\bics\b/gi, 'x')
    .replace(/\bipsilon\b/gi, 'y')
    .replace(/\bzeta\b/gi, 'z');

  // "un mezzo", "un terzo", "un quarto", "un sesto"...
  const denomAlternation = Object.keys(ITALIAN_DENOMINATORS).join('|');
  s = s.replace(new RegExp(`\\bun\\s+(?=(?:${denomAlternation})\\b)`, 'gi'), '1 ');

  // Convertiamo parole numeriche italiane (0..100) in cifre (confini Unicode, inclusi accenti come "tré")
  s = s.replace(/[A-Za-zÀ-ÖØ-öø-ÿ]+/g, word => {
    const val = parseItalianNumberWord(word);
    return val !== null ? String(val) : word;
  });

  // Decimali dettati ("0 virgola 5" -> "0,5")
  s = s.replace(/(\d)\s+virgola\s+(\d)/gi, '$1,$2');

  // Frazioni parlate ("3 quarti" -> "3/4", "5 terzi" -> "5/3", "19 decimi" -> "19/10")
  s = s.replace(
    new RegExp(`(\\d+(?:,\\d+)?)\\s+(${denomAlternation})(?![A-Za-zÀ-ÖØ-öø-ÿ])`, 'gi'),
    (_m, num: string, denWord: string) => {
      const den = ITALIAN_DENOMINATORS[denWord.toLowerCase()];
      return den ? `${num}/${den}` : _m;
    },
  );

  // Operatori parlati (confini Unicode sicuri anche per "più", "è uguale a", ecc.)
  s = s
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])sta\s+a(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' : ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])fratto(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' / ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])diviso(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' : ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])(?:più|piu)(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' + ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])meno(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' - ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])(?:(?:è|e')\s+)?(?:pari|uguale|uguali|equivale)\s+a(?![A-Za-zÀ-ÖØ-öø-ÿ])/gi, ' = ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])(?:(?:è|e')\s+)?uguale(?=\s*[0-9a-zA-Z(+-])/gi, ' = ')
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])come(?=\s*[0-9a-zA-Z(+-])/gi, ' = ')
    .replace(/([0-9a-zA-Z)])\s+per\s+(?=[0-9a-zA-Z(])/gi, '$1 * ');

  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

function collectVarsFromAst(node: TermAst, out: Set<string>): void {
  switch (node.kind) {
    case 'num':
      return;
    case 'var':
      out.add(node.name);
      return;
    case 'paren':
    case 'neg':
      collectVarsFromAst(node.child, out);
      return;
    case 'pow':
      collectVarsFromAst(node.base, out);
      return;
    case 'root':
      collectVarsFromAst(node.arg, out);
      return;
    case 'add':
      for (const it of node.items) collectVarsFromAst(it.node, out);
      return;
    case 'mul':
      for (const f of node.factors) collectVarsFromAst(f.node, out);
      return;
  }
}

/** Rileva se il testo inserito dall'utente contiene frasi discorsive italiane
 * oltre alla notazione matematica pura. */
export function containsNarrativeSentences(rawInput: string): boolean {
  const withoutLatex = rawInput
    .replace(/\\(?:d|t|c)?frac|\\sqrt|\\left|\\right|\\cdot|\\times|\\div|\\overline|\\bar|\\quad|\\qquad|\\text/gi, ' ')
    .replace(/\d+,(?:\d+_)?\d+per\b/gi, ' ');
  const words = withoutLatex.match(/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/g) ?? [];
  let narrativeCount = 0;
  for (const w of words) {
    if (!MATH_KEYWORD_REGEX.test(w)) narrativeCount++;
  }
  return narrativeCount >= 2;
}

/** Rileva se nella Lavagna 2 è stato scritto un problema o un esercizio alfanumerico
 * con proporzioni, così da far apparire automaticamente la Lavagna 3 (suggerimento IA). */
export function hasProportionExerciseInText(rawInput: string): boolean {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) return false;

  // 1) Se l'estrattore completo riconosce già la proporzione (1 o 2 incognite, mista o a parole)
  try {
    extractProportionFromInput(trimmed);
    return true;
  } catch {
    /* può essere una proporzione a 2 incognite ancora senza vincolo o un problema discorsivo per l'IA */
  }

  // 2) Proporzione parziale/alfanumerica già impostata (es. "x : y = 3 : 5" prima del "; x+y=...")
  try {
    const firstClause = trimmed.split(/[;\n]+/)[0]?.trim() ?? '';
    if (firstClause) {
      const parsed = parseProportionStructure(firstClause);
      if (parsed.rawTerms.length === 4) return true;
    }
  } catch {
    /* non ancora una proporzione pura */
  }

  // 3) Problema testuale/alfanumerico con proporzioni, rapporti o regola del tre semplice (vita quotidiana)
  if (containsNarrativeSentences(trimmed)) {
    const hasPropCue =
      /[:÷=]/.test(trimmed) ||
      /\b(?:proporzion[ei]|rapport[oi]|sta\s+a|medio\s+proporzionale|quarta\s+proporzionale|terza\s+proporzionale)\b/i.test(
        trimmed,
      );
    const hasMathContent = /\d/.test(trimmed) || /\b[a-zA-Z]\b/.test(trimmed);
    if (hasPropCue && hasMathContent) return true;

    // Problemi pratici del tre semplice adattati per DSA / disabilità intellettiva grave
    // (es. "Per fare 2 torte servono 6 uova. Quante uova servono per 4 torte?")
    const numericTokens = trimmed.match(/\d+(?:[.,]\d+)?/g) ?? [];
    const hasDailyProblemQuestion =
      /\?|\b(?:quant[oiae]|trova|calcola|determina|servono|occorrono|costano|costa|spende|paga|percorre|impiega|mangia|produce|contiene|corrisponde)\b/i.test(
        trimmed,
      );
    if (numericTokens.length >= 3 && hasDailyProblemQuestion) return true;
  }

  // 4) Espressione alfanumerica con incognita, '=' e simbolo di rapporto ':' o '÷' o 'sta a'
  if (
    trimmed.includes('=') &&
    (/[:÷]/.test(trimmed) || /\bsta\s+a\b/i.test(trimmed)) &&
    /[a-zA-Z]/.test(trimmed) &&
    /\d/.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/** Converte eventuali comandi LaTeX (\frac, \left, \text{...}, $$) preservando però
 * tutte le parole e gli spazi del testo misto. */
export function cleanMixedDisplayText(raw: string): string {
  let s = (raw ?? '').replace(/\r\n?/g, '\n').trim();
  if (!s) return '';
  s = s.replace(/\$\$/g, ' ').replace(/\$/g, '');
  s = s.replace(/\\text\s*\{([^{}]*)\}/gi, ' $1 ');
  s = s.replace(/\\(?:quad|qquad|,|;|!)\b/g, ' ');
  s = s.replace(/\\(?:left|right)\s*([()[\]])/gi, '$1');
  // Convertiamo \dfrac{a}{b} e \frac{a}{b} in frazioni leggibili a/b o (a)/(b)
  const wrapSide = (v: string) => {
    const t = v.trim();
    return /^(?:[a-zA-Z]|\d+(?:[.,]\d+)?)$/.test(t) ? t : `(${t})`;
  };
  for (let pass = 0; pass < 6; pass++) {
    const next = s.replace(
      /\\(?:d|t|c)?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gi,
      (_m, a: string, b: string) => `${wrapSide(a)}/${wrapSide(b)}`,
    );
    if (next === s) break;
    s = next;
  }
  s = s
    .replace(/\\(?:cdot|times)\b/gi, '·')
    .replace(/\\div\b/gi, ':')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}

/** Srotola le parentesi tonde narrative che racchiudono un'intera uguaglianza con '=',
 * ad es. "(ovvero x - y = 1/6)" -> "; ovvero x - y = 1/6 ;", lasciando intatte
 * le parentesi matematiche come "(5/3 - x)" o "(1/2 + y)". */
function unwrapNarrativeParenthesesWithEquals(input: string): string {
  let s = input;
  for (let pass = 0; pass < 5; pass++) {
    let changed = false;
    let openIdx = -1;
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') {
        if (depth === 0) openIdx = i;
        depth++;
      } else if (s[i] === ')') {
        if (depth > 0) {
          depth--;
          if (depth === 0 && openIdx >= 0) {
            const inner = s.slice(openIdx + 1, i);
            if (inner.includes('=')) {
              s = `${s.slice(0, openIdx)} ; ${inner} ; ${s.slice(i + 1)}`;
              changed = true;
              break;
            }
            openIdx = -1;
          }
        }
      }
    }
    if (!changed) break;
  }
  return s;
}

/** Estrae eventuali vincoli espressi a parole (es. "sapendo che la loro somma è 24",
 * "la differenza tra x e y è pari a 1/6") quando non c'è già un'equazione simbolica. */
function extractVerbalConstraint(text: string, vars: [string, string]): string | null {
  const clean = cleanMixedDisplayText(text).replace(/(\d)\.(\d)/g, '$1,$2');
  const numPattern = '([+-]?\\s*\\d+(?:,\\d+)?(?:\\s*[\\/⁄]\\s*\\d+(?:,\\d+)?)?)';

  // 1) "differenza tra x e y ... è / vale / pari a / uguale a N"
  const diffExplicit = new RegExp(
    `\\bdifferenza\\s+(?:tra|fra)\\s+([a-zA-Z])\\s+e\\s+([a-zA-Z])\\b[^=;.\\n]{0,50}?(?:è|e'|vale|pari\\s+a|uguale\\s+a)\\s*${numPattern}`,
    'i',
  ).exec(clean);
  if (diffExplicit) {
    const v1 = diffExplicit[1];
    const v2 = diffExplicit[2];
    const num = diffExplicit[3].replace(/\s+/g, '');
    if (vars.includes(v1) && vars.includes(v2) && v1 !== v2) {
      return `${v1}-${v2}=${num}`;
    }
  }

  // 2) "somma (tra x e y / loro somma) ... è / vale / pari a / uguale a N"
  const sumMatch = new RegExp(
    `\\bsomma\\b[^=;.\\n]{0,60}?(?:è|e'|vale|pari\\s+a|uguale\\s+a)\\s*${numPattern}`,
    'i',
  ).exec(clean);
  if (sumMatch) {
    const num = sumMatch[1].replace(/\s+/g, '');
    return `${vars[0]}+${vars[1]}=${num}`;
  }

  // 3) "differenza ... è / vale / pari a / uguale a N"
  const diffGeneric = new RegExp(
    `\\bdifferenza\\b[^=;.\\n]{0,60}?(?:è|e'|vale|pari\\s+a|uguale\\s+a)\\s*${numPattern}`,
    'i',
  ).exec(clean);
  if (diffGeneric) {
    const num = diffGeneric[1].replace(/\s+/g, '');
    return `${vars[0]}-${vars[1]}=${num}`;
  }

  return null;
}

/** Estrae una proporzione espressa interamente a parole, es.:
 * "Determina due numeri x e y sapendo che stanno tra loro come 3 sta a 5 e la loro somma è 24" */
function extractPurelyVerbalProblem(text: string): string | null {
  const clean = cleanMixedDisplayText(text).replace(/(\d)\.(\d)/g, '$1,$2');
  const numTok = '([+-]?\\d+(?:,\\d+)?(?:\\s*[\\/⁄]\\s*\\d+)?)';

  // Cerchiamo eventuali due lettere nominate ("numeri x e y" o "incognite a e b"), default x e y
  const namedVars = /\b(?:numeri|incognite|valori|grandezze)\s+([a-zA-Z])\s+e\s+([a-zA-Z])\b/i.exec(clean);
  const u = namedVars ? namedVars[1] : 'x';
  const v = namedVars && namedVars[2] !== u ? namedVars[2] : u === 'x' ? 'y' : 'x';

  // Pattern A: "stanno tra loro come A sta a B" oppure "stanno nel rapporto A : B" / "A a B"
  const ratioCome = new RegExp(
    `\\bstanno\\s+(?:tra\\s+loro\\s+)?come\\s+${numTok}\\s*(?:sta\\s+a|:)\\s*${numTok}`,
    'i',
  ).exec(clean);
  const ratioRapporto = new RegExp(
    `\\brapporto\\b[^=;.\\n]{0,35}?(?:è|e'|vale|pari\\s+a|uguale\\s+a)\\s*${numTok}(?:\\s*:\\s*${numTok})?`,
    'i',
  ).exec(clean);

  let propPart: string | null = null;
  if (ratioCome) {
    propPart = `${u}:${v}=${ratioCome[1].replace(/\s+/g, '')}:${ratioCome[2].replace(/\s+/g, '')}`;
  } else if (ratioRapporto) {
    const first = ratioRapporto[1].replace(/\s+/g, '');
    const second = ratioRapporto[2]?.replace(/\s+/g, '');
    if (second) {
      propPart = `${u}:${v}=${first}:${second}`;
    } else if (first.includes('/') || first.includes('⁄')) {
      const [n, d] = first.split(/[\/⁄]/);
      if (n && d) propPart = `${u}:${v}=${n}:${d}`;
    }
  }

  if (!propPart) return null;
  const cond = extractVerbalConstraint(clean, [u, v]);
  return cond ? `${propPart};${cond}` : null;
}

/** Estrae in modo deterministico la proporzione matematica (ed eventuale vincolo)
 * sia da formule pure sia da testi misti con frasi e numeri (come Problema_uno e problema_due)
 * sia da trascrizioni letterarie registrate dal microfono. */
export function extractProportionFromInput(rawInput: string, allowSpokenFallback = true): ExtractedProportionInput {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    throw new Error('Scrivi o acquisisci prima il testo o la proporzione dell’esercizio.');
  }

  const narrative = containsNarrativeSentences(trimmed);

  // 1) Se non ci sono frasi narrative, proviamo subito il parser diretto
  if (!narrative) {
    try {
      const direct = parseProportionStructure(trimmed);
      return {
        canonicalMath: direct.canonicalOriginal,
        hasNarrativeText: false,
      };
    } catch (directErr) {
      // Continua con l'estrattore flessibile sotto; se anche quello fallisce rilanciamo un messaggio chiaro
      void directErr;
    }
  }

  // 2) Pre-elaborazione per testi misti (frasi + formule)
  let work = cleanMixedDisplayText(trimmed);
  work = sanitizeLatexNotation(work);
  work = unwrapNarrativeParenthesesWithEquals(work);

  // Proteggiamo token matematici speciali con lettere (sqrt, rad2, rad3, rad4, periodici)
  const protectedTokens: string[] = [];
  const protect = (val: string) => {
    const idx = protectedTokens.length;
    protectedTokens.push(val);
    return `@@MTOK${idx}@@`;
  };

  work = work
    .replace(/\d+,(?:\d+_)?\d+per\b/gi, m => protect(m))
    .replace(/\\overline\{\d+\}/g, m => protect(m))
    .replace(/\b(?:sqrt|radq|rad\d+|root-?\d+)\s*\(/gi, m => protect(m));

  // Frasi matematiche standard in italiano:
  work = work
    .replace(/\bsta\s+a\b/gi, ' : ')
    .replace(/\bcome\b(?=\s*[0-9a-zA-Z(√∛∜+-])/gi, ' = ')
    .replace(/\b(?:numeri|incognite|valori|grandezze|lettere)\s+[a-zA-Z]\s+e\s+[a-zA-Z]\b/gi, ' ; ')
    .replace(/\b(?:tra|fra)\s+[a-zA-Z]\s+e\s+[a-zA-Z]\b/gi, ' ; ')
    .replace(/\b(?:pari|uguale|uguali|equivale)\s+a\b/gi, ' ; ')
    .replace(/\be\s+che\b/gi, ' ; ')
    .replace(/\bo\s+che\b/gi, ' ; ');

  // Due punti discorsivi (subito dopo una parola italiana di >=2 lettere o a fine riga, es. "proporzione:" o "sapendo che:")
  work = work
    .replace(/([A-Za-zÀ-ÖØ-öø-ÿ]{2,})\s*:/g, '$1 ; ')
    .replace(/:\s*(?:\n|$)/g, ' ; ');

  // Decimali col punto -> virgola; punti di fine frase -> ;
  work = work.replace(/(\d)\.(\d)/g, '$1,$2').replace(/\./g, ' ; ');

  // Parole italiane (>=2 lettere, non essendo token protetti @@MTOK...@@) e lettere accentate singole (es. "è", "à") -> ;
  work = work.replace(/@@MTOK(\d+)@@|[A-Za-zÀ-ÖØ-öø-ÿ]{2,}|[À-ÖØ-öø-ÿ]/g, (m, tokIdx) => {
    if (tokIdx !== undefined) return m;
    return ' ; ';
  });

  // Congiunzioni/preposizioni di una sola lettera rimaste isolate tra spazi o punto e virgola (es. "5/6 e ;", "; a 1/6")
  work = work
    .replace(/(^|;)\s*[eoaEOA]\s*(?=;|$)/g, '$1 ; ')
    .replace(/\s+[eoEO]\s+(?=[^;=]+=[^;=]+)/g, ' ; ');

  // Ripristiniamo i token matematici protetti
  work = work.replace(/@@MTOK(\d+)@@/g, (_m, idx) => protectedTokens[Number(idx)] ?? '');

  // Dividiamo sui separatori di clausola ; o a capo
  const rawSegments = work
    .split(/[;\n]+/)
    .map(seg =>
      seg
        .replace(/^[\s,"'«»?!—–-]+|[\s,"'«»?!—–-]+$/g, '')
        .replace(/^(?:[eoEO]\s+)+/g, '')
        .replace(/(?:\s+[eoEO])+$/g, '')
        .trim(),
    )
    .filter(seg => seg.includes('='));

  // Cerchiamo la proporzione valida tra i segmenti con '='
  let foundProp: {
    canonicalProp: string;
    rawTerms: [string, string, string, string];
    fromFractionRatioForm?: boolean;
    vars: Set<string>;
    segIndex: number;
  } | null = null;

  for (let i = 0; i < rawSegments.length; i++) {
    try {
      const parsed = parseProportionStructure(rawSegments[i]);
      if (parsed.extraCondition) continue;
      const asts = parsed.rawTerms.map(t => parseTermAst(t));
      for (const a of asts) evaluateAstExact(a);
      const vars = new Set<string>();
      for (const a of asts) collectVarsFromAst(a, vars);
      if (vars.size >= 1 && vars.size <= 2) {
        foundProp = {
          canonicalProp: parsed.canonicalOriginal,
          rawTerms: parsed.rawTerms,
          fromFractionRatioForm: parsed.fromFractionRatioForm,
          vars,
          segIndex: i,
        };
        break;
      }
    } catch {
      /* segmento non proporzione: continuiamo */
    }
  }

  if (!foundProp) {
    // Tentiamo l'estrazione da problema scritto interamente a parole
    const verbal = extractPurelyVerbalProblem(trimmed);
    if (verbal) {
      const parsedVerbal = parseProportionStructure(verbal);
      return {
        canonicalMath: parsedVerbal.canonicalOriginal,
        hasNarrativeText: true,
        problemText: cleanMixedDisplayText(trimmed),
      };
    }
    // Fallback per trascrizione letteraria dal microfono (es. "Tre sta a x come sei sta a otto")
    if (allowSpokenFallback) {
      const spokenConverted = convertSpokenItalianMathToSymbolic(trimmed);
      if (spokenConverted && spokenConverted !== trimmed) {
        try {
          const fromSpoken = extractProportionFromInput(spokenConverted, false);
          return {
            canonicalMath: fromSpoken.canonicalMath,
            hasNarrativeText: narrative,
            ...(narrative ? { problemText: cleanMixedDisplayText(trimmed) } : {}),
          };
        } catch {
          /* proseguiamo con l'errore standard */
        }
      }
    }
    // Se non era narrativo, rilanciamo l'errore specifico di parseProportionStructure
    if (!narrative) {
      const p = parseProportionStructure(trimmed);
      return { canonicalMath: p.canonicalOriginal, hasNarrativeText: false };
    }
    throw new Error(
      'Nel testo non ho trovato una proporzione valida (ad es. A : B = C : D). Controlla il testo dell’esercizio o aggiungi la proporzione.',
    );
  }

  // Se la proporzione ha 1 sola incognita, abbiamo già tutto!
  if (foundProp.vars.size === 1) {
    return {
      canonicalMath: foundProp.canonicalProp,
      hasNarrativeText: narrative,
      ...(narrative ? { problemText: cleanMixedDisplayText(trimmed) } : {}),
    };
  }

  // Se la proporzione ha 2 incognite, cerchiamo la seconda relazione valida nelle STESSE 2 incognite
  // (ignorando eventuali esempi generici nel testo come "x + y = k" dove compare una terza lettera 'k'!)
  const propVarsArr = [...foundProp.vars].sort() as [string, string];
  let bestCondClause: string | null = null;

  for (let i = 0; i < rawSegments.length; i++) {
    if (i === foundProp.segIndex) continue;
    const cand = normalizeKeyboardNotation(rawSegments[i]);
    const eqSides = cand.split('=');
    if (eqSides.length !== 2 || !eqSides[0].trim() || !eqSides[1].trim()) continue;
    try {
      const lAst = parseTermAst(eqSides[0].trim());
      const rAst = parseTermAst(eqSides[1].trim());
      const lPoly = evaluateAstExact(lAst);
      const rPoly = evaluateAstExact(rAst);
      const condVars = new Set<string>();
      collectVarsFromAst(lAst, condVars);
      collectVarsFromAst(rAst, condVars);
      if (condVars.size === 0) continue;
      // Tutte le lettere della condizione devono appartenere alle due incognite della proporzione!
      const allInProp = [...condVars].every(v => foundProp!.vars.has(v));
      if (!allInProp) continue;
      // Deve essere di primo grado
      const hasHigherDeg = [...lPoly.terms.keys(), ...rPoly.terms.keys()].some(k => k.includes('^'));
      if (hasHigherDeg) continue;
      bestCondClause = `${eqSides[0].trim()}=${eqSides[1].trim()}`;
      break;
    } catch {
      /* segmento non equazione valida: ignoriamo */
    }
  }

  if (!bestCondClause) {
    bestCondClause = extractVerbalConstraint(trimmed, propVarsArr);
  }

  if (!bestCondClause && allowSpokenFallback) {
    const spokenConverted = convertSpokenItalianMathToSymbolic(trimmed);
    if (spokenConverted && spokenConverted !== trimmed) {
      try {
        const fromSpoken = extractProportionFromInput(spokenConverted, false);
        return {
          canonicalMath: fromSpoken.canonicalMath,
          hasNarrativeText: narrative,
          ...(narrative ? { problemText: cleanMixedDisplayText(trimmed) } : {}),
        };
      } catch {
        bestCondClause = extractVerbalConstraint(spokenConverted, propVarsArr);
      }
    }
  }

  if (!bestCondClause) {
    throw new Error(
      `Nel problema compaiono due incognite (${propVarsArr[0]} e ${propVarsArr[1]}), ma manca la seconda relazione (ad esempio ${propVarsArr[0]} + ${propVarsArr[1]} = ... oppure ${propVarsArr[0]} - ${propVarsArr[1]} = ...).`,
    );
  }

  const combined = parseProportionStructure(`${foundProp.canonicalProp};${bestCondClause}`);
  return {
    canonicalMath: combined.canonicalOriginal,
    hasNarrativeText: narrative,
    ...(narrative ? { problemText: cleanMixedDisplayText(trimmed) } : {}),
  };
}

function isAstAlreadyNormal(node: TermAst): boolean {
  switch (node.kind) {
    case 'num':
      return !node.needsGeneratorBox;
    case 'var':
      return true;
    case 'neg':
      return node.child.kind === 'num' ? !node.child.needsGeneratorBox : node.child.kind === 'var';
    case 'mul':
      return (
        node.factors.length === 2 &&
        node.factors[0].op === '*' &&
        node.factors[1].op === '*' &&
        (node.factors[0].node.kind === 'num' ||
          (node.factors[0].node.kind === 'neg' && node.factors[0].node.child.kind === 'num')) &&
        node.factors[1].node.kind === 'var'
      );
    case 'add':
      if (node.items.length > 2) return false;
      return node.items.every(it => isAstAlreadyNormal(it.node));
    default:
      return false;
  }
}

/** Sceglie in modo matematicamente accurato quale proprietà è più indicata per l'esercizio
 * e genera una spiegazione chiara e concisa di poche righe (modificabile dall'utente),
 * senza mai anticipare il risultato finale. */
export function recommendProportionAnalysis(rawInput: string): ProportionSuggestion {
  const extracted = extractProportionFromInput(rawInput);
  const parsed = parseProportionStructure(extracted.canonicalMath);
  const termAsts = parsed.rawTerms.map(t => parseTermAst(t)) as [TermAst, TermAst, TermAst, TermAst];
  const polys = termAsts.map(evaluateAstExact) as [PolyForm, PolyForm, PolyForm, PolyForm];

  const varSet = new Set<string>();
  for (const a of termAsts) collectVarsFromAst(a, varSet);
  let condLPoly: PolyForm | null = null;
  let condRPoly: PolyForm | null = null;
  if (parsed.extraCondition) {
    const lAst = parseTermAst(parsed.extraCondition.rawLeft);
    const rAst = parseTermAst(parsed.extraCondition.rawRight);
    collectVarsFromAst(lAst, varSet);
    collectVarsFromAst(rAst, varSet);
    condLPoly = evaluateAstExact(lAst);
    condRPoly = evaluateAstExact(rAst);
  }

  const vars = [...varSet].sort();
  const hasUnreducedTerms = termAsts.some(a => !isAstAlreadyNormal(a));
  const tipoIntro = extracted.hasNarrativeText ? 'un problema con proporzione' : 'una proporzione';

  if (vars.length === 2 && condLPoly && condRPoly) {
    const [u, v] = vars;
    let alpha = polyCoeff(condLPoly, u).n - polyCoeff(condRPoly, u).n !== 0n
      ? { n: polyCoeff(condLPoly, u).n * polyCoeff(condRPoly, u).d - polyCoeff(condRPoly, u).n * polyCoeff(condLPoly, u).d, d: polyCoeff(condLPoly, u).d * polyCoeff(condRPoly, u).d }
      : { n: 0n, d: 1n };
    let beta = {
      n: polyCoeff(condLPoly, v).n * polyCoeff(condRPoly, v).d - polyCoeff(condRPoly, v).n * polyCoeff(condLPoly, v).d,
      d: polyCoeff(condLPoly, v).d * polyCoeff(condRPoly, v).d,
    };
    const sameSignSum = (alpha.n > 0n && beta.n > 0n) || (alpha.n < 0n && beta.n < 0n);
    const oppSignDiff = (alpha.n > 0n && beta.n < 0n) || (alpha.n < 0n && beta.n > 0n);

    // Controlliamo se nei rapporti compaiono termini composti del tipo (k - x) : x oppure (k + x) : x
    const cancelsWithComporre =
      vars.some(vr => !rIsZero(polyCoeff(polys[0], vr)) && rEq(polyCoeff(polys[0], vr), rNeg(polyCoeff(polys[1], vr)))) ||
      vars.some(vr => !rIsZero(polyCoeff(polys[2], vr)) && rEq(polyCoeff(polys[2], vr), rNeg(polyCoeff(polys[3], vr))));
    const cancelsWithScomporre =
      vars.some(vr => !rIsZero(polyCoeff(polys[0], vr)) && rEq(polyCoeff(polys[0], vr), polyCoeff(polys[1], vr))) ||
      vars.some(vr => !rIsZero(polyCoeff(polys[2], vr)) && rEq(polyCoeff(polys[2], vr), polyCoeff(polys[3], vr)));

    const hasCompoundRatioTerms = polys.some(p => !polyIsConst(p) && !rIsZero(p.c0));

    let recommendedProperty: ProportionProperty = 'fondamentale';
    let explanation = '';

    if (hasCompoundRatioTerms && cancelsWithComporre) {
      recommendedProperty = 'comporre';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) e la relazione ${parsed.extraCondition?.rawClause}. Usa la proprietà del comporre per semplificare i termini e trovare ${u} e ${v} passo dopo passo.`;
    } else if (hasCompoundRatioTerms && cancelsWithScomporre) {
      recommendedProperty = 'scomporre';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) e la relazione ${parsed.extraCondition?.rawClause}. Usa la proprietà dello scomporre per semplificare i termini e trovare ${u} e ${v} passo dopo passo.`;
    } else if (sameSignSum) {
      recommendedProperty = 'comporre';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) di cui conosciamo la somma (${parsed.extraCondition?.rawClause}). Usa la proprietà del comporre per trovare prima un'incognita e poi l'altra.`;
    } else if (oppSignDiff) {
      recommendedProperty = 'scomporre';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) di cui conosciamo la differenza (${parsed.extraCondition?.rawClause}). Usa la proprietà dello scomporre per sostituire subito la differenza nota.`;
    } else {
      recommendedProperty = 'fondamentale';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) e la relazione ${parsed.extraCondition?.rawClause}. Usa la proprietà fondamentale insieme alla relazione data.`;
    }

    // Verifica di sicurezza che buildProportion riesca con la proprietà consigliata; altrimenti fallback a fondamentale
    try {
      buildProportion(extracted.canonicalMath, recommendedProperty);
    } catch {
      recommendedProperty = 'fondamentale';
      explanation = `È ${tipoIntro} con due incognite (${u} e ${v}) e la relazione ${parsed.extraCondition?.rawClause}. Usa la proprietà fondamentale per ricavare ${u} e ${v}.`;
    }

    return {
      extractedMath: extracted.canonicalMath,
      hasNarrativeText: extracted.hasNarrativeText,
      problemText: extracted.problemText,
      recommendedProperty,
      explanation,
    };
  }

  // Caso a 1 incognita
  const v = vars[0] ?? 'x';
  const c0 = polyCoeff(polys[0], v);
  const c1 = polyCoeff(polys[1], v);
  const c2 = polyCoeff(polys[2], v);
  const c3 = polyCoeff(polys[3], v);

  const cancelsComporre =
    (!rIsZero(c0) && rEq(c0, rNeg(c1))) || (!rIsZero(c2) && rEq(c2, rNeg(c3)));
  const cancelsScomporre =
    (!rIsZero(c0) && rEq(c0, c1)) || (!rIsZero(c2) && rEq(c2, c3));
  const isContinuous =
    ( !rIsZero(c1) && !rIsZero(c2) && rIsZero(c0) && rIsZero(c3) && rIsZero(polys[1].c0) && rIsZero(polys[2].c0) ) ||
    ( !rIsZero(c0) && !rIsZero(c3) && rIsZero(c1) && rIsZero(c2) && rIsZero(polys[0].c0) && rIsZero(polys[3].c0) );

  let recommendedProperty: ProportionProperty = 'fondamentale';
  let explanation = '';

  if (cancelsComporre) {
    recommendedProperty = 'comporre';
    explanation = `È ${tipoIntro} con una incognita (${v}). Usa la proprietà del comporre per eliminare ${v} dalla parentesi e fare conti più semplici.`;
  } else if (cancelsScomporre) {
    recommendedProperty = 'scomporre';
    explanation = `È ${tipoIntro} con una incognita (${v}). Usa la proprietà dello scomporre per eliminare ${v} dalla parentesi e fare conti più semplici.`;
  } else if (isContinuous) {
    recommendedProperty = 'fondamentale';
    explanation = `È una proporzione continua con incognita ${v}. Usa la proprietà fondamentale (medi per medi uguale estremi per estremi) per trovare ${v}.`;
  } else if (hasUnreducedTerms) {
    recommendedProperty = 'fondamentale';
    explanation = `È ${tipoIntro} con una incognita (${v}) e piccoli conti dentro i termini. Calcola prima i termini e poi usa la proprietà fondamentale.`;
  } else {
    recommendedProperty = 'fondamentale';
    explanation = `È ${tipoIntro} con una incognita (${v}). Usa la proprietà fondamentale (prodotto dei medi uguale prodotto degli estremi) per trovare ${v}.`;
  }

  try {
    buildProportion(extracted.canonicalMath, recommendedProperty);
  } catch {
    recommendedProperty = 'fondamentale';
  }

  return {
    extractedMath: extracted.canonicalMath,
    hasNarrativeText: extracted.hasNarrativeText,
    problemText: extracted.problemText,
    recommendedProperty,
    explanation,
  };
}

const PROPERTY_MATCHERS: { id: ProportionProperty; regex: RegExp }[] = [
  { id: 'scomporre', regex: /\bscomporre\b|\bscomposizion[ei]\b/gi },
  { id: 'comporre', regex: /\bcomporre\b|\bcomposizion[ei]\b/gi },
  { id: 'invertire', regex: /\binvertire\b|\binversion[ei]\b/gi },
  { id: 'permutare', regex: /\bpermutare\b|\bpermutazion[ei]\b/gi },
  { id: 'fondamentale', regex: /\bfondamentale\b|prodotto\s+dei\s+medi/gi },
];

/** Legge dal testo editabile dell'utente quale proprietà applicare.
 * Se l'utente modifica il testo cambiando il nome della proprietà (o scrivendo in fondo
 * "usa invece la proprietà dello scomporre"), prende l'ultima proprietà affermata positivamente. */
export function resolvePropertyFromText(
  explanationText: string,
  fallback: ProportionProperty = 'fondamentale',
): ProportionProperty {
  const text = (explanationText ?? '').trim();
  if (!text) return fallback;

  type Hit = { id: ProportionProperty; index: number; negated: boolean };
  const hits: Hit[] = [];

  for (const { id, regex } of PROPERTY_MATCHERS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const prefix = text.slice(Math.max(0, m.index - 45), m.index).toLowerCase();
      const negated = /\b(?:non|invece\s+di|invece\s+della|invece\s+dello|invece\s+del|anzich[eé]|piuttosto\s+che|evita(?:re)?|senza)\b[^.;,!\n]*$/.test(
        prefix,
      );
      hits.push({ id, index: m.index, negated });
    }
  }

  if (!hits.length) return fallback;
  hits.sort((a, b) => a.index - b.index);
  const positiveHits = hits.filter(h => !h.negated);
  if (positiveHits.length > 0) {
    return positiveHits[positiveHits.length - 1].id;
  }
  return fallback;
}

export { getPropertyInfo, PROPORTION_PROPERTIES };
