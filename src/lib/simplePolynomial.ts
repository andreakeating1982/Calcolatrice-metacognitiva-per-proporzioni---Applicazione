/* Polinomi razionali in x, y, z per il solo controllo ESATTO dei prodotti.
 * Nessuna IA, campionamento o valutazione approssimata. Gli indicatori di
 * forma impediscono di accettare come già svolto un prodotto o una somma di
 * termini simili. Strumento non generale: funzioni e denominatori letterali
 * vengono rifiutati senza indovinare una risposta. */
import type {Q} from './equazioni';

type Ring<T> = {num(v:Q):T;variable():T;special?():T;symbol?(name:string):T;
  add(a:T,b:T):T;neg(a:T):T;mul(a:T,b:T):T;div(a:T,b:T):T;pow(a:T,n:number):T};
export type PolynomialTools = {parse<T>(s:string,ring:Ring<T>):T;
  q(n:bigint|number,d?:bigint|number):Q;add(a:Q,b:Q):Q;neg(a:Q):Q;
  mul(a:Q,b:Q):Q;div(a:Q,b:Q):Q;qText(a:Q):string};
export type SimplePolynomial = {terms:Map<string,Q>;unsimplified:boolean};
const LIMIT_TERMS=96, LIMIT_DEGREE=32, LIMIT_NUMBER=280;
const abs=(n:bigint)=>n<0n?-n:n;
const unit=(v:Q)=>abs(v.n)===v.d;
const same=(a:Q,b:Q)=>a.n===b.n&&a.d===b.d;

/** La chiave è la sequenza ordinata delle lettere, una per ogni esponente. */
function bounded(value:Q, t:PolynomialTools):Q {
  if(t.qText(value).length>LIMIT_NUMBER)throw Error('Coefficiente troppo lungo.');
  return value;
}
function clean(map:Map<string,Q>):Map<string,Q> {
  return new Map([...map].filter(([,v])=>v.n!==0n));
}
function scalar(value:Q):SimplePolynomial {
  return {terms:value.n?new Map([['',value]]):new Map(),unsimplified:false};
}
function variable(name:string,t:PolynomialTools):SimplePolynomial {
  return {terms:new Map([[name,t.q(1)]]),unsimplified:false};
}
function oneTerm(poly:SimplePolynomial):[string,Q]|null {
  return poly.terms.size===1?poly.terms.entries().next().value as [string,Q]:null;
}

export function readSimplePolynomial(input:string,t:PolynomialTools):SimplePolynomial {
  const put=(terms:Map<string,Q>,key:string,value:Q)=>{
    if(key.length>LIMIT_DEGREE)throw Error('Grado troppo alto.');
    terms.set(key,bounded(t.add(terms.get(key)||t.q(0),value),t));
    if(terms.size>LIMIT_TERMS)throw Error('Troppi termini.');
  };
  const ring:Ring<SimplePolynomial>={
    num:v=>scalar(bounded(v,t)),variable:()=>variable('x',t),special:()=>variable('y',t),
    symbol:name=>{if(!/^[xyzt]$/i.test(name))throw Error('Lettera non prevista.');return variable(name.toLowerCase(),t);},
    add:(a,b)=>{
      const terms=new Map(a.terms),duplicate=[...b.terms.keys()].some(k=>terms.has(k));
      for(const [key,value] of b.terms)put(terms,key,value);
      return {terms:clean(terms),unsimplified:a.unsimplified||b.unsimplified||duplicate};
    },
    neg:a=>({terms:new Map([...a.terms].map(([key,value])=>[key,t.neg(value)])),unsimplified:a.unsimplified}),
    mul:(a,b)=>{
      const left=oneTerm(a),right=oneTerm(b),terms=new Map<string,Q>();
      for(const [ka,va] of a.terms)for(const [kb,vb] of b.terms)
        put(terms,[...ka,...kb].sort().join(''),t.mul(va,vb));
      // x·x, 3x·2 e il prodotto di una somma devono ancora essere svolti.
      // Un solo coefficiente accanto a x o a xy è già un monomio completo.
      const repeated=!!left&&!!right&&[...new Set(left[0])].some(c=>right[0].includes(c));
      const coefficientProduct=!!left&&!!right&&!unit(left[1])&&!unit(right[1]);
      const distributed=a.terms.size>1||b.terms.size>1;
      const zeroFactor=(!a.terms.size&&b.terms.size>0)||(!b.terms.size&&a.terms.size>0);
      return {terms:clean(terms),unsimplified:a.unsimplified||b.unsimplified||repeated||coefficientProduct||distributed||zeroFactor};
    },
    div:(a,b)=>{
      const den=oneTerm(b);
      if(!den||den[0]||!den[1].n)throw Error('Il denominatore non è numerico.');
      return {terms:new Map([...a.terms].map(([key,value])=>[key,bounded(t.div(value,den[1]),t)])),
        unsimplified:a.unsimplified||b.unsimplified};
    },
    pow:(a,n)=>{
      if(!Number.isInteger(n)||n<0||n>LIMIT_DEGREE)throw Error('Esponente non previsto.');
      if(!n){if(!a.terms.size)throw Error('Potenza zero non definita.');return {...scalar(t.q(1)),unsimplified:true};}
      let result=scalar(t.q(1));
      for(let i=0;i<n;i++)result=ring.mul(result,a);
      const term=oneTerm(a);
      // x^2 è già scritto in forma canonica; (3x)^2 e (x+y)^2 no.
      const alreadyPower=!!term&&!!term[0]&&term[0].length===1&&term[1].n===term[1].d;
      return {terms:result.terms,unsimplified:a.unsimplified||(n>1&&!alreadyPower)};
    },
  };
  return t.parse(input,ring);
}

export function equalSimplePolynomials(a:SimplePolynomial,b:SimplePolynomial):boolean {
  const keys=new Set([...a.terms.keys(),...b.terms.keys()]);
  return [...keys].every(key=>{
    const av=a.terms.get(key),bv=b.terms.get(key);
    return av&&bv?same(av,bv):!av&&!bv;
  });
}

/** Scrittura lineare completa, adatta sia al parser sia alla lavagna. */
export function simplePolynomialText(poly:SimplePolynomial,t:PolynomialTools):string {
  const entries=[...poly.terms].filter(([,q])=>q.n!==0n)
    .sort(([a],[b])=>b.length-a.length||a.localeCompare(b));
  if(!entries.length)return '0';
  return entries.map(([key,value],index)=>{
    const sign=value.n<0n?'-':index?'+':'',magnitude=t.q(abs(value.n),value.d);
    const counts=new Map<string,number>();for(const letter of key)counts.set(letter,(counts.get(letter)||0)+1);
    const vars=[...counts].map(([letter,power])=>power===1?letter:`${letter}^${power}`).join('');
    const number=vars&&magnitude.n===magnitude.d?'':t.qText(magnitude);
    const coefficient=number.includes('/')?`(${number})`:number;
    // La moltiplicazione implicita è accettata dal parser e corrisponde
    // alla notazione scolastica: il coefficiente non ha un punto accanto a x.
    return sign+coefficient+vars;
  }).join('');
}

