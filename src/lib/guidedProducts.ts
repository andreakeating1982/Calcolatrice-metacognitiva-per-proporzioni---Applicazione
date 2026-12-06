/* Individua SOLO prodotti polinomiali semplici con coefficienti razionali.
 * Monomio × polinomio: un box. Due polinomi con m e n monomi scritti:
 * al massimo max(m,n) box, ciascuno con un prodotto parziale e, se serve,
 * la raccolta progressiva. Le pillole non anticipano i prodotti successivi.
 * Ogni sostituzione conserva la posizione e viene controllata esattamente. */
import type {Q,Step} from './equazioni';
import {normalizeKeyboardNotation} from './keyboardNotation';
import {equationToLatex} from './equationNotationLatex';
import {equalSimplePolynomials,readSimplePolynomial,simplePolynomialText,type PolynomialTools,type SimplePolynomial} from './simplePolynomial';

type Token={text:string;start:number;end:number};
type Kind='num'|'var'|'group'|'neg'|'add'|'sub'|'mul'|'div'|'pow';
export type ProductExpr={kind:Kind;start:number;end:number;a?:ProductExpr;b?:ProductExpr;explicit?:boolean;colon?:boolean};
type Expr=ProductExpr;
type Candidate={node:Expr;polynomial:boolean;value:SimplePolynomial;operator:'mul'|'div'|'mul_div'|'poly_mul';factors?:[Expr,Expr]};
const close:Record<string,string>={'(':')','[':']','{':'}'};
const supers:Record<string,string>={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+'};

export function productNotation(input:string):string {
 return normalizeKeyboardNotation(input).replace(/([a-zA-Z0-9)\]}])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)/g,
  (_all,base:string,exp:string)=>`${base}^(${[...exp].map(c=>supers[c]).join('')})`)
  .replace(/[·⋅×∗]/g,'*').replace(/[⁄]/g,'/').replace(/÷/g,':').replace(/\s+/g,'');
}
function tokens(input:string):Token[] {
 const out:Token[]=[];
 for(let i=0;i<input.length;){
  const start=i,c=input[i];
  if(/\d/.test(c)){
   i++;while(i<input.length&&/\d/.test(input[i]))i++;
   if(/[.,]/.test(input[i]||'')&&/\d/.test(input[i+1]||'')){i+=2;while(i<input.length&&/\d/.test(input[i]))i++;}
  }else if(/[xyztXYZT+\-*/:^()[\]{}]/.test(c))i++;
  else throw Error('Espressione non polinomiale per questo percorso.');
  out.push({text:input.slice(start,i),start,end:i});
 }
 return out;
}
export function expressionTree(input:string):Expr {
 const list=tokens(input);let pos=0;
 const peek=()=>list[pos],take=()=>list[pos++];
 const primary=():Expr=>{
  const token=take();if(!token)throw Error('Operando mancante.');
  if(close[token.text]){
   const body=expression(),end=take();
   if(!end||end.text!==close[token.text])throw Error('Parentesi non bilanciate.');
   return {kind:'group',start:token.start,end:end.end,a:body};
  }
  if(/^\d/.test(token.text))return {kind:'num',start:token.start,end:token.end};
  if(/^[xyzt]$/i.test(token.text))return {kind:'var',start:token.start,end:token.end};
  throw Error('Operando non riconosciuto.');
 };
 const power=():Expr=>{
  const base=primary();if(peek()?.text!=='^')return base;
  take();let wrapper:Token|undefined;if(peek()?.text==='(')wrapper=take();
  let sign='';if(peek()?.text==='+'||peek()?.text==='-')sign=take().text;
  const exponent=take();if(!exponent||!/^\d+$/.test(exponent.text))throw Error('Esponente non intero.');
  if(Number(sign+exponent.text)<0||Number(exponent.text)>32)throw Error('Esponente fuori dal percorso polinomiale.');
  let end=exponent.end;if(wrapper){const closing=take();if(!closing||closing.text!==')')throw Error('Esponente incompleto.');end=closing.end;}
  return {kind:'pow',start:base.start,end,a:base};
 };
 const unary=():Expr=>{
  if(peek()?.text==='+'||peek()?.text==='-'){
   const op=take(),a=unary();return op.text==='-'?{kind:'neg',start:op.start,end:a.end,a}:{...a,start:op.start};
  }
  return power();
 };
 const implicitMonomial=():Expr=>{
  if(peek()?.text==='+'||peek()?.text==='-'){
   const op=take(),a=implicitMonomial();
   return op.text==='-'?{kind:'neg',start:op.start,end:a.end,a}:{...a,start:op.start};
  }
  let left=power();
  // Dopo «:» un monomio implicito (es. 10x, 2x^2, xy) è un unico divisore.
  while(peek()&&/^[xyzt]$/i.test(peek().text)){
   const right=power();
   left={kind:'mul',start:left.start,end:right.end,a:left,b:right,explicit:false};
  }
  return left;
 };
 const term=():Expr=>{
  let left=unary();
  while(peek()){
   const token=peek();
   if(token.text===':'){
    take();const right=implicitMonomial();left={kind:'div',start:left.start,end:right.end,a:left,b:right,explicit:true,colon:true};
   }else if(token.text==='*'||token.text==='/'){
    take();const right=unary();left={kind:token.text==='*'?'mul':'div',start:left.start,end:right.end,a:left,b:right,explicit:true};
   }else if(close[token.text]||/^\d/.test(token.text)||/^[xyzt]$/i.test(token.text)){
    const right=unary();left={kind:'mul',start:left.start,end:right.end,a:left,b:right,explicit:false};
   }else break;
  }
  return left;
 };
 const expression=():Expr=>{
  let left=term();
  while(peek()?.text==='+'||peek()?.text==='-'){
   const op=take(),right=term();left={kind:op.text==='+'?'add':'sub',start:left.start,end:right.end,a:left,b:right};
  }
  return left;
 };
 const root=expression();if(pos!==list.length)throw Error('Simboli non riconosciuti.');return root;
}
const ungroup=(e:Expr):Expr=>e.kind==='group'&&e.a?ungroup(e.a):e;
function factorsOf(node:Expr):{factors:Expr[];operators:boolean[]} {
 const factors:Expr[]=[],operators:boolean[]=[];
 const visit=(item:Expr)=>{
  if(item.kind==='mul'&&item.a&&item.b){visit(item.a);operators.push(!!item.explicit);visit(item.b);}
  else factors.push(item);
 };
 visit(node);return {factors,operators};
}
// Una somma di monomi già scritti resta un polinomio anche se contiene
// termini simili: per richiesta dell'utente il prodotto e la raccolta dei
// termini che ne deriva si affrontano interamente nello stesso box.
function sumOfReadyMonomials(input:string,node:Expr,t:PolynomialTools):boolean {
 const part=ungroup(node);
 if(part.kind==='neg'&&part.a)return sumOfReadyMonomials(input,part.a,t);
 if((part.kind==='add'||part.kind==='sub')&&part.a&&part.b)
  return sumOfReadyMonomials(input,part.a,t)&&sumOfReadyMonomials(input,part.b,t);
 try {const value=readSimplePolynomial(input.slice(part.start,part.end),t);return !value.unsimplified&&value.terms.size<=1;}
 catch{return false;}
}
function ready(input:string,node:Expr,t:PolynomialTools):SimplePolynomial|null {
 try {
  const value=readSimplePolynomial(input.slice(node.start,node.end),t);
  return !value.unsimplified||(isSum(node)&&sumOfReadyMonomials(input,node,t))?value:null;
 } catch{return null;}
}
function isSum(node:Expr):boolean {
 const unwrapped=ungroup(node);
 return unwrapped.kind==='add'||unwrapped.kind==='sub'||(unwrapped.kind==='neg'&&!!unwrapped.a&&isSum(unwrapped.a));
}
function genuineMonomialProduct(items:SimplePolynomial[],operators:boolean[]):boolean {
 const entries=items.map(item=>item.terms.entries().next().value as [string,Q]|undefined);
 if(entries.some(item=>!item))return false;
 const values=entries as [string,Q][],letterParts=values.filter(([key])=>!!key);
 // Una x² già scritta è un unico fattore, non una nuova moltiplicazione:
 // la ripetizione conta solo se la stessa lettera appare in due fattori.
 const seen=new Set<string>();let repeated=false;
 for(const [key] of letterParts)for(const letter of new Set(key)){
  if(seen.has(letter))repeated=true;seen.add(letter);
 }
 const numerical=values.filter(([,v])=>v.n!==v.d&&v.n!==-v.d).length;
 const variableIndices=values.map(([key],i)=>key?i:-1).filter(i=>i>=0);
 const first=variableIndices[0]??-1;
 const trailingNumber=first>=0&&values.some(([key],i)=>!key&&i>first&&operators.slice(first,i).some(Boolean));
 // Non far copiare soltanto x·y o (3x)·y come xy o 3xy: si richiede
 // un risultato quando si combinano potenze o coefficienti, non per
 // cambiare la sola notazione. x·2 è mantenuto come prodotto esplicito.
 return repeated||numerical>=2||trailingNumber;
}
function findCandidate(input:string,root:Expr,t:PolynomialTools,deferFractionDivisions=false):Candidate|null {
 const multiplicativeChain=(node:Expr):{operations:number;divisions:number}|null=>{
  let operations=0,divisions=0;
  const visitPart=(part:Expr):boolean=>{
   if(part.kind==='group'&&part.a)return visitPart(part.a);
   if(part.kind==='neg'&&part.a)return visitPart(part.a);
   if((part.kind==='mul'||part.kind==='div')&&part.a&&part.b){
    if(part.kind==='div'||part.explicit!==false)operations++;
    if(part.kind==='div'){
     // Non cancellare denominatori letterali o nulli. Conservare anche le
     // parentesi originali dell'eventuale denominatore numerico composto.
     const denominator=readSimplePolynomial(input.slice(part.b.start,part.b.end),t);
     const scalar=denominator.terms.size===1?denominator.terms.get(''):undefined;
     if(!scalar||!scalar.n)return false;
     if(scalar.n!==scalar.d&&scalar.n!==-scalar.d)divisions++;
    }
    return visitPart(part.a)&&visitPart(part.b);
   }
   const item=ready(input,part,t);
   return !!item&&item.terms.size<=1;
  };
  try{return visitPart(node)?{operations,divisions}:null;}catch{return null;}
 };
 const visit=(node:Expr):Candidate|null=>{
  if(node.kind==='mul'||node.kind==='div'){
   const chain=multiplicativeChain(node);
   if(chain&&chain.operations>=2&&chain.divisions){
    const value=readSimplePolynomial(input.slice(node.start,node.end),t);
    // Una frazione già irriducibile come 2x/3 non è un nuovo calcolo.
    if(value.terms.size<=1&&(value.unsimplified||chain.divisions>=2))
     return {node,polynomial:false,value,operator:'mul_div'};
   }
  }
  if(node.kind==='div'&&node.a&&node.b){
   // Una divisione per un monomio COSTANTE conserva insieme coefficiente e
   // lettere: (6x)/2 è un solo box con risultato 3x, non il solo 6/2.
   // Non cancellare mai denominatori letterali: richiedono C.E. e un
   // percorso dedicato che ne conservi esplicitamente il dominio.
   const numerator=ready(input,node.a,t),denominator=ready(input,node.b,t);
   const scalar=denominator?.terms.size===1?denominator.terms.get(''):undefined;
   const polynomial=isSum(node.a)&&sumOfReadyMonomials(input,node.a,t);
   if(numerator&&scalar&&scalar.n!==0n&&scalar.n!==scalar.d&&scalar.n!==-scalar.d){
    const terms=[...numerator.terms.values()];
    const gcd=(a:bigint,b:bigint):bigint=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b){const n=a%b;a=b;b=n;}return a;};
    // Non chiedere di ricopiare una singola frazione già irriducibile.
    const useful=polynomial||terms.some(v=>v.d!==1n||scalar.d!==1n||gcd(v.n,scalar.n)>1n);
    if(useful&&!(deferFractionDivisions&&!polynomial)){
     const value=readSimplePolynomial(input.slice(node.start,node.end),t);
     return {node,polynomial,value,operator:'div'};
    }
   }
  }
  if(node.kind==='mul'&&node.a&&node.b&&isSum(node.a)&&isSum(node.b)
      &&sumOfReadyMonomials(input,node.a,t)&&sumOfReadyMonomials(input,node.b,t)){
   // Ogni box raggruppa la distribuzione di un monomio sull'altro fattore;
   // i risultati ancora da calcolare restano nascosti fino alla conferma.
   const value=readSimplePolynomial(input.slice(node.start,node.end),t);
   return {node,polynomial:true,value,operator:'poly_mul',factors:[node.a,node.b]};
  }
  if(node.kind==='pow'&&node.a&&/^\^(?:\(\+?2\)|\+?2)$/.test(input.slice(node.a.end,node.end))
      &&isSum(node.a)&&sumOfReadyMonomials(input,node.a,t)){
   // Un quadrato esplicito di polinomio ha gli stessi due fattori e segue
   // la stessa regola; le altre potenze mantengono il percorso precedente.
   const value=readSimplePolynomial(input.slice(node.start,node.end),t);
   return {node,polynomial:true,value,operator:'poly_mul',factors:[node.a,node.a]};
  }
  if(node.kind==='mul'){
   const {factors,operators}=factorsOf(node),parts=factors.map(f=>ready(input,f,t));
   if(parts.every((p):p is SimplePolynomial=>!!p)){
    const polys=factors.map((f,i)=>isSum(f)&&sumOfReadyMonomials(input,f,t)?i:-1).filter(i=>i>=0);
    const singles=parts.filter(p=>p.terms.size===1);
    // Il polinomio scritto può avere termini simili che si elidono: la
    // sua riconoscibilità dipende dalla struttura, non dal numero di termini
    // dopo la semplificazione interna. Lo zero è un monomio ammesso.
    const isPoly=polys.length===1&&parts.every((part,i)=>i===polys[0]||part.terms.size<=1);
    const isMono=polys.length===0&&singles.length===factors.length&&genuineMonomialProduct(parts,operators);
    if(isPoly||isMono){
     const source=input.slice(node.start,node.end),value=readSimplePolynomial(source,t);
     if(value.terms.size<=48&&simplePolynomialText(value,t)!==source)return {node,polynomial:isPoly,value,operator:'mul'};
    }
   }
  }
  return (node.a&&visit(node.a))||(node.b&&visit(node.b))||null;
 };
 return visit(root);
}

