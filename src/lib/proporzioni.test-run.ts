import assert from 'node:assert/strict';
import {
  buildProportion,
  buildProportionBluePills,
  buildProportionPreBoxPills,
  PROPORTION_PROPERTIES,
  validateProportionRuleSpec,
  verifyProportionStepsSelfConsistent,
  type ProportionProperty,
} from './proporzioni';
import { buildEquationPdfHtml } from './equationPdf';
import { spokenEquation } from './spokenEquation';
import {
  extractProportionFromInput,
  hasProportionExerciseInText,
  recommendProportionAnalysis,
  resolvePropertyFromText,
} from './mixedExercise';
import { compareProportionFinalOutcome } from './proporzioni';

const ALL_PROPS: ProportionProperty[] = ['fondamentale', 'invertire', 'permutare', 'comporre', 'scomporre'];

// 1. Verifica che le 5 proprietà corrispondano esattamente alla tabella allegata
assert.equal(PROPORTION_PROPERTIES.length, 5);
assert.deepEqual(
  PROPORTION_PROPERTIES.map(p => p.tableName),
  [
    'Proprietà fondamentale',
    "Proprietà dell'invertire",
    'Proprietà del permutare',
    'Proprietà del comporre',
    'Proprietà dello scomporre',
  ],
);

// 2. Proporzione semplice 1 incognita (3 : x = 6 : 8 -> x = 4) con TUTTE e 5 le proprietà
for (const prop of ALL_PROPS) {
  const ex = buildProportion('3 : x = 6 : 8', prop);
  assert.deepEqual(ex.answers, ['4'], `3:x=6:8 con ${prop} deve dare x=4`);
  assert.ok(ex.steps.length >= 1, `3:x=6:8 con ${prop} deve avere almeno un box`);
  assert.ok(verifyProportionStepsSelfConsistent(ex), `Passi auto-coerenti per ${prop}`);
  const redPills = buildProportionPreBoxPills(ex);
  const bluePills = buildProportionBluePills(ex);
  assert.equal(redPills.length, ex.steps.length);
  assert.equal(bluePills.length, ex.steps.length);
  for (const pill of redPills) {
    assert.ok(pill.highlighted.includes('\\color{#C81E1E}'), 'Ogni pillola pre-box evidenzia in rosso il conto corrente');
    assert.ok(!pill.plain.includes('\\color{#C81E1E}'), 'La versione plain per aria-label è senza colore');
  }
}

// 3. Proporzione con frazioni composte nei termini: (1/2 + 1/3) : x = (5/4 - 1/2) : (3/5)
// (5/6) : x = (3/4) : (3/5) -> x = (5/6 * 3/5) / (3/4) = (1/2) / (3/4) = 2/3
for (const prop of ['fondamentale', 'invertire', 'permutare'] as ProportionProperty[]) {
  const ex = buildProportion('(1/2 + 1/3) : x = (5/4 - 1/2) : (3/5)', prop);
  assert.deepEqual(ex.answers, ['2/3'], `Frazioni con ${prop}`);
  assert.ok(verifyProportionStepsSelfConsistent(ex));
}

// 4. Proporzioni classiche con incognita in due termini per COMPORRE e SCOMPORRE (1 incognita)
{
  // (12 - x) : x = 5 : 1 -> x = 2
  for (const prop of ALL_PROPS) {
    const ex = buildProportion('(12 - x) : x = 5 : 1', prop);
    assert.deepEqual(ex.answers, ['2'], `(12-x):x=5:1 con ${prop}`);
    assert.ok(verifyProportionStepsSelfConsistent(ex));
  }
  // Con comporre guidato: 1) applica comporre, 2) semplifica (12-x)+x=12, 3) 5+1=6, 4) applica fondamentale, 5) 12/6=2
  const compEx = buildProportion('(12 - x) : x = 5 : 1', 'comporre');
  assert.equal(compEx.steps.length, 5);
  assert.equal(compEx.steps[0].ruleSpec?.kind, 'apply-comporre-scomporre');
  assert.equal(compEx.steps[3].ruleSpec?.kind, 'apply-fondamentale');

  // (x + 15) : x = 8 : 3 -> x = 9
  for (const prop of ALL_PROPS) {
    const ex = buildProportion('(x + 15) : x = 8 : 3', prop);
    assert.deepEqual(ex.answers, ['9'], `(x+15):x=8:3 con ${prop}`);
    assert.ok(verifyProportionStepsSelfConsistent(ex));
  }
}

