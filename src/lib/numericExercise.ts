/* Percorso didattico senza quiz: il motore esatto conserva i propri
 * certificati, ma nello svolgimento compaiono solo risultati numerici da
 * calcolare. Le trasformazioni già giustificate sono brevi indicazioni,
 * mai domande a scelta né risposte anticipate. */
import {
  buildEquation, calculateComplexNumber, calculateNumber, complexAnswer,
  numericAnswer, q, qLatex, qText, type Exercise, type Q, type SolutionDomain,
  type Step, type StepGuidance,
} from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { schoolMonomialNotation } from './schoolMonomialNotation';
import { isTrivialNumericStep, latexMathToPlain, segmentNumericStep } from './numericTrace';
import { monomialAnswer } from './monomialAnswer';
import { polynomialAnswer } from './polynomialAnswer';
import { prepareNumericSystem } from './numericSystems';
import { prepareThreeVariableSystem } from './numericThreeSystems';
import { prepareNumericLinearSystem } from './numericLinearSystems';
import { solveNumericComplexHigher } from './numericComplexHigher';
import { solveNumericFourthYear } from './numericFourthYear';

export const NUMERIC_PATH_VERSION = 2;
export const PROGRESS_PILL_VERSION = 5;
const UNSUPPORTED = 'Per questa forma non riesco ancora a mostrare tutti i passaggi con soli calcoli numerici. Prova un’equazione con coefficienti numerici oppure chiedi all’insegnante.';
const PARAMETER_LIMIT = 'Per discutere parametri letterali servono passaggi simbolici: il percorso con soli calcoli numerici non è ancora disponibile. Puoi sostituire i parametri con valori numerici e riprovare.';

function checked(kind:'number'|'complex'|'monomial'|'polynomial', answer:string):boolean {
  return (kind === 'polynomial' ? polynomialAnswer : kind === 'monomial' ? monomialAnswer : kind === 'complex' ? complexAnswer : numericAnswer)(answer,answer) === 'correct';
}
function numericStep(title:string,prompt:string,expected:string,operationLatex:string,solvedLeftLatex:string,progressLatex:string,kind:'number'|'complex'='number',formula?:string):Step {
  if(!checked(kind,expected))throw Error(UNSUPPORTED);
  return {title,prompt,expected,kind,operationLatex,solvedLeftLatex,progressLatex,...(formula?{formula,formulaLabel:'FORMULA DI RIFERIMENTO'}:{})};
}
function reducedAnswer(value:string):boolean {
  // Sono accettate anche forme decimali: quando si scrive una frazione
  // esplicita si verifica che non abbia un divisore comune ulteriore.
  const s=value.replace(/\s+/g,'').replace(/−/g,'-');
  const match=/^[+-]?(\d+)\/(\d+)$/.exec(s);
  if(!match)return true;
  let a=BigInt(match[1]),b=BigInt(match[2]);if(!b)return false;
  while(b){const next=a%b;a=b;b=next;}
  return a===1n;
}
export { reducedAnswer };

/** I multipli notevoli di π sono richiesti come coefficiente numerico,
 * senza dover far scrivere π al riconoscimento della lavagna. */
function piCoefficient(value:string):Q|null {
  const s=value.replace(/\s+/g,'').replace(/−/g,'-');
  if(s==='0')return q(0);
  const m=/^([+-]?)(\d*)π(?:\/(\d+))?$/.exec(s);
  if(!m)return null;
  const num=BigInt(m[2]||'1')*(m[1]==='-'?-1n:1n),den=BigInt(m[3]||'1');
  return den?q(num,den):null;
}

