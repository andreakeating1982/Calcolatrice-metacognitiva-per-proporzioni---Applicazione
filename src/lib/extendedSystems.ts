/* Sistemi esatti più ampi: lineari fino a 4 equazioni/3 incognite, anche
 * parametrici; e sistemi quadratici in x,y, anche con parametri e frazioni.
 * Il risultato simbolico costruisce tutti i rami, senza dividere per zero.
 * Si mantengono denominatori ORIGINALI e si filtrano le equazioni aggiuntive. */
import type {Exercise,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {symbolicEnvironment,unknownDegree,validateSymbolicInput,type Polynomial,type SymbolicTools,type SymbolicEnvironment} from './symbolicRational';

type Domain='real'|'complex';
function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
export function extendedSystemCertificate(original:string,t:SymbolicTools){
 if(original.length>500)throw Error('Il sistema è troppo lungo: usa al massimo 500 caratteri.');
 const parts=original.split(';').map(v=>v.trim());
 if(parts.length<2||parts.length>4||parts.some(v=>!v))throw Error('Scrivi da due a quattro equazioni separate da punto e virgola.');
 const source=t.normalize(original),variables=['x','y','z'].filter(v=>new RegExp(v,'i').test(source));
 if(!variables.length)throw Error('Indica almeno una incognita tra x, y e z.');
 const parameters=validateSymbolicInput(original,variables,t),e=symbolicEnvironment(t),equations=parts.map(e.equation);
 const degrees=equations.map(q=>unknownDegree(q.numerator,variables));
 if(degrees.some(n=>n>2))throw Error('Nei nuovi sistemi il grado totale rispetto alle incognite non può superare 2.');
 if(degrees.some(n=>n>1)&&(variables.length!==2||variables[0]!=='x'||variables[1]!=='y'))
  throw Error('Per ora i sistemi non lineari con parametri sono supportati solo nelle incognite x e y.');
 const restrictions=e.unique(equations.flatMap(q=>q.restrictions));
 return {variables,parameters,parts,equations,restrictions,degrees,_environment:e};
}
function makeDomain(e:SymbolicEnvironment,field:string,variables:string[],restrictions:Polynomial[],extra:Polynomial[]=[]):string {
 const names=variables.join(','),dim=variables.length,space=dim===1?field:`${field}^{${dim}}`;
 const predicates=[...restrictions.map(p=>`\\left(${e.latex(p)}\\right)\\ne0`),...extra.map(p=>`\\left(${e.latex(p)}\\right)=0`)];
 return predicates.length?`\\mathcal{D}=\\left\\{(${names})\\in${space}\\;\\middle|\\;\\begin{gathered}${predicates.join('\\\\')}\\end{gathered}\\right\\}`:`\\mathcal{D}=${space}`;
}
function systemStandard(polys:Polynomial[],e:SymbolicEnvironment):string {
 return `\\begin{cases}${polys.map(p=>`${e.latex(p)}=0`).join('\\\\')}\\end{cases}`;
}

function solveLinear(original:string,domain:Domain,t:SymbolicTools,c:ReturnType<typeof extendedSystemCertificate>):Exercise {
 const {variables,parameters,equations,restrictions,_environment:e}=c,field=domain==='real'?'\\mathbb{R}':'\\mathbb{C}';
 const allZero:Record<string,number>=Object.fromEntries(variables.map(v=>[v,0]));
 const matrix=equations.map(eq=>variables.map(v=>e.coefficient(eq.numerator,{...allZero,[v]:1})));
 const rhs=equations.map(eq=>e.neg(e.coefficient(eq.numerator,allZero)));
 const mat=matrix.map(row=>row.map(e.latex).join('&')).join('\\\\');
 const vec=rhs.map(e.latex).join('\\\\'),u=variables.join('\\\\');
 const matrixTex=`A=\\begin{pmatrix}${mat}\\end{pmatrix},\\quad \\mathbf{b}=\\begin{pmatrix}${vec}\\end{pmatrix}`;
 const canonical=systemStandard(equations.map(q=>q.numerator),e),originalTex=equationToLatex(original);
 const D=makeDomain(e,field,variables,restrictions);
 const steps:Step[]=[];
 steps.push(choice('Riconosco le incognite',`Come considero ${variables.join(', ')}${parameters.length?' e le altre lettere':''}?`,
  parameters.length?'Risolvo le incognite indicate; le altre lettere sono parametri reali':'Risolvo insieme tutte le incognite indicate',
  parameters.length?['Risolvo le incognite indicate; le altre lettere sono parametri reali','Pongo sempre i parametri uguali a zero','Ignoro una delle equazioni']:
   ['Risolvo insieme tutte le incognite indicate','Pongo sempre tutte le incognite uguali a zero','Ignoro una delle equazioni'],originalTex,canonical));
 if(restrictions.length)steps.push(choice('Condizioni di esistenza','Quali condizioni conservo quando elimino i denominatori?',
  'I denominatori originali devono essere diversi da zero',['I denominatori originali devono essere diversi da zero','I denominatori possono sempre essere nulli','Le condizioni scompaiono dopo la semplificazione'],originalTex,D));
 steps.push(choice('Raccolgo i coefficienti','Come organizzo il sistema lineare?',
  'Raccolgo i coefficienti in A e porto i termini noti nel vettore b',
  ['Raccolgo i coefficienti in A e porto i termini noti nel vettore b','Scarto le equazioni ripetute senza controllarle','Moltiplico tutti i termini tra loro'],canonical,matrixTex));
 steps.push(choice('Confronto i ranghi','Quando il sistema è impossibile?',
  'Quando il rango della matrice completa supera quello della matrice dei coefficienti',
  ['Quando il rango della matrice completa supera quello della matrice dei coefficienti','Quando i due ranghi sono uguali','Ogni volta che un coefficiente è zero'],matrixTex,'\\kappa=\\operatorname{rank}(A),\\quad \\rho=\\operatorname{rank}(A\\mid \\mathbf{b})'));
 steps.push(choice('Scelgo un perno','Quale condizione controllo prima di invertire una sottomatrice?',
  'Il suo determinante deve essere diverso da zero',
  ['Il suo determinante deve essere diverso da zero','Il suo determinante deve essere zero','Ogni parametro deve essere diverso da zero'],matrixTex,'\\det(A_{I,J})\\ne0'));
 steps.push(choice('Incognite libere','Se il sistema è compatibile e il rango è minore del numero di incognite, che cosa accade?',
  'Alcune incognite sono libere e le altre dipendono da esse',
  ['Alcune incognite sono libere e le altre dipendono da esse','Tutte le incognite sono necessariamente zero','Il sistema è sempre impossibile'],matrixTex,`\\text{incognite libere}=${variables.length}-\\kappa`));
 const proof=`\\begin{gathered}A_{I,J}\\mathbf{u}_{J}=\\mathbf{b}_{I}-A_{I,J^{c}}\\mathbf{u}_{J^{c}}\\\\\\text{Controllo tutte le righe e le condizioni originali.}\\end{gathered}`;
 steps.push(choice('Verifica','Come controllo la famiglia ottenuta?',
  'Sostituisco in ogni equazione e controllo tutte le condizioni originali',
  ['Sostituisco in ogni equazione e controllo tutte le condizioni originali','Controllo soltanto una riga','Divido anche per i perni nulli'],canonical,proof));
 const rows:string[]=[];
 if(parameters.length)rows.push(`\\text{Parametri reali: }${parameters.join(',')}`);
 rows.push(D,matrixTex,`\\mathbf{u}=\\begin{pmatrix}${u}\\end{pmatrix}`,
  '\\kappa=\\operatorname{rank}(A),\\quad \\rho=\\operatorname{rank}(A\\mid \\mathbf{b})');
 // Il caso quadrato non singolare ha una formula concreta mediante Cramer.
 if(matrix.length===variables.length){
  const components=variables.map((_,i)=>`\\dfrac{\\det(A_{${i+1}})}{\\det(A)}`).join(',');
  rows.push('A_{j}:\\text{ sostituisco la colonna }j\\text{ con }\\mathbf{b}',
   `\\det(A)\\ne0:\\quad \\mathbf{u}=\\left(${components}\\right)`);
 }
 rows.push('\\kappa>0:\\quad I,J\\text{ scelti con }|I|=|J|=\\kappa',
  '\\det(A_{I,J})\\ne0',
  `\\kappa>0:\\quad \\mathbf{u}_{J^{c}}\\in${field}^{${variables.length}-\\kappa}`,
  '\\kappa>0:\\quad \\mathbf{u}_{J}=A_{I,J}^{-1}\\!\\left(\\mathbf{b}_{I}-A_{I,J^{c}}\\mathbf{u}_{J^{c}}\\right)',
  `\\mathcal{V}=\\begin{cases}\\{\\mathbf{u}\\text{ costruiti sopra}\\},&\\kappa>0\\\\${field}^{${variables.length}},&\\kappa=0\\end{cases}`,
  'S=\\begin{cases}\\mathcal D\\cap\\mathcal V,&\\rho=\\kappa\\\\\\varnothing,&\\rho>\\kappa\\end{cases}');
 return {original,family:`Sistema lineare con ${variables.length} incognite${parameters.length?' e parametri':''}`,
  steps,answers:[],answerLatex:[],solutionRows:rows,solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

type Conic={A:Polynomial;B:Polynomial;C:Polynomial};
function conic(p:Polynomial,e:SymbolicEnvironment):Conic {
 const c=(x:number,y:number)=>e.coefficient(p,{x,y});
 return {A:c(0,2),B:e.add(c(0,1),e.mul(c(1,1),e.variable('x'))),
  C:e.add(e.add(c(0,0),e.mul(c(1,0),e.variable('x'))),e.mul(c(2,0),e.mul(e.variable('x'),e.variable('x'))))};
}
function solveConic(original:string,domain:Domain,t:SymbolicTools,c:ReturnType<typeof extendedSystemCertificate>):Exercise {
 const {parameters,equations,restrictions,_environment:e}=c,field=domain==='real'?'\\mathbb{R}':'\\mathbb{C}';
 const [f,g]=equations.map(eq=>conic(eq.numerator,e));
 const originalTex=equationToLatex(original),canonical=systemStandard(equations.map(q=>q.numerator),e);
 // Righe oltre le prime due filtrano la soluzione ottenuta; non si perdono
 // famiglie comuni e non si presentano coppie che non verificano tutte le righe.
 const extra=equations.slice(2).map(q=>q.numerator),D=makeDomain(e,field,['x','y'],restrictions,extra);
 const steps:Step[]=[];
 steps.push(choice('Riconosco il sistema','Come preparo le equazioni senza eliminarne nessuna?',
  'Porto a zero ogni equazione e conservo tutte le condizioni',
  ['Porto a zero ogni equazione e conservo tutte le condizioni','Ignoro sempre le equazioni successive alla seconda','Divido per un parametro senza controllarlo'],originalTex,canonical));
 if(restrictions.length)steps.push(choice('Condizioni di esistenza','Quale attenzione richiedono i denominatori originali?',
  'Devono essere diversi da zero anche dopo la semplificazione',
  ['Devono essere diversi da zero anche dopo la semplificazione','Possono sempre essere zero','Non servono controlli per le frazioni'],originalTex,D));
 steps.push(choice('Raccolgo rispetto a y','Come scrivo le prime due equazioni per eliminare y?',
  'Raccolgo i termini in y², in y e quelli senza y',
  ['Raccolgo i termini in y², in y e quelli senza y','Scelgo subito y uguale a zero','Cancello a scelta una delle equazioni'],canonical,
  'F=Ay^{2}+B(x)y+C(x),\\quad G=Dy^{2}+E(x)y+H(x)'));
 steps.push(choice('Controllo i coefficienti','Se A o D contiene un parametro, quale caso non devo dimenticare?',
  'Il parametro può annullare un coefficiente: distinguo i casi',
  ['Il parametro può annullare un coefficiente: distinguo i casi','Tutti i coefficienti sono sempre diversi da zero','Si può dividere anche per zero'],canonical,'A\\ne0\\quad\\text{oppure}\\quad A=0'));
 steps.push(choice('Elimino y','Se A è diverso da zero, come elimino il termine y²?',
  'Moltiplico e sottraggo le due equazioni, poi controllo il coefficiente di y',
  ['Moltiplico e sottraggo le due equazioni, poi controllo il coefficiente di y','Cancello il termine y² senza operazioni','Divido immediatamente per un coefficiente che potrebbe essere zero'],canonical,
  'AG-DF=L(x)y+K(x)'));
 steps.push(choice('Distinguo i rami','Se il coefficiente L(x) è zero, posso dividere per esso?',
  'No: controllo separatamente L=0 e K=0',
  ['No: controllo separatamente L=0 e K=0','Sì, la divisione per zero è permessa','Scarto tutti i valori con L=0'],
  'L(x)y+K(x)=0','L(x)\\ne0\\quad\\text{oppure}\\quad L(x)=K(x)=0'));
 if(extra.length)steps.push(choice('Controllo le altre equazioni','Che cosa faccio con le equazioni oltre le prime due?',
  'Conservo solo le coppie che soddisfano anche le altre equazioni',
  ['Conservo solo le coppie che soddisfano anche le altre equazioni','Le ignoro dopo l’eliminazione','Aggiungo tutte le loro soluzioni senza controlli'],canonical,D));
 const proof='\\begin{gathered}AG-DF=Ly+K\\\\L\\ne0:\\quad L^{2}F(x,-K/L)=AK^{2}-BKL+CL^{2}\\\\A\\ne0,\\ L=K=0:\\quad F=0\\Rightarrow G=0\\\\A=0,\\ D\\ne0:\\quad \\text{scambio F e G}\\\\A=D=0:\\quad \\text{controllo entrambe le equazioni lineari in y}\\end{gathered}';
 steps.push(choice('Verifica','Come controllo i rami e tutte le equazioni iniziali?',
  'Verifico il ramo nullo, le equazioni originali e le condizioni',
  ['Verifico il ramo nullo, le equazioni originali e le condizioni','Divido per L anche quando è zero','Controllo una sola equazione'],canonical,proof));
 const tx=(p:Polynomial)=>e.latex(p).replace(/x/g,'T');
 const rows:string[]=[];
 if(parameters.length)rows.push(`\\text{Parametri reali: }${parameters.join(',')}`);
 rows.push(D,`A=${e.latex(f.A)},\\quad D=${e.latex(g.A)}`,
  `B(T)=${tx(f.B)}`,`C(T)=${tx(f.C)}`,`E(T)=${tx(g.B)}`,`H(T)=${tx(g.C)}`, '\\text{B,C,E,H sono valutati in }T');
 const ac=e.constantValue(f.A),dc=e.constantValue(g.A);
 const fPossible=ac===null||ac.n!==0n;
 const gPossible=(ac===null||ac.n===0n)&&(dc===null||dc.n!==0n);
 const linearPossible=(ac===null||ac.n===0n)&&(dc===null||dc.n===0n);
 function quadratic(prefix:string,A:string,B:string,C:string,D1:string,E:string,H:string){
  rows.push(`L_{${prefix}}=${A}${E}-${D1}${B}`,
   `K_{${prefix}}=${A}${H}-${D1}${C}`,
   `R_{${prefix}}=${A}K_{${prefix}}^{2}-${B}K_{${prefix}}L_{${prefix}}+${C}L_{${prefix}}^{2}`,
   `\\Delta_{${prefix}}=${B}^{2}-4${A}${C}`,
   `U_{${prefix}}=\\left\\{\\left(T,-\\dfrac{K_{${prefix}}}{L_{${prefix}}}\\right)\\;\\middle|\\;\\begin{gathered}T\\in${field}\\\\L_{${prefix}}\\ne0,\\ R_{${prefix}}=0\\end{gathered}\\right\\}`,
   `V_{${prefix}}=\\left\\{\\left(T,\\dfrac{-${B}\\pm\\sqrt{\\Delta_{${prefix}}}}{2${A}}\\right)\\;\\middle|\\;\\begin{gathered}T\\in${field}\\\\L_{${prefix}}=K_{${prefix}}=0${domain==='real'?`\\\\\\Delta_{${prefix}}\\ge0`:''}\\end{gathered}\\right\\}`);
 }
 if(fPossible)quadratic('F','A','B','C','D','E','H');
 if(gPossible)quadratic('G','D','E','H','A','B','C');
 if(linearPossible){
  rows.push('R_{0}=BH-EC',
   `U_{0}=\\left\\{\\left(T,-\\dfrac{C}{B}\\right)\\;\\middle|\\;\\begin{gathered}T\\in${field}\\\\B\\ne0,\\ R_{0}=0\\end{gathered}\\right\\}`,
   `V_{0}=\\left\\{\\left(T,-\\dfrac{H}{E}\\right)\\;\\middle|\\;\\begin{gathered}T\\in${field}\\\\B=C=0,\\ E\\ne0\\end{gathered}\\right\\}`,
   `W_{0}=\\left\\{(T,Y)\\in${field}^{2}\\;\\middle|\\;B=C=E=H=0\\right\\}`);
 }
 const cases:string[]=[];
 if(fPossible)cases.push('U_{F}\\cup V_{F},&A\\ne0');
 if(gPossible)cases.push('U_{G}\\cup V_{G},&A=0,\\ D\\ne0');
 if(linearPossible)cases.push('U_{0}\\cup V_{0}\\cup W_{0},&A=D=0');
 rows.push(`S=\\mathcal{D}\\cap\\begin{cases}${cases.join('\\\\')}\\end{cases}`);
 return {original,family:`Sistema quadratico simbolico${parameters.length?' con parametri':''} ${domain==='real'?'nei reali':'nei complessi'}`,
  steps,answers:[],answerLatex:[],solutionRows:rows,solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

export function solveExtendedSystem(original:string,domain:Domain,t:SymbolicTools):Exercise {
 const c=extendedSystemCertificate(original,t);
 return c.degrees.every(d=>d<=1)?solveLinear(original,domain,t,c):solveConic(original,domain,t,c);
}

