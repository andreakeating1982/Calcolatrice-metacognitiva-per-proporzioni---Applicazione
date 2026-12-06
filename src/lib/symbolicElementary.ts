/* Trasformazioni elementari esatte con logaritmi. Le verifiche delle
 * uguaglianze fra potenze razionali usano BigInt, mai campioni numerici. */
import type {Exercise,Step,Q} from './equazioni';
type Exp={base:Q;exp:Q[]};
const zero:Q={n:0n,d:1n};
const abs=(x:bigint)=>x<0n?-x:x;
const ql=(q:Q)=>q.d===1n?String(q.n):`${q.n<0n?'-':''}\\frac{${abs(q.n)}}{${q.d}}`;
function number(title:string,prompt:string,value:Q,op:string,left:string,progress:string):Step {
 return {title,prompt,expected:value.d===1n?String(value.n):`${value.n}/${value.d}`,kind:'number',operationLatex:op,solvedLeftLatex:left,progressLatex:progress};
}
function choice(title:string,prompt:string,expected:string,options:string[],op:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:op,solvedLeftLatex:op,progressLatex:progress};
}
function powerEquals(a:Q,pa:Q,b:Q,pb:Q):boolean {
 // a^(pa.n/pa.d)=b^(pb.n/pb.d) iff a^(pa.n*pb.d)=b^(pb.n*pa.d).
 // Basi positive e denominatori positivi: elevare non cambia l'uguaglianza.
 const ea=pa.n*pb.d,eb=pb.n*pa.d;
 if(abs(ea)>64n||abs(eb)>64n)throw Error('Esponenti troppo grandi per verificare esattamente la relazione tra le basi.');
 const numerator=(base:Q,power:bigint)=>power>=0n?base.n**power:base.d**(-power);
 const denominator=(base:Q,power:bigint)=>power>=0n?base.d**power:base.n**(-power);
 return numerator(a,ea)*denominator(b,eb)===numerator(b,eb)*denominator(a,ea);
}
function expLatex(e:Exp):string {
 const a=e.exp[1]||zero,b=e.exp[0]||zero;
 return `(${ql(e.base)})^{(${ql(a)})x+(${ql(b)})}`;
}

/** Per basi razionali positive: dopo il logaritmo, l'equazione è lineare.
 * L'eventuale coefficiente nullo è deciso confrontando potenze ESATTE. */
