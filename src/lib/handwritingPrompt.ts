/** Istruzioni comuni al server e ai test della lettura della lavagna.
 * Concise e mirate per massima velocità e precisione: non contengono mai
 * l'equazione dell'esercizio, la soluzione attesa o dati dello studente. */
export type InkBias = 'cifra' | 'lettera' | 'equazione' | 'monomio' | 'polinomio';

export function handwritingPrompt(bias: InkBias): string {
  const focus =
    bias === 'lettera'
      ? 'Risposta numerica/complessa: conserva la lettera i se scritta (non cambiarla in 1).'
      : bias === 'equazione'
        ? 'Proporzione o frammento matematico: conserva lettere (x, y, ecc.), distingui x da *, conserva SEMPRE i due punti : del rapporto, = e ; se presenti. Non completare pezzi incompleti.'
        : bias === 'monomio'
          ? 'Monomio: conserva coefficiente, segno, lettere (x, y, z, t) ed esponenti.'
          : bias === 'polinomio'
            ? 'Polinomio: trascrivi tutti i termini nell’ordine scritto con segni, coefficienti, lettere (x, y, z, t) ed esponenti.'
            : 'Risposta numerica (intero, decimale con virgola, frazione o radice): un tratto verticale singolo è 1, non l. Non inventare cifre.';

  return `Trascrivi fedelmente i soli tratti matematici scritti a mano su fondo bianco, su una sola riga. ${focus}
NON risolvere, NON calcolare, NON semplificare e NON aggiungere simboli non scritti. Se illeggibile scrivi ?.
Notazione lineare: cifre, lettere, +, -, * per moltiplicare, : per divisione/rapporto (MAI / per : o ÷), / SOLO per frazioni impilate come (num)/(den) o num/den, ^ per esponenti, virgola per decimali, sqrt(...) per radice quadrata. Niente LaTeX, markdown o commenti.`;
}