/** Estrae i monomi realmente scritti, senza raccogliere in anticipo termini
 * simili o perdere un segno davanti a parentesi/sottrazioni. */
function writtenTerms(input:string,node:Expr,t:PolynomialTools,sign=1):SimplePolynomial[] {
 const item=ungroup(node);
 if(item.kind==='neg'&&item.a)return writtenTerms(input,item.a,t,-sign);
 if(item.kind==='add'&&item.a&&item.b)return [...writtenTerms(input,item.a,t,sign),...writtenTerms(input,item.b,t,sign)];
 if(item.kind==='sub'&&item.a&&item.b)return [...writtenTerms(input,item.a,t,sign),...writtenTerms(input,item.b,t,-sign)];
 const value=readSimplePolynomial(input.slice(item.start,item.end),t);
 if(value.unsimplified||value.terms.size>1)throw Error('Il termine del polinomio non è già un monomio.');
 return [{terms:new Map([...value.terms].map(([key,v])=>[key,sign<0?t.neg(v):v])),unsimplified:false}];
}

type ProductGroups={terms:string[];shortFactor:string;whole:boolean};
/** Raggruppa per i monomi del fattore più lungo, non per ogni coppia.
 * La conta usa i monomi SCRITTI, anche se alcuni hanno la stessa parte
 * letterale. Una somma annullata si risolve per intero in un solo box. */
