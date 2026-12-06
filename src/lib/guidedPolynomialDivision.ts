/* Divisione guidata di polinomi e catene di divisione/prodotto fra monomi.
 * Ogni sostituzione è confrontata algebricamente come funzione razionale;
 * le condizioni di esistenza ORIGINALI vengono conservate separatamente.
 * Non si usa l'IA per calcoli, risposte o controllo di equivalenza. */
import type {Q,Step} from './equazioni';
import {guidedNormalization} from './guidedNormalization';
import {expressionTree,productNotation,type ProductExpr} from './guidedProducts';
import {normalizeKeyboardNotation} from './keyboardNotation';
import {equalSimplePolynomials,readSimplePolynomial,simplePolynomialText,type PolynomialTools,type SimplePolynomial} from './simplePolynomial';
import {symbolicEnvironment,type SymbolicTools} from './symbolicRational';
import {equationToLatex} from './equationNotationLatex';

type Tools=PolynomialTools&SymbolicTools&{normalize:(s:string)=>string;sub:(a:Q,b:Q)=>Q};
type MonoChain={
 node:ProductExpr;
 quotient:SimplePolynomial;
 hasMultipleFactors:boolean;
 hasColon:boolean;
 unsimplifiedOperands:ProductExpr[];
};
type Division={
 node:ProductExpr;
 numerator:SimplePolynomial;
 denominator:SimplePolynomial;
 monoDenominator:boolean;
 hasColon:boolean;
 chain?:MonoChain;
};
const degree=(p:SimplePolynomial)=>Math.max(-1,...[...p.terms.keys()].map(k=>k.length));
const univariate=(p:SimplePolynomial)=>[...p.terms.keys()].every(k=>/^x*$/.test(k));
const plain=(p:SimplePolynomial,t:Tools)=>simplePolynomialText(p,t);
const polynomial=(text:string,t:Tools)=>readSimplePolynomial(text,t);
const eq=(a:SimplePolynomial,b:SimplePolynomial)=>equalSimplePolynomials(a,b);
const term=(key:string,value:Q):SimplePolynomial=>({terms:new Map(value.n?[[key,value]]:[]),unsimplified:false});

/** Nelle frazioni di un'equazione svolgere una divisione con resto può
 * complicare inutilmente tutto il percorso. La sviluppiamo quando semplifica
 * davvero (resto zero), oppure quando è stata chiesta come divisione «:». */
function hasZeroRemainder(numerator:SimplePolynomial,denominator:SimplePolynomial,t:Tools):boolean {
 let rest=numerator;
 const d=degree(denominator),lead=denominator.terms.get('x'.repeat(d));
 if(!lead)return false;
 for(let count=0;count<24&&rest.terms.size&&degree(rest)>=d;count++){
  const r=degree(rest),a=rest.terms.get('x'.repeat(r));if(!a)return false;
  const qtext=plain(term('x'.repeat(r-d),t.div(a,lead)),t);
  const next=polynomial(`(${plain(rest,t)})-((${qtext})*(${plain(denominator,t)}))`,t);
  if(next.terms.size&&degree(next)>=r)return false;
  rest=next;
 }
 return !rest.terms.size;
}

const supersMap:Record<string,string>={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+'};
function preserveColonNotation(input:string):string {
 return normalizeKeyboardNotation(input).replace(/([a-zA-Z0-9)\]}])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)/g,
  (_all,base:string,exp:string)=>`${base}^(${[...exp].map(c=>supersMap[c]).join('')})`)
  .replace(/[·⋅×∗]/g,'*').replace(/[⁄]/g,'/').replace(/÷/g,':').replace(/[XYZT]/g,m=>m.toLowerCase()).replace(/\s+/g,'');
}

function collectAdditiveChildren(node:ProductExpr):ProductExpr[] {
 if((node.kind==='add'||node.kind==='sub')&&node.a&&node.b)
  return [...collectAdditiveChildren(node.a),...collectAdditiveChildren(node.b)];
 return [node];
}

function containsDiv(node:ProductExpr):boolean {
 if(node.kind==='div')return true;
 return (!!node.a&&containsDiv(node.a))||(!!node.b&&containsDiv(node.b));
}

function containsColonDiv(node:ProductExpr):boolean {
 if(node.kind==='div'&&node.colon)return true;
 return (!!node.a&&containsColonDiv(node.a))||(!!node.b&&containsColonDiv(node.b));
}

