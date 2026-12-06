/* Sistemi in ℂ con coefficienti razionali complessi a+bi: una equazione
 * deve essere lineare e permettere l'isolamento di una delle due incognite.
 * Aritmetica esatta; quando la radice complessa non appartiene al campo
 * numerico verificabile, le coppie sono descritte con la formula esatta. */
import type {Exercise,Field,Q,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {analyzeGeneralGaussian,solveGeneralGaussian} from './gaussianGeneralSystems';

type Complex={re:Field;im:Field};
type Ring<T>={num(q:Q):T;variable():T;special?():T;symbol?(name:string):T;
 add(a:T,b:T):T;neg(a:T):T;mul(a:T,b:T):T;div(a:T,b:T):T;pow(a:T,n:number):T;
 sqrt?(a:T):T;root?(a:T,n:number):T};
type Tools={parse<T>(s:string,ring:Ring<T>):T;q(n:bigint|number,d?:bigint|number):Q;
 f(a:Q):Field;complex(a:Field,b?:Field):Complex;cAdd(a:Complex,b:Complex):Complex;
 cNeg(a:Complex):Complex;cMul(a:Complex,b:Complex):Complex;cDiv(a:Complex,b:Complex):Complex;
 cRoot(a:Complex,n:number):Complex;cEq(a:Complex,b:Complex):boolean;cText(a:Complex):string;
 cLatex(a:Complex):string};
type Bi=Complex[];
const powers:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=
 [[0,0],[1,0],[0,1],[2,0],[1,1],[0,2]];

type Environment=ReturnType<typeof environment>;
function environment(t:Tools){
 const zero=t.complex(t.f(t.q(0))),one=t.complex(t.f(t.q(1))),imag=t.complex(t.f(t.q(0)),t.f(t.q(1)));
 const iszero=(v:Complex)=>t.cEq(v,zero),scalar=(v:Complex):Bi=>[v,zero,zero,zero,zero,zero];
 const x:Bi=[zero,one,zero,zero,zero,zero],y:Bi=[zero,zero,one,zero,zero,zero];
 const add=(a:Bi,b:Bi):Bi=>a.map((v,i)=>t.cAdd(v,b[i]));
 const neg=(a:Bi):Bi=>a.map(v=>t.cNeg(v));
 const guard=(v:Complex)=>{
  if([v.re.a,v.re.b,v.im.a,v.im.b].some(q=>String(q.n).length+String(q.d).length>320))
   throw Error('Coefficienti troppo grandi per il controllo esatto del sistema.');
  return v;
 };
 const mul=(a:Bi,b:Bi):Bi=>{
  const out=scalar(zero);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
   if(iszero(a[i])||iszero(b[j]))continue;
   const px=powers[i][0]+powers[j][0],py=powers[i][1]+powers[j][1],index=powers.findIndex(p=>p[0]===px&&p[1]===py);
   if(index<0)throw Error('Nei sistemi il grado totale di ogni equazione deve essere al massimo 2.');
   out[index]=guard(t.cAdd(out[index],t.cMul(a[i],b[j])));
  }
  return out;
 };
 const ring:Ring<Bi>={num:v=>scalar(t.complex(t.f(v))),variable:()=>x,special:()=>y,
  symbol:name=>{if(name==='i')return scalar(imag);throw Error('Nei sistemi complessi sono ammesse solo x, y e i.');},
  add,neg,mul,
  div:(a,b)=>{
   if(b.slice(1).some(v=>!iszero(v)))throw Error('Nei sistemi i denominatori non possono contenere incognite.');
   if(iszero(b[0]))throw Error('Divisione per zero nel sistema.');return a.map(v=>guard(t.cDiv(v,b[0])));
  },
  pow:(a,n)=>{
   if(!Number.isInteger(n)||n<0||n>2)throw Error('Nei sistemi sono supportate potenze intere da 0 a 2.');
   if(n===0){if(a.slice(1).some(v=>!iszero(v))||iszero(a[0]))throw Error('Una potenza zero con base variabile richiede condizioni non ancora gestite.');return scalar(one);}
   return n===1?a:mul(a,a);
  },
 };
 return {zero,one,iszero,scalar,ring,guard};
}
function read(original:string,t:Tools,e:Environment):[Bi,Bi]{
 if(original.length>500)throw Error('Il sistema è troppo lungo: usa al massimo 500 caratteri.');
 const equations=original.trim().split(';').map(s=>s.trim());
 if(equations.length!==2||equations.some(s=>!s))throw Error('Scrivi due equazioni separate da punto e virgola.');
 return equations.map(equation=>{
  const sides=equation.split('=');if(sides.length!==2||sides.some(v=>!v.trim()))throw Error('Ogni equazione deve avere due membri e un solo segno =.');
  return e.ring.add(t.parse(sides[0],e.ring),e.ring.neg(t.parse(sides[1],e.ring)));
 }) as [Bi,Bi];
}
const degreeOne=(p:Bi,e:Environment)=>p.slice(3).every(e.iszero);
function expression(p:Bi,t:Tools,e:Environment):string{
 const result:string[]=[];
 for(const i of [3,4,5,1,2,0]){
  const v=p[i];if(e.iszero(v))continue;
  const [xp,yp]=powers[i],vars=(xp?(xp===1?'x':'x^{2}'):'')+(yp?(yp===1?'y':'y^{2}'):'');
  const coef=t.cEq(v,e.one)&&vars?'':`\\left(${t.cLatex(v)}\\right)`;
  result.push((result.length?'+':'')+coef+(coef&&vars?'\\cdot ':'')+vars);
 }
 return result.join('')||'0';
}
function pairSubstitute(p:Bi,x:Complex,y:Complex,t:Tools,e:Environment):string{
 const result:string[]=[],xx=`\\left(${t.cLatex(x)}\\right)`,yy=`\\left(${t.cLatex(y)}\\right)`;
 for(const i of [3,4,5,1,2,0]){
  const v=p[i];if(e.iszero(v))continue;
  const [xp,yp]=powers[i],vars=(xp?xx+(xp===2?'^{2}':''):'')+(yp?yy+(yp===2?'^{2}':''):'');
  const coef=t.cEq(v,e.one)&&vars?'':`\\left(${t.cLatex(v)}\\right)`;
  result.push((result.length?'+':'')+coef+(coef&&vars?'\\cdot ':'')+vars);
 }
 return result.join('')||'0';
}
function biValue(p:Bi,x:Complex,y:Complex,t:Tools,e:Environment):Complex{
 const xs=[e.one,x,t.cMul(x,x)],ys=[e.one,y,t.cMul(y,y)];let result=e.zero;
 for(let i=0;i<6;i++)result=t.cAdd(result,t.cMul(p[i],t.cMul(xs[powers[i][0]],ys[powers[i][1]])));
 return result;
}
function swap(p:Bi):Bi{return [p[0],p[2],p[1],p[5],p[4],p[3]];}
function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step{
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
function number(title:string,prompt:string,expected:string,operation:string,left:string,progress:string,formula?:string):Step{
 return {title,prompt,expected,kind:'complex',operationLatex:operation,solvedLeftLatex:left,progressLatex:progress,...(formula?{formula,formulaLabel:'PROMEMORIA'}:{})};
}

/** Esposto solo per test matematici indipendenti; non mostra le risposte. */
export function gaussianSystemCertificate(original:string,t:Tools){
 const e=environment(t),analysis=analyzeGeneralGaussian(read(original,t,e),t,e);
 const text=(p:Complex[])=>p.map(t.cText);
 return {kind:analysis.kind,f:text(analysis.f),g:text(analysis.g),L:text(analysis.L),K:text(analysis.K),R:text(analysis.R)};
}

export function solveGaussianSystem(original:string,t:Tools):Exercise {
 const e=environment(t),input=read(original,t,e),family='Sistema di secondo grado con coefficienti complessi';
 const initial=equationToLatex(original),standard=`\\begin{cases}${expression(input[0],t,e)}=0\\\\${expression(input[1],t,e)}=0\\end{cases}`;
 const steps:Step[]=[choice('Riconosco il sistema','Come preparo entrambe le equazioni?',
  'Porto entrambi i membri a sinistra e mantengo le due equazioni',
  ['Porto entrambi i membri a sinistra e mantengo le due equazioni','Ignoro una delle due equazioni','Scarto sempre i numeri immaginari'],initial,standard)];
 let line=input.find(p=>degreeOne(p,e)&&(!e.iszero(p[1])||!e.iszero(p[2])));
 if(!line){
  if(input.some(p=>degreeOne(p,e)&&e.iszero(p[1])&&e.iszero(p[2])&&!e.iszero(p[0]))){
   steps.push(choice('Verifica','Una delle equazioni è una costante non nulla uguale a zero: che cosa concludo?',
    'Il sistema non ha soluzioni',['Il sistema non ha soluzioni','Ogni coppia è una soluzione'],standard,'\\varnothing'));
   return {original,family,steps,answers:[],answerLatex:[],note:'Nessuna soluzione complessa'};
  }
  return solveGeneralGaussian(original,input,initial,standard,t,e,steps);
 }
 let other=line===input[0]?input[1]:input[0];
 // Nel polinomio di lavoro la prima variabile è quella libera, la seconda
 // quella che si isola nell'equazione lineare.
 const reversed=e.iszero(line[2]);if(reversed){line=swap(line);other=swap(other);}
 const free=reversed?'y':'x',isolated=reversed?'x':'y';
 const m=t.cDiv(t.cNeg(line[1]),line[2]),k=t.cDiv(t.cNeg(line[0]),line[2]);
 const affine=`\\left(${t.cLatex(m)}\\right)${free}+\\left(${t.cLatex(k)}\\right)`;
 const isolatedLine=`${isolated}=${affine}`;
 steps.push(choice('Isolo un’incognita',`Nell’equazione lineare, come ricavo ${isolated}?`,
  'Porto gli altri termini dall’altra parte e divido per il suo coefficiente non nullo',
  ['Porto gli altri termini dall’altra parte e divido per il suo coefficiente non nullo','Divido per zero','Ignoro l’altra equazione'],standard,isolatedLine));
 const two=t.complex(t.f(t.q(2))),four=t.complex(t.f(t.q(4)));
 const A=e.guard(t.cAdd(t.cAdd(other[3],t.cMul(other[4],m)),t.cMul(other[5],t.cMul(m,m))));
 const B=e.guard(t.cAdd(t.cAdd(t.cAdd(other[1],t.cMul(other[2],m)),t.cMul(other[4],k)),t.cMul(two,t.cMul(other[5],t.cMul(m,k)))));
 const C=e.guard(t.cAdd(t.cAdd(other[0],t.cMul(other[2],k)),t.cMul(other[5],t.cMul(k,k))));
 const ptex=(a:Complex)=>`\\left(${t.cLatex(a)}\\right)`;
 const transformed=`${ptex(A)}${free}^{2}+${ptex(B)}${free}+${ptex(C)}=0`;
 steps.push(choice('Sostituisco','Che cosa faccio con l’espressione appena trovata?',
  'La sostituisco nell’altra equazione e raccolgo i termini',
  ['La sostituisco nell’altra equazione e raccolgo i termini','La sostituisco con zero','Elimino l’equazione lineare'],isolatedLine,transformed));
 if(e.iszero(A)&&e.iszero(B)){
  const all=e.iszero(C),answer=all?'Rimangono infinite coppie sulla retta':'Nessuna coppia soddisfa entrambe le equazioni';
  steps.push(choice('Verifica','Dopo la sostituzione, che cosa indica l’uguaglianza ottenuta?',answer,
   ['Rimangono infinite coppie sulla retta','Nessuna coppia soddisfa entrambe le equazioni'],transformed,all?'0=0':`${ptex(C)}=0`));
  const affineT=`\\left(${t.cLatex(m)}\\right)t+\\left(${t.cLatex(k)}\\right)`;
  return all?{original,family,steps,answers:[],answerLatex:[],solutionLatex:`\\left\\{${reversed?`(${affineT},t)`:`(t,${affineT})`}\\mid t\\in\\mathbb{C}\\right\\}`}:
   {original,family,steps,answers:[],answerLatex:[],note:'Nessuna soluzione complessa'};
 }
 const D=t.cAdd(t.cMul(B,B),t.cNeg(t.cMul(four,t.cMul(A,C))));
 if(!e.iszero(A))steps.push(number('Discriminante','Calcolo il discriminante complesso della quadratica.',t.cText(D),
  `${ptex(B)}^{2}-4\\cdot${ptex(A)}\\cdot${ptex(C)}`,'\\Delta',`\\Delta=${t.cLatex(D)}`,
  '\\Delta=B^{2}-4AC'));
 let roots:Complex[]|null=null;
 try{
  if(e.iszero(A))roots=[t.cDiv(t.cNeg(C),B)];
  else{
   const r=t.cRoot(D,2),den=t.cMul(two,A),minusB=t.cNeg(B);
   const first=t.cDiv(t.cAdd(minusB,r),den),second=t.cDiv(t.cAdd(minusB,t.cNeg(r)),den);
   roots=t.cEq(first,second)?[first]:[first,second];
  }
  for(const v of roots){
   const otherValue=t.cAdd(t.cMul(m,v),k),x=reversed?otherValue:v,y=reversed?v:otherValue;
   if(!t.cEq(biValue(input[0],x,y,t,e),e.zero)||!t.cEq(biValue(input[1],x,y,t,e),e.zero))throw Error('Coppia non verificata.');
  }
 }catch{roots=null;}
 if(roots){
  const answers:string[]=[],answerLatex:string[]=[];
  for(let i=0;i<roots.length;i++){
   const v=roots[i],w=t.cAdd(t.cMul(m,v),k),x=reversed?w:v,y=reversed?v:w;
   const pair=`\\left(${t.cLatex(x)},${t.cLatex(y)}\\right)`;
   steps.push(number(`Coppia ${i+1} · ${free}`,`Trovo un valore di ${free} nella formula ottenuta.`,t.cText(v),transformed,`${free}_{${i+1}}`,`${free}_{${i+1}}=${t.cLatex(v)}`));
   const substituted=`${isolated}=\\left(${t.cLatex(m)}\\right)\\left(${t.cLatex(v)}\\right)+\\left(${t.cLatex(k)}\\right)`;
   steps.push(number(`Coppia ${i+1} · ${isolated}`,`Sostituisco il valore già trovato per calcolare ${isolated}.`,t.cText(w),substituted,`${isolated}_{${i+1}}`,`(x,y)=${pair}`));
   answers.push(`${t.cText(x)};${t.cText(y)}`);answerLatex.push(pair);
  }
  for(let i=0;i<roots.length;i++){
   const v=roots[i],w=t.cAdd(t.cMul(m,v),k),x=reversed?w:v,y=reversed?v:w;
   input.forEach((poly,j)=>{
    const operation=pairSubstitute(poly,x,y,t,e);
    steps.push(number(`Verifica coppia ${i+1} · equazione ${j+1}`,'Sostituisco entrambi i valori e controllo il membro portato a zero.',
     '0',operation,operation,'0=0'));
   });
  }
  return {original,family,steps,answers,answerLatex,solutionLatex:`\\begin{gathered}${answerLatex.map(v=>`(x,y)=${v}`).join('\\\\')}\\end{gathered}`};
 }
 // Il ramo lineare non richiede alcuna radice: se il controllo esatto non è
 // riuscito, non applicare mai una formula quadratica con A=0.
 if(e.iszero(A))throw Error('La soluzione lineare complessa non è verificabile con questi coefficienti.');
 // Questa formula include tutte le radici in ℂ; nessuna approssimazione è
 // presentata come esatta. La scelta ± rappresenta entrambe le coppie.
 const rootFormula=`\\dfrac{-${ptex(B)}\\pm\\sqrt{${t.cLatex(D)}}}{2\\cdot${ptex(A)}}`;
 const parameter=free==='x'?`\\left(t,\\left(${t.cLatex(m)}\\right)t+\\left(${t.cLatex(k)}\\right)\\right)`:
  `\\left(\\left(${t.cLatex(m)}\\right)t+\\left(${t.cLatex(k)}\\right),t\\right)`;
 const solution=`\\begin{gathered}t=${rootFormula}\\\\S=\\left\\{${parameter}\\mid t=t_{+}\\;\\text{oppure}\\;t=t_{-}\\right\\}\\end{gathered}`
  .replace(`t=${rootFormula}`,`t_{\\pm}=${rootFormula}`);
 steps.push(choice('Formula risolutiva','Come indico esattamente le radici complesse se non posso semplificare la radice?',
  'Uso la formula con entrambe le scelte del segno',
  ['Uso la formula con entrambe le scelte del segno','Elimino una radice a caso','Dichiaro esatta una stima decimale'],transformed,`${free}=${rootFormula}`));
 steps.push(choice('Verifica','Come controllo le coppie trovate?',
  'Sostituisco entrambe le coordinate in tutte e due le equazioni',
  ['Sostituisco entrambe le coordinate in tutte e due le equazioni','Controllo solo una coordinata','Ignoro l’equazione lineare'],standard,standard));
 return {original,family,steps,answers:[],answerLatex:[],solutionLatex:solution};
}

