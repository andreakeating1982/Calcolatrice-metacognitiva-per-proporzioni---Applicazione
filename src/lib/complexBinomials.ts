/* Binomi A*x^n+B=0 in ℂ, n=3…8 e A,B reali razionali o parametrici.
 * Forma esatta tramite radici dell'unità. I denominatori originali vengono
 * mantenuti nel dominio; coefficienti complessi generici sono esclusi. */
import type { Exercise, Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { symbolicEnvironment, unknownDegree, validateSymbolicInput, type SymbolicTools } from './symbolicRational';

type Prepared=ReturnType<typeof prepare>;
function prepare(original:string,t:SymbolicTools) {
  const normalized=t.normalize(original);
  if (!/x/i.test(normalized) || /(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(|\|/i.test(normalized) || /[ie]/i.test(normalized)) return null;
  const params=validateSymbolicInput(original,['x'],t),e=symbolicEnvironment(t),p=e.equation(original);
  const degree=unknownDegree(p.numerator,['x']);
  if (degree<3 || degree>8) return null;
  const degrees=[...new Set([...p.numerator.keys()].map(key=>[...key].filter(ch=>ch==='x').length))];
  if (degrees.some(n=>n!==0 && n!==degree)) return null;
  const A=e.coefficient(p.numerator,{x:degree}),B=e.coefficient(p.numerator,{x:0});
  return {degree,params,A,B,_e:e,_parsed:p};
}
export function complexBinomialCertificate(original:string,t:SymbolicTools) {
  const p=prepare(original,t);
  if(!p)throw Error('Il binomio complesso non rientra nella sottoclasse verificata.');
  return {degree:p.degree,params:p.params,A:p._e.text(p.A),B:p._e.text(p.B),restrictions:p._parsed.restrictions.map(p._e.text)};
}
const choice=(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step=>
 ({title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress});

export function solveComplexBinomial(original:string,t:SymbolicTools):Exercise|null {
  const p:Prepared=prepare(original,t);if(!p)return null;
  const {degree:n,params,A,B,_e:e,_parsed:parsed}=p, originalTex=equationToLatex(original);
  const a=e.latex(A),b=e.latex(B),standard=`A\\,x^{${n}}+B=0`;
  const restrictions=parsed.restrictions.map(r=>`\\left(${e.latex(r)}\\right)\\ne0`);
  const D=restrictions.length?`\\mathcal D=\\left\\{x\\in\\mathbb C\\;\\middle|\\;\\begin{gathered}${restrictions.join('\\\\')}\\end{gathered}\\right\\}`:'\\mathcal D=\\mathbb C';
  const steps:Step[]=[choice('Riconosco il binomio','Quali termini compaiono dopo aver portato tutto a sinistra?',
    `Un termine in x^${n} e un termine senza x`,[`Un termine in x^${n} e un termine senza x`,'Solo un termine di primo grado','Una scelta arbitraria di x'],originalTex,standard)];
  if(restrictions.length)steps.push(choice('Condizioni di esistenza','Quali condizioni mantengo prima di semplificare?',
    'Ogni denominatore originale deve essere diverso da zero',
    ['Ogni denominatore originale deve essere diverso da zero','I denominatori possono essere sempre zero','Le condizioni non servono'],originalTex,D));
  steps.push(choice('Coefficiente nullo','Prima di dividere per A, che cosa controllo?',
    'Distinguo il caso A uguale a zero',['Distinguo il caso A uguale a zero','Divido per A anche se è zero','Pongo A sempre uguale a uno'],standard,'A=0\\quad\\text{oppure}\\quad A\\ne0'));
  steps.push(choice('Radici complesse',`Quando A è diverso da zero, quante radici complesse conto con le molteplicità?`,
    `${n}`, [`${n}`,`${n+1}`,'Una sola'],standard,`x^{${n}}=-\\dfrac BA`));
  steps.push(choice('Verifica','Come verifico le radici?',
    'Le sostituisco nell’equazione originale e controllo i denominatori',
    ['Le sostituisco nell’equazione originale e controllo i denominatori','Controllo soltanto una radice','Ignoro i denominatori'],originalTex,originalTex));
  const roots=`\\left\\{\\sqrt[${n}]{|C|}\\left[\\cos\\!\\left(\\dfrac{\\theta+2k\\pi}{${n}}\\right)+i\\sin\\!\\left(\\dfrac{\\theta+2k\\pi}{${n}}\\right)\\right]\\;\\middle|\\;k=0,\\ldots,${n-1}\\right\\}`;
  const rows=[...(params.length?[`\\text{Parametri reali: }${params.join(',')}`]:[]),`A=${a}`,`B=${b}`,D,
    'A\\ne0:\\quad C=-\\dfrac BA',
    '\\theta=\\begin{cases}0,&C>0\\\\\\pi,&C<0\\end{cases}',
    `A\\ne0,\\ B\\ne0:\\quad S=${roots}\\cap\\mathcal D`,
    'A\\ne0,\\ B=0:\\quad S=\\{0\\}\\cap\\mathcal D',
    'A=0,\\ B=0:\\quad S=\\mathcal D',
    'A=0,\\ B\\ne0:\\quad S=\\varnothing'];
  return {original,family:`Binomio di grado ${n} nei complessi con coefficienti reali`,steps,answers:[],answerLatex:[],solutionRows:rows,
    solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