/** Riconosce una catena di moltiplicazioni e divisioni tra monomi (es. 5x:10x·15x,
 * 5x:10x, 5:10x·15x) che contiene almeno un divisore letterale e si semplifica
 * interamente in un unico monomio/numero, così lo studente la svolge in un solo box. */
function analyzeMonomialChain(input:string,node:ProductExpr,t:Tools,allowUnsimplified:boolean):MonoChain|null {
 if((node.kind!=='mul'&&node.kind!=='div')||!containsDiv(node))return null;
 let sign=1,numCoeff=t.q(1),denCoeff=t.q(1),numDeg=0,denDeg=0;
 let hasLiteralDivisor=false,hasColon=false,leafCount=0,divCount=0;
 const unsimplifiedOperands:ProductExpr[]=[];
 const collect=(part:ProductExpr,inverted:boolean):boolean=>{
  if(part.kind==='group'&&part.a){
   // Se dentro le parentesi c'è una somma (es. (6x+3x)), la trattiamo come foglia
   // polinomiale da valutare/semplificare prima della divisione.
   let inner=part.a;
   while(inner.kind==='group'&&inner.a)inner=inner.a;
   if(inner.kind!=='add'&&inner.kind!=='sub')return collect(part.a,inverted);
  }
  if(part.kind==='neg'&&part.a){sign=-sign;return collect(part.a,inverted);}
  if(part.kind==='mul'&&part.a&&part.b){
   // Se è un singolo monomio già semplificato (es. 5x, 10x, 6*x) senza
   // divisioni interne, lo valutiamo come unico monomio foglia.
   if(!containsDiv(part)){
    try{
     const p=polynomial(input.slice(part.start,part.end),t);
     if(!p.unsimplified&&p.terms.size===1&&univariate(p)){
      const [key,val]=p.terms.entries().next().value as [string,Q];
      if(!val.n)return false;
      leafCount++;
      if(inverted){
       denCoeff=t.mul(denCoeff,val);denDeg+=key.length;
       if(key.length>0)hasLiteralDivisor=true;
      }else{
       numCoeff=t.mul(numCoeff,val);numDeg+=key.length;
      }
      return true;
     }
    }catch{/* prosegue ricorsivamente */}
   }
   return collect(part.a,inverted)&&collect(part.b,inverted);
  }
  if(part.kind==='div'&&part.a&&part.b){
   divCount++;
   if(part.colon)hasColon=true;
   return collect(part.a,inverted)&&collect(part.b,!inverted);
  }
  try{
   const p=polynomial(input.slice(part.start,part.end),t);
   if(!p.terms.size||p.terms.size!==1||!univariate(p))return false;
   if(p.unsimplified){
    if(!allowUnsimplified)return false;
    unsimplifiedOperands.push(part);
   }
   const [key,val]=p.terms.entries().next().value as [string,Q];
   if(!val.n)return false;
   leafCount++;
   if(inverted){
    denCoeff=t.mul(denCoeff,val);denDeg+=key.length;
    if(key.length>0)hasLiteralDivisor=true;
   }else{
    numCoeff=t.mul(numCoeff,val);numDeg+=key.length;
   }
   return true;
  }catch{return false;}
 };
 if(!collect(node,false))return null;
 if(!hasLiteralDivisor||divCount<1||numDeg<denDeg||!denCoeff.n)return null;
 const coeff=sign<0?t.neg(t.div(numCoeff,denCoeff)):t.div(numCoeff,denCoeff);
 const quotient=term('x'.repeat(numDeg-denDeg),coeff);
 return {
  node,
  quotient,
  hasMultipleFactors:leafCount>=3||divCount>=2,
  hasColon,
  unsimplifiedOperands,
 };
}

