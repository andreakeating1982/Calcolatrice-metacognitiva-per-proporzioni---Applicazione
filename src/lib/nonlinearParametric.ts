/* Parametriche razionali riconducibili a una quadratica in t=x^k.
 * Parametri reali; soluzioni reali, oppure complesse solo per k=1.
 * Condizioni originali conservate anche in cancellazioni e identità. */
import type {Exercise,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {symbolicEnvironment,unknownDegree,validateSymbolicInput,type Polynomial,type SymbolicTools} from './symbolicRational';

type Domain='real'|'complex';
function gcd(a:number,b:number):number {while(b){const r=a%b;a=b;b=r;}return a;}
function decision(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string,optionsAreMath=false):Step{
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress,...(optionsAreMath?{optionsAreMath:true}:{})};
}
export function nonlinearParametricCertificate(original:string,t:SymbolicTools){
 const params=validateSymbolicInput(original,['x'],t);
 if(!/[xX]/.test(t.normalize(original)))throw Error('Scrivi la x come incognita; le altre lettere saranno parametri.');
 if(!params.length)throw Error('Questo percorso è riservato alle equazioni con parametri.');
 const e=symbolicEnvironment(t),parsed=e.equation(original),degree=unknownDegree(parsed.numerator,['x']);
 if(degree>8)throw Error('Grado superiore a 8: questa forma parametrica non è ancora verificabile.');
 const degrees=[...new Set([...parsed.numerator.keys()].map(key=>[...key].filter(c=>c==='x').length).filter(n=>n>0))];
 const k=degrees.length?degrees.reduce(gcd):1;
 if(degrees.some(n=>n!==k&&n!==2*k))throw Error('La forma parametrica non è ancora riconducibile a una quadratica in x^k.');
 const A=e.coefficient(parsed.numerator,{x:2*k}),B=e.coefficient(parsed.numerator,{x:k}),C=e.coefficient(parsed.numerator,{x:0});
 return {params,k,A:e.text(A),B:e.text(B),C:e.text(C),restrictions:parsed.restrictions.map(e.text),
  _parsed:parsed,_environment:e,_coefficients:[A,B,C] as [Polynomial,Polynomial,Polynomial]};
}

