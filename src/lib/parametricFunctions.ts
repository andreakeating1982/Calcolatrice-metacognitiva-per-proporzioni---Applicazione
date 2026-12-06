/* Funzioni isolate con parametri REALI e argomento affine A*x+B.
 * Si costruiscono casi simbolici completi, senza valutazioni approssimate.
 * Fuori da questa grammatica si lascia decidere il motore precedente. */
import type { Exercise, Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { symbolicEnvironment, unknownDegree, validateSymbolicInput, type Polynomial, type SymbolicTools } from './symbolicRational';

type Kind = 'sqrt' | 'abs' | 'sin' | 'cos' | 'tan' | 'ln' | 'log2' | 'log10' | 'exp';
function call(text: string): { kind:Kind; arg:string; base?:string } | null {
  const s = text.trim();
  if (s.startsWith('|') && s.endsWith('|') && (s.match(/\|/g)?.length ?? 0) === 2)
    return {kind:'abs',arg:s.slice(1,-1)};
  const match = /^(sqrt|abs|sin|sen|cos|tan|tg|ln|log2|log10|log)\(/i.exec(s);
  if (match) {
    let depth = 0, close = -1;
    for (let i=match[0].length-1; i<s.length; i++) {
      if (s[i] === '(') depth++;
      if (s[i] === ')' && --depth === 0) { close=i; break; }
    }
    if (close !== s.length-1) return null;
    const name=match[1].toLowerCase(), kind = name === 'sen' ? 'sin' : name === 'tg' ? 'tan' : name === 'log' ? 'log10' : name;
    return {kind:kind as Kind,arg:s.slice(match[0].length,close)};
  }
  // Base intera positiva, non un parametro né una base non verificata.
  const power = /^(\d+)\^\((.*)\)$/.exec(s);
  if (power && Number(power[1]) >= 2 && Number(power[1]) <= 100) return {kind:'exp',base:power[1],arg:power[2]};
  return null;
}
function prepare(original:string,t:SymbolicTools) {
  const source=t.normalize(original), sides=source.split('=');
  if (sides.length!==2 || sides.some(x=>!x)) return null;
  const left=call(sides[0]), right=call(sides[1]);
  if (!!left === !!right) return null;
  const fn=left || right!, target=left ? sides[1] : sides[0];
  const params=validateSymbolicInput(`${fn.arg}=${target}`, ['x'], t);
  if (!params.length) return null; // i percorsi numerici preesistenti restano invariati
  if (!/x/i.test(fn.arg)) throw Error('Per questa funzione parametrica la x deve comparire nell’argomento.');
  const e=symbolicEnvironment(t);
  function polynomial(source:string):Polynomial {
    const part=t.parse(source,e.ring), den=e.constantValue(part.den);
    if (!den || den.n===0n || part.restrictions.some(r=>{const q=e.constantValue(r);return !q||q.n===0n;}))
      throw Error('In questa funzione parametrica sono ammessi solo denominatori numerici razionali non nulli.');
    return e.mul(part.num,e.constant(t.q(den.d,den.n)));
  }
  const arg=polynomial(fn.arg), C=polynomial(target);
  if (unknownDegree(arg,['x'])>1 || unknownDegree(C,['x'])>0)
    throw Error('La funzione parametrica isolata richiede un argomento affine in x e un secondo membro indipendente da x.');
  const A=e.coefficient(arg,{x:1}), B=e.coefficient(arg,{x:0});
  return {kind:fn.kind,base:fn.base,params,A,B,C,_e:e};
}
export function parametricFunctionCertificate(original:string,t:SymbolicTools) {
  const p=prepare(original,t);
  if (!p) throw Error('Questa funzione parametrica isolata non rientra nella sottoclasse verificata.');
  return {kind:p.kind,base:p.base,params:p.params,A:p._e.text(p.A),B:p._e.text(p.B),C:p._e.text(p.C)};
}
const choice=(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step=>
 ({title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress});

/** Restituisce null soltanto se la forma non è una funzione isolata di questa sottoclasse. */
export function solveParametricFunction(original:string,t:SymbolicTools):Exercise|null {
  const p=prepare(original,t); if(!p) return null;
  const {kind,base,params,A,B,C,_e:e}=p, originalTex=equationToLatex(original);
  const definitions=[`A=${e.latex(A)}`,`B=${e.latex(B)}`,`C=${e.latex(C)}`];
  const steps:Step[]=[
    choice('Lettere e incognita','Come considero le altre lettere?', 'Sono parametri reali; risolvo rispetto a x',
      ['Sono parametri reali; risolvo rispetto a x','Sono sempre uguali a zero','Sono tutte uguali alla x'],originalTex,`${params.join(',')}\\in\\mathbb{R}`),
    choice('Argomento della funzione','Come organizzo l’argomento della funzione?', 'Individuo il coefficiente di x e il termine senza x',
      ['Individuo il coefficiente di x e il termine senza x','Elimino il termine senza x','Scelgo a caso il valore della x'],originalTex,definitions.join('\\qquad ')),
    choice('Coefficiente nullo','Prima di dividere per il coefficiente di x, che cosa controllo?', 'Distinguo il caso in cui il coefficiente è zero',
      ['Distinguo il caso in cui il coefficiente è zero','Divido sempre anche se è zero','Pongo sempre il coefficiente uguale a uno'],originalTex,'A=0\\quad\\text{oppure}\\quad A\\ne0'),
  ];
  const rows=[`\\text{Parametri reali: }${params.join(',')}`,...definitions];
  const R='\\mathbb{R}',empty='\\varnothing';
  if(kind==='sqrt') {
    steps.push(choice('Condizione della radice','Quale condizione è necessaria per il secondo membro?', 'Il secondo membro deve essere non negativo',
      ['Il secondo membro deve essere non negativo','Il secondo membro deve essere negativo','Il secondo membro deve essere diverso da uno'],originalTex,'C\\ge0'));
    rows.push(`A\\ne0,\\ C\\ge0:\\quad S=\\left\\{\\dfrac{C^{2}-B}{A}\\right\\}`,
      `A=0,\\ C\\ge0,\\ B=C^{2}:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  } else if(kind==='abs') {
    steps.push(choice('Condizione del valore assoluto','Quale condizione è necessaria per il secondo membro?', 'Il secondo membro deve essere non negativo',
      ['Il secondo membro deve essere non negativo','Il secondo membro deve essere negativo','Il secondo membro deve essere diverso da uno'],originalTex,'C\\ge0'));
    rows.push(`A\\ne0,\\ C\\ge0:\\quad S=\\left\\{\\dfrac{\\sigma C-B}{A}\\;\\middle|\\;\\sigma\\in\\{-1,1\\}\\right\\}`,
      `A=0,\\ C\\ge0,\\ |B|=C:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  } else if(kind==='sin'||kind==='cos') {
    steps.push(choice('Valori ammessi','Quali valori può assumere il secondo membro?', 'Tra meno uno e uno, estremi compresi',
      ['Tra meno uno e uno, estremi compresi','Solo numeri maggiori di uno','Qualunque numero senza condizioni'],originalTex,'-1\\le C\\le1'));
    const family=kind==='sin' ? '\\dfrac{(-1)^k\\arcsin(C)+k\\pi-B}{A}' : '\\dfrac{\\sigma\\arccos(C)+2k\\pi-B}{A}';
    const index=kind==='sin' ? 'k\\in\\mathbb Z' : 'k\\in\\mathbb Z,\\;\\sigma\\in\\{-1,1\\}';
    rows.push(`A\\ne0,\\ -1\\le C\\le1:\\quad S=\\left\\{${family}\\;\\middle|\\;${index}\\right\\}`,
      `A=0,\\ \\${kind}(B)=C:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  } else if(kind==='tan') {
    steps.push(choice('Dominio della tangente','Che cosa controllo per la tangente?', 'Che il coseno dell’argomento non sia zero',
      ['Che il coseno dell’argomento non sia zero','Che l’argomento sia sempre positivo','Che il secondo membro sia tra zero e uno'],originalTex,'\\cos(Ax+B)\\ne0'));
    rows.push(`A\\ne0:\\quad S=\\left\\{\\dfrac{\\arctan(C)+k\\pi-B}{A}\\;\\middle|\\;k\\in\\mathbb Z\\right\\}`,
      `A=0,\\ \\cos(B)\\ne0,\\ \\tan(B)=C:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  } else if(kind==='ln'||kind==='log2'||kind==='log10') {
    const baseTex=kind==='ln'?'e':kind==='log2'?'2':'10', fun=kind==='ln'?'\\ln':`\\log_{${baseTex}}`;
    steps.push(choice('Condizione del logaritmo','Quale condizione deve rispettare l’argomento?', 'L’argomento deve essere positivo',
      ['L’argomento deve essere positivo','L’argomento può essere negativo','L’argomento deve essere zero'],originalTex,'Ax+B>0'));
    rows.push(`A\\ne0:\\quad S=\\left\\{\\dfrac{${baseTex}^{C}-B}{A}\\right\\}`,
      `A=0,\\ B>0,\\ ${fun}(B)=C:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  } else {
    const b=base!;
    steps.push(choice('Condizione dell’esponenziale','Quale condizione deve rispettare il secondo membro?', 'Il secondo membro deve essere positivo',
      ['Il secondo membro deve essere positivo','Il secondo membro deve essere negativo','Il secondo membro deve essere zero'],originalTex,'C>0'));
    rows.push(`A\\ne0,\\ C>0:\\quad S=\\left\\{\\dfrac{\\log_{${b}}(C)-B}{A}\\right\\}`,
      `A=0,\\ ${b}^{B}=C:\\quad S=${R}`,`\\text{Negli altri casi: }S=${empty}`);
  }
  steps.push(choice('Verifica','Come controllo ogni risultato?', 'Sostituisco nell’equazione iniziale e verifico le condizioni',
    ['Sostituisco nell’equazione iniziale e verifico le condizioni','Scarto le condizioni di esistenza','Divido per un coefficiente nullo'],originalTex,originalTex));
  return {original,family:`Funzione parametrica isolata ${kind}, nei reali`,steps,answers:[],answerLatex:[],solutionRows:rows,
    solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