function locate(input:string,node:ProductExpr,t:Tools,allowRemainder:boolean,allowUnsimplified=false):Division|null {
 // Prima verifichiamo se l'intero termine moltiplicativo/divisivo è una catena
 // fra monomi con divisore letterale (es. 5x : 10x · 15x oppure 5x : 10x).
 const chain=analyzeMonomialChain(input,node,t,allowUnsimplified);
 if(chain){
  // Per una singola divisione A : B (leafCount = 2) o per una catena multi-fattore
  // (leafCount >= 3), l'intera espressione viene risolta in un unico box.
  const dummyNum=chain.quotient;
  const dummyDen=term('',t.q(1));
  return {node,numerator:dummyNum,denominator:dummyDen,monoDenominator:true,hasColon:chain.hasColon,chain};
 }
 if(node.kind==='div'&&node.a&&node.b){
  try{
   const num=polynomial(input.slice(node.a.start,node.a.end),t),den=polynomial(input.slice(node.b.start,node.b.end),t);
   // Non aggregare termini ripetuti o sviluppare prodotti prima del box:
   // se allowUnsimplified è attivo, individuiamo la divisione solo per generare
   // prima i box di semplificazione degli operandi.
   if((allowUnsimplified||(!num.unsimplified&&!den.unsimplified))&&num.terms.size&&den.terms.size&&univariate(num)&&univariate(den)){
    const mono=den.terms.size===1&&[...den.terms.keys()][0]!=='';
    const poly=den.terms.size>=2&&num.terms.size>=2&&degree(num)>=degree(den);
    // Un denominatore monomiale letterale si può cancellare qui soltanto
    // se ogni termine del numeratore contiene la potenza necessaria.
    const exactMono=mono&&[...num.terms.keys()].every(k=>k.length>=degree(den));
    if((poly&&(allowRemainder||hasZeroRemainder(num,den,t)))||exactMono)
     return {node,numerator:num,denominator:den,monoDenominator:mono,hasColon:!!node.colon||containsColonDiv(node)};
   }
  }catch{/* il nodo può contenere funzioni: provo i discendenti */}
 }
 return (node.a&&locate(input,node.a,t,allowRemainder,allowUnsimplified))||(node.b&&locate(input,node.b,t,allowRemainder,allowUnsimplified))||null;
}

/** Formatta un risultato monomiale/frazionario da inserire nell'equazione evitando
 * parentesi doppie ridondanti (es. +15/2*x invece di +((15/2)x), -3/2 invece di -(3/2))
 * quando il contesto attorno al nodo è puramente additivo. */
function formatInlinePiece(before:string,node:ProductExpr,piece:string,isSingleTerm:boolean):string {
 const prevChar=node.start>0?before[node.start-1]:'';
 const nextChar=node.end<before.length?before[node.end]:'';
 const additiveContext=(!prevChar||prevChar==='+'||prevChar==='-')&&(!nextChar||nextChar==='+'||nextChar==='-');
 if(isSingleTerm&&additiveContext&&!piece.startsWith('-')){
  const fracMono=/^\((\d+\/\d+)\)([a-z](?:\^\d+)?)$/.exec(piece);
  if(fracMono)return `${fracMono[1]}*${fracMono[2]}`;
  const bareFrac=/^\((\d+\/\d+)\)$/.exec(piece);
  if(bareFrac)return bareFrac[1];
  if(/^\d+(?:\/\d+)?(?:[a-z](?:\^\d+)?)?$/.test(piece))return piece;
 }
 return `(${piece})`;
}

