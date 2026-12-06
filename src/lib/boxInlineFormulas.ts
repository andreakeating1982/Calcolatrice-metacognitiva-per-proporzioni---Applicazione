/**
 * Individua le formule matematiche scritte dentro le istruzioni testuali dei box
 * (es. "B : A = D : C", "ax² + bx + c = 0", "Δ = b² − 4·a·c", "(−b − √Δ) / (2a)",
 * "x + y = 19/10", "x = (3/5)·y", "x²", "b²", "−4·a·c", "3/5", "x", "y")
 * per visualizzarle sempre in grassetto marrone e distinguerle nettamente dal resto
 * delle istruzioni italiane, senza mai evidenziare parole comuni come "a", "e", "i", "o".
 */

export type InstructionSegment = {
  text: string;
  isFormula: boolean;
};

/** Converte eventuali residui LaTeX semplici in un testo istruzione in formato leggibile. */
function cleanInlineLatex(raw: string): string {
  return raw
    .replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\cdot/g, '·')
    .replace(/\\left\(/g, '(')
    .replace(/\\right\)/g, ')')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
}

// Atomi matematici validi (mai parole italiane multi-lettera come "incognita" o "prodotto"):
// - numeri / frazioni / decimali: 12, 5/3, 0,5
// - simboli con apice/pedice/radice: x², b², ax², 2a, 4ac, √Δ, √(9), x₁, y₂
// - lettere singole usate in formule (A-D, a-c, x, y, z, t, Δ)
const ATOM =
  String.raw`(?:√(?:\([^()]+\)|[A-Za-zΔ0-9²³]+)|(?:[−-]?\d+(?:[.,]\d+)?(?:\/\d+)?(?:[a-zA-ZΔ][²³¹⁰⁴-⁹₀-₉]*)?)|(?:[−-]?(?:ax²|bx|2a|4ac|[a-zA-ZΔ][²³¹⁰⁴-⁹₀-₉]+))|(?:[−-]?[A-Da-dx-zΔ]))`;

const GROUP = String.raw`(?:\(\s*${ATOM}(?:\s*[+:−*/·=-]\s*${ATOM})*\s*\)|${ATOM})`;
const OP = String.raw`(?:\s*(?:=|:|\+|−|-|·|\*|\/)\s*)`;

// 1. Espressione composta con almeno un operatore matematico (=, :, +, -, −, ·, *, /)
//    Es.: "B : A = D : C", "ax² + bx + c = 0", "Δ = b² − 4·a·c", "(−b − √Δ) / (2a)",
//         "x = 1/6 + y", "x = (3/5)·y", "x + y", "−b / (2a)", "−4·a·c", "19/10", "3/5"
const COMPOUND_FORMULA = `${GROUP}(?:${OP}${GROUP})+`;

// 2. Singolo termine con potenza, pedice, radice o Δ: "x²", "b²", "x₁", "y₂", "√Δ", "Δ"
const SYMBOLIC_ATOM = String.raw`(?:√(?:\([^()]+\)|[A-Za-zΔ0-9²³]+)|(?:[a-zA-Z][²³¹⁰⁴-⁹₀-₉]+)|Δ)`;

// 3. Incognita isolata tipica delle proporzioni (x, y, z, t) non parte di una parola italiana
const STANDALONE_UNKNOWN = String.raw`(?:[xyzt])`;

// 4. Costante con segno davanti o numero negativo isolato (es. "-3", "−5")
const SIGNED_NUM = String.raw`(?:[−-]\d+(?:[.,]\d+)?)`;

const FORMULA_RE = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${COMPOUND_FORMULA}|${SYMBOLIC_ATOM}|${SIGNED_NUM}|${STANDALONE_UNKNOWN})(?![\\p{L}\\p{N}_])`,
  'gu',
);

export function splitBoxInstructionFormulas(rawText: string): InstructionSegment[] {
  const text = cleanInlineLatex(rawText);
  if (!text) return [];
  const out: InstructionSegment[] = [];
  let last = 0;

  for (const m of text.matchAll(FORMULA_RE)) {
    const matchText = m[0];
    const start = m.index ?? 0;
    // Evita di catturare parole con trattino o sigle tipo "passo-passo" o falsi positivi vuoti
    if (!matchText) continue;
    // Non evidenziare "a"-"d" isolati: la regex li permette solo dentro COMPOUND_FORMULA;
    // proteggi comunque da eventuali "a-b" tra parole (già escluso dai lookaround \p{L})
    if (start > last) {
      out.push({ text: text.slice(last, start), isFormula: false });
    }
    out.push({ text: matchText, isFormula: true });
    last = start + matchText.length;
  }

  if (last < text.length) {
    out.push({ text: text.slice(last), isFormula: false });
  }
  return out;
}