export function exponentialByLogs(original:string,left:Exp,right:Exp):Exercise {
 if(left.exp.length>2||right.exp.length>2)throw Error('Con queste basi diverse gli esponenti devono essere lineari per una verifica esatta.');
 const a=left.exp[1]||zero,b=left.exp[0]||zero,c=right.exp[1]||zero,d=right.exp[0]||zero;
 const initial=`${expLatex(left)}=${expLatex(right)}`;
 const eqLog=`((${ql(a)})x+(${ql(b)}))\\ln(${ql(left.base)})=((${ql(c)})x+(${ql(d)}))\\ln(${ql(right.base)})`;
 const steps:Step[]=[choice('Logaritmo di entrambi i membri','Le basi sono positive. Quale operazione permette di portare gli esponenti davanti?',
  'Applico il logaritmo a entrambi i membri',['Applico il logaritmo a entrambi i membri','Cancello sempre le due basi','Cambio il segno di entrambi i membri'],initial,eqLog)];
 steps.push(number('Primo coefficiente','Scrivo il coefficiente della x nel primo esponente.',a,initial,'a',eqLog));
 steps.push(number('Primo termine noto','Scrivo il termine noto del primo esponente.',b,initial,'b',eqLog));
 steps.push(number('Secondo coefficiente','Scrivo il coefficiente della x nel secondo esponente.',c,initial,'c',eqLog));
 steps.push(number('Secondo termine noto','Scrivo il termine noto del secondo esponente.',d,initial,'d',eqLog));
 const denominatorZero=powerEquals(left.base,a,right.base,c);
 if(denominatorZero){
  const identity=powerEquals(left.base,b,right.base,d),result=identity?'Tutti i numeri reali':'Nessuna soluzione reale';
  steps.push(choice('Conclusione','I coefficienti con la x si equivalgono. Che cosa indica l’uguaglianza dei termini rimasti?',result,
   ['Tutti i numeri reali','Nessuna soluzione reale'],eqLog,identity?'0=0':'\\text{Uguaglianza impossibile}'));
  return {original,family:'Equazione esponenziale con logaritmi',steps,answers:[],answerLatex:[],note:result};
 }
 const numerator=`(${ql(d)})\\ln(${ql(right.base)})-(${ql(b)})\\ln(${ql(left.base)})`;
 const denominator=`(${ql(a)})\\ln(${ql(left.base)})-(${ql(c)})\\ln(${ql(right.base)})`;
 const numeratorZero=powerEquals(left.base,b,right.base,d);
 const solution=numeratorZero?'x=0':`x=\\dfrac{${numerator}}{${denominator}}`;
 steps.push(choice('Isolo la x','Come posso isolare la x dopo aver applicato le proprietà dei logaritmi?',
  'Raccolgo i termini con la x e divido per il loro coefficiente',['Raccolgo i termini con la x e divido per il loro coefficiente','Cancello i logaritmi senza controllare','Moltiplico tutto per zero'],eqLog,solution));
 return {original,family:'Equazione esponenziale con logaritmi',steps,answers:[],answerLatex:[],solutionLatex:solution};
}

/** Mostra un esponente razionale come radice, in accordo con la guida. */
export function positiveBasePowerLatex(base:string,power:Q):string {
 if(power.n===0n)return '1';
 const n=abs(power.n),den=power.d;
 let rad=den===1n?base:den===2n?`\\sqrt{${base}}`:`\\sqrt[${den}]{${base}}`;
 if(n!==1n)rad=`\\left(${rad}\\right)^{${n}}`;
 return power.n<0n?`\\dfrac{1}{${rad}}`:rad;
}

/** log_b(ax+c)=r ⇔ ax+c=b^r, con b>0, b≠1 e a≠0.
 * Anche se b^r è irrazionale, la forma simbolica esatta è verificabile. */
export function linearLogarithm(original:string,arg:Q[],argLatex:string,initial:string,powerLatex:string):Exercise {
 const a=arg[1]||zero,b=arg[0]||zero;
 if(arg.length>2||a.n===0n)throw Error('Questa potenza irrazionale è supportata con argomento di primo grado.');
 const condition=`${argLatex}>0`,converted=`${argLatex}=${powerLatex}`;
 const steps:Step[]=[choice('Condizioni di esistenza','Quale condizione deve rispettare l’argomento del logaritmo?',
  'Deve essere maggiore di zero',['Deve essere maggiore di zero','Deve essere uguale a zero','Può essere negativo'],initial,condition),
  choice('Definizione di logaritmo','Come riscrivo l’uguaglianza?',
   'L’argomento è la base elevata al numero dato',['L’argomento è la base elevata al numero dato','La base è sempre zero','Posso ignorare il dominio'],initial,converted),
  number('Coefficiente della x','Scrivo il coefficiente della x nell’argomento.',a,converted,'a',converted),
  number('Termine noto','Scrivo il termine noto nell’argomento.',b,converted,'b',converted)];
 let solution:string;
 if(a.n===a.d&&b.n===0n)solution=`x=${powerLatex}`;
 else if(a.n===a.d)solution=`x=${powerLatex}-(${ql(b)})`;
 else solution=`x=\\dfrac{${powerLatex}-(${ql(b)})}{${ql(a)}}`;
 steps.push(choice('Isolo la x','Come ricavo la x dall’uguaglianza ottenuta?',
  'Sottraggo il termine noto e divido per il coefficiente della x',['Sottraggo il termine noto e divido per il coefficiente della x','Elimino il logaritmo senza controllare','Scambio i due termini senza cambiare i segni'],converted,solution));
 return {original,family:'Equazione logaritmica con risultato esatto',steps,answers:[],answerLatex:[],solutionLatex:solution};
}

