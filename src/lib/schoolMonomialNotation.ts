/** Notazione scolastica per i monomi, soltanto in presentazione.
 * «3\u00b7x» diventa «3x», ma il puntino tra due fattori distinti (3x)\u00b7(2x)
 * e quello tra due numeri rimangono. Non altera il testo da calcolare. */
export function schoolMonomialNotation(latex: string): string {
  // Il numeratore può restare una somma da svolgere, come in (3+2)/6·x:
  // non devo semplificarlo soltanto per affiancare la parte letterale.
  const numerator = String.raw`[+-]?\d+(?:[+-]\d+)*`;
  const number = String.raw`[+-]?(?:\d+(?:\{,\}\d+)?|\\(?:d?frac)\s*\{${numerator}\}\s*\{\d+\})`;
  // Comprende anche coefficienti frazionari tra parentesi, ad esempio
  // (\frac{3}{2})\cdot x, senza rimuovere l'operatore fra fattori generici.
  const coefficient = `(?:${number}|(?:\\\\left)?\\(\\s*${number}\\s*(?:\\\\right)?\\))`;
  const coefficientTimesLetter = new RegExp(`(${coefficient})\\s*\\\\(?:cdot|times)\\s*(?=[a-zA-Z])`, 'g');
  let simple=latex.replace(coefficientTimesLetter, '$1');
  // Se la digitazione «5*x/6» viene resa come 5·(x/6), mantenere 5 e 6
  // senza semplificarli ma scriverli nella stessa frazione del monomio.
  // Il vincolo sul contesto evita di interpretare la coda di un decimale.
  simple=simple.replace(/(^|[=+\-(\s])([+-]?\d+)\s*\\(?:cdot|times)\s*\\(d?frac)\s*\{([xyzt](?:\^\{[+-]?\d+\})?)\}\s*\{(\d+)\}/g,
    (_match,prefix:string,coefficient:string,command:string,letter:string,denominator:string)=>`${prefix}\\${command}{${coefficient}${letter}}{${denominator}}`);
  // Anche un coefficiente non ancora calcolato può essere tra parentesi,
  // per esempio ((2)·(4))x. Elimino il solo punto prima della lettera,
  // conservando invece quelli all'interno del calcolo e quelli tra monomi.
  return simple.replace(/(?:\\right)?\)\s*\\(?:cdot|times)\s*(?=[a-zA-Z])/g,(match,offset:number,source:string)=>{
    const end=offset+match.indexOf(')');let depth=0,start=-1;
    for(let i=end;i>=0;i--){
      if(source[i]===')')depth++;
      else if(source[i]==='('&&--depth===0){start=i;break;}
    }
    if(start<0)return match;
    const content=source.slice(start+1,end)
      .replace(/\\(?:left|right|cdot|times|div|dfrac|frac|sqrt|pi|overline)\b/g,'');
    if(!/^[\s\d.,+\-*/^(){}[\]|:]*$/.test(content))return match;
    return match.replace(/\\(?:cdot|times)\s*/, '');
  });
}

