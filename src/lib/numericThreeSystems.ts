/* Completa un sistema triangolare a tre incognite con calcoli espliciti di
 * y e z e verifiche delle tre equazioni. Le restrizioni sono quelle originali
 * certificate dal motore, non un campione numerico. */
import { buildEquation, calculateComplexNumber, calculateNumber, complexAnswer, numericAnswer, rationalPolynomialCertificate, threeVariableSystemCertificate, q, mul, type Exercise, type Q, type SolutionDomain, type Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';

function numericalStep(title:string,prompt:string,expression:string,value:string,kind:'number'|'complex',progress:string):Step {
 const op=equationToLatex(expression);
 return {title,prompt,expected:value,kind,operationLatex:op,solvedLeftLatex:op,progressLatex:progress};
}
function subst(text:string,values:Record<string,string>):string {
 return text.replace(/[xyz]/gi,ch=>`(${values[ch.toLowerCase()]||ch})`);
}
type Adapter=(exercise:Exercise)=>Exercise;
function fraction(value:string):Q {const m=/^([+-]?\d+)(?:\/(\d+))?$/.exec(value);if(!m)throw Error('Coefficiente non razionale.');return q(BigInt(m[1]),BigInt(m[2]||'1'));}
function proportional(a:string[],b:string[]):boolean {
 const aa=a.map(fraction),bb=b.map(fraction),n=Math.max(aa.length,bb.length),zero=q(0);
 let pivot=-1;for(let i=0;i<n;i++)if((aa[i]||zero).n||(bb[i]||zero).n){pivot=i;break;}
 if(pivot<0)return true;
 const x=aa[pivot]||zero,y=bb[pivot]||zero;if(!x.n||!y.n)return false;
 for(let i=0;i<n;i++){const left=mul(aa[i]||zero,y),right=mul(bb[i]||zero,x);if(left.n!==right.n||left.d!==right.d)return false;}
 return true;
}
export function prepareThreeVariableSystem(source:Exercise,adapt:Adapter):Exercise {
 if(!/^Sistema triangolare non lineare in tre incognite /i.test(source.family))return source;
 const domain:SolutionDomain=/complesse/i.test(source.family)?'complex':'real';
 const calc=domain==='complex'?calculateComplexNumber:calculateNumber;
 const compare=domain==='complex'?complexAnswer:numericAnswer,kind=domain==='complex'?'complex':'number';
 const cert=threeVariableSystemCertificate(source.original),inner=buildEquation(`${cert.polynomial}=0`,domain);
 if(!inner.answers.length)throw Error('Questo sistema richiede radici o insiemi simbolici che non posso ancora completare con soli calcoli numerici.');
 const parts=source.original.split(';').map(row=>row.trim()),reference=rationalPolynomialCertificate(`${cert.polynomial}=0`);
 let reconstructed:Exercise|null=null,substitutedRow='';
 for(const row of parts){
  const candidate=row.replace(/[yz]/gi,ch=>`(${ch.toLowerCase()==='y'?cert.y:cert.z})`);
  try {
   if(!proportional(rationalPolynomialCertificate(candidate),reference))continue;
   const built=buildEquation(candidate,domain);
   const same=built.answers.length===inner.answers.length&&built.answers.every(a=>inner.answers.some(b=>compare(a,b)==='correct'));
   if(same){reconstructed=built;substitutedRow=candidate;break;}
  }catch{/* provo la successiva equazione del sistema */}
 }
 if(!reconstructed)throw Error('Non riesco ancora a mostrare tutti i calcoli della sostituzione per questo sistema.');
 const reducedSteps=adapt(reconstructed).steps.filter(s=>!/verifica/i.test(s.title)).map(s=>({...s,title:`Equazione ridotta · ${s.title}`}));
 if(!reducedSteps.length)throw Error('Non riesco a guidare i calcoli dell’equazione ridotta.');
 reducedSteps[0].guideBefore=[{text:'Sostituisco le espressioni di y e z e calcolo i termini uno alla volta.',latex:equationToLatex(substitutedRow)},...(reducedSteps[0].guideBefore||[])];
 const output:Step[]=[],answerLatex:string[]=[],answers:string[]=[];
 for(const [index,x] of inner.answers.entries()){
  if(compare(x,x)!=='correct')throw Error('Una radice del sistema non è verificabile numericamente.');
  const restrictions=cert.restrictions.map(expression=>({expression:subst(expression,{x}),value:calc(subst(expression,{x}))}));
  const admissible=restrictions.every(r=>compare(r.value,'0')!=='correct');
  restrictions.forEach((r,j)=>{
   const suffix=j===restrictions.length-1?`\\quad\\text{${admissible?'ammesso':'da escludere'}}`:'';
   output.push(numericalStep(`Verifica candidato ${index+1} · denominatore ${j+1}`,'Sostituisco il valore di x nel denominatore originale e calcolo. Se è zero il candidato va escluso.',r.expression,r.value,kind,`${equationToLatex(r.expression)}=${equationToLatex(r.value)}${suffix}`));
  });
  if(!admissible)continue;
  const yExpr=subst(cert.y,{x}),zExpr=subst(cert.z,{x}),y=calc(yExpr),z=calc(zExpr);
  const sx=equationToLatex(x),sy=equationToLatex(y),sz=equationToLatex(z);
  const yStep=numericalStep(`Terna ${index+1} · calcolo y`,'Sostituisco il valore di x già trovato e calcolo y.',yExpr,y,kind,`y=${sy}`);
  yStep.solvedLeftLatex='y';yStep.guideBefore=[{text:'Uso il valore di x appena trovato per calcolare le altre due incognite.'}];output.push(yStep);
  const zStep=numericalStep(`Terna ${index+1} · calcolo z`,'Sostituisco lo stesso valore di x e calcolo z.',zExpr,z,kind,`z=${sz}`);
  zStep.solvedLeftLatex='z';output.push(zStep);
  for(const [j,row] of parts.entries()){
   const sides=row.split('=');if(sides.length!==2)throw Error('Equazione del sistema non valida.');
   const left=subst(sides[0],{x,y,z}),right=subst(sides[1],{x,y,z}),l=calc(left),r=calc(right);
   if(compare(l,r)!=='correct')throw Error('La terna non supera la verifica esatta del sistema iniziale.');
   const leftOp=equationToLatex(left),rightOp=equationToLatex(right);
   output.push(numericalStep(`Verifica terna ${index+1} · equazione ${j+1} · primo membro`,'Sostituisco x, y e z nella prima parte dell’equazione e calcolo.',left,l,kind,`${equationToLatex(l)}=${rightOp}`));
   output.push(numericalStep(`Verifica terna ${index+1} · equazione ${j+1} · secondo membro`,'Calcolo l’altro membro e confronto i risultati.',right,r,kind,`${equationToLatex(l)}=${equationToLatex(r)}`));
   void leftOp;
  }
  answers.push(`${x};${y};${z}`);answerLatex.push(`\\left(${sx},${sy},${sz}\\right)`);
 }
 if(!output.length)throw Error('Non riesco ancora a guidare la verifica delle terne.');
 const steps=source.steps.map(s=>({...s})),index=steps.findIndex(s=>s.kind==='choice'&&s.title==='Verifica');
 const substitutionIndex=steps.findIndex(s=>s.kind==='choice'&&s.title==='Sostituisco');
 if(index<0||substitutionIndex<0)throw Error('Non trovo sostituzione e verifica del sistema.');
 steps[substitutionIndex].numericReplacement=reducedSteps;
 for(const step of steps)if(/^Equazione ridotta ·/.test(step.title))step.skipForNumeric=true;
 steps[index].numericReplacement=output;
 const {solutionRows:_oldRows,solutionLatex:_oldLatex,note:_oldNote,...rest}=source;
 return {...rest,steps,answers,answerLatex,...(answers.length?{solutionRows:answerLatex.map(v=>`(x,y,z)=${v}`)}:{note:domain==='real'?'Nessuna soluzione reale':'Nessuna soluzione complessa'})};
}