function numericChoice(step:Step):Step|null {
  if(/angolo di riferimento|periodicit[aà]/i.test(step.title)){
    const v=piCoefficient(step.expected);if(!v)return null;
    const period=/periodicit[aà]/i.test(step.title);
    const expected=qText(v),op=step.operationLatex||step.formula||'';
    const solved=period?'T/\\pi':'\\theta_0/\\pi';
    return numericStep(step.title,period?'Esprimo il periodo come multiplo di π e scrivo il coefficiente numerico.':'Esprimo l’angolo di riferimento come multiplo di π e scrivo il coefficiente numerico. Se l’angolo è zero, scrivo zero.',expected,op,solved,step.progressLatex||`${solved}=${qLatex(v)}`);
  }
  let expected=step.expected;
  if(/^zero$/i.test(expected)&&/prodotto per zero/i.test(step.title))expected='0';
  if(!checked('number',expected))return null;
  // Le prove di una radice del polinomio hanno una sequenza dedicata di
  // sostituzioni: non si può giudicare sbagliata un'altra radice corretta.
  if(/scomposizione.*scelta/i.test(step.title))return null;
  const operation=step.operationLatex||step.formula||'';
  const prompt=/riduco/i.test(step.title)?'Semplifico la frazione e scrivo il risultato ai minimi termini.':
    /unit[aà] immaginaria/i.test(step.title)?'Calcolo il quadrato dell’unità immaginaria.':
    /prodotto per zero/i.test(step.title)?'Calcolo il prodotto indicato.':
    step.prompt.replace(/,?\s*tra quelli proposti/gi,'').replace(/\btra quelle proposte\b/gi,'');
  return {...numericStep(step.title,prompt,expected,operation,step.solvedLeftLatex||operation,step.progressLatex||`${operation}=${equationToLatex(expected)}`),
    ...(step.equationProgressLatex?{equationProgressLatex:step.equationProgressLatex}:{}),
    ...(/riduco/i.test(step.title)?{requireReduced:true}:{})};
}

/** È una spiegazione, non una domanda da completare e non un risultato.
 * Le condizioni matematiche già note devono rimanere leggibili, evitando
 * box ridondanti o frammenti inutili. */
function explanation(step:Step):StepGuidance|null {
  const title=step.title,expected=step.expected.trim(),progress=step.progressLatex?.trim();
  if(/controllo candidato|verifica candidato|controllo della radice|controllo t\d|verifica\s*\d+\s*·\s*composizione/i.test(title))return null;
  if(/^(?:s[iì]|no)\b/i.test(expected)||/^(?:nessun|tutti i numeri|qualsiasi valore|sono uguali per ogni)/i.test(expected))return null;
  if(/condizion[ei].*(?:esistenza|dominio)|condizione del logaritmo|dominio della tangente/i.test(title))
    return {text:'Conservo le condizioni di esistenza originali.',...(progress?{latex:progress}:{})};
  // I termini simili sono già stati raccolti nei box precedenti e l'equazione
  // aggiornata compare nella pillola superiore: niente box ridondanti.
  if(/termini separati|scrivo la forma normale|scrivo l’espressione/i.test(title))return null;
  if(/^raccolgo la funzione$/i.test(title))return null;
  if(/^sostituzione (?:radicale|di potenza)$/i.test(title)||/^equazione ausiliaria in t$/i.test(title))
    return {text:expected,...(progress?{latex:progress}:{})};
  if(/sostituzione/i.test(title)&&/^[tT]\s*=\s*x\^\d+$/i.test(expected))
    return {text:'Uso la sostituzione indicata e proseguo con i calcoli.',latex:equationToLatex(expected)};
  if(/metodo|sviluppo le parentesi|riconosco il sistema|valore assoluto$/i.test(title)&&(!progress||progress===step.operationLatex))return null;
  if(/conclusione|verifica/i.test(title))return null;
  // Una trasformazione può spiegare come ottenere l'operazione seguente,
  // ma non deve mostrare un valore finale di x o una coppia già risolta.
  const safe=!!(progress&&progress!==step.operationLatex&&!/^\s*[xyzt](?:_\{?\d+\}?)?\s*=\s*[+-]?(?:\d|\\frac|\\dfrac)/i.test(progress)&&!/^\s*\\varnothing/.test(progress));
  if(/^basi uguali$/i.test(title)&&/^gli esponenti$/i.test(expected))return safe?{text:'Con la stessa base uguaglio gli esponenti.',latex:progress}:null;
  if(/^stessa base$/i.test(title)&&/^gli argomenti$/i.test(expected))return safe?{text:'Con la stessa base uguaglio gli argomenti.',latex:progress}:null;
  if(/^deve essere maggiore o uguale a zero$/i.test(expected))return safe?{text:'Conservo le condizioni di esistenza originali.',latex:progress}:null;
  if(/^con una lettera che rappresenta tutta la funzione$/i.test(expected))return safe?{text:'Indico temporaneamente la funzione con y.',latex:progress}:null;
  if(/^solo quelli che rispettano i segni del caso$/i.test(expected))return safe?{text:'Condizioni del caso considerato.',latex:progress}:null;
  if(/^(?:pongo uguale a zero almeno un fattore|distinguo i casi in base al segno di ogni argomento|uso il logaritmo oppure riconosco una potenza della base)$/i.test(expected))return null;
  const usable=expected.length<=135&&!/[?]|^qual|^un(?:a)? equazione|^la successione/i.test(expected)&&(safe||expected.split(/\s+/).length>=4);
  if(!safe&&!usable)return null;
  return {text:usable?expected:'Uso la trasformazione indicata e continuo con i calcoli.',...(safe?{latex:progress}:{})};
}

