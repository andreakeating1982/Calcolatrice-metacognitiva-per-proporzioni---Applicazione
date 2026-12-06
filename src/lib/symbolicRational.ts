/* Polinomi multivariati razionali esatti, usati solo dai nuovi percorsi.
 * Le restrizioni provengono dalle divisioni ORIGINALI: non si cancellano
 * quando una frazione o un fattore si semplifica. Nessun dato viene stimato. */
import type { Q } from './equazioni';

export type Polynomial = Map<string, Q>; // chiave: lettere ripetute e ordinate
export type SymbolicTools = {
 normalize(s:string):string;
 parse<T>(s:string,ring:SymbolicRing<T>):T;
 q(n:bigint|number,d?:bigint|number):Q;
 add(a:Q,b:Q):Q; neg(a:Q):Q; mul(a:Q,b:Q):Q;
 qText(a:Q):string; qLatex(a:Q):string;
};
type SymbolicRing<T>={num(q:Q):T;variable():T;special?():T;symbol?(s:string):T;
 add(a:T,b:T):T;neg(a:T):T;mul(a:T,b:T):T;div(a:T,b:T):T;pow(a:T,n:number):T};
export type Fraction={num:Polynomial;den:Polynomial;restrictions:Polynomial[]};
export type ParsedEquation={numerator:Polynomial;restrictions:Polynomial[]};

