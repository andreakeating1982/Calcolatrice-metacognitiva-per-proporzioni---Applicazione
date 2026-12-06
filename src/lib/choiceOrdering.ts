/** Ordine visivo delle risposte, indipendente dal controllo matematico.
 * Non modifica le opzioni originali né le risposte salvate. Per ogni numero
 * di opzioni, la posizione della risposta giusta cicla 1, 2, 3, ... tra i
 * box dello stesso esercizio. L'offset è fissato quando l'esercizio nasce e
 * salvato nella sessione: un rerender o il rientro non sposta le scelte. */
export function orderChoiceOptions(
  source: readonly string[] | undefined,
  expected: string,
  ordinal: number,
  offset: number,
): string[] {
  const options = [...(source ?? [])];
  if (options.length < 2) return options;
  const from = options.indexOf(expected);
  // Non inventare mai un'opzione mancante: il controllo originale resta il
  // responsabile di identificare la risposta esatta.
  if (from < 0) return options;
  const round = (n:number) => Number.isFinite(n) ? Math.trunc(n) : 0;
  const to = ((round(ordinal) + round(offset)) % options.length + options.length) % options.length;
  if (from !== to) options.splice(to, 0, options.splice(from, 1)[0]);
  return options;
}

/** Punto di partenza stabile anche per le sessioni delle versioni precedenti.
 * Serve solo per distribuire le posizioni; non è un identificatore personale. */
export function initialChoiceOffset(equation:string):number {
  let hash=2166136261;
  for (let i=0;i<equation.length;i++) hash=Math.imul(hash^equation.charCodeAt(i),16777619);
  return (hash>>>0)%6;
}