function isProtectedGuide(guide:StepGuidance):boolean {
  return /condizion[ei]|dominio|esclud|esclus|sostituzion|pongo\s+[tyzu]|moltiplic.*denominatori|elevo|quadrato|radic|coefficienti con il loro segno|forma trigonometrica|modulo|de moivre|scambio la riga|alla riga|divido ogni coefficiente|duplicazione|identit[aà]|archi|disparit[aà]|angolo aggiunto|logaritm|fattore|ruffini/i.test(guide.text);
}

function pruneStepGuides(guides:StepGuidance[],step:Step):StepGuidance[] {
  const out:StepGuidance[]=[];
  const seenLatex=new Map<string,number>();
  const coeffGuide=guides.find(g=>/coefficienti con il loro segno/i.test(g.text)&&g.latex);
  const coeffEqLine=coeffGuide?.latex?.replace(/^\\begin\{gathered\}/,'').replace(/\\end\{gathered\}$/,'').split('\\\\')[0]?.trim()||'';
  const coeffEqKey=coeffEqLine?compareCompactLatex(coeffEqLine):'';
  const opKey=step.operationLatex?compareCompactLatex(step.operationLatex):'';
  const formulaKey=step.formula?compareCompactLatex(step.formula):'';
  for(const guide of guides){
    if(guide.text==='Dopo i calcoli svolti, raccolgo i termini mantenendo i segni.')continue;
    const gKey=guide.latex?compareCompactLatex(guide.latex):'';
    // Evita di ripetere la forma normale identica subito sopra la scheda dei coefficienti a, b, c
    if(coeffEqKey&&gKey&&gKey===coeffEqKey&&!isProtectedGuide(guide))continue;
    // Evita note generiche senza contenuto nuovo quando la stessa formula è già nel box
    if(gKey&&!isProtectedGuide(guide)&&(gKey===opKey||gKey===formulaKey)&&/uso la trasformazione|osservo/i.test(guide.text))continue;
    if(gKey&&seenLatex.has(gKey)){
      const prevIdx=seenLatex.get(gKey)!;
      if(isProtectedGuide(guide)&&!isProtectedGuide(out[prevIdx]))out[prevIdx]=guide;
      continue;
    }
    if(out.some(g=>g.text===guide.text&&g.latex===guide.latex))continue;
    if(gKey)seenLatex.set(gKey,out.length);
    out.push(guide);
  }
  return out;
}

