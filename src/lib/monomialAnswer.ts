/* Verifica esatta per il solo risultato di un prodotto di monomi semplici.
 * Non valuta tramite IA o sostituzioni approssimate. La forma deve essere
 * già semplificata: 6x² è accettata, 3x·2x o 6x·x non sono risultati svolti. */
import { div, mul, neg, parse, q, type Q } from './equazioni';

type Powers = Record<string, number>;
type Mono = { coefficient: Q; powers: Powers; unsimplified: boolean };
const isUnit = (value: Q) => value.n === value.d || value.n === -value.d;
const empty = (powers: Powers) => Object.keys(powers).length === 0;
const variable = (name: string): Mono => ({ coefficient:q(1), powers:{[name]:1}, unsimplified:false });
const scalar = (value: Q): Mono => ({ coefficient:value, powers:{}, unsimplified:false });

const ring = {
  num:scalar,
  variable:() => variable('x'),
  special:() => variable('y'),
  // i può comparire come parte letterale in un monomio complesso già
  // semplificato (es. 2ix). I prodotti con i² restano da svolgere e non
  // vengono accettati come monomi già ridotti.
  symbol:(name:string) => {if(name==='z'||name==='t'||name==='i')return variable(name);throw Error('Lettera non prevista');},
  // Un risultato monomiale non è una somma da eseguire né un'equazione.
  add:(_a:Mono,_b:Mono):Mono => {throw Error('Non è un singolo monomio');},
  neg:(a:Mono):Mono => ({...a,coefficient:neg(a.coefficient)}),
  mul:(a:Mono,b:Mono):Mono => {
    const powers={...a.powers};
    let repeated=false;
    for(const [name,n] of Object.entries(b.powers)){
      if(powers[name])repeated=true;
      powers[name]=(powers[name]||0)+n;
    }
    // 3·2 resta un conto; una singola frazione come 3/2 è invece un dato.
    const multipleCoefficients=!isUnit(a.coefficient)&&!isUnit(b.coefficient);
    return {coefficient:mul(a.coefficient,b.coefficient),powers,
      unsimplified:a.unsimplified||b.unsimplified||repeated||multipleCoefficients};
  },
  div:(a:Mono,b:Mono):Mono => {
    if(!empty(b.powers)||b.coefficient.n===0n)throw Error('Denominatore non numerico');
    return {coefficient:div(a.coefficient,b.coefficient),powers:{...a.powers},
      unsimplified:a.unsimplified||b.unsimplified};
  },
  pow:(a:Mono,n:number):Mono => {
    if(!Number.isInteger(n)||n<0||n>32)throw Error('Esponente non ammesso');
    if(!empty(a.powers)){
      if(n===0)throw Error('Potenza zero non ammessa');
      const powers=Object.fromEntries(Object.entries(a.powers).map(([name,count])=>[name,count*n]));
      let coefficient=q(1);for(let i=0;i<n;i++)coefficient=mul(coefficient,a.coefficient);
      return {coefficient,powers,
        unsimplified:a.unsimplified||(n!==1&&(a.coefficient.n!==a.coefficient.d))};
    }
    let value=q(1);for(let i=0;i<n;i++)value=mul(value,a.coefficient);
    return {coefficient:value,powers:{},unsimplified:a.unsimplified||n>1};
  },
};

/** 'unverifiable' non è un errore dello studente: la scrittura va corretta. */
export function monomialAnswer(value:string,expected:string):'correct'|'wrong'|'unverifiable' {
  try {
    const actual=parse(value,ring), target=parse(expected,ring);
    if(actual.unsimplified||target.unsimplified)return 'wrong';
    if(actual.coefficient.n===0n&&target.coefficient.n===0n)return 'correct';
    if(actual.coefficient.n!==target.coefficient.n||actual.coefficient.d!==target.coefficient.d)return 'wrong';
    const names=new Set([...Object.keys(actual.powers),...Object.keys(target.powers)]);
    return [...names].every(name=>(actual.powers[name]||0)===(target.powers[name]||0))?'correct':'wrong';
  } catch {return 'unverifiable';}
}

