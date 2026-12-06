/* Sottoclasse esatta di sistemi non lineari in x,y,z: tre equazioni con
 * due righe che isolano y e z mediante coefficienti razionali non nulli e
 * polinomi di x. Nessun campionamento numerico e nessuna divisione per
 * coefficienti variabili. Le restrizioni originali vengono sostituite. */
import type { Exercise, Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import { symbolicEnvironment, unknownDegree, validateSymbolicInput, type Polynomial, type SymbolicTools } from './symbolicRational';

type Domain = 'real' | 'complex';
const decision = (title: string, prompt: string, expected: string, options: string[], operation: string, progress: string): Step =>
  ({ title, prompt, expected, options, kind: 'choice', operationLatex: operation, solvedLeftLatex: operation, progressLatex: progress });

export function threeVariableCertificate(original: string, t: SymbolicTools) {
  const parts = original.split(';').map(p => p.trim());
  if (parts.length !== 3 || parts.some(p => !p))
    throw Error('Questo percorso richiede tre equazioni separate da punto e virgola.');
  const params = validateSymbolicInput(original, ['x','y','z'], t);
  if (params.length) throw Error('Per i sistemi non lineari in tre incognite questo percorso richiede coefficienti razionali, senza parametri.');
  const normalized = t.normalize(original);
  if (!/[x]/i.test(normalized) || !/[y]/i.test(normalized) || !/[z]/i.test(normalized))
    throw Error('Per questo percorso usa le tre incognite x, y e z.');
  const e = symbolicEnvironment(t), parsed = parts.map(e.equation);
  const isolate = (v: 'y' | 'z', excluded: number) => {
    const other = v === 'y' ? 'z' : 'y';
    for (let index = 0; index < parsed.length; index++) {
      if (index === excluded) continue;
      const p = parsed[index].numerator;
      if (unknownDegree(p, [v]) !== 1 || unknownDegree(p, [other]) !== 0) continue;
      const by = e.coefficient(p, { [v]: 1, [other]: 0 });
      const c = e.constantValue(by);
      const rest = e.coefficient(p, { [v]: 0, [other]: 0 });
      if (!c || c.n === 0n || unknownDegree(rest, ['x']) > 4) continue;
      return { index, value: e.mul(e.neg(rest), e.constant(t.q(c.d, c.n))) };
    }
    return null;
  };
  // Cerca entrambi gli ordini: evita che la scelta di una riga nasconda
  // un'altra coppia di righe ammissibili.
  let y = isolate('y', -1), z = y ? isolate('z', y.index) : null;
  if (!y || !z) { z = isolate('z', -1); y = z ? isolate('y', z.index) : null; }
  if (!y || !z) throw Error('Per il sistema a tre incognite servono due righe che isolino y e z con coefficienti razionali non nulli e polinomi di x.');
  const last = [0,1,2].find(i => i !== y!.index && i !== z!.index);
  if (last === undefined) throw Error('Non trovo la terza equazione del sistema.');
  function substitute(poly: Polynomial): Polynomial {
    let result: Polynomial = new Map();
    for (const [key, coefficient] of poly) {
      const py = [...key].filter(ch => ch === 'y').length;
      const pz = [...key].filter(ch => ch === 'z').length;
      let term: Polynomial = new Map([[key.replace(/[yz]/g, ''), coefficient]]);
      for (let i=0; i<py; i++) term = e.mul(term, y!.value);
      for (let i=0; i<pz; i++) term = e.mul(term, z!.value);
      result = e.add(result, term);
    }
    return result;
  }
  const reduced = substitute(parsed[last].numerator);
  if (unknownDegree(reduced, ['x']) > 8)
    throw Error('Nel sistema a tre incognite il polinomio ridotto non può superare il grado 8.');
  const restrictions = parsed.flatMap(p => p.restrictions).map(substitute);
  return { y: e.text(y.value), z: e.text(z.value), polynomial: e.text(reduced), restrictions: restrictions.map(e.text),
    _e:e, _y:y.value, _z:z.value, _reduced:reduced, _restrictions:restrictions };
}

export function solveThreeVariableSystem(original: string, domain: Domain, t: SymbolicTools, solveSingle: (input:string, domain:Domain)=>Exercise): Exercise {
  const c = threeVariableCertificate(original, t), e = c._e, field = domain === 'real' ? '\\mathbb{R}' : '\\mathbb{C}';
  const reduced = `${e.text(c._reduced)}=0`, inner = solveSingle(reduced, domain), originalTex = equationToLatex(original);
  const y = e.latex(c._y), z = e.latex(c._z), poly = e.latex(c._reduced);
  const conditionRows = c._restrictions.map(p => `\\left(${e.latex(p)}\\right)\\ne0`);
  const D = c._restrictions.some(p => !p.size) ? '\\mathcal D=\\varnothing' : conditionRows.length
    ? `\\mathcal D=\\left\\{x\\in${field}\\;\\middle|\\;\\begin{gathered}${conditionRows.join('\\\\')}\\end{gathered}\\right\\}` : `\\mathcal D=${field}`;
  const steps: Step[] = [
    decision('Riconosco il sistema', 'Come procedo con le tre equazioni?', 'Uso tutte le equazioni e cerco due sostituzioni sicure',
      ['Uso tutte le equazioni e cerco due sostituzioni sicure', 'Scarto una delle equazioni', 'Scelgo i valori delle incognite a caso'], originalTex, originalTex),
    decision('Isolo y e z', 'Se due coefficienti numerici sono diversi da zero, come semplifico?',
      'Isolo y e z in funzione di x', ['Isolo y e z in funzione di x', 'Divido per un coefficiente nullo', 'Pongo sempre x uguale a zero'],
      originalTex, `\\begin{gathered}y=${y}\\\\z=${z}\\end{gathered}`),
  ];
  if (conditionRows.length) steps.push(decision('Condizioni di esistenza', 'Che cosa devo conservare dopo le sostituzioni?',
    'I denominatori originali devono restare diversi da zero',
    ['I denominatori originali devono restare diversi da zero', 'Ogni denominatore può essere zero', 'Le condizioni non servono'], originalTex, D));
  steps.push(decision('Sostituisco', 'Dopo aver sostituito y e z, che cosa risolvo?', 'Un’equazione nella sola x',
    ['Un’equazione nella sola x', 'Una scelta arbitraria di y', 'Un sistema senza condizioni'], originalTex, `${poly}=0`));
  steps.push(...inner.steps.filter(s => !/verifica/i.test(s.title)).map(s => ({...s, title:`Equazione ridotta · ${s.title}`})));
  steps.push(decision('Verifica', 'Come controllo le soluzioni del sistema iniziale?',
    'Sostituisco x, y e z nelle tre equazioni e controllo i denominatori',
    ['Sostituisco x, y e z nelle tre equazioni e controllo i denominatori', 'Controllo solo una equazione', 'Ignoro i denominatori'],
    originalTex, `\\begin{gathered}y=${y}\\\\z=${z}\\\\P(x)=${poly}=0\\end{gathered}`));
  let X: string, detail = '';
  if (inner.note?.startsWith('Nessuna')) X = '\\varnothing';
  else if (inner.note?.startsWith('Tutti')) X = field;
  else if (inner.answerLatex.length) X = `\\left\\{${inner.answerLatex.join(',')}\\right\\}`;
  else if (inner.solutionLatex) {
    const roots = [...inner.solutionLatex.matchAll(/x_\{(\d+)\}=/g)].map(m => `x_{${m[1]}}`);
    if (!roots.length) throw Error('Il risultato dell’equazione ridotta non è rappresentabile in modo sicuro nel sistema.');
    X = `\\left\\{${roots.join(',')}\\right\\}`; detail = inner.solutionLatex;
  } else throw Error('Il risultato dell’equazione ridotta non è rappresentabile in modo sicuro nel sistema.');
  const rows = [`P(x)=${poly}`, ...(detail ? [detail] : []), `\\mathcal X=${X}`, D,
    `S=\\left\\{\\left(x,${y},${z}\\right)\\;\\middle|\\;x\\in\\mathcal X\\cap\\mathcal D\\right\\}`];
  return { original, family:`Sistema triangolare non lineare in tre incognite ${domain === 'real' ? 'reali' : 'complesse'}`,
    steps, answers:[], answerLatex:[], solutionRows:rows, solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}` };
}