function keepInFinalGuide(guide:StepGuidance,hasSteps:boolean):boolean {
  if(guide.text==='Dopo i calcoli svolti, raccolgo i termini mantenendo i segni.')return false;
  if(/applico le propriet[aà] delle operazioni e mantengo separati i termini/i.test(guide.text))return false;
  if(!hasSteps)return true;
  if(/esclud|esclus|non pu[oò] essere|fuori dall|non ammette|supera|strettamente positiva|retta di soluzioni|non rispetta|0=0|1=0/i.test(guide.text))return true;
  if(guide.latex&&/\\text\{(?:da )?(?:esclud|esclus)|<0|>|\b0=0\b|\b1=0\b|\\implies|\\arctan|\\ln|x=/.test(guide.latex))return true;
  return false;
}

function findBefore(steps:Step[],index:number,title:string):Step|undefined {
  for(let i=index-1;i>=0;i--)if(steps[i].title===title)return steps[i];
  return undefined;
}

/** Scompone -b ± √Δ su 2a in singoli risultati esatti. I dati del
 * discriminante e dei coefficienti sono già stati chiesti nei box prima. */
function rootPieces(steps:Step[],index:number,used:Set<string>):Step[]|null {
  const source=steps[index];
  const m=/^(.*?)(Calcolo\s+([xt])([₁₂12]))(?:\s+complessa)?$/i.exec(source.title);
  if(!m)return null;
  const prefix=m[1],variable=m[3].toLowerCase(),which=/[₁1]/.test(m[4])?1:2;
  const aa=findBefore(steps,index,`${prefix}Coefficiente a`),bb=findBefore(steps,index,`${prefix}Coefficiente b`),dd=findBefore(steps,index,`${prefix}Calcolo il delta`);
  if(!aa||!bb||!dd||![aa,bb,dd].every(s=>s.kind==='number'))return null;
  const a=aa.expected,b=bb.expected,d=dd.expected,isComplex=source.kind==='complex',calc=isComplex?calculateComplexNumber:calculateNumber;
  try {
    const opposite=calculateNumber(`-(${b})`),den=calculateNumber(`2*(${a})`),root=calc(`sqrt(${d})`);
    const numerator=calc(`(${opposite})${which===1?'+':'-'}(${root})`);
    const result=calc(`(${numerator})/(${den})`);
    if((isComplex?complexAnswer:numericAnswer)(result,source.expected)!=='correct')throw Error('Radice non verificata');
    const out:Step[]=[],key=`${prefix}|${a}|${b}|${d}|${variable}`;
    const number=(title:string,prompt:string,expr:string,val:string,left=equationToLatex(expr),kind:'number'|'complex'='number')=>
      numericStep(`${prefix}${title}`,prompt,val,equationToLatex(expr),left,`${left}=${equationToLatex(val)}`,kind,source.formula);
    const opTex=equationToLatex(opposite),rootTex=equationToLatex(root),denTex=equationToLatex(den);
    const both=(radical:string,denominator:string)=>`${variable}_{1,2}=\\dfrac{${opTex}\\pm ${radical}}{${denominator}}`;
    if(!used.has(key)){
      const oppositeStep=number('Calcolo −b','Cambio il segno del coefficiente b.',`-(${b})`,opposite);
      oppositeStep.pillDetailLatex=both(`\\sqrt{${equationToLatex(d)}}`,`2\\cdot\\left(${equationToLatex(a)}\\right)`);out.push(oppositeStep);
      const rootStep=number('Radice del delta',isComplex?'Calcolo la radice del discriminante usando i per l’unità immaginaria.':'Calcolo la radice quadrata del discriminante.',`sqrt(${d})`,root,`\\sqrt{${equationToLatex(d)}}`,isComplex?'complex':'number');
      rootStep.pillDetailLatex=both(rootTex,`2\\cdot\\left(${equationToLatex(a)}\\right)`);out.push(rootStep);
      const denStep=number('Calcolo 2a','Moltiplico il coefficiente a per due.',`2*(${a})`,den);
      denStep.pillDetailLatex=both(rootTex,denTex);out.push(denStep);
      used.add(key);
    }
    const numeratorStep=number(`Numeratore ${variable}${which}`,`Combino −b e la radice del delta con il segno ${which===1?'più':'meno'}.`,`(${opposite})${which===1?'+':'-'}(${root})`,numerator,`\\text{numeratore }${variable}_{${which}}`,isComplex?'complex':'number');
    numeratorStep.pillDetailLatex=`${variable}_{${which}}=\\dfrac{${equationToLatex(numerator)}}{${denTex}}`;
    // I sotto-calcoli del numeratore rimangono nella formula intera, senza
    // mostrare il numeratore finale finché non è stato davvero calcolato.
    numeratorStep.calculationTemplateLatex=`${variable}_{${which}}=\\dfrac{@@CALCOLO@@}{${denTex}}`;out.push(numeratorStep);
    const divisionStep=numericStep(`${prefix}Calcolo ${variable}${which}`,`Divido il numeratore appena trovato per 2a.`,source.expected,`\\dfrac{${equationToLatex(numerator)}}{${equationToLatex(den)}}`,`${variable}_{${which}}`,source.progressLatex||`${variable}_{${which}}=${equationToLatex(source.expected)}`,source.kind==='complex'?'complex':'number',source.formula);
    divisionStep.calculationTemplateLatex=`${variable}_{${which}}=@@CALCOLO@@`;out.push(divisionStep);
    return out;
  } catch { return null; }
}

function compareCompactLatex(latex:string):string {
  return schoolMonomialNotation(latex).replace(/\s+/g,'');
}

/** Raccoglie i 3 box passivi di lettura dei coefficienti (a, b, c) in una
 * guida visiva chiara sopra l'unico box di calcolo effettivo del discriminante,
 * conservando coefficienti e formula numerica nella pillola blu e nel PDF. */
function compactQuadraticBlock(steps:Step[],index:number):{step:Step;guides:StepGuidance[];consumed:number}|null {
  const a=steps[index],match=/^(.*)Coefficiente a$/i.exec(a.title);
  if(match&&a.solvedLeftLatex==='a'){
    const prefix=match[1],b=steps[index+1],c=steps[index+2],sq=steps[index+3],prod=steps[index+4],last=steps[index+5];
    if(b?.title===`${prefix}Coefficiente b`&&c?.title===`${prefix}Coefficiente c`
      &&sq?.title===`${prefix}Calcolo b²`&&prod?.title===`${prefix}Calcolo 4ac`&&last?.title===`${prefix}Calcolo il delta`&&last.kind==='number'){
      const expression=`(${b.expected})^2-4*(${a.expected})*(${c.expected})`;
      try {
        if(numericAnswer(calculateNumber(expression),last.expected)!=='correct')throw Error('Discriminante non verificato');
        const aTex=equationToLatex(a.expected),bTex=equationToLatex(b.expected),cTex=equationToLatex(c.expected);
        const op=`\\left(${bTex}\\right)^{2}-4\\cdot\\left(${aTex}\\right)\\cdot\\left(${cTex}\\right)`;
        const coeffsLine=`a=${aTex},\\quad b=${bTex},\\quad c=${cTex}`;
        const reducedEq=(a.operationLatex||'').trim();
        const priorGuides=[...(a.guideBefore||[]),...(b.guideBefore||[]),...(c.guideBefore||[])]
          .filter(g=>!(g.text==='Dopo i calcoli svolti, raccolgo i termini mantenendo i segni.'&&g.latex&&reducedEq&&compareCompactLatex(g.latex)===compareCompactLatex(reducedEq)));
        const guideLatex=reducedEq?`\\begin{gathered}${reducedEq}\\\\${coeffsLine}\\end{gathered}`:coeffsLine;
        const guides:StepGuidance[]=[...priorGuides,{text:'Dalla forma normale individuo i coefficienti con il loro segno.',latex:guideLatex}];
        const progress=`\\Delta=${op}=${equationToLatex(last.expected)}`;
        const step={...numericStep(last.title,'Calcolo il discriminante sostituendo a, b e c nella formula e scrivo il risultato esatto.',last.expected,op,'\\Delta',progress,'number',last.formula||'\\Delta=b^2-4ac'),noSegment:true};
        return {step,guides,consumed:6};
      }catch{return null;}
    }
  }
  const first=steps[index],deltaMatch=/^(.*)Calcolo b²$/i.exec(first.title);
  if(!deltaMatch)return null;
  const prefix=deltaMatch[1],product=steps[index+1],last=steps[index+2];
  if(product?.title!==`${prefix}Calcolo 4ac`||last?.title!==`${prefix}Calcolo il delta`)return null;
  const ca=findBefore(steps,index,`${prefix}Coefficiente a`),cb=findBefore(steps,index,`${prefix}Coefficiente b`),cc=findBefore(steps,index,`${prefix}Coefficiente c`);
  if(!ca||!cb||!cc||last.kind!=='number')return null;
  const expression=`(${cb.expected})^2-4*(${ca.expected})*(${cc.expected})`;
  try {
    if(numericAnswer(calculateNumber(expression),last.expected)!=='correct')throw Error('Discriminante non verificato');
    const op=`\\left(${equationToLatex(cb.expected)}\\right)^{2}-4\\cdot\\left(${equationToLatex(ca.expected)}\\right)\\cdot\\left(${equationToLatex(cc.expected)}\\right)`;
    return {step:{...numericStep(last.title,'Calcolo il discriminante con la formula e scrivo il risultato esatto.',last.expected,op,'\\Delta',`\\Delta=${op}=${equationToLatex(last.expected)}`,'number',last.formula||'\\Delta=b^2-4ac'),noSegment:true},guides:[],consumed:3};
  }catch{return null;}
}

/** Traduce il percorso in calcoli senza quiz: per prodotti semplici di
 * monomi, un solo box contiene insieme coefficiente e parte letterale. */
export function toNumericExercise(exercise:Exercise):Exercise {
  if(exercise.numericPathVersion===NUMERIC_PATH_VERSION){
    if(exercise.steps.some(step=>step.kind==='choice'||!checked(step.kind,step.expected)))throw Error(UNSUPPORTED);
    return exercise;
  }
  if(/parametr|pi[uù] lettere reali/i.test(exercise.family))throw Error(PARAMETER_LIMIT);
  if(/con logaritmi|logaritmica con risultato esatto|trigonometrica con funzioni inverse|binomio di grado .* complessi/i.test(exercise.family))throw Error(UNSUPPORTED);
  if(/^Sistema/i.test(exercise.family) && !/^(?:Sistema lineare con \d+ incognit|Sistema polinomiale fino al secondo grado nei numeri reali|Sistema triangolare non lineare in tre incognite )/i.test(exercise.family))
    throw Error('Per questo sistema non riesco ancora a mostrare tutti i calcoli delle incognite e delle verifiche, senza scelte multiple.');
  exercise=prepareNumericLinearSystem(exercise);
  if(!exercise.steps.some(s=>s.kind!=='choice'))throw Error(UNSUPPORTED);
  exercise=prepareThreeVariableSystem(exercise,toNumericExercise);
  exercise=prepareNumericSystem(exercise,toNumericExercise);
  const result:Step[]=[],pending:StepGuidance[]=[],excludedGuides:StepGuidance[]=[];
  const queue=(guide:StepGuidance|null)=>{
    if(!guide)return;
    if(!pending.some(g=>g.text===guide.text&&g.latex===guide.latex))pending.push(guide);
  };
  const push=(step:Step,index:number)=>{
    if(step.kind==='choice'||!checked(step.kind,step.expected))throw Error(UNSUPPORTED);
    if(isTrivialNumericStep({ ...step, formulaLabel: undefined })){
      for(const guide of step.guideBefore||[])queue(guide);
      return;
    }
    const {options: _options, optionsAreMath: _optionsAreMath, numericReplacement: _replacement, skipForNumeric: _skip, ...clean}=step;
    const guides=pruneStepGuides([...pending.splice(0),...(clean.guideBefore||[])],clean);
    const next={...clean,sourceIndex:index,...(guides.length?{guideBefore:guides}:{guideBefore:undefined})};
    for(const part of next.noSegment?[next]:segmentNumericStep(next))result.push({...part,sourceIndex:index});
    if(result.length>500)throw Error('Questa equazione richiede troppi calcoli per il percorso guidato.');
  };
  for(let i=0;i<exercise.steps.length;i++){
    const step=exercise.steps[i];
    // Alcuni sistemi agganciano al vecchio passo «Verifica» anche il
    // calcolo di y e z: preserviamo quei calcoli utili e scartiamo soltanto
    // le prove finali. Le condizioni e i controlli esatti restano interni.
    const isCheck=(title:string)=>/verifica|controllo candidato|controllo della radice|controllo t\d|caso \d+ · controllo/i.test(title);
    if(step.skipForNumeric)continue;
    if(isCheck(step.title)&&step.kind==='choice'&&/esclu/i.test(step.expected)){
      // Non chiediamo una verifica, ma non nascondiamo le soluzioni estranee:
      // dopo tutti i calcoli mostriamo solo il valore da escludere, senza
      // aggiungere sostituzioni, uguaglianze di prova o altri box.
      const candidate=step.progressLatex?.match(/([xt](?:_\{[^}]+\})?=[\s\S]*?\\quad\\text\{da escludere\})/i)?.[1];
      if(candidate&&!excludedGuides.some(g=>g.latex===candidate))excludedGuides.push({text:'Un valore trovato non rispetta le condizioni iniziali e va escluso.',latex:candidate});
    }
    if(step.numericReplacement?.length){for(const replacement of step.numericReplacement)if(!isCheck(replacement.title))push(replacement,i);continue;}
    if(isCheck(step.title))continue;
    const quadBlock=compactQuadraticBlock(exercise.steps,i);
    if(quadBlock){
      const filteredPending=quadBlock.consumed===6&&exercise.steps[i].operationLatex
        ?pending.filter(g=>!(g.text==='Dopo i calcoli svolti, raccolgo i termini mantenendo i segni.'&&g.latex&&compareCompactLatex(g.latex)===compareCompactLatex(exercise.steps[i].operationLatex!)))
        :[...pending];
      pending.length=0;pending.push(...filteredPending);
      for(const g of quadBlock.guides)queue(g);
      push(quadBlock.step,i+quadBlock.consumed-1);
      i+=quadBlock.consumed-1;
      continue;
    }
    if(step.kind==='choice'){
      if(/scomposizione.*scelta/i.test(step.title))throw Error('La scomposizione richiede troppe prove per essere guidata un calcolo alla volta.');
      const converted=numericChoice(step);
      if(converted){push(converted,i);continue;}
      const isCandidate=/controllo candidato|verifica candidato|controllo della radice|controllo t\d|verifica\s*\d+\s*·\s*composizione|caso \d+ · controllo/i.test(step.title);
      if(isCandidate){
        const upcoming=exercise.steps.slice(i+1,i+4);
        const hasNumericCheck=/^s[iì]/i.test(step.expected)&&upcoming.some(s=>s.kind!=='choice'&&/verifica/i.test(s.title));
        if(!hasNumericCheck)throw Error(UNSUPPORTED);
        continue;
      }
      queue(explanation(step));continue;
    }
    // Una formula risolutiva completa per ciascuna radice: al massimo due
    // box in totale, senza box separati per −b, √Δ, 2a o numeratori.
    if(/Calcolo\s+[xt][₁₂₃₄₅12345](?:\s+complessa)?$/i.test(step.title)&&!/[=xyz]/i.test(step.operationLatex||''))push({...step,noSegment:true},i);
    else push(step,i);
  }
  // Un'identità già risolta non richiede box. Se invece una trasformazione
  // ha lasciato un'autentica potenza numerica (p.es. 2^99), chiediamo quel
  // calcolo e non anticipiamo il risultato solo perché l'esponente è grande.
  if(!result.length&&exercise.answers.length===1&&!exercise.answers[0].includes(';')){
    for(const guide of pending){
      const match=guide.latex?.match(/(?:^|[=\\cdot\s])\(?(-?\d+)\)?\^\{(\d+)\}/);
      if(!match)continue;
      try {
        const operation=`(${match[1]})^{${match[2]}}`,plain=latexMathToPlain(operation);
        const kind=exercise.family.toLowerCase().includes('compless')?'complex':'number';
        const calculated=kind==='complex'?calculateComplexNumber(plain):calculateNumber(plain);
        const candidate=numericStep('Calcolo la potenza','Calcolo la potenza indicata e scrivo il risultato esatto.',calculated,operation,operation,`${operation}=${equationToLatex(calculated)}`,kind);
        if(!isTrivialNumericStep(candidate)){push({...candidate,noSegment:true},exercise.steps.length-1);break;}
      }catch{/* Una forma non interpretabile non autorizza un calcolo inventato. */}
    }
  }
  const keptPending=pending.filter(g=>keepInFinalGuide(g,result.length>0));
  const keptExisting=(exercise.finalGuide||[]).filter(old=>keepInFinalGuide(old,result.length>0)&&!keptPending.some(g=>g.text===old.text&&g.latex===old.latex));
  const finalGuide=[...keptPending,...keptExisting,...excludedGuides.filter(g=>!keptExisting.some(old=>old.latex===g.latex)&&!keptPending.some(old=>old.latex===g.latex))];
  return {...exercise,steps:result,numericPathVersion:NUMERIC_PATH_VERSION,progressPillVersion:PROGRESS_PILL_VERSION,...(finalGuide.length?{finalGuide}:{})};
}

