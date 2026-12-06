/* Sorgente comune delle pillole blu e delle righe del quaderno.
 * Ogni voce è destinata SOLO a un box già confermato: non usare le righe
 * future per suggerimenti, TTS o PDF parziale. Nessuna trasformazione viene
 * dedotta dalla sola somiglianza fra risultati numerici. */
import type {Exercise,Step} from './equazioni';
import {equationToLatex} from './equationNotationLatex';
import {schoolMonomialNotation} from './schoolMonomialNotation';
import {FRACTION_RESULT_TOKEN} from './guidedFractionSums';
import {expressionTree,productNotation} from './guidedProducts';

export type EquationPill={equation:string;details:string[];displayLines?:string[]};
const isSystem=(s:string)=>/^\s*\\begin\{cases\}/.test(s);
const withoutText=(s:string)=>s.replace(/\\(?:text|operatorname|mathrm)\{[^{}]*\}/g,'');
const hasVariable=(s:string)=>/(?:^|[^a-zA-Z\\])[xyzt](?=[^a-zA-Z]|$)/.test(withoutText(s));
const equation=(s:string)=>!isSystem(s)&&!s.includes('\\begin')&&(s.match(/=/g)||[]).length===1;
const fullEquation=(s:string)=>equation(s)
 &&!/^\s*(?:\\Delta|\\theta|[PQTNV]\s*\(|[PQTNV]\s*=)/.test(s)
 &&!/\\(?:text|operatorname)\{/.test(s)
 &&!/[<>]|\\(?:neq|ne|geq?|leq?|in|notin|Rightarrow)\b/.test(s);
const workingEquation=(s:string)=>fullEquation(s)&&hasVariable(s);
const indexedRoot=(s:string)=>/^\s*[xyzt]_(?:\{[^}]+\}|\d+)\s*=/.test(s);
const singleRoot=(s:string)=>/^\s*[xyzt]\s*=/.test(s);
const numericEquality=(s:string)=>equation(s)&&!hasVariable(s)
 &&!/^\s*(?:\\Delta|\\theta|[PQTNV]\s*\(|[PQTNV]\s*=)/.test(s);
const isCondition=(s:Step)=>/condizion[ei].*(?:esistenza|dominio)/i.test(s.title);
const isVerification=(s:Step)=>/verifica/i.test(s.title);
const unique=(list:string[])=>list.map(v=>v.trim()).filter((v,i,a)=>!!v&&a.indexOf(v)===i);

/** L'equazione attiva può essere diversa da quella di partenza, ad esempio
 * dopo l'elevamento al quadrato o durante lo studio di un fattore. Nei
 * sistemi la graffa resta sempre visibile; una relazione ricavata dal
 * sistema è riportata su una seconda riga, non spacciata per l'intero sistema. */
export function buildEquationPills(exercise:Exercise,answers?:{value:string}[]):EquationPill[] {
 const original=equationToLatex(exercise.original),systemInput=exercise.original.includes(';');
 let active=original,activeSystem=original,branch='';
 const originalRows=systemInput?exercise.original.split(';').map(row=>equationToLatex(row.trim())):[];
 let verifyGroup='',verifyRows=[...originalRows];
 const pills:EquationPill[]=[];
 const addPill=(step:Step,pill:EquationPill,lines:string[])=>{
  // Le condizioni già esplicitate prima del box fanno parte della riga blu
  // una sola volta: così anche il PDF fedele alle pillole le conserva.
  const substitutions=(step.guideBefore||[])
   .filter(g=>/^pongo t\s*=/i.test(g.text)&&g.latex?.trim())
   .flatMap(g=>{
    const first=g.latex!.trim().replace(/^\\begin\{gathered\}/,'').replace(/\\end\{gathered\}$/,'').split('\\\\')[0]?.trim();
    return first?[`\\text{Sostituzione: }${first}`]:[];
   });
  const conditions=(step.guideBefore||[])
   .filter(g=>/condizion[ei].*(?:esistenza|dominio)/i.test(g.text)&&g.latex?.trim())
   .map(g=>`\\text{C.E.: }${g.latex!.trim()}`);
  pills.push({...pill,displayLines:unique([...substitutions,...conditions,...lines])});
 };
 for(const [stepIndex,step] of exercise.steps.entries()){
  const beforeSystem=activeSystem,beforeActive=active,beforeBranch=branch;
  if(!isVerification(step))for(const guide of step.guideBefore||[]){
   const latex=guide.latex?.trim()||'';
   if(!latex||/condizion[ei].*(?:esistenza|dominio)/i.test(guide.text))continue;
   if(isSystem(latex)&&systemInput){activeSystem=latex;branch='';}
   else if(workingEquation(latex)){
    if(systemInput)branch=latex;
    else if(!/^\s*[xyzt]\s*=\s*[xyzt]\s*\^/.test(latex))active=latex;
   }
  }
  let snapshot=step.equationProgressLatex?.trim()||'';
  const written=answers?.[stepIndex]?.value;
  if(step.fractionSum&&step.fractionProgressTemplateLatex&&written){
   const latex=equationToLatex(written);
   let template=step.fractionProgressTemplateLatex,atomic=false;
   try {
    let tree=expressionTree(productNotation(written));
    while(tree.kind==='group'&&tree.a)tree=tree.a;
    atomic=tree.kind!=='add'&&tree.kind!=='sub';
   }catch{/* La risposta già verificata resta tra parentesi. */}
   // Per una risposta negativa con segno iniziale, mostra direttamente la
   // sottrazione invece di aggiungere un inutile «+(-...)».
   if(latex.startsWith('-'))template=template.replace(`+(${FRACTION_RESULT_TOKEN})`,`-${latex.slice(1)}`);
   if(atomic)template=template.replace(`(${FRACTION_RESULT_TOKEN})`,latex);
   snapshot=template.replace(FRACTION_RESULT_TOKEN,latex);
  }
  // Un sotto-calcolo sostituisce il valore DENTRO l'espressione numerica
  // completa. Se esiste una sagoma, mantiene anche la formula che la ospita.
  // Usare soltanto «operazione = risultato» perderebbe il resto del lavoro.
  const partial=step.calculationProgressLatex&&
   (step.calculationTemplateLatex||/·\s*calcolo\s+\d+$/i.test(step.title))?step.calculationProgressLatex:'';
  let progress=(step.pillDetailLatex||partial||step.progressLatex)?.trim()||'';
  if(step.fractionSum&&written&&step.fractionProgressTemplateLatex&&!fullEquation(snapshot)&&!isSystem(snapshot))progress=snapshot;
  const working=step.operationLatex?.trim()||'';
  const verification=isVerification(step);
  let usedSnapshot=false,usedProgress=false;
  if(!verification&&!isCondition(step)){
   if(systemInput){
    if(isSystem(snapshot)){activeSystem=snapshot;branch='';usedSnapshot=true;}
    else if(workingEquation(snapshot)){branch=snapshot;usedSnapshot=true;}
    else if(isSystem(progress)){activeSystem=progress;branch='';usedProgress=true;}
    else if(workingEquation(progress)&&!indexedRoot(progress)&&!(singleRoot(progress)&&exercise.answers.length>1)){branch=progress;usedProgress=true;}
    else if(workingEquation(working)&&!indexedRoot(working)){branch=working;}
   }else{
    if(fullEquation(snapshot)){active=snapshot;usedSnapshot=true;}
    else if(workingEquation(progress)&&!indexedRoot(progress)&&!(singleRoot(progress)&&exercise.answers.length>1)){active=progress;usedProgress=true;}
    else if(workingEquation(working)&&!indexedRoot(working))active=working;
   }
  }
  if(verification){
   const check=snapshot&&(numericEquality(snapshot)||isSystem(snapshot))?snapshot:
     progress&&numericEquality(progress)?progress:'';
   if(systemInput){
    const match=/^(.*?)\s*·\s*equazione\s+(\d+)/i.exec(step.title);
    if(check&&numericEquality(check)&&match){
     if(verifyGroup!==match[1]){verifyGroup=match[1];verifyRows=[...originalRows];}
     const row=Number(match[2])-1;
     if(row>=0&&row<verifyRows.length){
      verifyRows[row]=check;
      const completeSystem=`\\begin{cases}${verifyRows.join('\\\\')}\\end{cases}`;
      addPill(step,{equation:completeSystem,details:[]},[completeSystem]);
      continue;
     }
    }
    const details=unique([check,(!check&&progress?progress:'')]);
    addPill(step,{equation:activeSystem,details},details.length?details:[activeSystem]);
   }else{
    const details=unique([!check&&progress?progress:'']);
    addPill(step,{equation:check||active,details},[check||progress||active]);
   }
   continue;
  }
  const eq=systemInput?activeSystem:active;
  const details:string[]=[];
  if(systemInput&&branch)details.push(branch);
  // Se il box chiede di individuare un coefficiente già presente, il conto
  // non trasforma l'equazione: aggiungo il valore soltanto dopo la risposta.
  if(/(?:^|·\s*)Coefficiente\s+[abc]$/i.test(step.title)&&step.solvedLeftLatex)
   details.push(`${step.solvedLeftLatex}=${equationToLatex(step.expected)}`);
  // Nella notazione algebrica i coefficienti zero e ±1 possono scomparire
  // (0x non si scrive, 1x diventa x): conserva anche il conto appena svolto.
  // Vale solo per il risultato finale del coefficiente, non per i sottobox.
  if(/coefficiente\s+di\s+/i.test(step.title)&&!/·\s*calcolo\s+\d+$/i.test(step.title)
    &&/^(?:0|1|-1)$/.test(step.expected)&&step.solvedLeftLatex)
   details.push(`${step.solvedLeftLatex}=${equationToLatex(step.expected)}`);
  // Un calcolo ausiliario (m.c.m., delta, condizione o coefficiente della
  // risultante) non modifica necessariamente l'equazione: mostralo su una
  // riga distinta, senza scrivere una falsa uguaglianza con essa.
  const changed=systemInput?activeSystem!==beforeSystem||branch!==beforeBranch:active!==beforeActive;
  if(snapshot&&!usedSnapshot&&!isSystem(snapshot)&&!workingEquation(snapshot))details.push(snapshot);
  if(!usedProgress&&progress&&progress!==eq&&progress!==branch){
   const isSimpleFull=workingEquation(progress)||isSystem(progress);
   const mustShow=isCondition(step)||!changed||(!usedSnapshot&&!isSimpleFull)||indexedRoot(progress)||(singleRoot(progress)&&exercise.answers.length>1);
   if(mustShow)details.push(progress);
  }
  if(!progress&&step.calculationProgressLatex&&!(usedSnapshot&&changed))details.push(step.calculationProgressLatex);
  const cleanDetails=unique(details).filter(v=>v!==eq);
  // La forma normale è contesto, non una nuova riga di svolgimento: quando
  // il box prosegue con a=…, Δ=… o x₁=…, si mostra soltanto quel passaggio.
  // Se invece il sistema stesso viene aggiornato, resta intero e non viene
  // sostituito da un mero calcolo sul coefficiente.
  const coefficient=/(?:^|·\s*)Coefficiente\s+[abc]$/i.test(step.title)&&step.solvedLeftLatex
   ? `${step.solvedLeftLatex}=${equationToLatex(step.expected)}` : '';
  let visible:string[];
  if(systemInput&&usedSnapshot&&isSystem(snapshot)) {
   const implicit=cleanDetails.find(d=>/coefficiente\s+di\s+/i.test(step.title)&&d===`${step.solvedLeftLatex}=${equationToLatex(step.expected)}`);
   visible=implicit?[eq,implicit]:[eq];
  } else if(coefficient) visible=[coefficient];
  // Anche un'equazione ora interamente numerica (per esempio 0=0 dopo
  // il prodotto per zero) è la riga completa appena ottenuta.
  else if(usedSnapshot&&fullEquation(snapshot)) visible=[snapshot];
  else if(progress&&progress!==eq&&progress!==branch) visible=[progress];
  else if(systemInput&&branch) visible=[branch];
  else if(cleanDetails.length) visible=[cleanDetails[cleanDetails.length-1]];
  else visible=[eq];
  addPill(step,{equation:eq,details:cleanDetails},visible);
 }
 // L'esclusione è un'informazione sul dominio, non una verifica da svolgere.
 // Compare solo nell'ultima pillola già confermata, quindi anche nel PDF
 // resta identica alla sequenza visibile e non anticipa una radice futura.
 if(pills.length){
  const excluded=(exercise.finalGuide||[]).filter(g=>/esclud|esclus/i.test(g.text)&&g.latex&&/\\text\{(?:da )?(?:esclud|esclus)/i.test(g.latex)).map(g=>g.latex!.trim());
  if(excluded.length){const last=pills[pills.length-1];last.displayLines=unique([...(last.displayLines||[last.equation,...last.details]),...excluded]);}
 }
 return pills;
}

/** Una stessa sequenza per la pillola visibile e il PDF del quaderno. */
export function pillLatex(pill:EquationPill):string {
 const lines=unique(pill.displayLines?.length?pill.displayLines:[pill.equation,...pill.details]);
 return schoolMonomialNotation(lines.length>1?`\\begin{gathered}${lines.join('\\\\')}\\end{gathered}`:lines[0]||'');
}

