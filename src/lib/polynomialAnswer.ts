/* Valida esattamente un risultato polinomiale già sviluppato e semplificato.
 * L'ordine dei termini può cambiare. Un testo non interpretabile non viene
 * contato come errore; un prodotto ancora da svolgere invece non è il risultato. */
import {add,div,mul,neg,parse,q,qText} from './equazioni';
import {equalSimplePolynomials,readSimplePolynomial} from './simplePolynomial';

const tools={parse,q,add,neg,mul,div,qText};
export function polynomialAnswer(value:string,expected:string):'correct'|'wrong'|'unverifiable' {
  try {
    const actual=readSimplePolynomial(value,tools),target=readSimplePolynomial(expected,tools);
    if(actual.unsimplified||target.unsimplified)return 'wrong';
    return equalSimplePolynomials(actual,target)?'correct':'wrong';
  } catch {return 'unverifiable';}
}

