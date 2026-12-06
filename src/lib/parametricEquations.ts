/* Equazioni razionali lineari in x con altre lettere reali libere.
 * Le operazioni sui polinomi multivariati sono esatte (Q/BigInt); tutte le
 * divisioni conservano le condizioni originali, anche dopo cancellazioni.
 * Niente sistemi e niente divisioni per espressioni contenenti x. */
import type { Exercise, Step, Q } from './equazioni';
import { equationToLatex } from './equationNotationLatex';

type Ring<T> = {
 num(q:Q):T; variable():T; special?():T; symbol?(name:string):T;
 add(a:T,b:T):T; neg(a:T):T; mul(a:T,b:T):T; div(a:T,b:T):T; pow(a:T,n:number):T;
 sqrt?(a:T):T; root?(a:T,n:number):T;
};
type Tools = {
 normalize(s:string):string;
 parse<T>(s:string,ring:Ring<T>):T;
 q(n:bigint|number,d?:bigint|number):Q;
 add(a:Q,b:Q):Q; neg(a:Q):Q; mul(a:Q,b:Q):Q;
 qText(a:Q):string; qLatex(a:Q):string;
};
type Polynomial = Map<string,Q>; // monomio = lettere minuscole ordinate, ripetute
interface Fraction { num:Polynomial; den:Polynomial; restrictions:Polynomial[] }
interface Analysis { coefficient:Polynomial; constant:Polynomial; restrictions:Polynomial[]; parameters:string[] }

function paramLetters(source:string):string[] {
 // Nomi delle funzioni sono riservati, non prodotti di singole lettere.
 const stripped=source.replace(/root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln/gi,'@');
 return [...new Set((stripped.match(/[a-z]/gi)||[]).map(c=>c.toLowerCase()).filter(c=>c!=='x'))].sort();
}
export function hasParameters(source:string,normalize:(s:string)=>string):boolean {
 return paramLetters(normalize(source)).length>0;
}

