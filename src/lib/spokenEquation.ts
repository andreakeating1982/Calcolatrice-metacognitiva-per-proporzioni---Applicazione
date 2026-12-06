/** Trascrizione locale per dettato di proporzioni e soluzioni nei box:
 * converte numeri italiani (0–9999), frazioni parlate («tre quarti», «un mezzo»,
 * «diciannove decimi»), radici, potenze, parentesi, segni e rapporti («sta a», «come»).
 * Lo studente controlla sempre il risultato prima di confermare. */

const UNITS: Record<string, number> = {
  zero: 0,
  un: 1,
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
};

const TEENS: Record<string, number> = {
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
};

const TENS: Record<string, number> = {
  venti: 20,
  vent: 20,
  trenta: 30,
  trent: 30,
  quaranta: 40,
  quarant: 40,
  cinquanta: 50,
  cinquant: 50,
  sessanta: 60,
  sessant: 60,
  settanta: 70,
  settant: 70,
  ottanta: 80,
  ottant: 80,
  novanta: 90,
  novant: 90,
};

/** Converte un singolo numero italiano scritto in lettere (0–9999) in intero, o null. */
function parseItalianCardinalWord(raw: string): number | null {
  const w = raw
    .toLocaleLowerCase('it-IT')
    .replace(/tré/g, 'tre')
    .trim();
  if (!w) return null;
  if (w in UNITS) return UNITS[w];
  if (w in TEENS) return TEENS[w];
  if (w === 'cento') return 100;
  if (w === 'mille') return 1000;

  let rest = w;
  let total = 0;

  // Migliaia: duemila, tremila, ...
  const milaMatch = rest.match(/^(due|tre|quattro|cinque|sei|sette|otto|nove)mila(.*)$/);
  if (milaMatch) {
    total += UNITS[milaMatch[1]] * 1000;
    rest = milaMatch[2];
    if (!rest) return total;
  } else if (rest.startsWith('mille') && rest.length > 5) {
    total += 1000;
    rest = rest.slice(5);
  }

  // Centinaia: cento..., duecento..., novecento...
  const centoMatch = rest.match(/^(due|tre|quattro|cinque|sei|sette|otto|nove)?cento(.*)$/);
  if (centoMatch) {
    const mult = centoMatch[1] ? UNITS[centoMatch[1]] : 1;
    total += mult * 100;
    rest = centoMatch[2];
    if (!rest) return total;
  }

  if (rest in UNITS) return total + UNITS[rest];
  if (rest in TEENS) return total + TEENS[rest];

  // Decine + eventuali unità (es. venti, ventuno, ventitre, trentacinque, quarantotto)
  const tensKeys = Object.keys(TENS).sort((a, b) => b.length - a.length);
  for (const tk of tensKeys) {
    if (rest === tk && tk.length > 4) return total + TENS[tk];
    if (rest.startsWith(tk)) {
      const tail = rest.slice(tk.length);
      if (!tail) return tk.endsWith('a') || tk.endsWith('i') ? total + TENS[tk] : null;
      if (tail in UNITS && UNITS[tail] >= 1 && UNITS[tail] <= 9) {
        return total + TENS[tk] + UNITS[tail];
      }
    }
  }
  return null;
}

const FRACTION_DENOMINATORS: Record<string, string> = {
  mezzo: '2',
  mezzi: '2',
  mezza: '2',
  mezze: '2',
  terzo: '3',
  terzi: '3',
  quarto: '4',
  quarti: '4',
  quinto: '5',
  quinti: '5',
  sesto: '6',
  sesti: '6',
  settimo: '7',
  settimi: '7',
  ottavo: '8',
  ottavi: '8',
  nono: '9',
  noni: '9',
  decimo: '10',
  decimi: '10',
  undicesimo: '11',
  undicesimi: '11',
  dodicesimo: '12',
  dodicesimi: '12',
  tredicesimo: '13',
  tredicesimi: '13',
  quattordicesimo: '14',
  quattordicesimi: '14',
  quindicesimo: '15',
  quindicesimi: '15',
  sedicesimo: '16',
  sedicesimi: '16',
  diciassettesimo: '17',
  diciassettesimi: '17',
  diciottesimo: '18',
  diciottesimi: '18',
  diciannovesimo: '19',
  diciannovesimi: '19',
  ventesimo: '20',
  ventesimi: '20',
  ventiquattresimo: '24',
  ventiquattresimi: '24',
  venticinquesimo: '25',
  venticinquesimi: '25',
  trentesimo: '30',
  trentesimi: '30',
  quarantesimo: '40',
  quarantesimi: '40',
  cinquantesimo: '50',
  cinquantesimi: '50',
  sessantesimo: '60',
  sessantesimi: '60',
  centesimo: '100',
  centesimi: '100',
};

function replaceItalianNumbers(input: string): string {
  return input.replace(/(?<![\p{L}\p{N}_])[\p{L}]+(?![\p{L}\p{N}_])/gu, word => {
    // Non convertire l'articolo "un" se seguito da parola non matematica (ma "un mezzo" viene gestito prima)
    if (word === 'un') return word;
    const n = parseItalianCardinalWord(word);
    return n !== null ? String(n) : word;
  });
}