// 5. Proporzione continua (4 : x = x : 9 -> x = 6, -6) e irrazionale (2 : x = x : 6 -> √12)
{
  for (const prop of ['fondamentale', 'invertire', 'permutare'] as ProportionProperty[]) {
    const ex = buildProportion('4 : x = x : 9', prop);
    assert.deepEqual(ex.answers, ['6', '-6']);
    assert.ok(verifyProportionStepsSelfConsistent(ex));
  }
  const exIrr = buildProportion('2 : x = x : 6', 'fondamentale');
  assert.equal(exIrr.steps.length, 3);
  assert.equal(exIrr.steps[0].ruleSpec?.kind, 'apply-fondamentale');
  assert.ok(verifyProportionStepsSelfConsistent(exIrr));
}

// 6. Proporzioni a DUE INCOGNITE con SOMMA: x : y = 3 : 5; x + y = 24 -> x = 9, y = 15
{
  for (const prop of ['comporre', 'fondamentale', 'invertire', 'permutare'] as ProportionProperty[]) {
    const ex = buildProportion('x : y = 3 : 5; x + y = 24', prop);
    assert.deepEqual(ex.answers, ['9', '15'], `2 incognite somma con ${prop}`);
    assert.equal(ex.twoUnknowns, true);
    assert.ok(verifyProportionStepsSelfConsistent(ex));
  }
  // Anche quando le incognite sono entrambi antecedenti: x : 3 = y : 5; x + y = 24
  const exPerm = buildProportion('x : 3 = y : 5; x + y = 24', 'permutare');
  assert.deepEqual(exPerm.answers, ['9', '15']);
  const exComp = buildProportion('x : 3 = y : 5; x + y = 24', 'comporre');
  assert.deepEqual(exComp.answers, ['9', '15']);

  // Anche se l'utente modifica il testo per chiedere esplicitamente scomporre, applica scomporre e risolve il sistema!
  const exScompForced = buildProportion('x : y = 3 : 5; x + y = 24', 'scomporre');
  assert.deepEqual(exScompForced.answers, ['9', '15']);
  assert.ok(verifyProportionStepsSelfConsistent(exScompForced));
}

// 7. Proporzioni a DUE INCOGNITE con DIFFERENZA:
//    7a) x : y = 7 : 3; x - y = 16 -> x = 28, y = 12
//    7b) x : y = 3 : 7; y - x = 16 -> x = 12, y = 28 (inversione automatica + scomporre!)
{
  for (const prop of ALL_PROPS) {
    const ex1 = buildProportion('x : y = 7 : 3; x - y = 16', prop);
    assert.deepEqual(ex1.answers, ['28', '12'], `x-y=16 con ${prop}`);
    assert.ok(verifyProportionStepsSelfConsistent(ex1));

    const ex2 = buildProportion('x : y = 3 : 7; y - x = 16', prop);
    assert.deepEqual(ex2.answers, ['12', '28'], `y-x=16 con ${prop}`);
    assert.ok(verifyProportionStepsSelfConsistent(ex2));
  }
}

// 8. Rifiuto rigoroso di equazioni ordinarie che NON sono proporzioni
for (const nonProp of ['2*x + 3 = 7', 'x^2 - 5*x + 6 = 0', '(x+1)/3 = 2', 'x + y = 10; x - y = 2']) {
  assert.throws(() => buildProportion(nonProp, 'fondamentale'), /proporzioni/i, `Deve rifiutare ${nonProp}`);
}

