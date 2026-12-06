/* Prodotti parametrici esatti di fattori lineari/quadratici in x.
 * Si ricava una fattorizzazione dalla scrittura, la si verifica moltiplicando
 * di nuovo con Q/BigInt e si conservano i denominatori originali. I fattori
 * che possono annullarsi identicamente non vengono mai cancellati. */
import type {Exercise,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {symbolicEnvironment,unknownDegree,validateSymbolicInput,type Polynomial,type SymbolicTools} from './symbolicRational';

type Domain='real'|'complex';
type Factorization={num:Polynomial[];den:Polynomial[]};

/** Elimina solo parentesi che racchiudono davvero tutta l'espressione. */
function unwrap(source:string):string {
 let s=source;
 while(s[0]==='('){
  let depth=0,end=-1;
  for(let i=0;i<s.length;i++){
   if(s[i]==='(')depth++;else if(s[i]===')')depth--;
   if(depth===0){end=i;break;}
  }
  if(end!==s.length-1)break;
  s=s.slice(1,-1);
 }
 return s;
}

/** Rende esplicite le sole moltiplicazioni tra gruppi riconoscibili. */
function expandImplicitGroups(source:string):string {
 let depth=0,out='';
 for(let i=0;i<source.length;i++){
  const ch=source[i],previous=source[i-1];
  if(ch==='('){
   if(depth===0&&previous&&(/[a-z0-9)]/i.test(previous)))out+='*';
   depth++;
  }else if(ch===')'){
   depth--;
   if(depth<0)throw Error('Controlla le parentesi della forma fattorizzata.');
  }else if(depth===0&&i>0&&previous===')'&&/[a-z0-9]/i.test(ch))out+='*';
  out+=ch;
 }
 if(depth!==0)throw Error('Controlla le parentesi della forma fattorizzata.');
 return out;
}

function decision(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}

