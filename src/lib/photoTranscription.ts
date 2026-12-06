export const photoSystemRules = `Guarda attentamente la barra di ogni frazione e della radice, tutti gli apici e tutte le righe. Se nella foto compare una divisione in riga con i due punti (:) oppure con il segno ÷ (per esempio 5x : 10x oppure 5x ÷ 10x), trascrivila SEMPRE con i due punti : (5x:10x), MAI con la barra / e MAI come frazione impilata. Usa la barra / SOLO quando nella foto c'è una vera frazione con linea di frazione orizzontale (numeratore sopra, denominatore sotto) oppure una barra obliqua /. Se vedi un sistema, separa con un PUNTO E VIRGOLA (;) ciascuna equazione, anche se il punto e virgola non è scritto sulla foto. La graffa grande del sistema indica la struttura: non trascriverla come parentesi del primo membro. Se nella foto c'è una proporzione con due incognite accompagnata dalla loro somma o differenza (ad es. «x : y = 3 : 5 con x + y = 24», «x : y = 7 : 3 essendo x - y = 16» o su due righe), separa la proporzione e la seconda uguaglianza con un PUNTO E VIRGOLA (;) omettendo parole come «con», «essendo», «sapendo che»: esempio x:y=3:5;x+y=24. Non unire mai le due uguaglianze senza punto e virgola. Non interpretare una frazione come due righe di un sistema. Se hai dubbi, usa ? invece di inventare simboli. Un frammento può non contenere =; riportalo com'è, senza completarlo. Le parentesi di raggruppamento rimangono quelle viste.`;

/* Ripristina le righe di un sistema solo quando la risposta visiva ne
 * conserva davvero i separatori. Non indovina la divisione di una stringa
 * con più segni = già unita, e non cambia le parentesi di una riga singola. */
export function normalizePhotoTranscription(raw: string): string {
  let text = raw.replace(/^```(?:json|text|latex)?\s*/i, '').replace(/\s*```$/i, '').trim()
    .replace(/^["'«]+|["'»]+$/g, '').slice(0, 1600);
  // Converte «con», «essendo», «sapendo che» tra due uguaglianze in punto e virgola ;
  text = text.replace(/(=\s*[^;=]+?)\s+\b(?:con|essendo|sapendo\s+che|e)\b\s+(?=[^;=]+=[^;=]+)/gi, '$1;');
  // Alcuni modelli restituiscono il sistema in un ambiente LaTeX cases.
  const hasCases = /\\begin\{(?:cases|aligned|array)\}/i.test(text);
  if (hasCases) {
    text = text.replace(/\\begin\{(?:cases|aligned|array)\}(?:\{[^{}]*\})?/gi, '')
      .replace(/\\end\{(?:cases|aligned|array)\}/gi, '')
      .replace(/\\\\(?:\s*\[[^\]]+\])?/g, '\n').replace(/&/g, '');
  }
  const split = text.split(/[;\r\n]+/).map(line => line.trim()).filter(Boolean);
  // Un sistema richiede 2–4 righe ognuna con un solo = e due membri.
  if (split.length >= 2 && split.length <= 4) {
    let rows = [...split];
    const first = rows[0];
    const firstOpen = (first.match(/\{/g) ?? []).length;
    const firstClose = (first.match(/\}/g) ?? []).length;
    const hadSystemBrace = firstOpen > firstClose && /^(?:\\left\s*\\?\{|\{)/.test(first);
    if (hadSystemBrace) {
      rows[0] = first.replace(/^\\left\s*\\?\{\s*/, '').replace(/^\{\s*/, '');
      rows[rows.length - 1] = rows.at(-1)!.replace(/\\right\s*\.?\s*$/, '');
      const all = rows.join('');
      const open = (all.match(/\{/g) ?? []).length, close = (all.match(/\}/g) ?? []).length;
      // Rimuovi solo una chiusura esterna effettivamente in eccesso.
      if (close > open) rows[rows.length - 1] = rows.at(-1)!.replace(/\}\s*$/, '');
    }
    if (rows.every(row => {
      const eq = row.split('=');
      return eq.length === 2 && !!eq[0].trim() && !!eq[1].trim();
    })) return rows.map(row => row.replace(/\s+/g, '')).join(';');
  }
  return text.replace(/\s+/g, '');
}

/** Più uguali senza separatori sono ambigui: non decidere a quale membro
 * appartiene una cifra. Lascia che l'utente modifichi la trascrizione. */
export function photoNeedsSystemCorrection(text: string): boolean {
  const count = text.match(/=/g)?.length ?? 0;
  if (count <= 1) return false;
  const parts = text.split(';');
  return parts.length < 2 || parts.some(part => (part.match(/=/g)?.length ?? 0) !== 1 || part.startsWith('=') || part.endsWith('='));
}