export function symbolicEnvironment(t:SymbolicTools){
 const z=t.q(0),one=t.q(1);
 const isZero=(q:Q)=>q.n===0n;
 const constant=(q:Q):Polynomial=>isZero(q)?new Map():new Map([['',q]]);
 const variable=(s:string):Polynomial=>new Map([[s,one]]);
 const guard=(p:Polynomial):Polynomial=>{
  if(p.size>150||[...p].some(([key,v])=>key.length>14||String(v.n).length+String(v.d).length>180))
   throw Error('L’espressione simbolica è troppo grande per una verifica esatta.');
  return p;
 };
 const add=(a:Polynomial,b:Polynomial):Polynomial=>{
  const out=new Map(a);for(const [key,value] of b){const v=t.add(out.get(key)||z,value);if(isZero(v))out.delete(key);else out.set(key,v);}return guard(out);
 };
 const neg=(a:Polynomial):Polynomial=>new Map([...a].map(([key,v])=>[key,t.neg(v)]));
 const sub=(a:Polynomial,b:Polynomial)=>add(a,neg(b));
 const mul=(a:Polynomial,b:Polynomial):Polynomial=>{
  const out:Polynomial=new Map();
  for(const [ka,va] of a)for(const [kb,vb] of b){
   const key=[...ka,...kb].sort().join('');
   if(key.length>14)throw Error('Grado troppo alto nell’espressione simbolica.');
   const value=t.add(out.get(key)||z,t.mul(va,vb));
   if(isZero(value))out.delete(key);else out.set(key,value);
   if(out.size>150)throw Error('Troppi termini per una verifica simbolica esatta.');
  }
  return guard(out);
 };
 const fraction=(num:Polynomial,den:Polynomial=constant(one),restrictions:Polynomial[]=[]):Fraction=>({num,den,restrictions});
 const ring:SymbolicRing<Fraction>={
  num:v=>fraction(constant(v)),variable:()=>fraction(variable('x')),special:()=>fraction(variable('y')),
  symbol:name=>{if(name==='i'||name==='e')throw Error('Le lettere i ed e sono riservate; questo percorso richiede coefficienti razionali e parametri reali.');return fraction(variable(name));},
  add:(a,b)=>fraction(add(mul(a.num,b.den),mul(b.num,a.den)),mul(a.den,b.den),[...a.restrictions,...b.restrictions]),
  neg:a=>fraction(neg(a.num),a.den,a.restrictions),
  mul:(a,b)=>fraction(mul(a.num,b.num),mul(a.den,b.den),[...a.restrictions,...b.restrictions]),
  div:(a,b)=>{
   if(!b.num.size)throw Error('Un denominatore è sempre zero: l’espressione non è definita.');
   return fraction(mul(a.num,b.den),mul(a.den,b.num),[...a.restrictions,...b.restrictions,b.num]);
  },
  pow:(a,n)=>{
   if(!Number.isInteger(n)||Math.abs(n)>8)throw Error('Nel percorso simbolico sono ammesse potenze intere da −8 a 8.');
   if(n===0){
    if(!a.num.size)throw Error('La potenza zero di zero non è definita.');
    // La base originale deve essere definita e diversa da zero.
    return fraction(constant(one),constant(one),[...a.restrictions,a.num]);
   }
   let out=fraction(constant(one));
   for(let i=0;i<Math.abs(n);i++)out=ring.mul(out,a);
   return n<0?ring.div(fraction(constant(one)),out):out;
  },
 };
 const key=(p:Polynomial)=>[...p].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}:${v.n}/${v.d}`).join('|');
 const unique=(items:Polynomial[])=>{
  const out=new Map<string,Polynomial>();
  for(const p of items){
   if(!p.size)throw Error('Un denominatore è sempre zero: l’espressione non è definita.');
   if([...p.keys()].every(k=>k===''))continue; // costante razionale non nulla
   out.set(key(p),p);
  }
  if(out.size>12)throw Error('Troppe condizioni di esistenza per questa anteprima.');
  return [...out.values()];
 };
 const equation=(text:string):ParsedEquation=>{
  const parts=text.split('=');if(parts.length!==2||parts.some(x=>!x.trim()))throw Error('Ogni equazione deve avere due membri e un solo segno =.');
  const left=t.parse(parts[0],ring),right=t.parse(parts[1],ring);
  const numerator=sub(mul(left.num,right.den),mul(right.num,left.den));
  return {numerator,restrictions:unique([...left.restrictions,...right.restrictions])};
 };
 const coefficient=(p:Polynomial,powers:Record<string,number>):Polynomial=>{
  const out:Polynomial=new Map(),names=Object.keys(powers);
  for(const [key,value] of p){
   if(names.some(name=>[...key].filter(c=>c===name).length!==powers[name]))continue;
   const rest=[...key].filter(c=>!names.includes(c)).join('');
   const v=t.add(out.get(rest)||z,value);if(isZero(v))out.delete(rest);else out.set(rest,v);
  }
  return guard(out);
 };
 const constantValue=(p:Polynomial):Q|null=>!p.size?z:p.size===1&&p.has('')?p.get('')!:null;
 const print=(p:Polynomial,latex:boolean):string=>{
  const terms=[...p].sort(([a],[b])=>b.length-a.length||a.localeCompare(b));const out:string[]=[];
  for(const [name,value] of terms){
   const sign=value.n<0n?'-':out.length?'+':'',magnitude=t.q(value.n<0n?-value.n:value.n,value.d);
   const counts=new Map<string,number>();for(const c of name)counts.set(c,(counts.get(c)||0)+1);
   const vars=[...counts].map(([v,n])=>n===1?v:latex?`${v}^{${n}}`:`${v}^${n}`).join(latex?'\\cdot ':'*');
   const coeff=name&&magnitude.n===magnitude.d?'':latex?t.qLatex(magnitude):magnitude.d===1n?t.qText(magnitude):`(${t.qText(magnitude)})`;
   out.push(sign+coeff+(coeff&&vars?(latex?'\\cdot ':'*'):'')+vars);
  }
  return out.join('')||'0';
 };
 const latex=(p:Polynomial)=>print(p,true),text=(p:Polynomial)=>print(p,false);
 return {z,one,constant,variable,add,neg,sub,mul,ring,equation,coefficient,constantValue,latex,text,unique,key};
}
export type SymbolicEnvironment=ReturnType<typeof symbolicEnvironment>;

/** Nessuna funzione, costante speciale o lettera viene interpretata come prodotto silenziosamente. */
export function validateSymbolicInput(source:string,unknowns:string[],t:SymbolicTools):string[]{
 const normalized=t.normalize(source);
 if(/(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(/i.test(normalized)||normalized.includes('|'))
  throw Error('Le funzioni con parametri o nei nuovi sistemi non sono ancora supportate.');
 const letters=[...new Set((normalized.match(/[a-z]/gi)||[]).map(x=>x.toLowerCase()))].sort();
 if(letters.includes('i')||letters.includes('e'))throw Error('Le lettere i ed e sono riservate; questo percorso usa parametri reali.');
 const params=letters.filter(x=>!unknowns.includes(x));
 if(params.length>5)throw Error('Sono ammesse al massimo cinque lettere parametriche.');
 return params;
}

export function unknownDegree(p:Polynomial,unknowns:string[]):number {
 return Math.max(0,...[...p.keys()].map(key=>[...key].filter(c=>unknowns.includes(c)).length));
}

