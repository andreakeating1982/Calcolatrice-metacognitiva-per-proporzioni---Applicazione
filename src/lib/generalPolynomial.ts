/* Percorso di isolamento per polinomi che il motore non scompone in
 * radicali elementari. Ogni intervallo è certificato da Sturm con razionali
 * esatti; il risultato NON è un'approssimazione dichiarata esatta. */
import {isolateRealPolynomialRoots,polynomialSignAtIsolatedRoot,type Rational} from './algebraicRoots';
import type {Exercise,Step} from './equazioni';

function frac(x:Rational):string {
 if(x.d===1n)return String(x.n);
 const n=x.n<0n?-x.n:x.n;
 return `${x.n<0n?'-':''}\\frac{${n}}{${x.d}}`;
}
const signs=(values:number[])=>`\\left(${values.map(v=>v>0?'+':v<0?'-':'0').join('\\;')}\\right)`;
function numeric(title:string,prompt:string,expected:number,op:string,solved:string,progress:string,formula?:string):Step {
 return {title,prompt,expected:String(expected),kind:'number',operationLatex:op,solvedLeftLatex:solved,progressLatex:progress,...(formula?{formula,formulaLabel:'PROMEMORIA'}:{})};
}
function choose(title:string,prompt:string,expected:string,options:string[],op:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:op,solvedLeftLatex:op,progressLatex:progress};
}

export type PolynomialCondition = {polynomial:Rational[]; polynomialLatex:string; relation:'>'|'>='|'!='};

export function buildIsolatedPolynomial(original:string,poly:Rational[],polyLatex:string):Exercise {
 const isolated=isolateRealPolynomialRoots(poly);
 const p=`P(x)=${polyLatex}`,equation=`${polyLatex}=0`;
 const reminder=String.raw`S_0=P,\quad S_1=P',\quad S_{j+1}=-\operatorname{resto}(S_{j-1},S_j)`;
 const steps:Step[]=[choose('Radici reali','Per contare tutte le radici reali diverse, quale successione posso usare?',
  'La successione di Sturm',['La successione di Sturm','Solo i coefficienti del termine noto','Solo un disegno approssimato'],equation,p)];
 const leftOp=`\\text{Segni per }x\\to-\\infty:\\;${signs(isolated.signsMinus)}`;
 const rightOp=`\\text{Segni per }x\\to+\\infty:\\;${signs(isolated.signsPlus)}`;
 steps.push(numeric('Variazioni a sinistra','Conto i cambiamenti di segno, ignorando gli eventuali zeri.',isolated.minusVariations,leftOp,'V(-\\infty)',`V(-\\infty)=${isolated.minusVariations}`,reminder));
 steps.push(numeric('Variazioni a destra','Conto nello stesso modo i cambiamenti di segno.',isolated.plusVariations,rightOp,'V(+\\infty)',`V(+\\infty)=${isolated.plusVariations}`,reminder));
 const totalOp=`${isolated.minusVariations}-${isolated.plusVariations}`;
 steps.push(numeric('Numero di radici','Sottraggo le due variazioni per contare le radici reali distinte.',isolated.total,totalOp,totalOp,`N=${isolated.total}`));
 if(!isolated.total)return {original,family:'Equazione polinomiale con isolamento esatto',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
 isolated.intervals.forEach((interval,i)=>{
  const l=frac(interval.left),r=frac(interval.right),range=`${l}<x<${r}`;
  const op=`V(${l})-V(${r})=${interval.variationsLeft}-${interval.variationsRight}`;
  steps.push(numeric(`Intervallo ${i+1}`,'Sottraggo le variazioni agli estremi. Quante radici diverse contiene questo intervallo?',1,op,op,range,
   `\\text{Intervallo da controllare: }${range}`));
 });
 const rows=isolated.intervals.map((interval,i)=>`x_{${i+1}}=\\operatorname{radice}_{(${frac(interval.left)},${frac(interval.right)})}\\!\\left(${equation}\\right)`);
 const solutionLatex=`\\begin{gathered}${rows.join('\\\\')}\\\\\\text{In ogni intervallo è indicata l’unica radice reale.}\\end{gathered}`;
 return {original,family:'Equazione polinomiale con isolamento esatto',steps,answers:[],answerLatex:[],solutionLatex};
}

/** Filtra le radici algebriche con condizioni polinomiali ESATTE. Ogni
 * controllo usa gcd e intervalli raffinati, mai valori decimali campionati. */
export function buildConditionalIsolatedPolynomial(original:string,poly:Rational[],polyLatex:string,conditions:PolynomialCondition[]):Exercise {
 const base=buildIsolatedPolynomial(original,poly,polyLatex);
 if(!conditions.length||base.note==='Nessuna soluzione reale')return base;
 const isolated=isolateRealPolynomialRoots(poly),accepted:typeof isolated.intervals=[];
 const steps=[...base.steps];
 const relation=(v:PolynomialCondition)=>v.relation==='>='?'\\ge0':v.relation==='!='?'\\ne0':'>0';
 const conditionTex=conditions.map(c=>`${c.polynomialLatex}${relation(c)}`).join('\\quad\\text{e}\\quad ');
 isolated.intervals.forEach((initial,i)=>{
  let interval=initial;const signs:number[]=[];
  for(const condition of conditions){
   const checked=polynomialSignAtIsolatedRoot(poly,condition.polynomial,interval);
   signs.push(checked.sign);interval=checked.interval;
  }
  const good=conditions.every((c,j)=>c.relation==='>'?signs[j]>0:c.relation==='>='?signs[j]>=0:signs[j]!==0);
  const intervalText=`${frac(interval.left)}<x_{${i+1}}<${frac(interval.right)}`;
  const operation=`${intervalText}\\qquad ${conditionTex}`;
  const progress=`${intervalText}\\quad\\text{${good?'ammessa':'da escludere'}}`;
  steps.push(choose(`Controllo della radice ${i+1}`,'La radice in questo intervallo rispetta tutte le condizioni di esistenza?',
   good?'Sì, è ammessa':'No, va esclusa',['Sì, è ammessa','No, va esclusa'],operation,progress));
  if(good)accepted.push(interval);
 });
 if(!accepted.length)return {original,family:'Equazione con isolamento e dominio esatto',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
 const rows=accepted.map((v,i)=>`x_{${i+1}}=\\operatorname{radice}_{(${frac(v.left)},${frac(v.right)})}\\!\\left(${polyLatex}=0\\right)`);
 const solutionLatex=`\\begin{gathered}${rows.join('\\\\')}\\\\\\text{Ogni intervallo contiene una sola radice ammessa.}\\end{gathered}`;
 return {original,family:'Equazione con isolamento e dominio esatto',steps,answers:[],answerLatex:[],solutionLatex};
}