function analyze(original:string,t:Tools):Analysis {
 const normalized=t.normalize(original),params=paramLetters(normalized);
 // Mai interpretare sin(x) come s·i·n·x né una funzione come prodotto
 // di lettere: queste composizioni richiedono un percorso diverso.
 if(/(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(/i.test(normalized)||normalized.includes('|'))throw Error('Con più lettere sono supportate forme razionali lineari in x; le funzioni con parametri non sono ancora verificabili.');
 if(params.includes('i'))throw Error('La lettera i è riservata all’unità immaginaria: per i parametri usa altre lettere.');
 if(params.includes('e'))throw Error('La lettera e è riservata al numero di Nepero: per i parametri usa altre lettere.');
 if(params.length>5)throw Error('Questa anteprima gestisce fino a cinque lettere oltre alla x.');
 if(!/[xX]/.test(normalized))throw Error('Scrivi la x come incognita da isolare; le altre lettere resteranno libere.');
 const z=t.q(0),one=t.q(1),isZero=(v:Q)=>v.n===0n;
 const cn=(v:Q):Polynomial=>isZero(v)?new Map():new Map([['',v]]);
 const vn=(s:string):Polynomial=>new Map([[s,one]]);
 const copy=(p:Polynomial):Polynomial=>new Map(p);
 const size=(v:Q)=>Math.max((v.n<0n?-v.n:v.n).toString(2).length,v.d.toString(2).length);
 const check=(p:Polynomial):Polynomial=>{
  if(p.size>100||[...p].some(([k,v])=>k.length>12||size(v)>220))throw Error('Questa equazione con parametri è troppo grande per una verifica esatta.');
  return p;
 };
 const plus=(a:Polynomial,b:Polynomial):Polynomial=>{
  const out=copy(a);for(const [key,value] of b){const v=t.add(out.get(key)||z,value);if(isZero(v))out.delete(key);else out.set(key,v);}return check(out);
 };
 const minus=(a:Polynomial):Polynomial=>new Map([...a].map(([key,v])=>[key,t.neg(v)]));
 const times=(a:Polynomial,b:Polynomial):Polynomial=>{
  const out:Polynomial=new Map();
  for(const [ka,va] of a)for(const [kb,vb] of b){
   const key=[...ka,...kb].sort().join('');if(key.length>12)throw Error('Grado troppo alto nei parametri.');
   const value=t.add(out.get(key)||z,t.mul(va,vb));if(isZero(value))out.delete(key);else out.set(key,value);
   if(out.size>100)throw Error('Troppi termini nell’equazione parametrica.');
  }
  return check(out);
 };
 const hasX=(p:Polynomial)=>[...p.keys()].some(k=>k.includes('x'));
 const isConstant=(p:Polynomial)=>[...p.keys()].every(k=>k==='');
 const frac=(num:Polynomial,den:Polynomial=cn(one),restrictions:Polynomial[]=[]):Fraction=>({num,den,restrictions});
 const ring:Ring<Fraction>={
  num:v=>frac(cn(v)),variable:()=>frac(vn('x')),special:()=>frac(vn('y')),
  symbol:name=>{if(name==='i')throw Error('La lettera i è riservata all’unità immaginaria.');return frac(vn(name));},
  add:(a,b)=>frac(plus(times(a.num,b.den),times(b.num,a.den)),times(a.den,b.den),[...a.restrictions,...b.restrictions]),
  neg:a=>frac(minus(a.num),a.den,a.restrictions),
  mul:(a,b)=>frac(times(a.num,b.num),times(a.den,b.den),[...a.restrictions,...b.restrictions]),
  div:(a,b)=>{
   if(!b.num.size)throw Error('Un denominatore è sempre zero: l’espressione non è definita.');
   if(hasX(b.num))throw Error('Con parametri o più lettere, per ora i denominatori non possono contenere x.');
   return frac(times(a.num,b.den),times(a.den,b.num),[...a.restrictions,...b.restrictions,b.num]);
  },
  pow:(a,n)=>{
   if(!Number.isInteger(n)||Math.abs(n)>8)throw Error('Esponente troppo grande nella forma parametrica.');
   if(n===0&&(!isConstant(a.num)||!a.num.size))throw Error('La potenza zero di una base variabile richiede condizioni non ancora gestite.');
   if(n===0)return frac(cn(one),cn(one),a.restrictions);
   if(n<0&&(!a.num.size||hasX(a.num)))throw Error('Con parametri, una potenza negativa non può avere x nella base.');
   let out=frac(cn(one));for(let i=0;i<Math.abs(n);i++)out=ring.mul(out,a);
   return n<0?ring.div(frac(cn(one)),out):out;
  },
 };
 const split=normalized.split('=');if(split.length!==2||!split[0]||!split[1])throw Error('Scrivi una sola equazione con due membri.');
 let left:Fraction,right:Fraction;
 try{left=t.parse(split[0],ring);right=t.parse(split[1],ring);}catch(error){
  if(error instanceof Error&&/denominatore|parametr|potenza zero|esponente|troppi|grado/i.test(error.message))throw error;
  throw Error('Con più lettere sono supportate forme razionali lineari in x; funzioni e forme più complesse non sono ancora verificabili.');
 }
 if(hasX(left.den)||hasX(right.den))throw Error('Con parametri o più lettere, per ora i denominatori non possono contenere x.');
 const cross=plus(times(left.num,right.den),minus(times(right.num,left.den)));
 const coefficient:Polynomial=new Map(),constant:Polynomial=new Map();
 for(const [key,value] of cross){
  const xCount=[...key].filter(c=>c==='x').length;
  if(xCount>1)throw Error('Con parametri o più lettere, per ora l’equazione deve essere di primo grado nella x.');
  (xCount?coefficient:constant).set(key.replace('x',''),value);
 }
 const unique=new Map<string,Polynomial>();
 for(const p of [...left.restrictions,...right.restrictions]){
  if(!p.size)throw Error('Un denominatore è sempre zero: l’equazione non è definita.');
  if(hasX(p))throw Error('Con parametri, le condizioni di esistenza contenenti x non sono ancora gestite.');
  if(isConstant(p))continue;
  const key=[...p].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}:${v.n}/${v.d}`).join('|');
  unique.set(key,p);
 }
 if(unique.size>8)throw Error('Troppe condizioni di esistenza nella forma parametrica.');
 return {coefficient:check(coefficient),constant:check(constant),restrictions:[...unique.values()],parameters:params};
}

function printer(p:Polynomial,t:Tools,latex:boolean):string {
 const terms=[...p].sort(([a],[b])=>b.length-a.length||a.localeCompare(b));
 const result:string[]=[];
 for(const [key,value] of terms){
  const sign=value.n<0n?'-':result.length?'+':'',mag=t.q(value.n<0n?-value.n:value.n,value.d);
  const counts=new Map<string,number>();for(const c of key)counts.set(c,(counts.get(c)||0)+1);
  const monomial=[...counts].map(([name,n])=>n===1?name:latex?`${name}^{${n}}`:`${name}^${n}`).join(latex?'\\cdot ':'*');
  const coefficient=key&&mag.n===mag.d?'':latex?t.qLatex(mag):mag.d===1n?t.qText(mag):`(${t.qText(mag)})`;
  result.push(sign+coefficient+(coefficient&&monomial?(latex?'\\cdot ':'*'):'')+monomial);
 }
 return result.join('')||'0';
}
const repr=(p:Polynomial,t:Tools)=>printer(p,t,false);
const tex=(p:Polynomial,t:Tools)=>printer(p,t,true);
const constantValue=(p:Polynomial):Q|null=>p.size===0?{n:0n,d:1n}:p.size===1&&p.has('')?p.get('')!:null;
const negatePoly=(p:Polynomial,t:Tools):Polynomial=>new Map([...p].map(([k,v])=>[k,t.neg(v)]));

/** Certificato per confronti indipendenti, non mostrato automaticamente allo studente. */
export function parametricCertificate(original:string,t:Tools):{coefficient:string;constant:string;restrictions:string[];parameters:string[]} {
 const a=analyze(original,t);
 return {coefficient:repr(a.coefficient,t),constant:repr(a.constant,t),restrictions:a.restrictions.map(p=>repr(p,t)),parameters:a.parameters};
}

export function solveParametric(original:string,t:Tools):Exercise {
 const a=analyze(original,t),A=a.coefficient,B=a.constant,Az=constantValue(A),Bz=constantValue(B);
 const aText=repr(A,t),bText=repr(B,t),aTex=tex(A,t),bTex=tex(B,t),minusB=tex(negatePoly(B,t),t);
 const conditions=a.restrictions.map(p=>`\\left(${tex(p,t)}\\right)\\ne0`);
 const domain=conditions.join('\\quad\\text{e}\\quad ');
 const equation=`\\left(${aTex}\\right)x+\\left(${bTex}\\right)=0`;
 const variables=a.parameters.join(', ');
 const originalTex=equationToLatex(original);
 const steps:Step[]=[];
 function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string,optionsAreMath=false):Step {
  return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress,...(optionsAreMath?{optionsAreMath:true}:{})};
 }
 steps.push(choice('Lettere e incognita','Quale ruolo hanno le lettere diverse da x in questo percorso?',
  'Sono lettere reali libere; isolo la x',['Sono lettere reali libere; isolo la x','Sono sempre uguali a zero','Hanno sempre lo stesso valore'],originalTex,`x\\text{ incognita; }${variables}\\in\\mathbb{R}`));
 if(conditions.length)steps.push(choice('Condizioni di esistenza','Che cosa devo controllare nei denominatori originali?',
  'Ogni denominatore deve essere diverso da zero',['Ogni denominatore deve essere diverso da zero','Posso cancellare i denominatori senza controlli','Ogni denominatore deve essere uguale a zero'],originalTex,domain));
 function distractors(p:Polynomial):string[] {
  const addConstant=(n:number)=>{const out=new Map(p),v=t.add(out.get('')||t.q(0),t.q(n));if(v.n===0n)out.delete('');else out.set('',v);return repr(out,t);};
  return [addConstant(1),repr(p,t),addConstant(-1)];
 }
 steps.push(choice('Coefficiente della x','Porto tutto a sinistra e raccolgo i termini con la x. Qual è il suo coefficiente?',
  aText,distractors(A),originalTex,`A=${aTex}`,true));
 steps.push(choice('Termine senza x','Dopo aver portato tutto a sinistra, qual è il termine senza la x?',
  bText,distractors(B),originalTex,equation,true));
 let solution:string;
 const simpleQuotient=Az&&Az.n!==0n&&Bz?t.q(-Bz.n*Az.d,Bz.d*Az.n):null;
 const root=simpleQuotient?t.qLatex(simpleQuotient):(Az&&Az.n===Az.d)?minusB:`\\dfrac{${minusB}}{${aTex}}`;
 if(Az&&Az.n===0n){
  if(Bz){
   const identity=Bz.n===0n;
   const conclusion=identity?'Qualsiasi valore reale di x':'Nessun valore reale di x';
   steps.push(choice('Conclusione','La x è scomparsa. Che cosa indica l’uguaglianza rimasta?',conclusion,
    ['Qualsiasi valore reale di x','Nessun valore reale di x'],equation,identity?'0=0':'\\text{Uguaglianza impossibile}'));
   solution=identity?'x\\in\\mathbb{R}':'\\varnothing';
  } else {
   steps.push(choice('Discussione dei casi','La x è scomparsa. Quale controllo devo fare sul termine rimanente?',
    'Se è zero tutti i valori di x vanno bene; altrimenti nessuno',['Se è zero tutti i valori di x vanno bene; altrimenti nessuno','Posso dividere per zero','Ogni valore è sempre soluzione'],equation,`\\left(${bTex}\\right)=0`));
   solution=`\\begin{cases}x\\in\\mathbb{R},&${bTex}=0\\\\\\varnothing,&${bTex}\\ne0\\end{cases}`;
  }
 } else {
  if(!Az)steps.push(choice('Controllo il coefficiente','Prima di dividere per il coefficiente della x, che cosa devo ricordare?',
   'Può essere zero: devo distinguere i casi',['Può essere zero: devo distinguere i casi','È sempre diverso da zero','Posso dividere per zero'],equation,`${aTex}\\ne0\\quad\\text{oppure}\\quad ${aTex}=0`));
  steps.push(choice('Isolo la x','Nel caso in cui il coefficiente non sia zero, come isolo la x?',
   'Cambio segno al termine noto e divido per il coefficiente',['Cambio segno al termine noto e divido per il coefficiente','Divido per zero','Elimino tutte le lettere'],equation,`x=${root}${!Az?`\\quad\\text{se }${aTex}\\ne0`:''}`));
  if(!Az){
   steps.push(choice('Coefficiente nullo','Quando il coefficiente è zero, che cosa accade?',
    'Se anche il termine noto è zero, ogni x va bene; altrimenti nessuna',['Se anche il termine noto è zero, ogni x va bene; altrimenti nessuna','Divido per il coefficiente nullo','C’è sempre una sola soluzione'],equation,`0x+\\left(${bTex}\\right)=0`));
   if(Bz&&Bz.n===0n)solution=`\\begin{cases}x=0,&${aTex}\\ne0\\\\x\\in\\mathbb{R},&${aTex}=0\\end{cases}`;
   else if(Bz&&Bz.n!==0n)solution=`\\begin{cases}x=${root},&${aTex}\\ne0\\\\\\varnothing,&${aTex}=0\\end{cases}`;
   else solution=`\\begin{cases}x=${root},&${aTex}\\ne0\\\\x\\in\\mathbb{R},&${aTex}=0\\;\\text{e}\\;${bTex}=0\\\\\\varnothing,&${aTex}=0\\;\\text{e}\\;${bTex}\\ne0\\end{cases}`;
  } else solution=`x=${root}`;
 }
 const verification=Az?.n===0n?equation:`\\left(${aTex}\\right)\\left(${root}\\right)+\\left(${bTex}\\right)=0${!Az?`\\quad(${aTex}\\ne0)`:''}`;
 steps.push(choice('Verifica','Come controllo la conclusione e le eventuali condizioni?',
  'Controllo i casi e sostituisco nella forma iniziale',['Controllo i casi e sostituisco nella forma iniziale','Ignoro il caso del coefficiente nullo','Cancello tutte le condizioni'],equation,verification));
 const solutionLatex=`\\begin{gathered}\\text{Lettere libere reali: }${variables}\\\\${domain?`\\text{C.E.: }${domain}\\\\`:''}${solution}\\end{gathered}`;
 return {original,family:'Equazione lineare con parametri o più lettere reali',steps,answers:[],answerLatex:[],solutionLatex};
}