// 9. Dettato vocale locale per proporzioni e PDF HTML
assert.equal(spokenEquation('tre sta a ics come sei sta a otto'), '3:x=6:8');
assert.equal(spokenEquation('ics sta a ipsilon come tre sta a cinque con ics più ipsilon uguale ventiquattro'), 'x:y=3:5;x+y=24');

{
  const ex = buildProportion('x : y = 3/4 : 5/6; x + y = 19/10', 'comporre', {
    problemText: 'Determina due numeri x e y sapendo che: x : y = 3/4 : 5/6 e che x + y = 19/10',
    aiExplanation:
      "Si tratta di un problema con una proporzione a due incognite di cui è nota la somma. È consigliabile applicare la proprietà del comporre.",
  });
  const html = buildEquationPdfHtml(
    {
      student: { nome: 'Mario', cognome: 'Rossi', data: '26/11/2026', classe: '2A' },
      exercise: ex,
      answers: ex.steps.map(s => ({ value: s.expected, attempts: 1, revealed: false })),
    },
    'https://example.com',
  );
  // Verifica rimozione permanente dal PDF degli elementi mostrati in togli.png e togliere.png
  assert.ok(!html.includes("L&#39;IA HA COSTRUITO LA PROPORZIONE"));
  assert.ok(!html.includes("L'IA HA COSTRUITO LA PROPORZIONE"));
  assert.ok(!html.includes('PROPRIETÀ APPLICATA'));
  assert.ok(!html.includes('class="pdf-riga pdf-prima-riga"'), 'Non deve comparire il sistema iniziale estratto sotto il testo problema');
  assert.ok(!html.includes('Si tratta di un problema con una proporzione'), 'Non deve comparire la spiegazione IA nel PDF');
  assert.ok(html.includes('Calcolatrice metacognitiva per proporzioni'));
  assert.ok(html.includes('TESTO DELL’ESERCIZIO'));
  assert.ok(html.includes('RISULTATO FINALE'));
  assert.ok(html.includes('Rossi Mario'));

  const exFree = buildProportion('3 : x = 6 : 8', 'fondamentale', {
    allowWrongAnswers: true,
    customAnswers: ['6 * x = 3 * 8', '30', '5'],
  });
  const htmlFree = buildEquationPdfHtml(
    {
      student: { nome: 'Mario', cognome: 'Rossi', data: '26/11/2026', classe: '2A' },
      exercise: exFree,
      answers: [
        { value: '6 * x = 3 * 8', attempts: 1, revealed: false },
        { value: '30', attempts: 1, revealed: false },
        { value: '5', attempts: 1, revealed: false },
      ],
    },
    'https://example.com',
  );
  assert.ok(!htmlFree.includes("L&#39;IA HA COSTRUITO LA PROPORZIONE"));
  assert.ok(!htmlFree.includes('PROPRIETÀ APPLICATA'));
  assert.ok(htmlFree.includes('Modalità senza feedback immediato'));
  assert.ok(htmlFree.includes('SOLUZIONE MATEMATICA DI RIFERIMENTO'));
}

