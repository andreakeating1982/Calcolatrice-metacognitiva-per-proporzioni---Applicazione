/* Sistemi triangolari, due incognite e coefficienti razionali: una riga
 * isola y con coefficiente numerico non nullo; si sostituisce nell'altra.
 * Il risolutore univariato resta l'autorità sui gradi realmente verificabili. */
import type {Exercise,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {symbolicEnvironment,unknownDegree,validateSymbolicInput,type Polynomial,type SymbolicTools} from './symbolicRational';

type Domain='real'|'complex';
function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
export function triangularCertificate(original:string,t:SymbolicTools){
 const pieces=original.split(';').map(v=>v.trim());
 if(pieces.length!==2||pieces.some(v=>!v))throw Error('Il sistema triangolare richiede esattamente due equazioni.');
 const params=validateSymbolicInput(original,['x','y'],t);
 if(params.length)throw Error('I sistemi di grado superiore a due sono disponibili qui solo con coefficienti razionali.');
 const e=symbolicEnvironment(t),equations=pieces.map(e.equation);
 let selected=-1,by:Polynomial=new Map(),rest:Polynomial=new Map();
 for(let i=0;i<2;i++){
  const p=equations[i].numerator;
  if(unknownDegree(p,['y'])>1)continue;
  const coefficient=e.coefficient(p,{y:1}),v=e.constantValue(coefficient);
  const constant=e.coefficient(p,{y:0});
  if(v&&v.n!==0n&&unknownDegree(constant,['x'])<=1){selected=i;by=coefficient;rest=constant;break;}
 }
 if(selected<0)throw Error('Per i sistemi di grado superiore serve un’equazione che isoli y con coefficiente razionale non nullo e dipendenza lineare da x.');
 const q=e.constantValue(by)!;
 const yExpression=e.mul(e.neg(rest),e.constant(t.q(q.d,q.n)));
 function substituteY(poly:Polynomial):Polynomial {
  let out:Polynomial=new Map();
  for(const [monomial,value] of poly){
   const amount=[...monomial].filter(c=>c==='y').length;
   const restKey=[...monomial].filter(c=>c!=='y').join('');
   let term:Polynomial=new Map([[restKey,value]]);
   for(let i=0;i<amount;i++)term=e.mul(term,yExpression);
   out=e.add(out,term);
  }
  return out;
 }
 const other=1-selected,reduced=substituteY(equations[other].numerator);
 if(unknownDegree(reduced,['x'])>8)throw Error('Dopo la sostituzione il grado supera il limite di 8.');
 const restrictions=equations.flatMap(q=>q.restrictions).map(substituteY);
 return {y:e.text(yExpression),polynomial:e.text(reduced),restrictions:restrictions.map(e.text),
  _environment:e,_y:yExpression,_reduced:reduced,_restrictions:restrictions,_equations:equations,_selected:selected};
}

export function solveTriangularSystem(original:string,domain:Domain,t:SymbolicTools,solveSingle:(input:string,domain:Domain)=>Exercise):Exercise {
 const c=triangularCertificate(original,t),e=c._environment,field=domain==='real'?'\\mathbb R':'\\mathbb C';
 const reduced=`${e.text(c._reduced)}=0`,inner=solveSingle(reduced,domain),originalTex=equationToLatex(original);
 const substitution=`y=${e.latex(c._y)}`,poly=`${e.latex(c._reduced)}=0`;
 const conditionRows=c._restrictions.map(p=>`\\left(${e.latex(p)}\\right)\\ne0`);
 const impossibleCondition=c._restrictions.some(p=>!p.size);
 const D=impossibleCondition?'\\mathcal{D}=\\varnothing':conditionRows.length
  ?`\\mathcal{D}=\\left\\{x\\in${field}\\;\\middle|\\;\\begin{gathered}${conditionRows.join('\\\\')}\\end{gathered}\\right\\}`:`\\mathcal{D}=${field}`;
 const steps:Step[]=[choice('Isolo y','Come uso l’equazione lineare del sistema?',
  'Isolo y usando il suo coefficiente numerico non nullo',
  ['Isolo y usando il suo coefficiente numerico non nullo','Divido per un coefficiente nullo','Scarto l’altra equazione'],originalTex,substitution)];
 if(c._restrictions.length)steps.push(choice('Condizioni di esistenza','Quali condizioni mantengo dopo la sostituzione?',
  'I denominatori originali devono restare diversi da zero',
  ['I denominatori originali devono restare diversi da zero','Tutti i denominatori possono essere zero','Le condizioni non servono dopo il prodotto'],originalTex,D));
 steps.push(choice('Sostituisco','Che cosa ottengo sostituendo y nell’altra equazione?',
  'Un’equazione nella sola x',['Un’equazione nella sola x','Una scelta arbitraria di y','Un’equazione senza condizioni'],substitution,poly));
 // Non anticipo mai le risposte: riprendo i box del percorso univariato.
 steps.push(...inner.steps.filter(step=>!/verifica/i.test(step.title)).map(step=>({...step,title:`Equazione ridotta · ${step.title}`})));
 const proof=`\\begin{gathered}y=${e.latex(c._y)}\\\\P(x)=${e.latex(c._reduced)}\\\\P(x)=0\\quad\\text{e}\\quad x\\in\\mathcal D\\end{gathered}`;
 steps.push(choice('Verifica','Come verifico ogni coppia?',
  'Sostituisco entrambe le coordinate nelle due equazioni originali e controllo i denominatori',
  ['Sostituisco entrambe le coordinate nelle due equazioni originali e controllo i denominatori','Controllo soltanto la seconda equazione','Ignoro i denominatori'],originalTex,proof));
 let X:string,detail='';
 if(inner.note?.startsWith('Nessuna'))X='\\varnothing';
 else if(inner.note?.startsWith('Tutti'))X=field;
 else if(inner.answerLatex.length)X=`\\left\\{${inner.answerLatex.join(',')}\\right\\}`;
 else if(inner.solutionLatex){
  const roots=[...inner.solutionLatex.matchAll(/x_\{(\d+)\}=/g)].map(m=>`x_{${m[1]}}`);
  if(!roots.length)throw Error('Il risultato ridotto non è rappresentabile in modo sicuro in questo sistema.');
  X=`\\left\\{${roots.join(',')}\\right\\}`;detail=inner.solutionLatex;
 }else throw Error('Il risultato ridotto non è rappresentabile in modo sicuro in questo sistema.');
 const rows=[`P(x)=${e.latex(c._reduced)}`,...(detail?[detail]:[]),`\\mathcal X=${X}`,D,
  `S=\\left\\{\\left(x,${e.latex(c._y)}\\right)\\;\\middle|\\;x\\in\\mathcal X\\cap\\mathcal D\\right\\}`];
 return {original,family:`Sistema triangolare ridotto a un’equazione ${domain==='real'?'reale':'complessa'}`,
  steps,answers:[],answerLatex:[],solutionRows:rows,solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