function prepareOperandBeforeDivision(
 sideSource:string,
 sideDisplay:string,
 displaySides:string[],
 sourceSides:string[],
 side:number,
 target:ProductExpr,
 inMulDivOrNeg:boolean,
 t:Tools,
 environment:ReturnType<typeof symbolicEnvironment>,
):GuidedDivision|null {
 const subSource=sideSource.slice(target.start,target.end);
 const subDisplay=sideDisplay.slice(target.start,target.end);
 let polyVal:SimplePolynomial;
 try{polyVal=polynomial(subSource,t);}catch{return null;}
 if(!polyVal.unsimplified)return null;
 const prep=guidedNormalization(`${subDisplay}=0`,'Equazione di primo grado',t);
 if(!prep||!prep.steps.length)return null;
 const simplified=plain(polyVal,t);
 if(!eq(polyVal,polynomial(simplified,t)))return null;
 const needsParens=inMulDivOrNeg&&!/^(?:\d+(?:[a-z](?:\^\d+)?)?|[a-z](?:\^\d+)?)$/.test(simplified);
 const replacementSource=needsParens?`(${simplified})`:simplified;
 const afterSource=sideSource.slice(0,target.start)+replacementSource+sideSource.slice(target.end);
 const prevRat=t.parse(sideSource,environment.ring),nextRat=t.parse(afterSource,environment.ring);
 if(environment.key(environment.mul(prevRat.num,nextRat.den))!==environment.key(environment.mul(nextRat.num,prevRat.den)))
  return null;
 const spliceLatex=(subEqLatex?:string):string|undefined=>{
  if(!subEqLatex||!subEqLatex.endsWith('=0'))return undefined;
  const body=subEqLatex.slice(0,-2);
  const wrapped=(inMulDivOrNeg&&(/[+-]/.test(body.slice(1))||body.startsWith('-')))?`(${body})`:body;
  const nextDisplaySide=sideDisplay.slice(0,target.start)+`@@SUB@@`+sideDisplay.slice(target.end);
  const row=[...displaySides];row[side]=nextDisplaySide;
  return equationToLatex(row.join('=')).replace('@@SUB@@',wrapped);
 };
 const calcSteps=prep.steps.filter(step=>step.kind!=='choice');
 if(!calcSteps.length)return null;
 const steps:Step[]=calcSteps.map(step=>{
  const eqProg=spliceLatex(step.equationProgressLatex);
  const guides=step.guideBefore?.flatMap(g=>{
   if(!g.latex)return [g];
   const spliced=spliceLatex(g.latex);
   return spliced?[{...g,latex:spliced}]:[];
  });
  return {
   ...step,
   ...(eqProg?{equationProgressLatex:eqProg}:{}),
   ...(guides?.length?{guideBefore:guides}:{guideBefore:undefined}),
  };
 });
 const afterDisplay=sideDisplay.slice(0,target.start)+replacementSource+sideDisplay.slice(target.end);
 const nextDisplayRow=[...displaySides];nextDisplayRow[side]=afterDisplay;
 const nextSourceRow=[...sourceSides];nextSourceRow[side]=afterSource;
 environment.equation(nextSourceRow.join('='));
 return {steps,rewritten:nextDisplayRow.join('='),conditions:''};
}