export function solveNonlinearParametric(original:string,domain:Domain,t:SymbolicTools):Exercise {
 const c=nonlinearParametricCertificate(original,t),e=c._environment,{k,params}=c,[A,B,C]=c._coefficients;
 if(k>1&&domain==='complex')throw Error('Le parametriche in x^k con k superiore a 1 sono disponibili per ora solo nei reali.');
 const field=domain==='real'?'\\mathbb{R}':'\\mathbb{C}',parameterText=params.join(',');
 const a=e.latex(A),b=e.latex(B),cc=e.latex(C),symbol=k>1?'T':'x';
 const standard=`\\left(${a}\\right)${symbol}^{2}+\\left(${b}\\right)${symbol}+\\left(${cc}\\right)=0`;
 const originalTex=equationToLatex(original),conditions=c._parsed.restrictions.map(p=>`\\left(${e.latex(p)}\\right)\\ne0`);
 const admissible=conditions.length
  ?`\\mathcal{D}=\\left\\{x\\in${field}\\;\\middle|\\;\\begin{gathered}${conditions.join('\\\\')}\\end{gathered}\\right\\}`
  :`\\mathcal{D}=${field}`;
 const steps:Step[]=[];
 steps.push(decision('Lettere e incognita','Come considero le altre lettere?','Sono parametri reali liberi; risolvo rispetto a x',
  ['Sono parametri reali liberi; risolvo rispetto a x','Sono sempre uguali a zero','Sono tutte uguali alla x'],originalTex,`${parameterText}\\in\\mathbb{R}`));
 if(conditions.length)steps.push(decision('Condizioni di esistenza','Che cosa devo conservare prima di semplificare le frazioni?',
  'Ogni denominatore originale deve essere diverso da zero',
  ['Ogni denominatore originale deve essere diverso da zero','I denominatori si possono sempre cancellare','Ogni denominatore deve essere zero'],originalTex,admissible));
 if(k>1)steps.push(decision('Scelgo la sostituzione',`Le potenze della x sono riconducibili a x^${k}. Quale sostituzione uso?`,
  `T=x^${k}`,[`T=x^${k}`,`T=x^${k+1}`,'T=x+1'],originalTex,`T=x^{${k}}`,true));
 steps.push(decision('Raccolgo i termini',`Dopo aver portato tutto a sinistra, quali coefficienti individuano l’equazione in ${k>1?'T':'x'}?`,
  'Il coefficiente quadratico, quello lineare e il termine noto',
  ['Il coefficiente quadratico, quello lineare e il termine noto','Soltanto il termine noto','I soli denominatori'],originalTex,standard));
 const options=(p:Polynomial)=>[e.text(e.add(p,e.constant(t.q(1)))),e.text(p),e.text(e.add(p,e.constant(t.q(-1))))];
 for(const [name,p,description] of [['A',A,'quadratico'],['B',B,'lineare'],['C',C,'senza incognita']] as const){
  steps.push(decision(`Coefficiente ${name}`,`Qual è il coefficiente ${description}?`,e.text(p),options(p),standard,`${name}=${e.latex(p)}`,true));
 }
 if(A.size)steps.push(decision('Discriminante','Se A è diverso da zero, come calcolo il discriminante?',
  'Elevo B al quadrato e sottraggo 4AC',['Elevo B al quadrato e sottraggo 4AC','Sommo A, B e C','Divido per A senza controllare'],standard,'\\Delta=B^{2}-4AC'));
 steps.push(decision('Discuto i casi','Prima di applicare una formula, che cosa controllo?',
  domain==='real'?'Se A è zero e, quando è quadratica, il segno del discriminante':'Se A è zero e, quando è quadratica, entrambe le radici complesse',
  domain==='real'?['Se A è zero e, quando è quadratica, il segno del discriminante','Divido sempre per A anche se è zero','Scelgo un valore dei parametri a caso']:
   ['Se A è zero e, quando è quadratica, entrambe le radici complesse','Divido sempre per A anche se è zero','Scelgo un valore dei parametri a caso'],standard,`A\\ne0\\quad\\text{oppure}\\quad A=0`));
 if(k>1)steps.push(decision('Torno alla x',`Come ricavo x dopo aver trovato i valori di T?`,
  k%2===0?'Cerco le due radici reali solo per T non negativo':'Cerco la radice reale di indice dispari per ogni T reale',
  k%2===0?['Cerco le due radici reali solo per T non negativo','Accetto radici reali di numeri negativi con indice pari','Pongo sempre x uguale a T']:
   ['Cerco la radice reale di indice dispari per ogni T reale','Scarto sempre i T negativi','Pongo sempre x uguale a T'],`T=x^{${k}}`,k%2===0?'T\\ge0':'T\\in\\mathbb{R}'));
 const check=`\\begin{gathered}P(T)=AT^{2}+BT+C\\\\A\\ne0:\\quad 4A\\,P\\!\\left(\\dfrac{-B+s}{2A}\\right)=s^{2}-\\Delta\\\\A=0,\\ B\\ne0:\\quad B\\!\\left(-\\dfrac{C}{B}\\right)+C=0\\end{gathered}`;
 steps.push(decision('Verifica','Come verifico ogni candidato nella scrittura originale?',
  'Controllo i casi, i denominatori e sostituisco nell’equazione originale',
  ['Controllo i casi, i denominatori e sostituisco nell’equazione originale','Ignoro i denominatori originali','Divido per un coefficiente nullo'],standard,check));
 const roots=`\\left\\{\\dfrac{-B\\pm\\sqrt{\\Delta}}{2A}\\right\\}`;
 const real=domain==='real',rows:string[]=[];
 if(A.size){
  rows.push(`${roots},&A\\ne0${real?',\\;\\Delta\\ge0':''}`);
  if(real)rows.push('\\varnothing,&A\\ne0,\\;\\Delta<0');
 }
 rows.push('\\left\\{-\\dfrac{C}{B}\\right\\},&A=0,\\;B\\ne0');
 rows.push(`${field},&A=0,\\;B=0,\\;C=0`);
 rows.push('\\varnothing,&A=0,\\;B=0,\\;C\\ne0');
 const answerRows=[`\\text{Parametri reali: }${parameterText}`,admissible,
  `A=${a}`,`B=${b}`,`C=${cc}`,'\\Delta=B^{2}-4AC',`\\mathcal{T}=\\begin{cases}${rows.join('\\\\')}\\end{cases}`];
 if(k===1)answerRows.push('S=\\mathcal{D}\\cap\\mathcal{T}');
 else {
  if(k%2===0)answerRows.push(`\\operatorname{Rad}_{${k}}(T)=\\begin{cases}\\left\\{\\pm\\sqrt[${k}]{T}\\right\\},&T\\ge0\\\\\\varnothing,&T<0\\end{cases}`);
  else answerRows.push(`\\operatorname{Rad}_{${k}}(T)=\\left\\{\\sqrt[${k}]{T}\\right\\}`);
  answerRows.push(`S=\\mathcal{D}\\cap\\left\\{x\\mid T\\in\\mathcal{T},\\;x\\in\\operatorname{Rad}_{${k}}(T)\\right\\}`);
 }
 return {original,family:`Equazione parametrica ${k>1?`in x^${k}, `:'quadratica o fratta, '}${domain==='real'?'nei reali':'nei complessi'}`,
  steps,answers:[],answerLatex:[],solutionRows:answerRows,solutionLatex:`\\begin{gathered}${answerRows.join('\\\\')}\\end{gathered}`};
}