/** Funzione trigonometrica isolata con argomento affine e valore esatto.
 * Le due famiglie di seno/coseno sono entrambe conservate, in radianti. */
export function trigonometricByInverse(original:string,kind:'sin'|'cos'|'tan',coefficient:Q,shift:Q,valueLatex:string,inRange:boolean,argLatex:string):Exercise {
 const initial=`\\${kind}(${argLatex})=${valueLatex}`,steps:Step[]=[];
 if(kind!=='tan'){
  const range='È compreso tra −1 e 1';
  steps.push(choice('Intervallo dei valori',`Quale condizione deve rispettare il valore di ${kind==='sin'?'seno':'coseno'}?`,range,
   [range,'È sempre maggiore di 1','Può essere qualunque numero reale'],initial,'-1\\le y\\le1'));
  if(!inRange){
   steps.push(choice('Conclusione','Il valore richiesto è fuori dall’intervallo possibile. Quante soluzioni reali ci sono?',
    'Nessuna soluzione reale',['Nessuna soluzione reale','Una soluzione reale','Infinite soluzioni reali'],initial,'\\varnothing'));
   return {original,family:'Equazione trigonometrica (radianti)',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
  }
 } else {
  const condition='Il coseno dell’argomento è diverso da zero';
  steps.push(choice('Condizioni di esistenza','Quando è definita la tangente?',condition,
   [condition,'Il coseno è uguale a zero','La tangente è sempre definita'],initial,`\\cos(${argLatex})\\ne0`));
 }
 steps.push(number('Coefficiente della x','Scrivo il coefficiente della x nell’argomento.',coefficient,initial,'a',initial));
 steps.push(number('Termine noto','Scrivo il termine noto nell’argomento.',shift,initial,'b',initial));
 const inverse=kind==='sin'?'Arcoseno':kind==='cos'?'Arcocoseno':'Arcotangente';
 const cmd=kind==='sin'?'arcsin':kind==='cos'?'arccos':'arctan';
 const alpha=`\\${cmd}\\!\\left(${valueLatex}\\right)`;
 steps.push(choice('Angolo di riferimento','Quale funzione inversa uso per trovare un angolo di riferimento?',inverse,
  ['Arcoseno','Arcocoseno','Arcotangente'],initial,`\\theta_0=${alpha}`));
 const period=kind==='tan'?'π':'2π',periodTex=kind==='tan'?'k\\pi':'2k\\pi';
 steps.push(choice('Periodicità','Qual è il periodo delle soluzioni?',period,['π','2π'],initial,`T=${periodTex.replace('k','')}`));
 const denom=ql(coefficient),offset=ql(shift);
 const first=`x=\\dfrac{${alpha}-(${offset})+${periodTex}}{${denom}}`;
 let solution=first;
 if(kind!=='tan'){
  const secondAngle=kind==='sin'?`\\pi-${alpha}`:`-${alpha}`;
  const second=`x=\\dfrac{${secondAngle}-(${offset})+${periodTex}}{${denom}}`;
  solution=`\\begin{gathered}${first}\\\\\\text{oppure}\\\\${second}\\end{gathered}`;
 }
 solution+=',\\quad k\\in\\mathbb{Z}';
 steps.push(choice('Isolo la x','Come ottengo le soluzioni per la x?',
  'Uso le famiglie periodiche e isolo la x',['Uso le famiglie periodiche e isolo la x','Uso soltanto un angolo e dimentico il periodo','Divido sempre per zero'],initial,solution));
 return {original,family:'Equazione trigonometrica con funzioni inverse (radianti)',steps,answers:[],answerLatex:[],solutionLatex:solution};
}

