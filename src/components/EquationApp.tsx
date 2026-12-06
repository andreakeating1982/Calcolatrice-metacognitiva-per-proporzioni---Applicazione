import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { BookOpen, ArrowLeft, ArrowRight, Camera, Keyboard, Mic, Pencil, Printer } from 'lucide-react';
import { AccessibilityProvider } from '@/contexts/AccessibilityContext';
import { AccessibilityToolbar } from '@/components/AccessibilityToolbar';
import { buildEquation, numericAnswer, calculateNumber, type Exercise, type Step } from '@/lib/equazioni';
import { initHeightSync } from '@/lib/heightSync';
import { appNotationToLatex } from '@/lib/appNotationLatex';
import { CropDialog } from '@/components/CropDialog';

const HandInput = lazy(() => import('@/components/HandInput').then(m => ({ default: m.HandInput })));
type Student = { nome: string; cognome: string; data: string; classe: string };
type Mode = 'tastiera' | 'mano' | 'foto' | 'voce';
type Answer = { value: string; attempts: number; revealed: boolean };

function MathFormula({ latex, label }: { latex: string; label?: string }) {
  const html = katex.renderToString(latex, { throwOnError: false, strict: false, trust: false });
  return <span className="math-content" aria-label={label ?? latex} dangerouslySetInnerHTML={{ __html: html }} />;
}
function printFormula(text: string) {
  try {
    // La trascrizione resta invariata: qui si migliora solo la resa visiva.
    let displayed = text.replace(/sqrt(?=\s*\()/gi, '√').replace(/\//g, '⁄');
    displayed = displayed.replace(/abs\(([^()]*)\)/gi, '|$1|').replace(/log(\d+)\(/gi, '\\log_{$1}(').replace(/\b(sin|sen|cos|tan|tg)\(/gi, (_match, name: string) => `\\${name.toLowerCase()==='sen'?'sin':name.toLowerCase()==='tg'?'tan':name.toLowerCase()}(`);
    return appNotationToLatex(displayed);
  } catch { return text; }
}

function StepBox({ step, index, answer, onConfirm }: { step: Step; index: number; answer?: Answer; onConfirm: (value: string, attempts: number, revealed: boolean) => void }) {
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState('');
  const [wasRevealed, setWasRevealed] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [calculation, setCalculation] = useState('');
  const [calculated, setCalculated] = useState('');
  const confirmed = !!answer;
  function check() {
    if (!value.trim()) { setMessage('Scrivi o scegli una risposta.'); return; }
    const verdict = step.kind === 'choice' ? (value === step.expected ? 'correct' : 'wrong') : numericAnswer(value, step.expected);
    if (verdict === 'correct') { onConfirm(value, attempts + 1, wasRevealed); setMessage(''); }
    else { setAttempts(a => a + 1); setMessage(verdict === 'wrong' ? 'Non è ancora corretto. Rileggi il passaggio e riprova.' : 'Non riesco a verificare questa scrittura. Controlla parentesi e simboli oppure usa una forma equivalente più semplice.'); }
  }
  return <section className={'step-card ' + (confirmed ? 'done' : 'active')} aria-labelledby={'step-title-'+index}>
    <div className="step-heading"><span className="step-count">{index + 1}</span><h3 id={'step-title-'+index}>{step.title.replace(/^\d+\s*·\s*/, '')}</h3>{confirmed && <span className="done-label">✓ COMPLETATO</span>}</div>
    <p className="step-prompt">{step.prompt}</p>
    {step.formula && <div className="formula-reminder"><span>{step.formulaLabel || 'RICORDA LA FORMULA'}</span><div className="formula-scroll"><MathFormula latex={step.formula} /></div></div>}
    {confirmed ? <><p className="answer-completed">La tua risposta: <strong>{answer.value}</strong></p><p className="answer-feedback">{answer.revealed ? 'Soluzione del box consultata' : answer.attempts === 1 ? 'Corretto al primo tentativo' : `Corretto dopo ${answer.attempts} tentativi`}</p></> : <>
      {step.kind === 'choice' ? <div className="choice-list" role="group" aria-label="Scegli la risposta">{step.options?.map(option => <button key={option} type="button" className={'choice-btn '+(value===option?'selected':'')} aria-pressed={value===option} onClick={() => setValue(option)}>{option}</button>)}</div> : <div className="answer-row"><label htmlFor={'answer-'+index}>La tua risposta</label><input id={'answer-'+index} value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') check(); }} placeholder="Scrivi il risultato" autoComplete="off" inputMode="text" /></div>}
      <p className="hint-small">{step.kind === 'number' ? 'Puoi usare / per le frazioni e sqrt( ) per le radici.' : 'Scegli una sola risposta.'}</p>
      {step.kind === 'number' && <div className="help-actions"><button type="button" className="outline-btn" aria-expanded={handOpen} onClick={()=>setHandOpen(x=>!x)}>{handOpen ? 'CHIUDI LAVAGNA' : 'SCRIVI A MANO'}</button><details className="calculator"><summary>CALCOLATRICE</summary><div className="calculator-content"><label htmlFor={'calc-'+index}>Scrivi il calcolo</label><input id={'calc-'+index} value={calculation} onChange={e=>setCalculation(e.target.value)} placeholder="es. 3/4 + 1/2"/><button type="button" className="secondary-btn" onClick={()=>{try{setCalculated(calculateNumber(calculation))}catch{setCalculated('Calcolo non riconosciuto: controlla la scrittura.')}}}>CALCOLA</button><p role="status">{calculated}</p></div></details></div>}
      {handOpen && !confirmed && <Suspense fallback={<p>Preparo la lavagna…</p>}><HandInput onRecognized={piece=>setValue(v=>v+piece)}/></Suspense>}
      <div className="step-actions"><button type="button" className="primary-btn" onClick={check}>VERIFICA</button><button type="button" className="outline-btn" aria-expanded={show} onClick={() => {setShow(s => !s); if (!show) setWasRevealed(true);}}>{show ? 'NASCONDI SOLUZIONE' : 'MOSTRA SOLUZIONE'}</button></div>
      {show && <p className="reveal">Soluzione di questo box: <strong>{step.expected}</strong></p>}
      <p role="status" className="feedback">{message}</p>
    </>}
  </section>;
}

function AppBody() {
  const [page, setPage] = useState(0);
  const [student, setStudent] = useState<Student>({ nome:'', cognome:'', data:'', classe:'' });
  const [notation, setNotation] = useState('');
  const [mode, setMode] = useState<Mode>('tastiera');
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoMessage, setPhotoMessage] = useState('');
  const [speechMessage, setSpeechMessage] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setStudent(s => ({ ...s, data: new Date().toLocaleDateString('it-IT') })); }, []);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);
  function append(piece: string) { setNotation(n => n + piece); }
  function choosePhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setPhotoMessage('Scegli un file immagine.'); return; }
    setPhotoMessage(''); setPhotoUrl(URL.createObjectURL(file));
  }
  async function readPhoto(file: File) {
    setPhotoUrl(null); setPhotoMessage('Lettura della foto in corso.');
    try {
      const { ocrImage } = await import('@/lib/ocr');
      const text = (await ocrImage(file)).replace(/\s+/g, '');
      if (!text) throw Error('nessun testo');
      setNotation(text); setPhotoMessage('Trascrizione inserita: controllala e correggila prima di continuare.');
    } catch { setPhotoMessage('Non riesco a leggere la foto. Riprova con un’immagine più nitida oppure usa la tastiera.'); }
  }
  function startVoice() {
    type Recognition = { lang: string; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{transcript:string}>> }) => void) | null; onerror: (() => void) | null; start: () => void };
    const W = window as typeof window & { SpeechRecognition?: new() => Recognition; webkitSpeechRecognition?: new() => Recognition };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!SR) { setSpeechMessage('La dettatura non è disponibile in questo browser. Usa la tastiera o la scrittura a mano.'); return; }
    const r = new SR(); r.lang = 'it-IT'; r.interimResults = false;
    r.onresult = event => {
      let spoken = event.results[0][0].transcript.toLowerCase();
      const dictionary: [RegExp,string][] = [[/uguale(?: a)?/g,'='],[/alla seconda|al quadrato/g,'^2'],[/alla terza|al cubo/g,'^3'],[/alla quarta/g,'^4'],[/più/g,'+'],[/meno/g,'-'],[/per/g,'*'],[/diviso(?: per)?/g,'/'],[/aperta parentesi/g,'('],[/chiusa parentesi/g,')'],[/\bics\b/g,'x'],[/\bzero\b/g,'0'],[/\buno\b/g,'1'],[/\bdue\b/g,'2'],[/\btre\b/g,'3'],[/\bquattro\b/g,'4'],[/\bcinque\b/g,'5'],[/\bsei\b/g,'6'],[/\bsette\b/g,'7'],[/\botto\b/g,'8'],[/\bnove\b/g,'9']];
      dictionary.forEach(([pattern,replacement]) => {spoken=spoken.replace(pattern,replacement);});
      append(spoken.replace(/\s/g,'')); setSpeechMessage('Controlla e correggi la trascrizione: la dettatura può commettere errori.');
    };
    r.onerror=() => setSpeechMessage('Non riesco a usare il microfono: verifica il permesso oppure usa la tastiera.');
    try {r.start(); setSpeechMessage('Ascolto in corso…');} catch {setSpeechMessage('Microfono non disponibile.');}
  }
  function createExercise() {
    try {const x = buildEquation(notation); setExercise(x); setAnswers([]); setError(''); setPage(2); window.scrollTo(0,0);}
    catch(e) {setError(e instanceof Error ? e.message : 'Non riesco a preparare questo esercizio.');}
  }
  const completed = !!exercise && answers.length === exercise.steps.length;
  return <><AccessibilityToolbar page={page}/><main className={'equation-main ' + (page===0?'welcome-main':'')}>
    {page===0 && <section className="welcome-card">
      <div className="book-icon"><BookOpen size={24} strokeWidth={1.8} aria-hidden="true" /></div>
      <h1>WIDGET METACOGNITIVO<br/>PER IL CALCOLO<br/>DI EQUAZIONI</h1>
      <p className="welcome-sub">RISOLVI L’EQUAZIONE <span>PASSO DOPO PASSO</span></p>
      <div className="student-grid"><input aria-label="Cognome" placeholder="Cognome" value={student.cognome} onChange={e=>setStudent({...student,cognome:e.target.value})}/><input aria-label="Nome" placeholder="Nome" value={student.nome} onChange={e=>setStudent({...student,nome:e.target.value})}/><input aria-label="Data" placeholder="Data" value={student.data} onChange={e=>setStudent({...student,data:e.target.value})}/><input aria-label="Classe" placeholder="Classe (es. 2A)" value={student.classe} onChange={e=>setStudent({...student,classe:e.target.value})}/></div>
      <button type="button" className="enter-btn" disabled={!student.nome.trim() || !student.cognome.trim()} onClick={() => setPage(1)}>ENTRA</button>
    </section>}
    {page===1 && <div className="work-panel">
      <div className="screen-title"><div className="book-icon"><Pencil size={21} aria-hidden="true" /></div><h1>LA TUA EQUAZIONE</h1><p>Trascrivi l’equazione e controllala prima di iniziare.</p></div>
      <div className="mode-grid" role="group" aria-label="Modalità di inserimento">{([['tastiera',Keyboard,'TASTIERA'],['mano',Pencil,'MANO'],['voce',Mic,'VOCE'],['foto',Camera,'FOTO']] as const).map(([id,Icon,label])=><button type="button" key={id} className={'mode-btn '+(mode===id?'selected':'')} aria-pressed={mode===id} onClick={()=>setMode(id)}><Icon size={19} aria-hidden="true"/>{label}</button>)}</div>
      <div className="input-panel">
        {mode==='tastiera' && <p>Scrivi l’equazione usando la tastiera. Usa <b>=</b> per separare i due membri.</p>}
        {mode==='mano' && <Suspense fallback={<p>Preparo la lavagna…</p>}><HandInput onRecognized={append}/></Suspense>}
        {mode==='voce' && <><p>Detta l’equazione e poi controlla quello che è stato trascritto.</p><button type="button" className="secondary-btn" onClick={startVoice}><Mic size={17} aria-hidden="true"/> AVVIA DETTATURA</button><p role="status" className="small">{speechMessage}</p></>}
        {mode==='foto' && <><p>Scegli una foto e ritaglia solo l’equazione. Controlla con attenzione la lettura.</p><label className="secondary-btn upload-label"><Camera size={17} aria-hidden="true"/> SCEGLI FOTO<input type="file" accept="image/*" onChange={e=>{choosePhoto(e.target.files?.[0]);e.currentTarget.value='';}}/></label><p role="status" className="small">{photoMessage}</p></>}
        <label className="notation-label" htmlFor="equation-input">LA TUA EQUAZIONE</label>
        <input id="equation-input" ref={inputRef} className="notation-input" value={notation} onChange={e => {setNotation(e.target.value);setError('');}} placeholder="es. 2x + 1 = 5" autoComplete="off" aria-describedby="notation-help"/>
        <p id="notation-help" className="hint-small">Usa ^ per le potenze, * per moltiplicare, / per le frazioni, √( ) per la radice e | | per il valore assoluto. Per un esponente con più simboli usa le parentesi: 2^(x+1). Per i logaritmi usa, per esempio, log2(x); per le funzioni trigonometriche usa sin(x), cos(x) o tan(x), in radianti.</p>
        <div className="symbol-row" aria-label="Simboli matematici">{['x','=', '+','−','*','/', '^','(',')','√(','|'].map(symbol=><button key={symbol} type="button" onClick={()=>append(symbol)} aria-label={symbol==='√('?'Aggiungi radice quadrata':symbol==='|'?'Aggiungi barra del valore assoluto':'Aggiungi '+symbol}>{symbol}</button>)}<button type="button" onClick={()=>setNotation('')} aria-label="Cancella tutta l’equazione">CANCELLA</button></div>
        {notation && <div className="equation-preview"><span>CONTROLLA CHE SIA CORRETTA</span><div className="formula-scroll"><MathFormula latex={printFormula(notation)} label={notation}/></div></div>}
        {error && <p className="input-error" role="alert">{error}</p>}
        <button type="button" className="primary-btn full-btn" onClick={createExercise} disabled={!notation.trim()}>CREA IL PERCORSO <ArrowRight size={18} aria-hidden="true"/></button>
      </div>
      <details className="scope-details"><summary>Quali equazioni posso usare in questa anteprima?</summary><p>Nei numeri reali, con coefficienti numerici: primo e secondo grado; alcune trinomie, anche biquadratiche; alcune equazioni polinomiali scomponibili fino al sesto grado; alcune fratte con condizioni di esistenza verificabili; una o due radici quadrate o valori assoluti isolati; alcune esponenziali anche con esponente quadratico; alcune logaritmiche con argomenti fino al secondo grado; alcune trigonometriche elementari in radianti. Esempi: (x^3-x)/(x-1)=0; √(x+3)=√(2*x); |x-1|=|2*x+1|; 2^(x^2-1)=8; log4(x)=1/2; sin(x)=0.</p><p>La copertura non è universale: sono escluse molte altre forme, i parametri e le soluzioni complesse. L’app segnala le forme che non riesce a verificare.</p></details>
      <button type="button" className="back-btn" onClick={()=>setPage(0)}><ArrowLeft size={17} aria-hidden="true"/> INDIETRO</button>
    </div>}
    {page===2 && exercise && <div className="work-panel exercise-panel">
      <header className="screen-title exercise-title"><div className="book-icon"><BookOpen size={21} aria-hidden="true"/></div><h1>RISOLVI PASSO DOPO PASSO</h1><p>{exercise.family} · insieme dei numeri reali</p></header>
      <div className="original-equation"><span>LA TUA EQUAZIONE</span><div className="formula-scroll"><MathFormula latex={printFormula(exercise.original)} label={exercise.original}/></div></div>
      <div className="progress-caption"><span>Un passo alla volta</span><span>{answers.length} / {exercise.steps.length} completati</span></div><div className="progress-track" aria-hidden="true"><div style={{width:`${answers.length / exercise.steps.length * 100}%`}}/></div>
      <div className="student-print">{student.cognome} {student.nome} · {student.classe} · {student.data}</div>
      {exercise.steps.slice(0, Math.min(exercise.steps.length, answers.length + 1)).map((step,index)=><StepBox key={index} step={step} index={index} answer={answers[index]} onConfirm={(value, attempts, revealed)=>setAnswers(a=>[...a,{value,attempts,revealed}])}/>)}
      {completed && <section className="result-card" aria-live="polite"><h2>HAI COMPLETATO IL PERCORSO</h2>{exercise.note ? <p>{exercise.note}</p> : <><p>Le soluzioni nei numeri reali sono:</p><div className="formula-scroll"><MathFormula latex={exercise.solutionLatex || exercise.answerLatex.map((s,i)=>`x_${i+1}=${s}`).join('\\qquad ')} /></div></>}<p>Hai lavorato un passaggio alla volta. Puoi stampare il tuo percorso.</p></section>}
      <div className="bottom-actions"><button type="button" className="outline-btn" onClick={()=>setPage(1)}><ArrowLeft size={17} aria-hidden="true"/> MODIFICA EQUAZIONE</button><button type="button" className="secondary-btn" onClick={()=>window.print()}><Printer size={17} aria-hidden="true"/> STAMPA / SALVA PDF</button></div>
    </div>}
  </main><CropDialog open={!!photoUrl} imageUrl={photoUrl} onConfirm={f => void readPhoto(f)} onClose={()=>setPhotoUrl(null)}/></>;
}
export function EquationApp() {
  useEffect(() => initHeightSync(), []);
  return <AccessibilityProvider><AppBody/></AccessibilityProvider>;
}

