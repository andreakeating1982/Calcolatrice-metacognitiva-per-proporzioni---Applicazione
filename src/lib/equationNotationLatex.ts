import { appNotationToLatex } from './appNotationLatex';
import { normalizeKeyboardDisplayNotation } from './keyboardNotation';
import { schoolMonomialNotation } from './schoolMonomialNotation';

/** Le graffe di raggruppamento vanno mostrate, non confuse con quelle
 * strutturali di un comando LaTeX (come \\overline{3} o x^{2}). */
function visibleGroupingBraces(source: string): string {
  const stack: boolean[] = [];
  let out = '';
  for (let i=0; i<source.length; i++) {
    const c=source[i];
    if(c==='{' && source[i-1]!=='\\') {
      const structural=(stack.at(-1)===true)||/(?:\\[a-zA-Z]+(?:\[[^\]]+\])?|\^|_)\s*$/.test(source.slice(0,i));
      stack.push(structural);out+=structural?'{':'\\{';
    } else if(c==='}' && source[i-1]!=='\\') {
      const structural=stack.pop();out+=structural?'}':'\\}';
    } else out+=c;
  }
  return out;
}

/** La resa non modifica mai l'equazione che viene verificata dal motore. */
export function equationToLatex(text: string): string {
  // Nel sistema il separatore è solo sintassi di input: la presentazione
  // mostra due righe e la graffa, anche nel quaderno stampato.
  const equations = text.split(';');
  if (equations.length >= 2 && equations.length <= 4 && equations.every(part => part.trim())) {
    return `\\begin{cases}${equations.map(part => equationToLatex(part)).join('\\\\')}\\end{cases}`;
  }
  try {
    let displayed = normalizeKeyboardDisplayNotation(text).replace(/sqrt(?=\s*\()/gi, '√').replace(/\//g, '⁄');
    displayed = visibleGroupingBraces(displayed).replace(/abs\(([^()]*)\)/gi, '|$1|')
      .replace(/\bconj\(([^()]+)\)/gi, '\\overline{$1}')
      .replace(/log(\d+)\^(\d+)\(/gi, '\\log_{$1}^{$2}(')
      .replace(/log(\d+)\(/gi, '\\log_{$1}(')
      .replace(/\blog\^(\d+)\(/gi, '\\log^{$1}(')
      .replace(/\blog\(/gi, '\\log(')
      .replace(/\bln\^(\d+)\(/gi, '\\ln^{$1}(')
      .replace(/(?<!\\)\bln\(/gi, '\\ln(')
      .replace(/\b(sin|sen|cos|tan|tg|cot|cotg|ctg)\^(\d+)\(/gi, (_match, name: string, exp: string) => {
        const low = name.toLowerCase();
        const cmd = low === 'sen' ? 'sin' : low === 'tg' ? 'tan' : (low === 'cotg' || low === 'ctg') ? 'cot' : low;
        return `\\${cmd}^{${exp}}(`;
      })
      .replace(/\b(sin|sen|cos|tan|tg|cot|cotg|ctg)\(/gi, (_match, name: string) => {
        const low = name.toLowerCase();
        const cmd = low === 'sen' ? 'sin' : low === 'tg' ? 'tan' : (low === 'cotg' || low === 'ctg') ? 'cot' : low;
        return `\\${cmd}(`;
      });
    displayed = displayed.replace(/π/g, 'pi');
    const converted = appNotationToLatex(displayed)
      .replace(/(?<!\\)\bpi\b/gi, '\\pi');
    return schoolMonomialNotation(converted);
  } catch {
    return text;
  }
}