export function factoredParametricCertificate(original:string,t:SymbolicTools){
 const params=validateSymbolicInput(original,['x'],t),source=t.normalize(original);
 if(!params.length||!/[xX]/.test(source))throw Error('Il prodotto parametrico richiede x e almeno un parametro reale.');
 if(source.length>300)throw Error('La forma fattorizzata è troppo lunga per una verifica esatta.');
 const e=symbolicEnvironment(t),equation=e.equation(original),sides=source.split('=');
 if(sides.length!==2||sides.some(s=>!s))throw Error('Scrivi una sola equazione con due membri.');
 const sideValues=sides.map(s=>t.parse(s,e.ring));
 let selected=-1;
 if(!sideValues[1].num.size&&sideValues[0].num.size)selected=0;
 else if(!sideValues[0].num.size&&sideValues[1].num.size)selected=1;
 else if(!sideValues[1].num.size)selected=0;
 if(selected<0)throw Error('Per questa forma scrivi il prodotto uguale a zero.');

 const one=e.constant(t.q(1));
 const atom=(s:string):Factorization=>{
  const f=t.parse(s,e.ring);
  return {num:[f.num],den:[f.den]};
 };
 function decompose(input:string):Factorization {
  let s=unwrap(input);if(!s)throw Error('Manca un fattore nella forma parametrica.');
  // A livello esterno una somma è un unico fattore: non distribuire né
  // scambiare impropriamente (a+b)*c con a+(b*c).
  let depth=0;
  for(let i=0;i<s.length;i++){
   const ch=s[i];if(ch==='(')depth++;else if(ch===')')depth--;
   else if(depth===0&&(ch==='+'||ch==='-')&&i>0&&!/[+\-*/^(]/.test(s[i-1]))return atom(s);
  }
  if(s[0]==='+'||s[0]==='-'){
   const inner=decompose(s.slice(1));
   return s[0]==='-'?{num:[e.constant(t.q(-1)),...inner.num],den:inner.den}:inner;
  }
  s=expandImplicitGroups(s);depth=0;
  const pieces:string[]=[],ops:string[]=[];let start=0;
  for(let i=0;i<s.length;i++){
   const ch=s[i];if(ch==='(')depth++;else if(ch===')')depth--;
   else if(depth===0&&(ch==='*'||ch==='/')){
    pieces.push(s.slice(start,i));ops.push(ch);start=i+1;
   }
  }
  if(ops.length){
   pieces.push(s.slice(start));if(pieces.some(p=>!p))throw Error('Controlla gli operatori tra i fattori.');
   let out=decompose(pieces[0]);
   for(let i=0;i<ops.length;i++){
    const part=decompose(pieces[i+1]);
    out=ops[i]==='*'?{num:[...out.num,...part.num],den:[...out.den,...part.den]}:
     {num:[...out.num,...part.den],den:[...out.den,...part.num]};
   }
   return out;
  }
  depth=0;let power=-1;
  for(let i=0;i<s.length;i++){
   if(s[i]==='(')depth++;else if(s[i]===')')depth--;
   else if(depth===0&&s[i]==='^'){if(power>=0)return atom(s);power=i;}
  }
  if(power>0){
   const exp=unwrap(s.slice(power+1));
   if(!/^[+-]?\d+$/.test(exp))return atom(s);
   const n=Number(exp);if(!Number.isInteger(n)||Math.abs(n)>8)throw Error('La potenza del fattore deve essere un intero da −8 a 8.');
   const base=decompose(s.slice(0,power));
   if(n===0)return {num:[],den:[]};
   const out:Factorization={num:[],den:[]};
   for(let i=0;i<Math.abs(n);i++){
    out.num.push(...(n>0?base.num:base.den));out.den.push(...(n>0?base.den:base.num));
   }
   return out;
  }
  return atom(s);
 }
 const pieces=decompose(sides[selected]),multiply=(list:Polynomial[])=>list.reduce((p,q)=>e.mul(p,q),one);
 // Un riconoscimento solo testuale non è sufficiente: la scomposizione deve
 // ricostruire ESATTAMENTE il numeratore e il denominatore del parser comune.
 if(e.sub(multiply(pieces.num),sideValues[selected].num).size||e.sub(multiply(pieces.den),sideValues[selected].den).size)
  throw Error('Questa fattorizzazione non è verificabile con sicurezza.');
 if(unknownDegree(sideValues[selected].num,['x'])>8)throw Error('Il grado del prodotto parametrico supera il limite di 8.');
 if(pieces.num.length<2)throw Error('Questa forma non contiene un prodotto di fattori riconoscibili.');
 const unique=new Map<string,Polynomial>();
 for(const p of pieces.num){
  const value=e.constantValue(p);
  if(value&&value.n!==0n)continue; // un numero razionale non nullo non cambia gli zeri
  if(unknownDegree(p,['x'])>2)throw Error('Ogni fattore parametrico deve avere grado al massimo due nella x.');
  unique.set(e.key(p),p);
 }
 const factors=[...unique.values()];
 if(!factors.length||factors.length>6)throw Error('Sono ammessi da uno a sei fattori parametrici distinti.');
 const coefficients=factors.map(p=>[e.coefficient(p,{x:2}),e.coefficient(p,{x:1}),e.coefficient(p,{x:0})] as [Polynomial,Polynomial,Polynomial]);
 return {params,factors:factors.map(e.text),coefficients:coefficients.map(([A,B,C])=>({A:e.text(A),B:e.text(B),C:e.text(C)})),
  restrictions:equation.restrictions.map(e.text),_factors:factors,_coefficients:coefficients,_environment:e,_equation:equation};
}

export function solveFactoredParametric(original:string,domain:Domain,t:SymbolicTools):Exercise {
 const c=factoredParametricCertificate(original,t),e=c._environment,field=domain==='real'?'\\mathbb{R}':'\\mathbb{C}';
 const condition=c._equation.restrictions.map(p=>`\\left(${e.latex(p)}\\right)\\ne0`);
 const D=condition.length?`\\mathcal{D}=\\left\\{x\\in${field}\\;\\middle|\\;\\begin{gathered}${condition.join('\\\\')}\\end{gathered}\\right\\}`:`\\mathcal{D}=${field}`;
 const originalTex=equationToLatex(original),parameters=c.params.join(','),steps:Step[]=[];
 steps.push(decision('Lettere e incognita','Come considero le altre lettere?',
  'Sono parametri reali liberi; risolvo rispetto a x',
  ['Sono parametri reali liberi; risolvo rispetto a x','Sono sempre uguali a zero','Sono tutte uguali alla x'],originalTex,`${parameters}\\in\\mathbb{R}`));
 if(condition.length)steps.push(decision('Condizioni di esistenza','Quali condizioni devo mantenere anche dopo aver scomposto?',
  'Ogni denominatore originale deve essere diverso da zero',
  ['Ogni denominatore originale deve essere diverso da zero','I denominatori si possono sempre cancellare','Ogni denominatore deve essere zero'],originalTex,D));
 steps.push(decision('Legge di annullamento','Quando un prodotto di fattori è uguale a zero?',
  'Quando almeno uno dei fattori è uguale a zero',
  ['Quando almeno uno dei fattori è uguale a zero','Solo se tutti i fattori sono diversi da zero','Solo se tutti i fattori valgono uno'],originalTex,
  c._factors.map((p,i)=>`F_{${i+1}}=0`).join('\\quad\\text{oppure}\\quad ')));
 for(let i=0;i<c._factors.length;i++){
  const f=e.latex(c._factors[i]);
  steps.push(decision(`Considero il fattore ${i+1}`,`Che cosa risolvo nel caso ${i+1}?`,
   `Pongo il fattore ${i+1} uguale a zero`,
   [`Pongo il fattore ${i+1} uguale a zero`,`Pongo il fattore ${i+1} uguale a uno`,'Ignoro tutti i parametri'],originalTex,`${f}=0`));
 }
 steps.push(decision('Discuto i coefficienti','Che cosa controllo prima di dividere per un coefficiente parametrico?',
  'Può essere zero: distinguo i casi e non divido per zero',
  ['Può essere zero: distinguo i casi e non divido per zero','È sempre diverso da zero','Posso dividere comunque'],originalTex,'A_j\\ne0\\quad\\text{oppure}\\quad A_j=0'));
 steps.push(decision('Verifica','Come controllo le soluzioni dei fattori?',
  'Sostituisco nel prodotto originale e conservo solo i valori ammessi',
  ['Sostituisco nel prodotto originale e conservo solo i valori ammessi','Ignoro le condizioni dei denominatori','Scarto il caso in cui un fattore sia identicamente zero'],originalTex,
  '\\text{Un fattore nullo annulla il prodotto; controllo le C.E.}'));
 const rows:string[]=[`\\text{Parametri reali: }${parameters}`,D];
 for(let i=0;i<c._factors.length;i++){
  const j=i+1,[A,B,C]=c._coefficients[i];
  rows.push(`F_{${j}}=${e.latex(c._factors[i])}`,
   `A_{${j}}=${e.latex(A)},\\quad B_{${j}}=${e.latex(B)},\\quad C_{${j}}=${e.latex(C)}`);
  const a=`A_{${j}}`,b=`B_{${j}}`,cc=`C_{${j}}`,delta=`\\Delta_{${j}}`;
  const cases:string[]=[];
  if(A.size){
   rows.push(`${delta}=${b}^{2}-4${a}${cc}`);
   cases.push(`\\left\\{\\dfrac{-${b}\\pm\\sqrt{${delta}}}{2${a}}\\right\\},&${a}\\ne0${domain==='real'?`,\\ ${delta}\\ge0`:''}`);
   if(domain==='real')cases.push(`\\varnothing,&${a}\\ne0,\\ ${delta}<0`);
  }
  cases.push(`\\left\\{-\\dfrac{${cc}}{${b}}\\right\\},&${a}=0,\\ ${b}\\ne0`,
   `${field},&${a}=0,\\ ${b}=0,\\ ${cc}=0`,
   `\\varnothing,&${a}=0,\\ ${b}=0,\\ ${cc}\\ne0`);
  rows.push(`\\mathcal S_{${j}}=\\begin{cases}${cases.join('\\\\')}\\end{cases}`);
 }
 rows.push(`S=\\mathcal D\\cap\\left(${c._factors.map((_,i)=>`\\mathcal S_{${i+1}}`).join('\\cup ')}\\right)`);
 return {original,family:`Equazione parametrica fattorizzata ${domain==='real'?'nei reali':'nei complessi'}`,
  steps,answers:[],answerLatex:[],solutionRows:rows,solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

