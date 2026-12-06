/* Somme e differenze di addendi frazionari verificabili: un solo box per
 * l'intero gruppo di termini simili. Il m.c.m. è calcolato esattamente, ma
 * i prodotti dei numeratori restano non risolti fino alla risposta. Le
 * sostituzioni sono controllate come polinomi razionali, senza IA. */
import type {Q,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {expressionTree,productNotation,type ProductExpr} from './guidedProducts';
import {equalSimplePolynomials,readSimplePolynomial,type PolynomialTools} from './simplePolynomial';

export const FRACTION_RESULT_TOKEN='@@FRACTION_RESULT@@';
const MAX_DENOMINATOR=1000000n,MAX_STEPS=96;
const abs=(n:bigint)=>n<0n?-n:n;
function gcd(a:bigint,b:bigint):bigint {a=abs(a);b=abs(b);while(b){const next=a%b;a=b;b=next;}return a||1n;}
export function commonDenominator(a:bigint,b:bigint):bigint {
 const value=abs(a)/gcd(a,b)*abs(b);
 if(!value||value>MAX_DENOMINATOR)throw Error('Denominatori troppo grandi per la guida dettagliata.');
 return value;
}
export type WrittenFraction={n:bigint;d:bigint;key:string;fractional:boolean};
type AddTerm={node:ProductExpr;sign:1|-1};
type Candidate={root:ProductExpr;terms:AddTerm[];selected:number[];values:WrittenFraction[]};

/** Interpreta SOLO un monomio già scritto con coefficiente intero/frazionario.
 * Conserva 2/4 come 2/4, invece di trasformarlo in 1/2 prima del box.
 * Altri prodotti, denominatori letterali e operazioni restano al loro percorso. */
export function writtenFraction(input:string,node:ProductExpr,t:PolynomialTools):WrittenFraction|null {
 const read=(part:ProductExpr):WrittenFraction|null=>{
  if(part.kind==='group'&&part.a)return read(part.a);
  if(part.kind==='neg'&&part.a){const a=read(part.a);return a?{...a,n:-a.n}:null;}
  if(part.kind==='num'){
   const s=input.slice(part.start,part.end);
   return /^\d+$/.test(s)?{n:BigInt(s),d:1n,key:'',fractional:false}:null;
  }
  if(part.kind==='var')return {n:1n,d:1n,key:input.slice(part.start,part.end).toLowerCase(),fractional:false};
  if(part.kind==='pow'&&part.a){
   const base=read(part.a),match=/^\^(?:\(\+?(\d+)\)|\+?(\d+))$/.exec(input.slice(part.a.end,part.end));
   const exponent=Number(match?.[1]||match?.[2]||0);
   if(!base||!base.key||base.n!==1n||base.d!==1n||!Number.isInteger(exponent)||exponent<1||exponent>32)return null;
   return {n:1n,d:1n,key:base.key.repeat(exponent),fractional:false};
  }
  if(part.kind==='mul'&&part.a&&part.b){
   const a=read(part.a),b=read(part.b);if(!a||!b)return null;
   // I prodotti fra coefficienti e le potenze di lettere ripetute vanno
   // svolti nei loro box; non inglobarli silenziosamente nella frazione.
   if((!a.key&&!b.key&&abs(a.n)!==a.d&&abs(b.n)!==b.d)||
      (a.key&&b.key&&[...new Set(a.key)].some(ch=>b.key.includes(ch))))return null;
   if(a.key&&b.key&&abs(a.n)!==a.d&&abs(b.n)!==b.d)return null;
   return {n:a.n*b.n,d:a.d*b.d,key:[...a.key,...b.key].sort().join(''),fractional:a.fractional||b.fractional};
  }
  if(part.kind==='div'&&!part.colon&&part.a&&part.b){
   const a=read(part.a),b=read(part.b);
   if(!a||!b||b.key||b.d!==1n||b.n===0n||b.fractional)return null;
   let n=a.n,d=a.d*b.n;if(d<0n){n=-n;d=-d;}
   return {n,d,key:a.key,fractional:a.fractional||d>1n};
  }
  return null;
 };
 const result=read(node);if(!result||!result.d||result.key.length>32)return null;
 try {
  const actual=readSimplePolynomial(input.slice(node.start,node.end),t);
  const target={terms:new Map(result.n?[[result.key,t.q(result.n,result.d)]]:[]),unsimplified:false};
  return equalSimplePolynomials(actual,target)?result:null;
 }catch{return null;}
}
function additiveTerms(node:ProductExpr,sign:1|-1=1):AddTerm[] {
 if(node.kind==='add'&&node.a&&node.b)return [...additiveTerms(node.a,sign),...additiveTerms(node.b,sign)];
 if(node.kind==='sub'&&node.a&&node.b)return [...additiveTerms(node.a,sign),...additiveTerms(node.b,sign===1?-1:1)];
 return [{node,sign}];
}
/** Una frazione in ciascun membro sarà raccolta dopo il trasporto: non
 * ridurla in un box isolato prima della somma richiesta. */
export function hasFractionsAcrossMembers(original:string,t:PolynomialTools):boolean {
 try {
  for(const row of productNotation(original).split(';')){
   const sides=row.split('=');if(sides.length!==2)continue;
   const groups=sides.map(side=>additiveTerms(expressionTree(side))
    .map(term=>writtenFraction(side,term.node,t)).filter((v):v is WrittenFraction=>!!v&&v.n!==0n));
   if(groups[0].some(a=>groups[1].some(b=>a.key===b.key&&(a.fractional||b.fractional))))return true;
  }
 }catch{/* Non indovinare strutture non riconosciute. */}
 return false;
}
function fractionCandidate(input:string,root:ProductExpr,t:PolynomialTools):Candidate|null {
 const visit=(node:ProductExpr):Candidate|null=>{
  if(node.kind==='add'||node.kind==='sub'){
   const terms=additiveTerms(node);
   // Prima le parentesi o le operazioni realmente annidate, poi la somma
   // esterna: non oltrepassare parentesi con segni o prodotti diversi.
   for(const term of terms){const nested=visit(term.node);if(nested)return nested;}
   const groups=new Map<string,{selected:number[];values:WrittenFraction[]}>();
   for(let i=0;i<terms.length;i++){
    const value=writtenFraction(input,terms[i].node,t);
    if(!value||!value.n)continue;
    const group=groups.get(value.key)||{selected:[],values:[]};
    group.selected.push(i);group.values.push(value);groups.set(value.key,group);
   }
   for(const group of groups.values()){
    if(group.selected.length<2||!group.values.some(value=>value.fractional))continue;
    try {group.values.reduce((common,value)=>commonDenominator(common,value.d),1n);}catch{continue;}
    return {root:node,terms,...group};
   }
   return null;
  }
  return (node.a&&visit(node.a))||(node.b&&visit(node.b))||null;
 };
 return visit(root);
}
function variableLatex(key:string):string {
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 return [...counts].map(([c,n])=>n===1?c:`${c}^{${n}}`).join('');
}
export function variablePlain(key:string):string {
 const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
 return [...counts].map(([c,n])=>n===1?c:`${c}^${n}`).join('*');
}
/** Numeratori ancora da calcolare: un solo m.c.m. per tutti gli addendi. */
export function fractionOperationManyLatex(values:WrittenFraction[]):string {
 if(values.length<2||values.some(value=>value.key!==values[0].key))throw Error('Addendi frazionari non compatibili.');
 const common=values.reduce((den,value)=>commonDenominator(den,value.d),1n);
 const numerator=values.map((value,i)=>`${value.n<0n?'-':i?'+':''}\\left(${common/value.d}\\cdot ${abs(value.n)}\\right)`).join('');
 const variable=variableLatex(values[0].key);
 return `\\dfrac{${numerator}}{${common}}${variable?`\\,${variable}`:''}`;
}
export function fractionOperationLatex(a:WrittenFraction,b:WrittenFraction):string {
 return fractionOperationManyLatex([a,b]);
}
export const FRACTION_PROMPT='Trovo il m.c.m. tra i denominatori, poi divido il denominatore comune per il denominatore del termine ed eseguo il calcolo ai numeratori.';
export function fractionExpectedMany(values:WrittenFraction[],t:PolynomialTools):{value:Q;text:string} {
 if(values.length<2||values.some(value=>value.key!==values[0].key))throw Error('Addendi frazionari non compatibili.');
 const value=values.reduce((sum,item)=>t.add(sum,t.q(item.n,item.d)),t.q(0));
 const key=values[0].key;
 return {value,text:key&&value.n!==0n?`(${t.qText(value)})*${variablePlain(key)}`:t.qText(value)};
}
export function fractionExpected(a:WrittenFraction,b:WrittenFraction,t:PolynomialTools):{value:Q;text:string} {
 return fractionExpectedMany([a,b],t);
}
function renderTerms(source:string,candidate:Candidate,replacement:string):string {
 let out='';
 const selected=new Set(candidate.selected),firstSelected=candidate.selected[0];
 for(let i=0;i<candidate.terms.length;i++){
  if(selected.has(i)&&i!==firstSelected)continue;
  const item=candidate.terms[i],first=!out;
  const text=i===firstSelected?`(${replacement})`:source.slice(item.node.start,item.node.end);
  const sign=i===firstSelected?1:item.sign;
  out+=(sign<0?'-':first?'':'+')+text;
 }
 return out||'0';
}
export type GuidedFractionSums={steps:Step[];rewritten:string;rowCount:number};
export function guidedFractionSums(original:string,t:PolynomialTools,options:{expressionMode?:boolean}={}):GuidedFractionSums|null {
 const source=productNotation(original),rows=source.split(';');
 if(!source||rows.length>4||rows.some(row=>(row.match(/=/g)||[]).length!==1))return null;
 const sides=rows.map(row=>row.split('='));
 const steps:Step[]=[];
 for(let row=0;row<sides.length;row++){
  // Se termini simili frazionari sono presenti in entrambi i membri e la
  // riga è polinomiale, la normalizzazione li raccoglie tutti insieme dopo
  // il trasporto dei segni, invece di creare un box per ciascun membro.
  let deferAcross=false;
  if(!options.expressionMode&&hasFractionsAcrossMembers(sides[row].join('='),t)){
   try{sides[row].forEach(side=>readSimplePolynomial(side,t));deferAcross=true;}catch{/* Contesto non polinomiale: conservo il percorso dedicato. */}
  }
  if(deferAcross)continue;
  for(let side=0;side<2;side++){
  for(let guard=0;guard<MAX_STEPS;guard++){
   const before=sides[row][side];let candidate:Candidate|null;
   try {candidate=fractionCandidate(before,expressionTree(before),t);}catch{break;}
   if(!candidate)break;
   const values=candidate.values.map((value,i)=>({...value,n:value.n*BigInt(candidate!.terms[candidate!.selected[i]].sign)}));
   const expected=fractionExpectedMany(values,t),operation=fractionOperationManyLatex(values);
   const update=(replacement:string)=>before.slice(0,candidate.root.start)+renderTerms(before,candidate,replacement)+before.slice(candidate.root.end);
   const after=update(expected.text);
   // Verifico tutti e soli i termini sostituiti: il resto può contenere un
   // denominatore letterale, conservato intatto con il suo dominio.
   const selected=candidate.selected.map((index,i)=>{
    const item=candidate!.terms[index],text=before.slice(item.node.start,item.node.end);
    return `${item.sign<0?'-':i?'+':''}(${text})`;
   }).join('');
   if(!equalSimplePolynomials(readSimplePolynomial(selected,t),readSimplePolynomial(expected.text,t)))
    throw Error('Somma frazionaria non equivalente: controllo esatto non riuscito.');
   // Se il membro è polinomiale, verifico anche tutta la sostituzione.
   let polynomialBefore:ReturnType<typeof readSimplePolynomial>|undefined;
   try{polynomialBefore=readSimplePolynomial(before,t);}catch{/* Contesto razionale: è mantenuto esattamente. */}
   if(polynomialBefore&&!equalSimplePolynomials(polynomialBefore,readSimplePolynomial(after,t)))
    throw Error('Sostituzione frazionaria non equivalente: controllo esatto non riuscito.');
   const marker='984783495792483959627491';
   if(source.includes(marker))throw Error('Segnaposto della progressione già presente nell’equazione.');
   const templateSide=update(marker);
   sides[row][side]=after;
   const snapshots=sides.map(pair=>`${pair[0]}=${pair[1]}`);
   const templateRows=sides.map((pair,i)=>i===row?`${side===0?templateSide:pair[0]}=${side===1?templateSide:pair[1]}`:`${pair[0]}=${pair[1]}`);
   const snapshot=options.expressionMode?equationToLatex(sides[row][0]):equationToLatex(snapshots.join(';'));
   const template=options.expressionMode?equationToLatex(side===0?templateSide:sides[row][0]):equationToLatex(templateRows.join(';'));
   if(!template.includes(marker))throw Error('Progressione della somma frazionaria non ricostruibile.');
   const title=options.expressionMode?'Preparazione espressione':rows.length>1?`Preparazione equazione ${row+1}`:'Preparazione';
   steps.push({title:`${title} · somma o differenza fra ${values.length===2?'due':'più'} frazioni`,
    prompt:`${FRACTION_PROMPT}${values[0].key?' Mantengo insieme il coefficiente e la parte letterale.':''} La semplificazione è facoltativa.`,
    kind:values[0].key?'monomial':'number',expected:expected.text,operationLatex:operation,solvedLeftLatex:operation,
    progressLatex:equationToLatex(expected.text),equationProgressLatex:snapshot,
    fractionProgressTemplateLatex:template.replace(marker,FRACTION_RESULT_TOKEN),fractionSum:true,noSegment:true});
   if(steps.length>MAX_STEPS||guard===MAX_STEPS-1)throw Error('Troppe somme frazionarie per la guida.');
  }
  }
 }
 return steps.length?{steps,rewritten:sides.map(pair=>pair.join('=')).join(';'),rowCount:rows.length}:null;
}

