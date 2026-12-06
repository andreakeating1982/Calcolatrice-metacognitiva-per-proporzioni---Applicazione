/* Sistemi in due incognite: ricostruisco l'eliminazione dal certificato
 * razionale esatto e guido la risoluzione delle equazioni in x e in y.
 * Se i rami del risultante non coincidono con le coppie certificate, fermo
 * il percorso: non nascondo radici estranee né divido per coefficienti zero. */
import { add, buildEquation, calculateNumber, mul, neg, numericAnswer, q, qText, sub, systemCertificate, type Exercise, type Q, type Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';

type Adapter=(exercise:Exercise)=>Exercise;
type SignedProduct={factors:Q[];sign:1|-1};
type DisplayTerm={sign:1|-1;latex:string}|null;
type CoefficientTask={label:string;terms:SignedProduct[];expected:Q;monomial:string};
const z=q(0),isZero=(v:Q)=>v.n===0n;
function rational(s:string):Q {
 const m=/^([+-]?\d+)(?:\/(\d+))?$/.exec(s);if(!m)throw Error('Coefficiente non razionale.');
 return q(BigInt(m[1]),BigInt(m[2]||'1'));
}
function eq(a:Q,b:Q){return a.n===b.n&&a.d===b.d;}
function coefficientLabel(index:number,variable='x'){
 return index===0?'termine noto':index===1?`coefficiente di ${variable}`:`coefficiente di ${variable}^${index}`;
}
function opStep(title:string,prompt:string,expression:string,result:string,progress?:string):Step {
 const op=equationToLatex(expression);
 return {title,prompt,kind:'number',expected:result,operationLatex:op,solvedLeftLatex:op,progressLatex:progress||`${op}=${equationToLatex(result)}`};
}
function factorLatex(value:Q):string {
 const text=equationToLatex(qText(value));return value.n<0n?`\\left(${text}\\right)`:text;
}
function coeffSteps(label:string,terms:SignedProduct[],expected:Q,display:DisplayTerm[],snapshot:()=>string):Step[] {
 const nonzero=terms.filter(t=>t.factors.every(v=>!isZero(v)));
 if(!nonzero.length){if(!isZero(expected))throw Error('Coefficiente di eliminazione non verificato.');return [];}
 const steps:Step[]=[],products:Q[]=[];
 const show=(step:Step)=>{step.noSegment=true;step.equationProgressLatex=snapshot();steps.push(step);};
 nonzero.forEach((term,i)=>{
  const product=term.factors.reduce((acc,value)=>mul(acc,value),q(1));
  products.push(product);
  // I fattori ±1 trasportano solo il segno: non devono aprire un box.
  const factors=term.factors.filter(value=>value.n!==value.d&&value.n!==-value.d);
  const negativeUnits=term.factors.filter(value=>value.n===-value.d).length;
  if(negativeUnits%2&&factors.length)factors[0]=neg(factors[0]);
  display[i]={sign:term.sign,latex:equationToLatex(qText(product))};
  if(factors.length>=2){
   const expression=factors.map(value=>`(${qText(value)})`).join('*');
   if(numericAnswer(calculateNumber(expression),qText(product))!=='correct')throw Error('Prodotto dei coefficienti non verificato.');
   show(opStep(`${label} · prodotto ${i+1}`,'Moltiplico tutti i fattori indicati e scrivo il risultato.',expression,qText(product)));
  }
 });
 const total=nonzero.reduce((acc,term,i)=>term.sign===1?add(acc,products[i]):sub(acc,products[i]),z);
 if(!eq(total,expected))throw Error('Il coefficiente di eliminazione non coincide con il certificato esatto.');
 if(nonzero.length>1){
  const expression=nonzero.map((term,i)=>`${term.sign===-1?'-':i?'+':''}(${qText(products[i])})`).join('');
  if(numericAnswer(calculateNumber(expression),qText(total))!=='correct')throw Error('Somma dei coefficienti non verificata.');
  display[0]={sign:1,latex:equationToLatex(qText(total))};
  for(let i=1;i<display.length;i++)display[i]=null;
  show(opStep(`${label} · raccolgo gli addendi`,'Sommo e sottraggo tutti gli addendi indicati, controllando i segni.',expression,qText(total)));
 }
 if(steps.length)steps[steps.length-1].progressLatex=`\\text{coefficiente verificato}=${equationToLatex(qText(total))}`;
 return steps;
}
/** La relazione ricavata dall'eliminazione resta intera anche mentre i suoi
 * coefficienti vengono calcolati uno per volta. I coefficienti futuri sono
 * espressioni non svolte, mai risultati anticipati. */
function coefficientPhase(tasks:CoefficientTask[]):Step[] {
 const display:DisplayTerm[][]=tasks.map(task=>task.terms.filter(term=>term.factors.every(v=>!isZero(v)))
  .map(term=>({sign:term.sign,latex:term.factors.map(factorLatex).join('\\cdot ')})));
 const snapshot=()=>{
  const parts=tasks.flatMap((task,i)=>{
   const values=display[i].filter((v):v is Exclude<DisplayTerm,null>=>v!==null);
   if(!values.length)return [];
   const sum=values.map((v,j)=>v.sign===-1?`-\\left(${v.latex}\\right)`:
    `${j&&!v.latex.startsWith('-')?'+':''}${v.latex}`).join('');
   return [task.monomial?`${values.length>1?`\\left(${sum}\\right)`:sum}${task.monomial}`:sum];
  });
  return `${parts.join('+')||'0'}=0`;
 };
 return tasks.flatMap((task,i)=>coeffSteps(task.label,task.terms,task.expected,display[i],snapshot));
}
function monomial(power:number,other=''):string {
 return `${power===0?'':power===1?'x':`x^{${power}}`}${other}`;
}
function polynomial(coeffs:Q[],variable='x'):string {
 const terms=coeffs.map((v,i)=>isZero(v)?'':i===0?`(${qText(v)})`:`(${qText(v)})*${variable}${i===1?'':`^${i}`}`).filter(Boolean);
 return `${terms.join('+')||'0'}=0`;
}
function unique(values:string[]):string[]{return values.filter((v,i)=>values.findIndex(w=>numericAnswer(v,w)==='correct')===i);}
function sameSet(a:string[],b:string[]):boolean {
 const x=unique(a),y=unique(b);return x.length===y.length&&x.every(v=>y.some(w=>numericAnswer(v,w)==='correct'));
}
function evalPoly(coeffs:Q[],value:string):string {
 return calculateNumber(coeffs.map((c,i)=>`(${qText(c)})*(${value})^${i}`).join('+')||'0');
}
function substitutedExpression(coeffs:Q[],x:string):string {
 return coeffs.map((c,i)=>isZero(c)?'':i===0?`(${qText(c)})`:`(${qText(c)})*(${x})^${i}`).filter(Boolean).join('+');
}
function numericEvalSteps(label:string,coeffs:Q[],x:string):Step[] {
 const expression=substitutedExpression(coeffs,x);
 if(!expression)return [];
 const value=calculateNumber(expression);
 return [opStep(label,'Sostituisco il valore già trovato e calcolo i coefficienti uno alla volta.',expression,value,`\\text{${label.replace(/[{}\\]/g,'')}}=${equationToLatex(value)}`)];
}
function renameXToY(s:string):string{return s.replace(/(?<![a-zA-Z\\])x(?=\^|_|[^a-zA-Z]|$)/g,'y');}
function asY(step:Step):Step {
 return {...step,title:`Calcolo di y · ${renameXToY(step.title)}`,prompt:renameXToY(step.prompt),
  ...((step.kind==='polynomial'||step.kind==='monomial')?{expected:renameXToY(step.expected)}:{}),
  ...(step.formula?{formula:renameXToY(step.formula)}:{}),
  ...(step.operationLatex?{operationLatex:renameXToY(step.operationLatex)}:{}),
  ...(step.solvedLeftLatex?{solvedLeftLatex:renameXToY(step.solvedLeftLatex)}:{}),
  ...(step.progressLatex?{progressLatex:renameXToY(step.progressLatex)}:{}),
  ...(step.equationProgressLatex?{equationProgressLatex:renameXToY(step.equationProgressLatex)}:{}),
  ...(step.equationCalculationTemplateLatex?{equationCalculationTemplateLatex:renameXToY(step.equationCalculationTemplateLatex)}:{}),
  ...(step.calculationTemplateLatex?{calculationTemplateLatex:renameXToY(step.calculationTemplateLatex)}:{}),
  ...(step.pillDetailLatex?{pillDetailLatex:renameXToY(step.pillDetailLatex)}:{}),
  ...(step.calculationProgressLatex?{calculationProgressLatex:renameXToY(step.calculationProgressLatex)}:{}),
  ...(step.guideBefore?{guideBefore:step.guideBefore.map(g=>({...g,...(g.latex?{latex:renameXToY(g.latex)}:{})}))}:{})};
}

export function prepareNumericSystem(source:Exercise,adapt:Adapter):Exercise {
 if(!/^Sistema polinomiale fino al secondo grado nei numeri reali$/i.test(source.family))return source;
 const cert=systemCertificate(source.original),f=cert.f.map(rational),g=cert.g.map(rational),L=cert.L.map(rational),K=cert.K.map(rational),R=cert.R.map(rational);
 const steps=source.steps.map(s=>({...s}));
 const pairs:{x:string;y:string;xIndex:number;yIndex:number}[]=[];
 for(let i=0;i<steps.length-1;i++)if(/^Coppia \d+ · x$/.test(steps[i].title)&&/^Coppia \d+ · y$/.test(steps[i+1].title))
  pairs.push({x:steps[i].expected,y:steps[i+1].expected,xIndex:i,yIndex:i+1});
 if(cert.kind==='independent'||!pairs.length)throw Error('Per questo sistema non riesco ancora a guidare tutti i calcoli numerici e i casi particolari.');
 const lZero=L.every(isZero),reduced=cert.kind==='quadratic'&&lZero?K:R;
 if(reduced.length<2||reduced.length>7)throw Error('L’equazione ricavata dal sistema non è ancora adatta al percorso numerico.');
 const inner=buildEquation(polynomial(reduced),'real'),xs=unique(pairs.map(p=>p.x));
 if(!inner.answers.length||!sameSet(inner.answers,xs))throw Error('Il sistema richiede un controllo di rami che non posso ancora segmentare in sicurezza.');
 const innerNumeric=adapt(inner),elimination:Step[]=[];
 if(cert.kind==='linear'){
  const b=[f[2],f[4]],c=[f[0],f[1],f[3]],e=[g[2],g[4]],h=[g[0],g[1],g[3]],tasks:CoefficientTask[]=[];
  for(let k=0;k<R.length;k++){
   const terms:SignedProduct[]=[];
   for(let i=0;i<b.length;i++)if(k-i>=0&&k-i<h.length)terms.push({factors:[b[i],h[k-i]],sign:1});
   for(let i=0;i<e.length;i++)if(k-i>=0&&k-i<c.length)terms.push({factors:[e[i],c[k-i]],sign:-1});
   tasks.push({label:`Eliminazione · ${coefficientLabel(k)}`,terms,expected:R[k],monomial:monomial(k)});
  }
  elimination.push(...coefficientPhase(tasks));
 }else {
  const a=f[5],d=g[5],bs=[f[2],f[4]],es=[g[2],g[4]],cs=[f[0],f[1],f[3]],hs=[g[0],g[1],g[3]],tasks:CoefficientTask[]=[];
  for(let k=0;k<L.length;k++)tasks.push({label:`Elimino y² · coefficiente di x^${k}y`,terms:[
   {factors:[a,es[k]||z],sign:1},{factors:[d,bs[k]||z],sign:-1}],expected:L[k],monomial:monomial(k,'y')});
  for(let k=0;k<K.length;k++)tasks.push({label:`Elimino y² · ${coefficientLabel(k)}`,terms:[
   {factors:[a,hs[k]||z],sign:1},{factors:[d,cs[k]||z],sign:-1}],expected:K[k],monomial:monomial(k)});
  elimination.push(...coefficientPhase(tasks));
  if(!lZero){
   // Risultante: aK² - bKL + cL², calcolato in Q per ogni coefficiente.
   const resultant:CoefficientTask[]=[];
   for(let power=0;power<R.length;power++){
    const terms:SignedProduct[]=[];
    for(let i=0;i<K.length;i++)for(let j=0;j<K.length;j++)if(i+j===power)terms.push({factors:[a,K[i],K[j]],sign:1});
    for(let i=0;i<bs.length;i++)for(let j=0;j<K.length;j++)for(let k=0;k<L.length;k++)if(i+j+k===power)terms.push({factors:[bs[i],K[j],L[k]],sign:-1});
    for(let i=0;i<cs.length;i++)for(let j=0;j<L.length;j++)for(let k=0;k<L.length;k++)if(i+j+k===power)terms.push({factors:[cs[i],L[j],L[k]],sign:1});
    resultant.push({label:`Risultante · ${coefficientLabel(power)}`,terms,expected:R[power],monomial:monomial(power)});
   }
   elimination.push(...coefficientPhase(resultant));
  }
 }
 if(!elimination.length||elimination.length>170)throw Error('Questo sistema richiede troppi calcoli preliminari per essere guidato in sicurezza.');
 elimination[0].guideBefore=[{text:'Combino le due equazioni e calcolo ogni coefficiente separatamente.'}];
 const xsSteps=innerNumeric.steps.filter(s=>!/verifica/i.test(s.title)).map(s=>({...s,title:`Equazione in x · ${s.title}`}));
 // Se il risultato è già leggibile direttamente, non invento un box di
 // copiatura. Lo comunico all'inizio della sostituzione, dopo l'eliminazione;
 // non lo anticipo prima che l'ultimo coefficiente sia stato calcolato.
 if(!xsSteps.length&&xs.length!==1)throw Error('Non riesco a guidare tutte le soluzioni in x.');
 const elimIndex=steps.findIndex(s=>s.kind==='choice'&&s.title==='Elimino y');
 if(elimIndex<0)throw Error('Il passaggio di eliminazione non è disponibile.');
 steps[elimIndex].numericReplacement=[...elimination,...xsSteps];
 for(const step of steps)if(step.kind==='choice'&&/^(?:Elimino la potenza di y|Distinguo i casi|Coefficiente nullo|Scompongo il polinomio)$/.test(step.title))step.skipForNumeric=true;
 pairs.forEach(p=>{steps[p.xIndex].skipForNumeric=true;});
 // Per ogni x già trovato preparo anche y, senza chiedere di indovinare un
 // segno: i due eventuali rami sono entrambi calcolati nel percorso interno.
 for(const x of xs){
  const group=pairs.filter(p=>numericAnswer(p.x,x)==='correct'),lv=evalPoly(L,x),kv=evalPoly(K,x);
  let aText='0',bText=lv,cText=kv,bCoeffs=L,cCoeffs=K;
  if(numericAnswer(lv,'0')==='correct'){
   const fB=evalPoly([f[2],f[4]],x),useF=cert.kind==='quadratic'||numericAnswer(fB,'0')!=='correct',p=useF?f:g;
   aText=qText(p[5]);bCoeffs=[p[2],p[4]];cCoeffs=[p[0],p[1],p[3]];
   bText=evalPoly(bCoeffs,x);cText=evalPoly(cCoeffs,x);
  }
  let a:Q,b:Q,c:Q;
  try{a=rational(aText);b=rational(bText);c=rational(cText);}catch{throw Error('Per questo sistema i coefficienti in y non sono ancora segmentabili con il controllo esatto disponibile.');}
  const yExercise=buildEquation(polynomial([c,b,a]),'real');
  if(!sameSet(yExercise.answers,group.map(p=>p.y)))throw Error('Il controllo dei rami in y richiede un percorso numerico non ancora disponibile.');
  const directUnitY=isZero(a)&&(eq(b,q(1))||eq(b,q(-1)))&&bCoeffs.slice(1).every(isZero)&&yExercise.answers.length===1;
  if(directUnitY){
   const directCoeffs=eq(b,q(1))?cCoeffs.map(v=>q(-v.n,v.d)):cCoeffs;
   const expr=substitutedExpression(directCoeffs,x)||'0';
   const yVal=calculateNumber(expr);
   if(numericAnswer(yVal,yExercise.answers[0])!=='correct')throw Error('Sostituzione diretta di y non verificata.');
   const opTex=equationToLatex(expr),valTex=equationToLatex(yVal);
   const directStep:Step={
    title:'Calcolo di y',
    prompt:'Sostituisco il valore di x appena trovato e calcolo direttamente y.',
    kind:'number',
    expected:yVal,
    operationLatex:opTex,
    solvedLeftLatex:'y',
    progressLatex:opTex.replace(/\s+/g,'')===valTex.replace(/\s+/g,'')?`y=${valTex}`:`y=${opTex}=${valTex}`,
    equationCalculationTemplateLatex:'y=@@CALCOLO@@',
    equationProgressLatex:`y=${valTex}`,
    guideBefore:[
     ...(!xsSteps.length?[{text:'Dall’equazione ottenuta ricavo direttamente il valore di x.',latex:`x=${equationToLatex(x)}`}]:[]),
     {text:'Sostituisco nella relazione il valore di x appena calcolato.',latex:steps[group[0].yIndex].operationLatex},
    ],
   };
   steps[group[0].yIndex].numericReplacement=[directStep];
  } else {
   const ySteps=adapt(yExercise).steps.filter(s=>!/verifica/i.test(s.title)).map(asY);
   const bSteps=numericEvalSteps('Sostituzione · coefficiente di y',bCoeffs,x),cSteps=numericEvalSteps('Sostituzione · termine noto',cCoeffs,x);
   const cRaw=equationToLatex(substitutedExpression(cCoeffs,x)||'0');
   const bDone=equationToLatex(bText),cDone=equationToLatex(cText),aDone=equationToLatex(aText);
   const relation=(bt:string,ct:string)=>`${numericAnswer(aText,'0')==='correct'?'':`\\left(${aDone}\\right)y^{2}+`}\\left(${bt}\\right)y+\\left(${ct}\\right)=0`;
   if(bSteps[0]){
    bSteps[0].equationCalculationTemplateLatex=relation('@@CALCOLO@@',cRaw);
    bSteps[0].equationProgressLatex=relation(bDone,cRaw);
   }
   if(cSteps[0]){
    cSteps[0].equationCalculationTemplateLatex=relation(bDone,'@@CALCOLO@@');
    cSteps[0].equationProgressLatex=relation(bDone,cDone);
   }
   const prefix=[...bSteps,...cSteps];
   const first=prefix[0]||ySteps[0];
   if(!first)throw Error('Non riesco a guidare la sostituzione in y.');
   first.guideBefore=[...(!xsSteps.length?[{text:'Dall’equazione ottenuta ricavo direttamente il valore di x.',latex:`x=${equationToLatex(x)}`}]:[]),
    {text:'Sostituisco nella relazione il valore di x appena calcolato.',latex:steps[group[0].yIndex].operationLatex},...(first.guideBefore||[])];
   steps[group[0].yIndex].numericReplacement=[...prefix,...ySteps];
  }
  for(const p of group.slice(1))steps[p.yIndex].skipForNumeric=true;
 }
 return {...source,steps};
}

