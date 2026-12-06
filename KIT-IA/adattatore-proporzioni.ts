// Esempio ESEGUITO sul runtime Proporzioni. Non usarlo per Equazioni/Espressioni.
import {buildProportion, verifyProportionStepsSelfConsistent} from '../src/lib/proporzioni';
import {recommendProportionAnalysis} from '../src/lib/mixedExercise';
export function esegui(testo:string){
  const a=recommendProportionAnalysis(testo), p=buildProportion(a.extractedMath,a.recommendedProperty);
  return {originale:testo, verificato:verifyProportionStepsSelfConsistent(p), box:p.steps.length,
    avviso:p.initialStepsCount>15, soluzioni:p.answers};
}