// 10. Proporzioni NON ridotte in forma normale (una e due incognite, tutte le 5 proprietà)
{
  // (2*(x + 3) - x) : 5 = (3 + 1) : 2 -> (x + 6) : 5 = 4 : 2 -> 2(x + 6) = 20 -> 2x + 12 = 20 -> 2x = 8 -> x = 4
  for (const prop of ALL_PROPS) {
    const ex = buildProportion('(2*(x + 3) - x) : 5 = (3 + 1) : 2', prop);
    assert.deepEqual(ex.answers, ['4'], `non normale 1 con ${prop}`);
    assert.ok(ex.steps.length >= 4, 'Deve avere i box di riduzione in forma normale');
    assert.ok(verifyProportionStepsSelfConsistent(ex), `self-consistent non normale 1 (${prop})`);
  }

  // ((4x + 6)/2) : 3 = (5 - 1) : 2 -> (2x + 3) : 3 = 4 : 2 -> 2(2x+3)=12 -> 4x+6=12 -> 4x=6 -> x = 3/2
  const exDiv = buildProportion('((4*x + 6) / 2) : 3 = (5 - 1) : 2', 'fondamentale');
  assert.deepEqual(exDiv.answers, ['3/2']);
  assert.ok(verifyProportionStepsSelfConsistent(exDiv));

  // Prodotto di binomi -> grado 2 puro: (x + 2) : 3 = 4 : (x - 2) -> x^2 - 4 = 12 -> x^2 = 16 -> x = 4, -4
  const exBin = buildProportion('(x + 2) : 3 = 4 : (x - 2)', 'fondamentale');
  assert.deepEqual(exBin.answers, ['4', '-4']);
  assert.ok(verifyProportionStepsSelfConsistent(exBin));

  // Prodotto di binomi -> grado 2 completo: (x + 2) : 2 = 6 : (x + 1) -> x^2 + 3x - 10 = 0 -> x = -5, 2
  const exQuadFull = buildProportion('(x + 2) : 2 = 6 : (x + 1)', 'fondamentale');
  assert.deepEqual(exQuadFull.answers, ['-5', '2']);
  assert.ok(verifyProportionStepsSelfConsistent(exQuadFull));

  // Due incognite non ridotte in forma normale:
  // 2*(x + 1) - 2 : (3*y - y) = (4 + 2) : 8; 3*x - x + 2*y = 20 + 12
  // -> 2x : 2y = 6 : 8 (cioè x : y = 3 : 4); 2x + 2y = 32 (cioè x + y = 16 -> x = 48/7? Controlliamo: 2x/(2y)=6/8 -> x/y=6/8=3/4; 2x+2y=32 -> x+y=16 -> 7 parti -> x = 48/7, y = 64/7!)
  // Facciamo un caso pulito intero: (2*x + x) : (4*y - y) = (1 + 2) : 5; 2*(x + y) - x - y = 30 - 6
  // -> 3x : 3y = 3 : 5 -> x : y = 3 : 5; x + y = 24 -> x = 9, y = 15!
  for (const prop of ['comporre', 'fondamentale', 'invertire', 'permutare'] as ProportionProperty[]) {
    const ex2 = buildProportion('(2*x + x) : (4*y - y) = (1 + 2) : 5; 2*(x + y) - x - y = 30 - 6', prop);
    assert.deepEqual(ex2.answers, ['9', '15'], `2 incognite non normali con ${prop}`);
    assert.ok(verifyProportionStepsSelfConsistent(ex2));
  }
}