function distributedProduct(input:string,factors:[Expr,Expr],t:PolynomialTools):ProductGroups {
 const left=writtenTerms(input,factors[0],t),right=writtenTerms(input,factors[1],t);
 if(left.length<2||right.length<2||left.length*right.length>64)throw Error('Prodotto tra polinomi fuori dai limiti della guida.');
 const isUseful=(item:SimplePolynomial)=>{const text=simplePolynomialText(item,t);return text!=='0'&&text!=='1'&&text!=='-1';};
 let useLeft=left.length>=right.length;
 // Un fattore composto soltanto da ±1 produrrebbe un box di copiatura:
 // quando possibile distribuisco l'altro fattore, restando entro max(m,n).
 if(useLeft&&!left.some(isUseful)&&right.some(isUseful))useLeft=false;
 else if(!useLeft&&!right.some(isUseful)&&left.some(isUseful))useLeft=true;
 const long=useLeft?left:right,short=useLeft?factors[1]:factors[0];
 const shortBody=ungroup(short),shortFactor=input.slice(shortBody.start,shortBody.end);
 const terms=long.filter(item=>item.terms.size>0).map(item=>simplePolynomialText(item,t));
 const shortValue=readSimplePolynomial(shortFactor,t);
 // Solo fattori numerici unitari, oppure un fattore nullo: è sufficiente
 // calcolare l'intero prodotto in un box, senza domandare di ricopiarlo.
 const whole=terms.length===0||shortValue.terms.size===0||(!left.some(isUseful)&&!right.some(isUseful));
 // Per non iniziare con la mera ricopiatura di 1·P, do precedenza al
 // primo monomio che richiede davvero una moltiplicazione. Spostare un
 // addendo non cambia il prodotto né risolve gli addendi futuri.
 const firstUseful=terms.findIndex(term=>term!=='1'&&term!=='-1');
 if(firstUseful>0)terms.unshift(...terms.splice(firstUseful,1));
 return {terms,shortFactor,whole};
}
/** Scrive la somma ancora da distribuire senza raccogliere termini simili. */
function remainingTerms(terms:string[]):string {
 return terms.map((term,index)=>index&&!term.startsWith('-')?`+${term}`:term).join('');
}
/** Evita il prodotto inutile per 1 o -1, mantenendo i segni corretti. */
function termContribution(term:string,shortFactor:string):{negative:boolean;expression:string} {
 const negative=term.startsWith('-'),magnitude=negative?term.slice(1):term;
 return {negative,expression:magnitude==='1'?`(${shortFactor})`:`(${magnitude})*(${shortFactor})`};
}
function addContribution(previous:string,part:{negative:boolean;expression:string}):string {
 if(previous==='0')return part.negative?`-(${part.expression})`:part.expression;
 return `${previous}${part.negative?'-':'+'}${part.expression}`;
}
type ProductGroup={terms:string[];calculation:string;expected:string};
/** Evita di mostrare ±1·P dopo una cancellazione e poi chiedere di ricopiarlo.
 * Se non esiste un ordine utile, accorpa gli addendi nello stesso box. */
