import type {Step,StepGuidance} from './equazioni';
import {schoolMonomialNotation} from './schoolMonomialNotation';

/** Nel primo coefficiente l'operazione è già l'equazione di secondo grado
 * ridotta. Una precedente «equazione di lavoro» non deve ricomparire come
 * formula supplementare, nemmeno nelle sessioni salvate prima della fix. */
export const QUADRATIC_COEFFICIENT_A_PROMPT = 'Individuo il coefficiente del termine di secondo grado.';
const LEGACY_COEFFICIENT_A_PROMPT = 'Porto tutto a sinistra e individuo il coefficiente del termine di secondo grado.';

export function isQuadraticCoefficientA(step:Pick<Step,'title'|'solvedLeftLatex'>):boolean {
  return /(?:^|·\s*)Coefficiente a$/i.test(step.title.trim()) && step.solvedLeftLatex === 'a';
}

/** Solo presentazione: non modifica la sessione, la risposta, l'operazione
 * né i promemoria/condizioni che servono negli altri tipi di box. */
export function quadraticCoefficientPresentation(step:Step):{prompt:string;hidePreviousWorkingEquation:boolean;visibleGuides:StepGuidance[]} {
  const coefficient=isQuadraticCoefficientA(step);
  const compareLatex=(latex:string)=>schoolMonomialNotation(latex).replace(/\s+/g,'');
  const guides=step.guideBefore||[];
  // La nota di raccolta ripete talvolta la forma normale identica subito
  // sotto. La tolgo solo se TESTO E FORMULA coincidono; condizioni, dominio,
  // sostituzioni e indicazioni diverse devono rimanere leggibili.
  const visibleGuides=coefficient?guides.filter(guide=>!(
    guide.text==='Dopo i calcoli svolti, raccolgo i termini mantenendo i segni.' &&
    guide.latex && step.operationLatex && compareLatex(guide.latex)===compareLatex(step.operationLatex)
  )):guides;
  return {
    prompt:coefficient && step.prompt===LEGACY_COEFFICIENT_A_PROMPT ? QUADRATIC_COEFFICIENT_A_PROMPT : step.prompt,
    hidePreviousWorkingEquation:coefficient && step.formulaLabel==='EQUAZIONE DI LAVORO',
    visibleGuides,
  };
}