function finalizeDedicatedNumeric(ex:Exercise):Exercise {
  if(!ex.steps.length){
    return {...ex,numericPathVersion:NUMERIC_PATH_VERSION,progressPillVersion:PROGRESS_PILL_VERSION};
  }
  return toNumericExercise(ex);
}

export function buildNumericalEquation(original:string,domain:SolutionDomain='real'):Exercise {
  if(domain==='complex'){
    const higher=solveNumericComplexHigher(original);
    if(higher)return finalizeDedicatedNumeric(higher);
    const stripped=original.replace(/sqrt|root-?\d+|conj|abs|sin|sen|cos|tan|tg|cot|cotg|ctg|log\d*|ln/gi,'');
    const letters=[...new Set((stripped.match(/[a-zA-Z]/g)||[]).map(c=>c.toLowerCase()))];
    if((letters.includes('z')&&!letters.includes('x')&&!letters.includes('y')&&letters.every(l=>l==='z'||l==='i'))||/\bconj\(/i.test(original)){
      throw Error(UNSUPPORTED);
    }
  }
  if(domain==='real'&&!original.includes(';')){
    try{
      const baseRes=toNumericExercise(buildEquation(original,domain));
      if(baseRes.solutionLatex?.includes('atan2')){
        const fourth=solveNumericFourthYear(original,eq=>buildNumericalEquation(eq,'real'));
        if(fourth&&!fourth.solutionLatex?.includes('atan2'))return finalizeDedicatedNumeric(fourth);
      }
      return baseRes;
    }catch(primaryErr){
      const fourth=solveNumericFourthYear(original,eq=>buildNumericalEquation(eq,'real'));
      if(fourth)return finalizeDedicatedNumeric(fourth);
      throw primaryErr;
    }
  }
  return toNumericExercise(buildEquation(original,domain));
}