function productPlan(terms:string[],shortFactor:string,t:PolynomialTools):ProductGroup[] {
 const pending=[...terms],groups:ProductGroup[]=[];
 const unit=(term:string)=>term==='1'||term==='-1';
 const apply=(previous:string,term:string)=>addContribution(previous,termContribution(term,shortFactor));
 const result=(calculation:string)=>simplePolynomialText(readSimplePolynomial(calculation,t),t);
 let accumulated='0';
 while(pending.length){
  let term=pending.shift()!,calculation=apply(accumulated,term),expected=result(calculation);
  const included=[term];
  if(expected==='0'&&pending.some(unit)){
   const alternative=pending.findIndex(candidate=>result(apply(accumulated,candidate))!=='0');
   if(alternative>=0){
    const [next]=pending.splice(alternative,1);pending.unshift(term);term=next;included[0]=term;
    calculation=apply(accumulated,term);expected=result(calculation);
   }else{
    const [next]=pending.splice(pending.findIndex(unit),1);included.push(next);
    calculation=apply(calculation,next);expected=result(calculation);
   }
  }
  groups.push({terms:included,calculation,expected});accumulated=expected;
 }
 return groups;
}

export type GuidedProducts={steps:Step[];rewritten:string;rowCount:number};
/** Null significa: nessun percorso nuovo sicuro; si conserva quello precedente. */
export function guidedProducts(original:string,t:PolynomialTools,options:{expressionMode?:boolean;imaginaryUnit?:boolean;deferFractionDivisions?:boolean}={}):GuidedProducts|null {
 // La lettera i non entra nella grammatica qui sotto: i casi con unità
 // immaginaria restano al percorso dedicato, mentre i polinomi razionali
 // possono essere guidati anche scegliendo il dominio complesso.
 const source=productNotation(original),rows=source.split(';');
 if(!source||rows.length>4||rows.some(row=>(row.match(/=/g)||[]).length!==1))return null;
 const sides=rows.map(row=>row.split('='));
 try {
  // L'intero membro dev'essere polinomiale: mai eliminare condizioni o
  // denominatori letterali durante una sostituzione puramente tipografica.
  sides.flat().forEach(side=>{expressionTree(side);readSimplePolynomial(side,t);});
 } catch {return null;}
 const steps:Step[]=[];
 for(let row=0;row<sides.length;row++)for(let side=0;side<2;side++){
  for(let guard=0;guard<96;guard++){
   const before=sides[row][side];let root:Expr,candidate:Candidate|null;
   try {root=expressionTree(before);candidate=findCandidate(before,root,t,options.deferFractionDivisions);}catch{return null;}
   if(!candidate)break;
   const {node,value,polynomial,operator}=candidate,answer=simplePolynomialText(value,t);
   if(operator==='poly_mul'){
    if(!candidate.factors)throw Error('Mancano i fattori del prodotto.');
    const grouped=distributedProduct(before,candidate.factors,t),title=options.expressionMode?'Preparazione espressione':rows.length>1?`Preparazione equazione ${row+1}`:'Preparazione';
    const plan:ProductGroup[]=grouped.whole?[{terms:[],calculation:before.slice(node.start,node.end),expected:answer}]:productPlan(grouped.terms,grouped.shortFactor,t);
    const originalValue=readSimplePolynomial(before,t),total=plan.length;
    for(let index=0;index<total;index++){
     const {terms,calculation,expected}=plan[index],term=terms[0];
     const remaining=plan.slice(index+1).flatMap(group=>group.terms);
     let partial=expected;
     if(remaining.length===1)partial=addContribution(expected,termContribution(remaining[0],grouped.shortFactor));
     else if(remaining.length>1)partial=addContribution(expected,{negative:false,expression:`(${remainingTerms(remaining)})*(${grouped.shortFactor})`});
     // Il risultato inserito è soltanto quello del box appena confermato.
     // I monomi rimanenti restano in un prodotto NON svolto; nell'ultimo
     // box la raccolta completa evita ulteriori box della moltiplicazione.
     const replacement=node.start===0&&node.end===before.length?partial:`(${partial})`;
     const after=before.slice(0,node.start)+replacement+before.slice(node.end);
     if(!equalSimplePolynomials(originalValue,readSimplePolynomial(after,t)))
      throw Error('Distribuzione dei polinomi non equivalente.');
     if(!remaining.length&&!equalSimplePolynomials(readSimplePolynomial(expected,t),value))
      throw Error('Prodotto finale dei polinomi non verificato.');
     sides[row][side]=after;
     const snapshotRows=sides.map(pair=>`${pair[0]}=${pair[1]}`);
     const snapshot=options.expressionMode?equationToLatex(after):equationToLatex(snapshotRows.join(';'));
     const operation=equationToLatex(calculation);
     const prompt=grouped.whole?'Calcolo il prodotto indicato e scrivo il risultato.':
      terms.length>1?'Eseguo le operazioni indicate e raccolgo i termini simili.':
      !index?'Moltiplico il monomio indicato per ogni termine del polinomio e scrivo il risultato.':
      term==='1'||term==='-1'?'Aggiungo o sottraggo il polinomio indicato e raccolgo i termini simili.':
      'Moltiplico il monomio per ogni termine del polinomio, aggiungo il risultato e raccolgo i termini simili.';
     steps.push({title:`${title} · prodotto tra polinomi · termine ${index+1} di ${total}`,
      prompt,kind:'polynomial',expected,operationLatex:operation,solvedLeftLatex:operation,
      progressLatex:equationToLatex(expected),equationProgressLatex:snapshot,noSegment:true});
    }
    if(steps.length>96)throw Error('Troppi prodotti per la guida.');
    continue;
   }
   // Quando la somma sostituisce solo un pezzo, le parentesi conservano il
   // segno e la precedenza delle operazioni che la circondano.
   const replacement=value.terms.size>1&&(node.start!==0||node.end!==before.length)?`(${answer})`:answer;
   const after=before.slice(0,node.start)+replacement+before.slice(node.end);
   let verified:SimplePolynomial;
   try {verified=readSimplePolynomial(after,t);}catch{throw Error('Sostituzione del prodotto non verificabile.');}
   if(!equalSimplePolynomials(readSimplePolynomial(before,t),verified))throw Error('Sostituzione del prodotto non equivalente.');
   const operation=equationToLatex(before.slice(node.start,node.end));
   sides[row][side]=after;
   const snapshotRows=sides.map(pair=>`${pair[0]}=${pair[1]}`);
   const snapshot=options.expressionMode?equationToLatex(sides[row][0]):equationToLatex(snapshotRows.join(';'));
   const title=options.expressionMode?'Preparazione espressione':rows.length>1?`Preparazione equazione ${row+1}`:'Preparazione';
   // Un prodotto di soli numeri non richiede esponenti o una parte letterale:
   // nomino il calcolo per quello che lo studente vede effettivamente.
   const hasColon=before.slice(node.start,node.end).includes(':');
   const numerical=!polynomial&&![...value.terms.keys()].some(key=>key.length>0);
   const prompt=hasColon&&(operator==='div'||operator==='mul_div')
    ?operator==='mul_div'
     ?'Trasformo la divisione in moltiplicazione invertendo il divisore (il secondo termine della divisione), poi semplifico e moltiplico tutti i fattori e scrivo il risultato.'
     :polynomial
      ?'Trasformo la divisione in moltiplicazione invertendo il divisore, poi semplifico e moltiplico ogni termine del polinomio e scrivo il risultato.'
      :'Trasformo la divisione in moltiplicazione invertendo il secondo termine (il divisore), poi semplifico e moltiplico e scrivo il risultato.'
    :numerical
     ?operator==='mul_div'?'Moltiplico e divido tutti i fattori nell’ordine indicato, rispettando le parentesi. Poi scrivo il risultato.'
      :operator==='div'?'Divido i numeri indicati e scrivo il risultato.'
      :'Moltiplico tutti i fattori indicati e scrivo il risultato.'
     :operator==='mul_div'
      ?'Moltiplico e divido tutti i fattori nell’ordine indicato, rispettando le parentesi; mantengo la parte letterale e scrivo il risultato.'
      :operator==='div'
       ?polynomial?'Divido ogni termine del polinomio per il monomio e scrivo il polinomio risultante.':'Divido i coefficienti e mantengo la parte letterale, poi scrivo il monomio risultante.'
       :polynomial?'Moltiplico il monomio per ogni termine del polinomio: moltiplico i coefficienti e sommo gli esponenti delle lettere uguali. Poi scrivo il polinomio risultante.'
       :'Moltiplico i coefficienti numerici e sommo gli esponenti delle lettere uguali. Poi scrivo il monomio risultante.';
   const operationTitle=operator==='mul_div'?'prodotto e divisione':operator==='div'?'divisione':'prodotto';
   const heading=numerical
    ?operator==='mul_div'?'moltiplicazioni e divisioni numeriche':operator==='div'?'divisione numerica':'prodotto numerico'
    :`${operationTitle} ${polynomial?'di monomio e polinomio':'di monomi'}`;
   steps.push({title:`${title} · ${heading}`,prompt,
    kind:polynomial?'polynomial':'monomial',expected:answer,operationLatex:operation,
    solvedLeftLatex:operation,progressLatex:equationToLatex(answer),equationProgressLatex:snapshot,noSegment:true});
   if(steps.length>96)throw Error('Troppi prodotti per la guida.');
   if(guard===95)throw Error('Troppi prodotti per la guida.');
  }
 }
 return steps.length?{steps,rewritten:sides.map(pair=>pair.join('=')).join(';'),rowCount:rows.length}:null;
}