export type GuidedDivision={steps:Step[];rewritten:string;conditions:string};
export function guidedPolynomialDivision(original:string,t:Tools):GuidedDivision|null {
 const displayFull=preserveColonNotation(original);
 const source=productNotation(original);
 if(source.includes(';')||displayFull.length!==source.length)return null; // il percorso dei sistemi è separato
 const sides=source.split('='),displaySides=displayFull.split('=');
 if(sides.length!==2||displaySides.length!==2||sides.some(v=>!v))return null;
 const environment=symbolicEnvironment(t);
 try{environment.equation(source);}catch{return null;}
 const explicitColon=/[÷:]/.test(original);
 for(let side=0;side<2;side++){
  let tree:ProductExpr,candidate:Division|null;
  try{
   tree=expressionTree(sides[side]);
   candidate=locate(sides[side],tree,t,explicitColon,false)||locate(sides[side],tree,t,explicitColon,true);
  }catch{return null;}
  if(!candidate)continue;
  const {node,numerator,denominator,monoDenominator,hasColon,chain}=candidate,before=sides[side],beforeDisplay=displaySides[side];
  // Se la divisione è scritta con «:» / «÷» o ha operandi polinomiali non ancora
  // semplificati (es. 5(3x+6) - (6x+3x) : (9x-3x) = 0 o 2(3x-2x) - 7 + 5x : 10x · 15x - 2 = 0),
  // guida prima in ordine da sinistra a destra i singoli blocchi polinomiali senza anticipare risultati.
  const preTargets:Array<{target:ProductExpr;inMulDivOrNeg:boolean}>=[];
  if(explicitColon){
   for(const addend of collectAdditiveChildren(tree)){
    if(addend.end<=node.start){
     const inner=addend.kind==='neg'&&addend.a?addend.a:addend;
     preTargets.push({target:inner,inMulDivOrNeg:addend.kind==='neg'});
    }
   }
  }
  if(chain){
   for(const op of chain.unsimplifiedOperands)preTargets.push({target:op,inMulDivOrNeg:true});
  }else{
   if(numerator.unsimplified&&node.a)preTargets.push({target:node.a,inMulDivOrNeg:true});
   if(denominator.unsimplified&&node.b)preTargets.push({target:node.b,inMulDivOrNeg:true});
  }
  for(const item of preTargets){
   const prepared=prepareOperandBeforeDivision(before,beforeDisplay,displaySides,sides,side,item.target,item.inMulDivOrNeg,t,environment);
   if(prepared)return prepared;
  }
  if(chain?chain.unsimplifiedOperands.length>0:(numerator.unsimplified||denominator.unsimplified))continue;
  const steps:Step[]=[];
  const originalRestrictions=environment.equation(source).restrictions;
  const conditions=originalRestrictions.map(p=>`\\left(${environment.latex(p)}\\right)\\ne0`).join('\\quad\\text{e}\\quad ');
  const replace=(piece:string,singleTerm=false):string=>before.slice(0,node.start)+formatInlinePiece(before,node,piece,singleTerm)+before.slice(node.end);
  const replaceDisplay=(piece:string,singleTerm=false):string=>beforeDisplay.slice(0,node.start)+formatInlinePiece(beforeDisplay,node,piece,singleTerm)+beforeDisplay.slice(node.end);
  const snapshot=(piece:string,singleTerm=false):string=>{
   const after=replace(piece,singleTerm);
   const prev=t.parse(before,environment.ring),next=t.parse(after,environment.ring);
   if(environment.key(environment.mul(prev.num,next.den))!==environment.key(environment.mul(next.num,prev.den)))
    throw Error('Divisione non equivalente: controllo algebrico non riuscito.');
   const row=[...displaySides];row[side]=replaceDisplay(piece,singleTerm);return equationToLatex(row.join('='));
  };
  if(chain){
   const result=plain(chain.quotient,t);
   const operation=equationToLatex(beforeDisplay.slice(node.start,node.end));
   const heading=chain.hasMultipleFactors?'divisione e prodotto di monomi':'divisione di monomi';
   const prompt=hasColon
    ?(chain.hasMultipleFactors
      ?'Trasformo la divisione in moltiplicazione invertendo il divisore (il secondo termine della divisione), poi semplifico e moltiplico tutti i fattori e scrivo il risultato.'
      :'Trasformo la divisione in moltiplicazione invertendo il secondo termine (il divisore), poi semplifico e moltiplico e scrivo il risultato.')
    :'Divido i coefficienti e le parti letterali e scrivo il monomio risultante.';
   steps.push({title:`Preparazione · ${heading}`,
    prompt,
    expected:result,kind:'monomial',operationLatex:operation,solvedLeftLatex:operation,
    progressLatex:equationToLatex(result),equationProgressLatex:snapshot(result,true),noSegment:true});
   const row=[...displaySides];row[side]=replaceDisplay(result,true);
   return {steps,rewritten:row.join('='),conditions};
  }
  const dtext=plain(denominator,t);
  if(monoDenominator){
   const [dk,dv]=denominator.terms.entries().next().value as [string,Q];
   const qterms=new Map<string,Q>();
   for(const [key,v] of numerator.terms)qterms.set(key.slice(dk.length),t.div(v,dv));
   const quotient:SimplePolynomial={terms:qterms,unsimplified:false},result=plain(quotient,t);
   // Verifico anche inversamente Q·D=P, senza cancellare la C.E. di D.
   if(!eq(polynomial(`(${result})*(${dtext})`,t),numerator))throw Error('Quoziente monomiale non verificato.');
   const operation=equationToLatex(beforeDisplay.slice(node.start,node.end));
   const isPolynomial=numerator.terms.size>1;
   const prompt=hasColon
    ?(isPolynomial
      ?'Trasformo la divisione in moltiplicazione invertendo il divisore, poi semplifico e moltiplico ogni termine del polinomio e scrivo il risultato.'
      :'Trasformo la divisione in moltiplicazione invertendo il secondo termine (il divisore), poi semplifico e moltiplico e scrivo il risultato.')
    :(isPolynomial
      ?'Divido ogni termine del polinomio per il monomio e scrivo tutto il risultato in un solo box.'
      :'Divido i coefficienti e le parti letterali e scrivo il monomio risultante.');
   steps.push({title:`Preparazione · divisione ${isPolynomial?'di polinomio per monomio':'di monomi'}`,
    prompt,
    expected:result,kind:isPolynomial?'polynomial':'monomial',operationLatex:operation,solvedLeftLatex:operation,
    progressLatex:equationToLatex(result),equationProgressLatex:snapshot(result,!isPolynomial),noSegment:true});
   const row=[...displaySides];row[side]=replaceDisplay(result,!isPolynomial);
   return {steps,rewritten:row.join('='),conditions};
  }
  let remainder=numerator;
  const denominatorDegree=degree(denominator),denominatorLead=denominator.terms.get('x'.repeat(denominatorDegree))!;
  const quotientParts:string[]=[];
  const quotient=()=>quotientParts.length?quotientParts.map(x=>`(${x})`).join('+'):'0';
  for(let count=0;count<24&&remainder.terms.size&&degree(remainder)>=denominatorDegree;count++){
   const remText=plain(remainder,t),remDegree=degree(remainder),lead=remainder.terms.get('x'.repeat(remDegree))!;
   const qpoly=term('x'.repeat(remDegree-denominatorDegree),t.div(lead,denominatorLead)),qtext=plain(qpoly,t);
   const product=polynomial(`(${qtext})*(${dtext})`,t),productText=plain(product,t);
   const nextRemainder=polynomial(`(${remText})-(${productText})`,t),nextText=plain(nextRemainder,t);
   // Il grado deve scendere esattamente e il dividendo deve ricomporsi.
   if(nextRemainder.terms.size&&degree(nextRemainder)>=remDegree)throw Error('Il resto non si riduce nella divisione.');
   if(!eq(polynomial(`(${productText})+(${nextText})`,t),remainder))throw Error('Passaggio di divisione non verificato.');
   quotientParts.push(qtext);
   const leadA=plain(term('x'.repeat(remDegree),lead),t),leadB=plain(term('x'.repeat(denominatorDegree),denominatorLead),t);
   const firstOp=equationToLatex(`(${leadA})/(${leadB})`);
   const pendingProduct=`(${qtext})*(${dtext})`;
   // Moltiplicare un polinomio per 1, o cambiare soltanto il suo segno,
   // non è un calcolo utile: lo scrivo già correttamente dopo il quoziente,
   // senza aggiungere un box di pura copiatura.
   const scalar=qpoly.terms.size===1?qpoly.terms.get(''):undefined;
   const unit=!!scalar&&(scalar.n===scalar.d||scalar.n===-scalar.d);
   const afterFirst=`(${quotient()})+((${remText})-(${unit?productText:pendingProduct}))/(${dtext})`;
   steps.push({title:`Preparazione · divisione tra polinomi · quoziente ${count+1}`,
    prompt:'Divido il primo termine del resto per il primo termine del divisore e scrivo il monomio del quoziente.',
    expected:qtext,kind:'monomial',operationLatex:firstOp,solvedLeftLatex:firstOp,progressLatex:equationToLatex(qtext),equationProgressLatex:snapshot(afterFirst),noSegment:true});
   const multiplyOp=equationToLatex(pendingProduct);
   const afterMultiply=`(${quotient()})+((${remText})-(${productText}))/(${dtext})`;
   if(!unit)steps.push({title:`Preparazione · divisione tra polinomi · prodotto ${count+1}`,
    prompt:'Moltiplico il monomio trovato per tutti i termini del divisore e scrivo il polinomio risultante.',
    expected:productText,kind:'polynomial',operationLatex:multiplyOp,solvedLeftLatex:multiplyOp,progressLatex:equationToLatex(productText),equationProgressLatex:snapshot(afterMultiply),noSegment:true});
   const subtractOp=equationToLatex(`(${remText})-(${productText})`);
   const nextPiece=nextRemainder.terms.size?`(${quotient()})+(${nextText})/(${dtext})`:quotient();
   steps.push({title:`Preparazione · divisione tra polinomi · resto ${count+1}`,
    prompt:'Sottraggo il prodotto dal resto precedente e scrivo il nuovo resto completo.',
    expected:nextText,kind:'polynomial',operationLatex:subtractOp,solvedLeftLatex:subtractOp,progressLatex:equationToLatex(nextText),equationProgressLatex:snapshot(nextPiece),noSegment:true});
   remainder=nextRemainder;
   if(count===23&&remainder.terms.size&&degree(remainder)>=denominatorDegree)throw Error('Divisione troppo lunga per il percorso guidato.');
  }
  if(!steps.length)continue;
  const remaining=plain(remainder,t),piece=remainder.terms.size?`(${quotient()})+(${remaining})/(${dtext})`:quotient();
  snapshot(piece); // ultimo controllo esatto prima della consegna
  const row=[...displaySides];row[side]=replaceDisplay(piece);
  return {steps,rewritten:row.join('='),conditions};
 }
 return null;
}