function replaceSpokenFractions(input: string): string {
  const denomAlt = Object.keys(FRACTION_DENOMINATORS).join('|');
  // Es. "un mezzo", "tre quarti", "19 decimi", "x mezzi", "ventitré decimi"
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(un|[\\p{L}]+|\\d+)\\s+(${denomAlt})(?![\\p{L}\\p{N}_])`, 'giu');
  return input.replace(re, (full, rawNum: string, rawDen: string) => {
    const den = FRACTION_DENOMINATORS[rawDen.toLocaleLowerCase('it-IT')];
    if (!den) return full;
    if (/^\d+$/.test(rawNum)) return `${rawNum}/${den}`;
    if (/^[xyzabct]$/i.test(rawNum)) return `${rawNum.toLowerCase()}/${den}`;
    const numVal = parseItalianCardinalWord(rawNum);
    if (numVal !== null) return `${numVal}/${den}`;
    return full;
  });
}

function applyCommonMathRules(spoken: string): string {
  let text = spoken
    .toLocaleLowerCase('it-IT')
    .replace(/[−–—]/g, '-')
    .replace(/÷/g, ':')
    .replace(/×/g, '*')
    // Rimuove punteggiatura finale di frase da trascrizione vocale (es. "Dodici." -> "Dodici")
    .replace(/[.!?]+$/g, '')
    .replace(/(\d)\.(?=\s|$)/g, '$1')
    .trim();

  // Frazioni parlate ("tre quarti", "un mezzo", "diciannove decimi") PRIMA dei numeri singoli
  text = replaceSpokenFractions(text);

  // Numeri cardinali italiani (0-9999)
  text = replaceItalianNumbers(text);

  // Riapplica frazioni parlate nel caso il numeratore fosse già stato convertito
  text = replaceSpokenFractions(text);

  // Radici parlate DOPO frazioni e numeri (così "radice quadrata di due terzi" -> "sqrt(2/3)")
  text = text.replace(/\bradice\s+quadrata\s+di\s+([^\s,;=.]+)/gi, 'sqrt($1)');
  text = text.replace(/\bradice\s+di\s+([^\s,;=.]+)/gi, 'sqrt($1)');

  const rules: Array<[RegExp, string]> = [
    [/\b(?:punto e virgola|con somma|con differenza|sapendo che)\b/gi, ';'],
    [/\bsta\s+a(?:d)?\b/gi, ':'],
    [/\bcome\b/gi, '='],
    [/\b(?:aperta\s+parentesi\s+tonda|aperta\s+tonda|aperta\s+parentesi|parentesi\s+aperta|apri\s+parentesi)\b/gi, '('],
    [/\b(?:chiusa\s+parentesi\s+tonda|chiusa\s+tonda|chiusa\s+parentesi|parentesi\s+chiusa|chiudi\s+parentesi)\b/gi, ')'],
    [/\b(?:aperta\s+parentesi\s+quadra|aperta\s+quadra|apri\s+quadra)\b/gi, '['],
    [/\b(?:chiusa\s+parentesi\s+quadra|chiusa\s+quadra|chiudi\s+quadra)\b/gi, ']'],
    [/\b(?:elevato|elevata)\s+alla\s+seconda\b|\b(?:alla\s+seconda|al\s+quadrato)\b/gi, '^2'],
    [/\b(?:elevato|elevata)\s+alla\s+terza\b|\b(?:alla\s+terza|al\s+cubo)\b/gi, '^3'],
    [/\b(?:elevato|elevata)\s+alla\s+quarta\b|\balla\s+quarta\b/gi, '^4'],
    [/\b(?:elevato|elevata)\s+alla\s+quinta\b|\balla\s+quinta\b/gi, '^5'],
    [/\b(?:elevato|elevata)\s+(?:a|alla)\s+(-?\d+)\b/gi, '^$1'],
    [/\buguale(?:\s+a)?\b/gi, '='],
    [/\bdiviso(?:\s+per)?\b/gi, ':'],
    [/\b(?:fratto|su)\b/gi, '/'],
    [/\bper\b/gi, '*'],
    [/(?<![\p{L}\p{N}_])più(?![\p{L}\p{N}_])/giu, '+'],
    [/\bmeno\b/gi, '-'],
    [/\bvirgola\b/gi, ','],
    [/\b(?:ics|ix)\b/gi, 'x'],
    [/\b(?:ipsilon|ipsilonne|ypsilon)\b/gi, 'y'],
    [/\bzeta\b/gi, 'z'],
  ];

  for (const [pattern, replacement] of rules) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

export function spokenEquation(spoken: string): string {
  let text = applyCommonMathRules(spoken);
  // Se compaiono due uguaglianze separate da «con» o «e» (es. x:y=3:5 con x+y=24), usa «;»
  text = text.replace(/(=\s*[^;=]+?)\s+\b(?:con|e)\b\s+(?=[^;=]+=[^;=]+)/gi, '$1;');
  // Non concatenare due numeri dettati separatamente: servono verifica e correzione.
  return text.replace(/(\d)\s+(?=\d)/g, '$1?').replace(/\s+/g, '');
}

/** Converte il dettato vocale di un singolo box di Pagina 3 (numero, frazione,
 * decimale, radice, monomio, polinomio o applicazione di proprietà) in notazione
 * matematica lineare da inserire nel campo del box. */
export function spokenBoxAnswer(spoken: string): string {
  const cleaned = spoken
    .trim()
    .replace(/^(?:il\s+risultato\s+è|risultato|fa|uguale\s+a|è)\s+/i, '')
    .trim();
  if (!cleaned) return '';
  let text = applyCommonMathRules(cleaned);
  // Se nella radice c'era un numero scritto in lettere già convertito, sistema eventuali spazi
  text = text.replace(/sqrt\(\s*([^)]+)\s*\)/g, 'sqrt($1)');
  // Rimuove eventuali punti/virgole finali residui (es. "12," -> "12")
  text = text.replace(/[.,;!?]+$/g, '');
  // Se ci sono due cifre separate solo da uno spazio senza operatore in mezzo, non incollarle alla cieca
  return text.replace(/(\d)\s+(?=\d)/g, '$1 ').replace(/\s*([+\-*/:=^(),[\]])\s*/g, '$1').replace(/\s+/g, '');
}