// 11. Verifica che NESSUNA proprietà venga applicata automaticamente e validazione varianti + modalità libera
{
  // Nessun box di nessuna proprietà deve contenere guideBefore che applicano automaticamente una proprietà!
  for (const prop of ALL_PROPS) {
    const checkNoAuto = buildProportion('3 : x = 6 : 8', prop);
    for (const st of checkNoAuto.steps) {
      for (const g of st.guideBefore ?? []) {
        assert.ok(
          !/proprietà\s+(?:fondamentale|dell['’]invertire|del\s+permutare|del\s+comporre|dello\s+scomporre)|Scambio i medi|scambio tra loro gli estremi/i.test(
            g.text,
          ),
          `Trovata applicazione automatica non consentita in ${prop}: ${g.text}`,
        );
      }
    }
  }

  // Validazione varianti per 3 : x = 6 : 8 (fondamentale)
  const step0 = buildProportion('3 : x = 6 : 8', 'fondamentale', { allowWrongAnswers: true, userValues: [] });
  assert.equal(step0.steps.length, 3);
  assert.equal(step0.steps[0].ruleSpec?.kind, 'apply-fondamentale');
  const fondSpec = step0.steps[0].ruleSpec!;
  assert.equal(validateProportionRuleSpec(fondSpec, '6 * x = 3 * 8').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(fondSpec, '3 * 8 = 6 * x').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(fondSpec, '6x = 3 * 8').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(fondSpec, 'x = (3 * 8) / 6').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(fondSpec, 'x = (3 * 8) : 6').verdict, 'correct');
  // Scrivere già 24 al posto di 3 * 8 deve richiedere prima l'impostazione della proprietà!
  assert.equal(validateProportionRuleSpec(fondSpec, '6 * x = 24').verdict, 'incomplete');
  assert.equal(validateProportionRuleSpec(fondSpec, '8 * x = 3 * 6').verdict, 'wrong');

  // Validazione varianti per comporre su Problema 2: x : y = 3/4 : 5/6; x + y = 19/10
  const p2Comp = buildProportion('x : y = 3/4 : 5/6; x + y = 19/10', 'comporre');
  assert.equal(p2Comp.steps[0].ruleSpec?.kind, 'apply-comporre-scomporre');
  const compSpec = p2Comp.steps[0].ruleSpec!;
  assert.equal(validateProportionRuleSpec(compSpec, '(x + y) : x = (3/4 + 5/6) : (3/4)').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(compSpec, '(x + y) : y = (3/4 + 5/6) : (5/6)').verdict, 'correct');
  assert.equal(validateProportionRuleSpec(compSpec, '(x + y) : x = 19/12 : 3/4').verdict, 'incomplete');
  assert.equal(validateProportionRuleSpec(compSpec, '(x - y) : x = (3/4 - 5/6) : 3/4').verdict, 'wrong');
  // Se in modalità guidata lo studente sceglie il 2° e 4° termine (: y e : 5/6), i box successivi si adattano e portano comunque a x = 9/10, y = 1!
  const p2Alt = buildProportion('x : y = 3/4 : 5/6; x + y = 19/10', 'comporre', {
    allowWrongAnswers: false,
    customAnswers: ['(x + y) : y = (3/4 + 5/6) : (5/6)'],
  });
  assert.deepEqual(p2Alt.answers, ['9/10', '1']);
  assert.ok(verifyProportionStepsSelfConsistent(p2Alt));

  // Modalità libera (allowWrongAnswers = true): errore numerico nel prodotto (30 invece di 24)
  const step1 = buildProportion('3 : x = 6 : 8', 'fondamentale', {
    allowWrongAnswers: true,
    userValues: ['6 * x = 3 * 8', '30'],
  });
  assert.equal(step1.steps.length, 3);
  assert.equal(step1.steps[2].expected, '5');
  assert.ok(step1.steps[2].operationLatex?.includes('30'));

  const step2 = buildProportion('3 : x = 6 : 8', 'fondamentale', {
    allowWrongAnswers: true,
    userValues: ['6 * x = 3 * 8', '30', '7'],
  });
  assert.deepEqual(step2.answers, ['7']);

  // Modalità libera: errore persino nell'applicazione della proprietà fondamentale (8 * x = 3 * 6 -> 18 -> 9/4)!
  const wrongFond = buildProportion('3 : x = 6 : 8', 'fondamentale', {
    allowWrongAnswers: true,
    userValues: ['8 * x = 3 * 6'],
  });
  assert.equal(wrongFond.steps.length, 3);
  assert.equal(wrongFond.steps[1].expected, '18');
  assert.equal(wrongFond.steps[2].expected, '9/4');

  // Risultato errato che apre dinamicamente un nuovo box di divisione: 2 : x = (4 - 3) : 3
  const dynCorrect = buildProportion('2 : x = (4 - 3) : 3', 'fondamentale', { allowWrongAnswers: true, userValues: [] });
  // Box 1: 4-3=1; Box 2: applica fondamentale (x = 2*3); Box 3: 2*3=6 -> 3 box
  assert.equal(dynCorrect.steps.length, 3);

  // Utente risponde '2' (errato!) a (4 - 3): ora 2 : x = 2 : 3 -> si apre un QUARTO box per 6 / 2!
  const dynWrong = buildProportion('2 : x = (4 - 3) : 3', 'fondamentale', { allowWrongAnswers: true, userValues: ['2'] });
  assert.equal(dynWrong.steps[0].bluePillLatex, '2 : x = 2 : 3');
  assert.equal(dynWrong.steps.length, 4);
  assert.equal(dynWrong.steps[3].expected, '3');

  // Gestione sicura della divisione per zero generata da un errore dell'utente
  const zeroWrong = buildProportion('2 : x = (4 - 3) : 3', 'fondamentale', { allowWrongAnswers: true, userValues: ['0'] });
  assert.equal(zeroWrong.steps.length, 1);
  assert.ok(zeroWrong.note && zeroWrong.note.includes('dividere per zero'));
}

// 12. Esercizi misti testo + numeri (Problema_uno.png e problema_due.png allegati) e risoluzione proprietà dal testo editabile
{
  const problemaUnoText = `Trova il valore delle incognite x e y che soddisfano la seguente proporzione:
(5/3 - x) : x = (1/2 + y) : y
sapendo che la differenza tra x e y è pari a 1/6 (ovvero x - y = 1/6).`;

  const rec1 = recommendProportionAnalysis(problemaUnoText);
  assert.equal(rec1.hasNarrativeText, true);
  assert.equal(rec1.recommendedProperty, 'comporre');
  assert.equal(resolvePropertyFromText(rec1.explanation, 'fondamentale'), 'comporre');

  // Anche senza "(ovvero x - y = 1/6)", estrae il vincolo dalle parole italiane!
  const problemaUnoSoloParole = `Trova il valore delle incognite x e y che soddisfano la seguente proporzione:
(5/3 - x) : x = (1/2 + y) : y
sapendo che la differenza tra x e y è pari a 1/6.`;
  const ext1Words = extractProportionFromInput(problemaUnoSoloParole);
  assert.equal(ext1Words.canonicalMath, rec1.extractedMath);

  // Verifica risoluzione completa di Problema_uno con TUTTE e 5 le proprietà -> (x1=1/3, y1=1/6) e (x2=5/12, y2=1/4)
  const refP1 = buildProportion(rec1.extractedMath, 'comporre');
  assert.equal(refP1.answers.length, 4, `Attese 2 coppie (4 valori), trovate: ${JSON.stringify(refP1.answers)}`);
  assert.ok(verifyProportionStepsSelfConsistent(refP1));
  for (const p of ALL_PROPS) {
    const solvedP1 = buildProportion(rec1.extractedMath, p, {
      problemText: rec1.problemText,
      aiExplanation: rec1.explanation,
    });
    assert.ok(verifyProportionStepsSelfConsistent(solvedP1), `Passi non consistenti per Problema 1 con ${p}`);
    assert.ok(
      compareProportionFinalOutcome(solvedP1, refP1),
      `Soluzioni diverse per Problema 1 con ${p}: ${JSON.stringify(solvedP1.answers)} vs ${JSON.stringify(refP1.answers)}`,
    );
  }
  // Verifica che i valori siano effettivamente (1/3, 1/6) e (5/12, 1/4)
  const expectedRef = { ...refP1, answers: ['1/3', '1/6', '5/12', '1/4'] };
  assert.ok(compareProportionFinalOutcome(refP1, expectedRef));

  // Problema_due.png (inclusa l'introduzione con l'esempio generico "x + y = k"!)
  const problemaDueText = `Un altro esempio classico (Tipo "Problema di ripartizione con incognite legate")
Se preferisci un problema con un'equazione di vincolo standard tipo x + y = k, eccone uno molto frequente nei compiti in classe:

Determina due numeri x e y sapendo che:

x : y = 3/4 : 5/6   e che   x + y = 19/10`;

  const rec2 = recommendProportionAnalysis(problemaDueText);
  assert.equal(rec2.hasNarrativeText, true);
  assert.equal(rec2.recommendedProperty, 'comporre');
  for (const p of ALL_PROPS) {
    const solvedP2 = buildProportion(rec2.extractedMath, p);
    assert.deepEqual(solvedP2.answers, ['9/10', '1'], `Problema 2 fallito con ${p}: ${JSON.stringify(solvedP2.answers)}`);
    assert.ok(verifyProportionStepsSelfConsistent(solvedP2));
  }

  // Problema espresso interamente a parole senza simboli ':' o '='
  const verbalOnly =
    'Determina due numeri x e y sapendo che stanno tra loro come 3 sta a 5 e che la loro somma è 24.';
  const recVerbal = recommendProportionAnalysis(verbalOnly);
  assert.equal(recVerbal.recommendedProperty, 'comporre');
  const solvedVerbal = buildProportion(recVerbal.extractedMath, recVerbal.recommendedProperty);
  assert.deepEqual(solvedVerbal.answers, ['9', '15']);

  // Modifica manuale del testo editabile da parte dell'utente per cambiare proprietà
  assert.equal(
    resolvePropertyFromText(
      rec2.explanation.replace(/proprietà del comporre/i, 'proprietà fondamentale'),
      'comporre',
    ),
    'fondamentale',
  );
  assert.equal(
    resolvePropertyFromText(
      `${rec2.explanation} Voglio però applicare la proprietà dello scomporre.`,
      'comporre',
    ),
    'scomporre',
  );
  assert.equal(
    resolvePropertyFromText(
      "Non usare la proprietà del comporre, usa invece la proprietà dell'invertire.",
      'comporre',
    ),
    'invertire',
  );
  assert.equal(
    resolvePropertyFromText('Applica la proprietà del permutare.', 'fondamentale'),
    'permutare',
  );

  // Verifica comparsa condizionale Lavagna 3 (hasProportionExerciseInText)
  assert.equal(hasProportionExerciseInText(''), false);
  assert.equal(hasProportionExerciseInText('   '), false);
  assert.equal(hasProportionExerciseInText('ciao come stai'), false);
  assert.equal(hasProportionExerciseInText('x + 2 = 5'), false);
  assert.equal(hasProportionExerciseInText('3 : x = 6 : 8'), true);
  assert.equal(hasProportionExerciseInText('x : y = 3 : 5'), true);
  assert.equal(hasProportionExerciseInText(problemaUnoText), true);
  assert.equal(hasProportionExerciseInText(problemaDueText), true);
  assert.equal(hasProportionExerciseInText(verbalOnly), true);
  // Problemi quotidiani semplificati (regola del tre semplice per DSA / disabilità intellettiva)
  assert.equal(
    hasProportionExerciseInText('Per fare 2 torte servono 6 uova. Quante uova servono per 4 torte?'),
    true,
  );
  assert.equal(
    hasProportionExerciseInText('Con 3 euro compro 6 quaderni. Quanto costano 10 quaderni?'),
    true,
  );

  // Verifica trascrizioni letterarie da dettatura vocale (microfono)
  const dettatoUno = 'Tre sta a x come sei sta a otto';
  assert.equal(hasProportionExerciseInText(dettatoUno), true);
  assert.equal(extractProportionFromInput(dettatoUno).canonicalMath, '3:x=6:8');

  const dettatoDue =
    'Aperta parentesi cinque terzi meno x chiusa parentesi sta a x come aperta parentesi un mezzo più y chiusa parentesi sta a y sapendo che x meno y è uguale a un sesto';
  assert.equal(hasProportionExerciseInText(dettatoDue), true);
  const extractedDettatoDue = extractProportionFromInput(dettatoDue);
  assert.equal(extractedDettatoDue.canonicalMath, '(5⁄3-x):x=(1⁄2+y):y;x-y=1⁄6');
  assert.ok(buildProportion(extractedDettatoDue.canonicalMath, 'comporre').steps.length >= 4);

  const dettatoTre =
    'Determina due numeri x e y sapendo che x sta a y come tre quarti sta a cinque sesti e che x più y uguale diciannove decimi';
  assert.equal(hasProportionExerciseInText(dettatoTre), true);
  const extractedDettatoTre = extractProportionFromInput(dettatoTre);
  assert.equal(extractedDettatoTre.canonicalMath, 'x:y=3⁄4:5⁄6;x+y=19⁄10');
  assert.ok(buildProportion(extractedDettatoTre.canonicalMath, 'comporre').steps.length >= 3);
}

console.log('TUTTI I TEST DEL MOTORE PROPORZIONI SUPERATI CON SUCCESSO!');
