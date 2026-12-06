/* Preparazione guidata per espressioni polinomiali con coefficienti
 * razionali e denominatori numerici. Nessun risultato è mostrato prima della
 * risposta del singolo box. Il parser del motore costruisce termini separati
 * (non li somma in silenzio); i conti usano solo aritmetica esatta Q.
 *
 * Sono escluse dalla trasformazione automatica le funzioni, le frazioni con
 * lettere al denominatore e le espansioni oltre i limiti di sicurezza:
 * questi casi richiedono un percorso specifico che conservi il dominio. */
import type {Q,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {guidedProducts} from './guidedProducts';
import {FRACTION_PROMPT,FRACTION_RESULT_TOKEN,fractionExpectedMany,fractionOperationManyLatex,guidedFractionSums,hasFractionsAcrossMembers,type WrittenFraction} from './guidedFractionSums';

type Ring<T> = {num(v:Q):T;variable():T;special?():T;symbol?(name:string):T;
 add(a:T,b:T):T;neg(a:T):T;mul(a:T,b:T):T;div(a:T,b:T):T;pow(a:T,n:number):T};
type Tools = {normalize(s:string):string;parse<T>(s:string,ring:Ring<T>):T;
 q(n:bigint|number,d?:bigint|number):Q;add(a:Q,b:Q):Q;sub(a:Q,b:Q):Q;
 neg(a:Q):Q;mul(a:Q,b:Q):Q;div(a:Q,b:Q):Q;qText(a:Q):string;qLatex(a:Q):string};
type Node={value:Q;op?:'add'|'mul'|'div'|'neg';a?:Node;b?:Node};
type Factor={key:string;coefficient:Q};
type MonomialProduct={left:Factor;right:Factor};
type Term={key:string;coefficient:Node;monomialProduct?:MonomialProduct};
type ExponentStep={variable:string;left:number;right:number;separate:boolean};
type Expansion={expanded:boolean;imaginaryPower:boolean;zeroProduct:boolean;disableCombined:boolean;exponents:ExponentStep[]};
type Row={original:string;left:Term[];right:Term[];expansion:Expansion};
type Prepared={steps:Step[];rowCount:number};

class NotPolynomialGuide extends Error {}
const MAX_TERMS=96,MAX_STEPS=180;
const abs=(n:bigint)=>n<0n?-n:n;
function gcd(a:bigint,b:bigint):bigint{a=abs(a);b=abs(b);while(b){const x=a%b;a=b;b=x;}return a||1n;}
const equal=(a:Q,b:Q)=>a.n===b.n&&a.d===b.d;
const literal=(value:Q):Node=>({value});
const isOne=(a:Node)=>!a.op&&a.value.n===a.value.d;
const isMinusOne=(a:Node)=>!a.op&&a.value.n===-a.value.d;
const isZero=(a:Node)=>!a.op&&a.value.n===0n;
function negNode(a:Node,t:Tools):Node{
 if(!a.op)return literal(t.neg(a.value));
 // Il segno fa parte dell'operazione effettiva: non generare un box
 // separato «0−(3)» dopo aver già calcolato 6/2.
 if(a.op==='neg'&&a.a)return a.a;
 if((a.op==='div'||a.op==='mul')&&a.a&&a.b)
  return {value:t.neg(a.value),op:a.op,a:negNode(a.a,t),b:a.b};
 if(a.op==='add'&&a.a&&a.b)
  return {value:t.neg(a.value),op:'add',a:negNode(a.a,t),b:negNode(a.b,t)};
 return {value:t.neg(a.value),op:'neg',a};
}
function addNode(a:Node,b:Node,t:Tools):Node{
 if(isZero(a))return b;if(isZero(b))return a;
 return {value:t.add(a.value,b.value),op:'add',a,b};
}
function mulNode(a:Node,b:Node,t:Tools):Node{
 if(isZero(a)||isZero(b))return literal(t.q(0));
 if(isOne(a))return b;if(isOne(b))return a;
 if(isMinusOne(a))return negNode(b,t);if(isMinusOne(b))return negNode(a,t);
 return {value:t.mul(a.value,b.value),op:'mul',a,b};
}
function divNode(a:Node,b:Node,t:Tools):Node {
 if(!b.value.n)throw Error('Divisione per zero.');
 if(isZero(a))return literal(t.q(0));
 if(isOne(b))return a;
 if(isMinusOne(b))return negNode(a,t);
 const result=t.div(a.value,b.value);
 // Una frazione già scritta come n/d e non ulteriormente semplificabile è
  // un dato, non un conto da presentare come se fosse una divisione nuova.
 if(!a.op&&!b.op&&a.value.d===1n&&b.value.d===1n&&gcd(a.value.n,b.value.n)===1n&&abs(b.value.n)>1n)
  return literal(result);
 return {value:result,op:'div',a,b};
}
function makeRing(t:Tools,expansion:Expansion,imaginaryUnit:boolean):Ring<Term[]> {
 const term=(key:string,value:Q):Term[]=>value.n===0n?[]:[{key,coefficient:literal(value)}];
 const guard=(v:Term[])=>{if(v.length>MAX_TERMS)throw new NotPolynomialGuide('Espansione troppo lunga da segmentare in sicurezza.');return v;};
 const product=(a:Term[],b:Term[],insidePower=false)=>{
  if(a.length*b.length>MAX_TERMS)throw new NotPolynomialGuide('Espansione troppo lunga da segmentare in sicurezza.');
  if(!a.length||!b.length){expansion.zeroProduct=true;expansion.expanded=true;}
  if(!insidePower&&(a.length>1||b.length>1))expansion.expanded=true;
  const out:Term[]=[];
  for(const x of a)for(const y of b){
   // Se un prodotto già annotato viene usato in un prodotto più grande,
   // conservare il percorso precedente: non indovinare l'associazione.
   if(x.monomialProduct||y.monomialProduct)expansion.disableCombined=true;
   let key=[...x.key,...y.key].sort().join('');
   if(key.length>32)throw new NotPolynomialGuide('Grado troppo alto nella preparazione guidata.');
   let coefficient=mulNode(x.coefficient,y.coefficient,t);
   let monomialProduct:MonomialProduct|undefined;
   // Due monomi con coefficienti razionali già dati, inclusi 1 e -1:
   // (3x)·(2x), (3x)·x e x·x sono ciascuno un solo prodotto. Nel testo
   // 3*x*2*x il parser può avere già unito 3 e 2, ma non valutati: in quel
   // caso ricostruiamo i due fattori soltanto quando è esatto e non ambiguo.
   // Prodotti annidati o complessi mantengono il percorso precedente.
   const sharedLetter=[...new Set(x.key)].some(letter=>y.key.includes(letter));
   const hasCoefficientWork=(!isOne(x.coefficient)&&!isOne(y.coefficient))||coefficient.op==='mul';
   // Non creare un box di pura copiatura per x·y o (3x)·y: occorre una
   // potenza da unificare o un vero prodotto di coefficienti da svolgere.
   if(!insidePower&&x.key&&y.key&&(sharedLetter||hasCoefficientWork)
      &&!imaginaryUnit&&/^[xyzt]+$/.test(key)&&!x.monomialProduct&&!y.monomialProduct){
    if(!x.coefficient.op&&!y.coefficient.op){
     monomialProduct={left:{key:x.key,coefficient:x.coefficient.value},right:{key:y.key,coefficient:y.coefficient.value}};
    }else if(coefficient.op==='mul'&&coefficient.a&&!coefficient.a.op&&coefficient.b&&!coefficient.b.op){
     if(x.coefficient===coefficient&&isOne(y.coefficient))
      monomialProduct={left:{key:x.key,coefficient:coefficient.a.value},right:{key:y.key,coefficient:coefficient.b.value}};
     else if(y.coefficient===coefficient&&isOne(x.coefficient))
      monomialProduct={left:{key:x.key,coefficient:coefficient.a.value},right:{key:y.key,coefficient:coefficient.b.value}};
    }
   }
   if(!insidePower){
    for(const variable of new Set(x.key)){
     const left=[...x.key].filter(c=>c===variable).length,right=[...y.key].filter(c=>c===variable).length;
     if(right){
      expansion.expanded=true;
      const existing=expansion.exponents.find(v=>v.variable===variable&&v.left===left&&v.right===right);
      if(!existing)expansion.exponents.push({variable,left,right,separate:!monomialProduct});
      else if(!monomialProduct)existing.separate=true;
     }
    }
   }
   // Nel dominio complesso i è l'unità immaginaria, non un parametro:
   // ogni coppia di i vale -1. Il relativo passaggio è chiesto sotto.
   const imaginaryCount=imaginaryUnit?[...key].filter(c=>c==='i').length:0;
   if(imaginaryCount>=2){
    expansion.imaginaryPower=true;expansion.expanded=true;
    key=key.replace(/i/g,'')+(imaginaryCount%2?'i':'');key=[...key].sort().join('');
    if(Math.floor(imaginaryCount/2)%2)coefficient=negNode(coefficient,t);
   }
   if(coefficient.value.n)out.push({key,coefficient,...(monomialProduct?{monomialProduct}:{})});
  }
  return guard(out);
 };
 const numeric=(v:Term[])=>{
  if(v.some(item=>item.key))throw new NotPolynomialGuide('Denominatore con lettere: serve un percorso di dominio specifico.');
  if(!v.length)return literal(t.q(0));
  return v.map(item=>item.coefficient).reduce((a,b)=>addNode(a,b,t));
 };
 return {
  num:q=>term('',q),variable:()=>term('x',t.q(1)),special:()=>term('y',t.q(1)),
  symbol:s=>term(s.toLowerCase(),t.q(1)),
  add:(a,b)=>guard([...a,...b]),
  neg:a=>{if(a.length>1)expansion.expanded=true;if(a.some(v=>v.monomialProduct))expansion.disableCombined=true;return a.map(v=>({...v,coefficient:negNode(v.coefficient,t)}));},
  mul:(a,b)=>product(a,b),
  div:(a,b)=>{const n=numeric(b);if(!n.value.n)throw Error('Divisione per zero.');if(a.length>1)expansion.expanded=true;if(a.some(v=>v.monomialProduct))expansion.disableCombined=true;return a.map(v=>({...v,coefficient:divNode(v.coefficient,n,t)}));},
  pow:(a,n)=>{
   if(!Number.isInteger(n)||Math.abs(n)>32)throw new NotPolynomialGuide('Esponente fuori dalla preparazione guidata.');
   if(n===0){if(a.some(v=>v.key)||!a.length)throw new NotPolynomialGuide('La potenza zero richiede condizioni specifiche.');return term('',t.q(1));}
   if(n<0){const d=numeric(a);let value=literal(t.q(1));for(let i=0;i<Math.abs(n);i++)value=mulNode(value,d,t);return [{key:'',coefficient:divNode(literal(t.q(1)),value,t)}];}
   const expandsPower=n>1&&a.length>1;
   if(expandsPower)expansion.expanded=true;
   // Per un binomio registriamo anche x·x prima di mostrarne il quadrato;
   // per x² già scritto, invece, non introduciamo calcoli artificiali.
   let out=term('',t.q(1));for(let i=0;i<n;i++)out=product(out,a,!expandsPower);return out;
  },
 };
}
function variableLatex(key:string):string {
 if(!key)return '';
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 return [...counts].map(([c,n])=>n===1?c:`${c}^{${n}}`).join('');
}
function variableLabel(key:string):string {
 if(!key)return 'termine noto';
 const superscript='⁰¹²³⁴⁵⁶⁷⁸⁹';
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 return `termine ${[...counts].map(([c,n])=>n===1?c:`${c}${String(n).split('').map(x=>superscript[Number(x)]).join('')}`).join('')}`;
}
function separatedTermsLatex(values:Term[],t:Tools):string {
 const terms=nonzeroTerms(values);if(!terms.length)return '0';
 return terms.map((term,index)=>{
  const q=term.coefficient.value,positive=t.q(abs(q.n),q.d),variable=variableLatex(term.key);
  const sign=q.n<0n?'-':index?'+':'',coefficient=variable&&positive.n===positive.d?'':t.qLatex(positive);
  return sign+coefficient+(coefficient&&variable?'\\cdot ':'')+variable;
 }).join('');
}
function polynomialLatex(values:Map<string,Q>,t:Tools):string {
 const list=[...values].filter(([,v])=>v.n!==0n).sort(([a],[b])=>b.length-a.length||a.localeCompare(b));
 if(!list.length)return '0';
 return list.map(([key,value],i)=>{
  const positive=t.q(abs(value.n),value.d),sign=value.n<0n?'-':i?'+':'',variable=variableLatex(key);
  const coeff=variable&&positive.n===positive.d?'':t.qLatex(positive);
  return sign+coeff+(coeff&&variable?'\\cdot ':'')+variable;
 }).join('');
}
function multiplyRows(rows:string[]):string {
 return rows.length===1?rows[0]:`\\begin{cases}${rows.join('\\\\')}\\end{cases}`;
}
function numericStep(title:string,prompt:string,op:string,expected:Q,progress:string,t:Tools):Step {
 return {title,prompt,kind:'number',expected:t.qText(expected),operationLatex:op,solvedLeftLatex:op,progressLatex:progress};
}
function choiceStep(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step {
 return {title,prompt,kind:'choice',expected,options,operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
function nodeLatex(node:Node,t:Tools):string {return t.qLatex(node.value);}
function calculation(node:Node,t:Tools):string {
 const a=node.a?nodeLatex(node.a,t):'0',b=node.b?nodeLatex(node.b,t):'0';
 if(node.op==='neg')return `0-\\left(${a}\\right)`;
 if(node.op==='add')return `\\left(${a}\\right)+\\left(${b}\\right)`;
 if(node.op==='mul')return `\\left(${a}\\right)\\cdot\\left(${b}\\right)`;
 return `\\dfrac{${a}}{${b}}`;
}
function collectValues(items:{coefficient:Node;key:string}[],prefix:string,steps:Step[],t:Tools,onSolved?:(node:Node,step:Step)=>void,alreadySolved?:Set<Node>,fractionNodes?:Set<Node>):void {
 const owners=new Map<Node,Set<string>>(),visited=new Set<Node>(),solved=alreadySolved||new Set<Node>();
 const register=(node:Node,key:string)=>{
  const keys=owners.get(node)||new Set<string>();keys.add(key);owners.set(node,keys);
  if(node.a)register(node.a,key);if(node.b)register(node.b,key);
 };
 items.forEach(item=>register(item.coefficient,item.key));
 const family=(node:Node)=>node.op==='add'?'sum':node.op==='mul'||node.op==='div'?'product':undefined;
 const visit=(node:Node)=>{
  if(visited.has(node)||solved.has(node)||fractionNodes?.has(node))return;visited.add(node);
  if(!node.op)return;
  // Il cambio di segno resta parte del conto circostante, non un box.
  if(node.op==='neg'){if(node.a)visit(node.a);return;}
  const group=family(node);
  const visitChild=(child:Node)=>{
   if(solved.has(child)||fractionNodes?.has(child))return;
   if(group&&family(child)===group&&child.op){
    if(child.a)visitChild(child.a);if(child.b)visitChild(child.b);
   }else visit(child);
  };
  if(node.a)visitChild(node.a);if(node.b)visitChild(node.b);
  const owned=owners.get(node),key=owned?.size===1?[...owned][0]:'';
  let op=partialNodeLatex(node,solved,t);
  let step:Step;
  if(key){
   op=`\\left(${op}\\right)${variableLatex(key)}`;
   const expected=`(${t.qText(node.value)})*${variablePlain(key)}`;
   const result=factorLatex({key,coefficient:node.value},t);
   step={title:`${prefix} · calcolo del monomio`,prompt:'Svolgo il conto indicato mantenendo insieme il coefficiente e la parte letterale.',
    kind:'monomial',expected,operationLatex:op,solvedLeftLatex:op,progressLatex:`${op}=${result}`,noSegment:true};
  }else {
   step=numericStep(`${prefix} · calcolo numerico`,'Svolgo il conto indicato rispettando le parentesi e scrivo il risultato esatto.',op,node.value,`${op}=${t.qLatex(node.value)}`,t);
   step.noSegment=true;
  }
  onSolved?.(node,step);solved.add(node);steps.push(step);
 };
 items.forEach(item=>visit(item.coefficient));
}
/** Rappresenta soltanto le operazioni già confermate: i nodi non ancora
 * svolti restano scritti come calcoli, non come risultati precalcolati. */
function partialNodeLatex(node:Node,solved:Set<Node>,t:Tools):string {
 if(!node.op||solved.has(node))return t.qLatex(node.value);
 const a=node.a?partialNodeLatex(node.a,solved,t):'0',b=node.b?partialNodeLatex(node.b,solved,t):'0';
 if(node.op==='neg')return `-\\left(${a}\\right)`;
 if(node.op==='add')return `\\left(${a}\\right)+\\left(${b}\\right)`;
 if(node.op==='mul')return `\\left(${a}\\right)\\cdot\\left(${b}\\right)`;
 return `\\dfrac{${a}}{${b}}`;
}
function partialVariablesLatex(key:string,exponents:Expansion['exponents'],solvedCount:number):string {
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 const power=(variable:string,count:number,limit:number):string=>{
  let index=-1;for(let i=limit-1;i>=0;i--){const item=exponents[i];if(item.variable===variable&&item.left+item.right===count){index=i;break;}}
  if(index<0||index<solvedCount)return count===1?variable:`${variable}^{${count}}`;
  const item=exponents[index];
  return `${power(variable,item.left,index)}\\cdot ${power(variable,item.right,index)}`;
 };
 return [...counts].map(([variable,count])=>power(variable,count,exponents.length)).join('');
}
function factorLatex(factor:Factor,t:Tools):string {
 const variable=variableLatex(factor.key),v=factor.coefficient;
 const coefficient=variable&&abs(v.n)===v.d?(v.n<0n?'-':''):t.qLatex(v);
 return `${coefficient}${coefficient&&coefficient!=='-'&&variable?'\\cdot ':''}${variable}`||'0';
}
function variablePlain(key:string):string {
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 return [...counts].map(([c,n])=>n===1?c:`${c}^${n}`).join('*');
}
function partialTermsLatex(terms:Term[],solved:Set<Node>,t:Tools,exponents:Expansion['exponents']=[],solvedExponents=0,
                          combined=false,solvedProducts:Set<Term>=new Set()):string {
 if(!terms.length)return '0';
 return terms.map((term,i)=>{
  if(combined&&term.monomialProduct&&!solvedProducts.has(term)){
   const {left,right}=term.monomialProduct;
   return `${i?'+':''}\\left(${factorLatex(left,t)}\\right)\\cdot\\left(${factorLatex(right,t)}\\right)`;
  }
  const node=term.coefficient,variable=combined&&term.monomialProduct
   ?variableLatex(term.key):partialVariablesLatex(term.key,exponents,solvedExponents);
  if(node.op&&!solved.has(node))return `${i?'+':''}\\left(${partialNodeLatex(node,solved,t)}\\right)${variable?`\\cdot ${variable}`:''}`;
  const value=node.value,sign=value.n<0n?'-':i?'+':'',magnitude=t.q(abs(value.n),value.d);
  const coefficient=variable&&magnitude.n===magnitude.d?'':t.qLatex(magnitude);
  return `${sign}${coefficient}${coefficient&&variable?'\\cdot ':''}${variable}`||'0';
 }).join('');
}
type PresentedTerm={id:number;key:string;side:'left'|'right';numerator:bigint;denominator:bigint;
 original:Q;factor:bigint;factorReady:boolean;numeratorReady:boolean;reduced?:Q};
/** Dopo il m.c.m. scrive i numeratori non ancora calcolati come prodotti,
 * non come valori: l'equazione rimane esatta e non anticipa il prossimo box. */
function presentedTermsLatex(terms:PresentedTerm[],t:Tools,markerId?:number):string {
 const visible=terms.filter(v=>v.id===markerId||v.numerator!==0n||!v.numeratorReady);
 if(!visible.length)return '0';
 return visible.map((term,index)=>{
  if(term.id===markerId)return `${index?'+':''}(${FRACTION_RESULT_TOKEN})`;
  const raw=term.reduced||term.original;
  const negative=term.numeratorReady?(term.reduced?term.reduced.n<0n:term.numerator<0n):raw.n<0n;
  const sign=negative?'-':index?'+':'',variable=variableLatex(term.key);
  let coefficient:string;
  if(term.reduced){const magnitude=t.q(abs(term.reduced.n),term.reduced.d);coefficient=variable&&magnitude.n===magnitude.d?'':t.qLatex(magnitude);}
  else if(term.numeratorReady){const magnitude=abs(term.numerator);coefficient=term.denominator===1n?String(magnitude):`\\dfrac{${magnitude}}{${term.denominator}}`;if(variable&&magnitude===term.denominator)coefficient='';}
  else {
   const factor=term.factorReady?String(term.factor):`\\left(${term.denominator}\\div ${raw.d}\\right)`;
   coefficient=`\\dfrac{${abs(raw.n)}\\cdot ${factor}}{${term.denominator}}`;
  }
  return `${sign}${coefficient}${coefficient&&variable?'\\cdot ':''}${variable}`;
 }).join('')||'0';
}
type SidedTerm=Term&{side:'left'|'right'};
/** Restituisce i numeratori originali delle divisioni semplici, senza
 * ridurre 2/4 prima di aver eseguito il box della somma. */
function writtenCoefficient(node:Node,key:string):WrittenFraction {
 if(node.op==='div'&&node.a&&!node.a.op&&node.b&&!node.b.op&&node.a.value.d===1n&&node.b.value.d===1n&&node.b.value.n!==0n){
  let n=node.a.value.n,d=node.b.value.n;if(d<0n){n=-n;d=-d;}
  return {n,d,key,fractional:d>1n};
 }
 return {n:node.value.n,d:node.value.d,key,fractional:node.value.d>1n};
}
/** Un coefficiente già scritto come frazione non richiede prima un box di
 * riduzione quando deve essere sommato a un termine simile. */
function nodesIncludedInFractionSums(all:SidedTerm[]):Set<Node> {
 const result=new Set<Node>();
 for(const key of new Set(all.map(term=>term.key))){
  const group=all.filter(term=>term.key===key);
  if(group.length<2||!group.some(term=>writtenCoefficient(term.coefficient,key).fractional))continue;
  for(const term of group){
   const node=term.coefficient;
   if(node.op==='div'&&node.a&&!node.a.op&&node.b&&!node.b.op&&node.a.value.d===1n&&node.b.value.d===1n)
    result.add(node);
  }
 }
 return result;
}
/** Raccoglie SOLO i termini simili. Un m.c.m. di coefficienti di x² e
 * termini noti sarebbe un lavoro inutile: ogni gruppo usa il proprio.
 * Il trasporto isolato e le moltiplicazioni per 1 non diventano box. */
function guideLikeTerms(all:SidedTerm[],prefix:string,t:Tools,snapshot:(left:string,right:string)=>string):{steps:Step[];combined:Map<string,Q>;keys:string[]} {
 const steps:Step[]=[],combined=new Map<string,Q>();
 const indexed=all.map((item,id)=>({...item,id}));
 const keys=[...new Set(indexed.map(v=>v.key))].sort((a,b)=>b.length-a.length||a.localeCompare(b));
 let presented:PresentedTerm[]=indexed.map(item=>{
  const raw=writtenCoefficient(item.coefficient,item.key);
  return {id:item.id,key:item.key,side:item.side,numerator:raw.n,denominator:raw.d,original:item.coefficient.value,
   factor:1n,factorReady:true,numeratorReady:true};
 });
 const shown=(markerId?:number)=>snapshot(presentedTermsLatex(presented.filter(v=>v.side==='left'),t,markerId),presentedTermsLatex(presented.filter(v=>v.side==='right'),t,markerId));
 const text=(value:Q,key:string)=>key&&value.n!==0n?`(${t.qText(value)})*${variablePlain(key)}`:t.qText(value);
 const term=(value:Q,key:string)=>factorLatex({key,coefficient:value},t);
 const makeStep=(title:string,prompt:string,operation:string,value:Q,key:string):Step=>{
  if(!key)return numericStep(title,prompt,operation,value,`${operation}=${t.qLatex(value)}`,t);
  return {title,prompt,kind:'monomial',expected:text(value,key),operationLatex:operation,
   solvedLeftLatex:operation,progressLatex:`${operation}=${term(value,key)}`};
 };
 const install=(step:Step)=>{step.equationProgressLatex=shown();steps.push(step);};
 for(const key of keys){
  const group=indexed.filter(v=>v.key===key);
  // Un solo termine non va trasformato in una frazione e poi ricondotto
  // alla forma iniziale. Se è a destra, il trasporto è una riscrittura.
  if(group.length===1){
   const item=group[0],value=item.side==='left'?item.coefficient.value:t.neg(item.coefficient.value);
   combined.set(key,value);
   if(item.side==='right'){
    const p=presented.find(v=>v.id===item.id)!;p.side='left';p.numerator=-p.numerator;p.original=value;
   }
   continue;
  }
  // Tutti i termini simili dello stesso gruppo si raccolgono in un solo
  // box. Il trasporto dall'altro membro cambia il segno, non il dominio.
  const first=group[0],target=presented.find(v=>v.id===first.id)!;
  const values=group.map(item=>{
   const value=writtenCoefficient(item.coefficient,key);
   return item.side==='right'?{...value,n:-value.n}:value;
  });
  const answer=fractionExpectedMany(values,t);
  presented=presented.filter(v=>v.id===first.id||!group.some(item=>item.id===v.id));
  target.side='left';target.numerator=answer.value.n;target.denominator=answer.value.d;
  target.original=answer.value;target.reduced=answer.value;target.factorReady=true;target.numeratorReady=true;
  if(values.some(value=>value.fractional)){
   const op=fractionOperationManyLatex(values);
   const step=makeStep(`${prefix} · somma o differenza fra ${values.length===2?'due':'più'} frazioni`,
    `${FRACTION_PROMPT}${key?' Mantengo insieme il coefficiente e la parte letterale.':''} La semplificazione è facoltativa.`,op,answer.value,key);
   step.fractionSum=true;step.noSegment=true;step.fractionProgressTemplateLatex=shown(target.id);
   install(step);
  }else{
   const op=values.map((value,i)=>`${value.n<0n?'-':i?'+':''}\\left(${term(t.q(abs(value.n),value.d),key)}\\right)`).join('');
   const step=makeStep(`${prefix} · raccolgo ${variableLabel(key)}`,
    'Raccolgo tutti i termini simili e controllo i segni.',op,answer.value,key);
   step.noSegment=true;install(step);
  }
  combined.set(key,answer.value);
 }
 return {steps,combined,keys};
}

function nonzeroTerms(items:Term[]):Term[]{return items.filter(item=>item.coefficient.value.n!==0n);}
function hasDuplicate(items:Term[]):boolean{
 const seen=new Set<string>();for(const v of nonzeroTerms(items)){if(seen.has(v.key))return true;seen.add(v.key);}return false;
}
function simpleLinearAlreadyGuided(rows:Row[],family:string):boolean {
 if(rows.length!==1||!/^Equazione di primo grado(?: o degenere)?$/.test(family))return false;
 const row=rows[0],all=[...row.left,...row.right];
 return !row.expansion.expanded&&all.every(v=>(v.key===''||v.key==='x')&&!v.coefficient.op&&v.coefficient.value.d===1n)
  &&!hasDuplicate(row.left)&&!hasDuplicate(row.right);
}
function isAlreadyNormal(row:Row):boolean {
 return !row.expansion.expanded&&!nonzeroTerms(row.right).length&&!hasDuplicate(row.left)
  &&row.left.every(term=>!term.coefficient.op);
}

/** Restituisce null quando serve un altro percorso matematico; per polinomi
 * supportati restituisce zero o più box graduali prima della normalizzazione. */
export function guidedNormalization(original:string,family:string,t:Tools,options:{forceLinear?:boolean;expressionMode?:boolean;imaginaryUnit?:boolean;productsPrepared?:boolean}={}):Prepared|null {
 // Ogni coppia verificabile di frazioni già scritte si risolve in un box,
 // prima di chiedere una riduzione o un prodotto che la conterrebbe.
 const fractions=guidedFractionSums(original,t,options);
 if(fractions){
  const rest=guidedNormalization(fractions.rewritten,family,t,{...options,forceLinear:true});
  if(!rest)throw Error('Non riesco a preparare il resto dopo la somma frazionaria.');
  return {steps:[...fractions.steps,...rest.steps],rowCount:fractions.rowCount};
 }
 // Prima dei singoli calcoli, raggruppo i prodotti verificabili richiesti
 // dall'utente. La riscrittura preserva i membri, i segni e le posizioni.
 if(!options.productsPrepared){
  const products=guidedProducts(original,t,{...options,deferFractionDivisions:hasFractionsAcrossMembers(original,t)});
  if(products){
   // Dopo il prodotto non saltare in silenzio il trasporto e la somma dei
   // termini noti: li chiedo uno per volta anche nelle equazioni lineari.
   const rest=guidedNormalization(products.rewritten,family,t,{...options,forceLinear:true,productsPrepared:true});
   if(!rest)throw Error('Non riesco a preparare il resto dell’equazione dopo il prodotto.');
   return {steps:[...products.steps,...rest.steps],rowCount:products.rowCount};
  }
 }
 // Non espandere gli altri prodotti già scomposti quando il prodotto nullo è il metodo
 // più diretto: in quel caso la forma normale non è necessaria.
 if(!options.productsPrepared&&/già scomposta in fattori|parametrica fattorizzata/i.test(family))return {steps:[],rowCount:0};
 const normal=t.normalize(original);
 if(/(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(/i.test(normal)||/root-?\d+|sqrt\d/i.test(normal)||normal.includes('|'))return null;
 const parts=original.split(';').map(v=>v.trim());
 if(parts.length>4||parts.some(v=>!v))return null;
 let rows:Row[];
 try{
  rows=parts.map(originalRow=>{
   const sides=originalRow.split('=');if(sides.length!==2||sides.some(v=>!v.trim()))throw new NotPolynomialGuide('Equazione non riconosciuta.');
   const expansion:Expansion={expanded:false,imaginaryPower:false,zeroProduct:false,disableCombined:false,exponents:[]},ring=makeRing(t,expansion,!!options.imaginaryUnit);
   return {original:originalRow,left:nonzeroTerms(t.parse(sides[0],ring)),right:nonzeroTerms(t.parse(sides[1],ring)),expansion};
  });
 }catch(error){
  if(error instanceof NotPolynomialGuide)return null;
  // Le esponenziali e le potenze a esponente frazionario seguono già un
  // percorso distinto: il ring polinomiale non può interpretarle come tali.
  if(error instanceof Error&&/esponente numerico|controlla l.esponente|potenza con esponente frazionario|radici nell.equazione/i.test(error.message))return null;
  throw error;
 }
 if(rows.every(isAlreadyNormal)||(!options.forceLinear&&simpleLinearAlreadyGuided(rows,family)))return {steps:[],rowCount:rows.length};
 const steps:Step[]=[],visibleRows=rows.map(row=>equationToLatex(options.expressionMode?row.original.split('=')[0]:row.original));
 for(let rowIndex=0;rowIndex<rows.length;rowIndex++){
  const row=rows[rowIndex];if(isAlreadyNormal(row))continue;
  const prefix=options.expressionMode?'Preparazione espressione':rows.length>1?`Preparazione equazione ${rowIndex+1}`:'Preparazione';
  const operation=multiplyRows(visibleRows),solvedNodes=new Set<Node>(),solvedProducts=new Set<Term>();
  const combineMonomials=!row.expansion.disableCombined&&!row.expansion.imaginaryPower&&!row.expansion.zeroProduct;
  const exponentSteps=combineMonomials?row.expansion.exponents.filter(v=>v.separate):row.expansion.exponents;
  let solvedExponents=0;
  const snapshot=(left:string,right:string)=>{
   const next=[...visibleRows];next[rowIndex]=options.expressionMode?left:`${left}=${right}`;
   return multiplyRows(next);
  };
  const partialSnapshot=()=>snapshot(partialTermsLatex(row.left,solvedNodes,t,exponentSteps,solvedExponents,combineMonomials,solvedProducts),partialTermsLatex(row.right,solvedNodes,t,exponentSteps,solvedExponents,combineMonomials,solvedProducts));
  steps.push(choiceStep(`${prefix} · metodo`,options.expressionMode?'Come preparo questa espressione prima di usarla nell’equazione?':'Prima di cercare i coefficienti, come preparo questa equazione?',
   'Svolgo i calcoli e raccolgo i termini simili',
   ['Svolgo i calcoli e raccolgo i termini simili','Scrivo subito i coefficienti senza controllare','Cancello i termini con le lettere'],operation,operation));
  if(row.expansion.expanded){
   steps.push(choiceStep(`${prefix} · sviluppo le parentesi`,
    'Quando trovo parentesi o prodotti, come preparo i termini senza saltare i calcoli?',
    'Applico le proprietà delle operazioni e lavoro sui singoli termini',
    ['Applico le proprietà delle operazioni e lavoro sui singoli termini','Tolgo le parentesi senza controllare i segni','Cancello tutte le lettere'],operation,operation));
  }
  for(const [exponentIndex,exponent] of exponentSteps.entries()){
   const op=`${exponent.left}+${exponent.right}`;
   const step=numericStep(`${prefix} · potenze di ${exponent.variable}`,
    `Nel prodotto di potenze della stessa lettera sommo gli esponenti di ${exponent.variable}.`,
    op,t.q(exponent.left+exponent.right),`${exponent.variable}^{${exponent.left+exponent.right}}`,t);
   // Lascio come prodotti le altre potenze non ancora confermate. I casi con
   // zero o unità immaginaria rimangono invariati fino al relativo controllo.
   solvedExponents=exponentIndex+1;
   step.equationProgressLatex=!row.expansion.zeroProduct&&!row.expansion.imaginaryPower?partialSnapshot():operation;
   steps.push(step);
  }
  if(row.expansion.zeroProduct){
   const step=choiceStep(`${prefix} · prodotto per zero`,'Quanto vale un prodotto che ha un fattore uguale a zero?',
    'Zero',['Zero','Sempre uno','Dipende dal segno'], '0\\cdot A','0\\cdot A=0');
   step.equationProgressLatex=row.expansion.imaginaryPower?operation:partialSnapshot();steps.push(step);
  }
  if(row.expansion.imaginaryPower){
   const step=choiceStep(`${prefix} · unità immaginaria`,'Nei numeri complessi, quanto vale il quadrato dell’unità immaginaria?',
    '-1',['-1','1','0'], 'i^{2}','i^{2}=-1');
   step.equationProgressLatex=partialSnapshot();steps.push(step);
  }
  // Il singolo prodotto chiede insieme coefficiente e parte letterale; non
  // c'è un box separato per 1+1 e un altro per 3·2. Mostrare il monomio
  // nell'equazione solo dopo la risposta corretta dello studente.
  if(combineMonomials)for(const term of [...row.left,...row.right]){
   if(!term.monomialProduct)continue;
   const {left,right}=term.monomialProduct;
   const op=`\\left(${factorLatex(left,t)}\\right)\\cdot\\left(${factorLatex(right,t)}\\right)`;
   const expected=`(${t.qText(term.coefficient.value)})*${variablePlain(term.key)}`;
   const result=factorLatex({key:term.key,coefficient:term.coefficient.value},t);
   solvedProducts.add(term);solvedNodes.add(term.coefficient);
   const step:Step={title:`${prefix} · prodotto di monomi`,prompt:'Moltiplico i coefficienti e le parti letterali, poi scrivo il monomio risultante.',
    kind:'monomial',expected,operationLatex:op,solvedLeftLatex:op,progressLatex:`${op}=${result}`,equationProgressLatex:partialSnapshot()};
   steps.push(step);
  }
  const all=[...row.left.map(item=>({...item,side:'left' as const})),...row.right.map(item=>({...item,side:'right' as const}))];
  collectValues(all,prefix,steps,t,(node,step)=>{
   solvedNodes.add(node);step.equationProgressLatex=partialSnapshot();
  },solvedNodes,nodesIncludedInFractionSums(all));
  if(row.expansion.expanded){
   // Mostra la distribuzione con i termini ancora separati, dopo che i
   // prodotti numerici e le potenze necessari sono stati confermati.
   const separated=options.expressionMode?separatedTermsLatex(row.left,t):`${separatedTermsLatex(row.left,t)}=${separatedTermsLatex(row.right,t)}`;
   const after=[...visibleRows];after[rowIndex]=separated;
   steps.push(choiceStep(`${prefix} · termini separati`,'Come riscrivo i termini prima di raccogliere quelli simili?',
    'Applico le operazioni e mantengo separati i termini simili',
    ['Applico le operazioni e mantengo separati i termini simili','Cancello i termini con le lettere','Cambio i segni senza controllare'],operation,multiplyRows(after)));
   visibleRows[rowIndex]=separated;
  }
  const grouped=guideLikeTerms(all,prefix,t,snapshot);
  steps.push(...grouped.steps);
  const {keys,combined}=grouped;
  // Controllo indipendente sull'aggregazione dei contributi e sui segni dei
  // due membri. Una mancata equivalenza interrompe la costruzione.
  for(const key of keys){
   let expected=t.q(0);
   for(const item of all.filter(v=>v.key===key))expected=t.add(expected,item.side==='left'?item.coefficient.value:t.neg(item.coefficient.value));
   if(!equal(expected,combined.get(key)!))throw Error('Normalizzazione guidata non verificata: controllo dei coefficienti non riuscito.');
  }
  const simplified=polynomialLatex(combined,t),standard=options.expressionMode?simplified:`${simplified}=0`;
  const known=keys.map(key=>`${key?`\\text{coefficiente di }${variableLatex(key)}`:'\\text{termine noto}'}=${t.qLatex(combined.get(key)!)}`).join('\\\\');
  const context=known?`\\begin{gathered}${known}\\end{gathered}`:operation;
  visibleRows[rowIndex]=standard;
  steps.push(options.expressionMode
   ?choiceStep(`${prefix} · scrivo l’espressione`,'Dopo i calcoli svolti, come scrivo l’espressione semplificata?',
    'Raccolgo i termini simili e conservo i segni',
    ['Raccolgo i termini simili e conservo i segni','Cancello tutti i termini numerici','Cambio i segni senza controllare'],context,multiplyRows(visibleRows))
   :choiceStep(`${prefix} · scrivo la forma normale`,'Dopo i calcoli svolti, come organizzo l’equazione?',
    'Raccolgo i termini simili a sinistra e scrivo zero a destra',
    ['Raccolgo i termini simili a sinistra e scrivo zero a destra','Cancello tutti i termini numerici','Cambio i segni senza controllare'],context,multiplyRows(visibleRows)));
  if(steps.length>MAX_STEPS)throw new NotPolynomialGuide('Troppi calcoli per la preparazione guidata.');
 }
 return {steps,rowCount:rows.length};
}

