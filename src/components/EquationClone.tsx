import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileDown, Loader2, Mail, PartyPopper, RotateCcw, Star } from 'lucide-react';
import { AccessibilityProvider } from '@/contexts/AccessibilityContext';
import { AccessibilityToolbar } from '@/components/AccessibilityToolbar';
import { numericAnswer, complexAnswer, type Step } from '@/lib/equazioni';
import { initHeightSync } from '@/lib/heightSync';
import { equationToLatex, MathFormula } from '@/components/EquationMath';
import { aiRequest, warmAiSession } from '@/lib/aiRequest';
import { openEquationPdf } from '@/lib/equationPdf';
import { splitBoxInstructionFormulas } from '@/lib/boxInlineFormulas';
import {
  DEFAULT_SHARE_EMAIL,
  isEmailDestination,
  ShareReturnPanel,
} from '@/components/CalculatorPanel';
import { reducedAnswer } from '@/lib/numericExercise';
import { monomialAnswer } from '@/lib/monomialAnswer';
import { polynomialAnswer } from '@/lib/polynomialAnswer';
import { fractionSumAnswer } from '@/lib/fractionSumAnswer';
import type { PreBoxHighlightPill } from '@/lib/equationPreBoxPill';
import {
  buildProportion,
  buildProportionBluePills,
  buildProportionPreBoxPills,
  canAcceptFreeRuleInput,
  PROPORTION_ENGINE_VERSION,
  PROPORTION_PROPERTIES,
  validateProportionRuleSpec,
  type ProportionExercise,
  type ProportionProperty,
  type ProportionStep,
} from '@/lib/proporzioni';
import type { StartExercisePayload } from '@/components/EquationInput';

const EquationInput = lazy(() => import('@/components/EquationInput'));
const EquationCanvasAnswer = lazy(() => import('@/components/EquationCanvasAnswer'));
type Student = { nome: string; cognome: string; data: string; classe: string };
type Answer = { value: string; attempts: number; revealed: boolean; autoCompleted?: boolean };

function restoredStudent(value: unknown, draft: Partial<Student>): Student {
  const saved = value && typeof value === 'object' ? (value as Partial<Record<keyof Student, unknown>>) : {};
  const text = (field: keyof Student, fallback = '') =>
    typeof saved[field] === 'string' ? (saved[field] as string) : fallback;
  return {
    nome: text('nome'),
    cognome: text('cognome'),
    data: text('data', new Date().toLocaleDateString('it-IT')),
    classe: text('classe'),
    ...draft,
  };
}

type Page = 0 | 1 | 2;
const SESSION_KEY = 'widget-proporzioni-calcoli-v1';
const EMAIL_DESTINAZIONE_KEY = 'widget-proporzioni-email-destinatario';

/** Rende in grassetto marrone ogni formula scritta dentro le istruzioni dei box. */
function BoxInstructionText({ text }: { text: string }) {
  const segments = useMemo(() => splitBoxInstructionFormulas(text), [text]);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.isFormula ? (
          <strong className="clone-inline-formula" key={idx}>
            {seg.text}
          </strong>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}

function isValidProperty(v: unknown): v is ProportionProperty {
  return typeof v === 'string' && PROPORTION_PROPERTIES.some(p => p.id === v);
}

function sessionStorageKey(): string | null {
  if (typeof window === 'undefined' || window.self === window.top) return SESSION_KEY;
  const token = new URLSearchParams(window.location.search).get('cornice');
  return token && /^[\w-]{1,80}$/.test(token) ? `${SESSION_KEY}:cornice:${token}` : null;
}

function restorableAnswer(step: ProportionStep, raw: unknown): Answer | null {
  if (!raw || typeof raw !== 'object' || step.kind === 'choice') return null;
  const value = raw as Partial<Answer>;
  if (typeof value.value !== 'string' || !value.value.trim()) return null;
  const verdict = step.ruleSpec
    ? validateProportionRuleSpec(step.ruleSpec, value.value).verdict
    : step.fractionSum
      ? fractionSumAnswer(value.value, step.expected)
      : step.kind === 'polynomial'
        ? polynomialAnswer(value.value, step.expected)
        : step.kind === 'monomial'
          ? monomialAnswer(value.value, step.expected)
          : step.kind === 'complex'
            ? complexAnswer(value.value, step.expected)
            : numericAnswer(value.value, step.expected);
  if (verdict !== 'correct' || (!step.ruleSpec && step.requireReduced && !reducedAnswer(value.value))) return null;
  return {
    value: value.value,
    attempts: typeof value.attempts === 'number' && Number.isFinite(value.attempts) ? Math.max(1, Math.floor(value.attempts)) : 1,
    revealed: value.revealed === true,
    ...(value.autoCompleted === true ? { autoCompleted: true } : {}),
  };
}

function restoreNumericAnswers(exercise: ProportionExercise, rawAnswers: unknown[]): Answer[] {
  const out: Answer[] = [];
  for (let i = 0; i < Math.min(exercise.steps.length, rawAnswers.length); i++) {
    if (exercise.allowWrongAnswers) {
      const raw = rawAnswers[i] as Partial<Answer> | undefined;
      if (!raw || typeof raw.value !== 'string' || !canAcceptFreeRuleInput(exercise.steps[i]?.ruleSpec, raw.value)) break;
      out.push({
        value: raw.value.trim(),
        attempts: 1,
        revealed: false,
      });
      continue;
    }
    const answer = restorableAnswer(exercise.steps[i], rawAnswers[i]);
    if (!answer) break;
    out.push(answer);
  }
  return out;
}

function BookIcon() {
  return (
    <div className="clone-book" aria-hidden="true">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#8B3A1A"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <line x1="12" y1="6" x2="12" y2="18" />
      </svg>
    </div>
  );
}

function Welcome({
  student,
  setStudent,
  onEnter,
  ready,
}: {
  student: Student;
  setStudent: (v: Student) => void;
  onEnter: () => void;
  ready: boolean;
}) {
  return (
    <div className="lf-welcome">
      <div className="clone-welcome-inner">
        <section className="clone-welcome-card">
          <BookIcon />
          <h1>
            CALCOLATRICE
            <br />
            METACOGNITIVA
            <br />
            PER PROPORZIONI
          </h1>
          <p className="clone-welcome-sub">
            RISOLVI LA PROPORZIONE <strong>PASSO DOPO PASSO</strong>
          </p>
          <div className="clone-welcome-grid">
            <input
              data-student-field="cognome"
              value={student.cognome}
              onChange={e => setStudent({ ...student, cognome: e.target.value })}
              placeholder="Cognome"
              aria-label="Cognome"
              autoComplete="family-name"
            />
            <input
              data-student-field="nome"
              value={student.nome}
              onChange={e => setStudent({ ...student, nome: e.target.value })}
              placeholder="Nome"
              aria-label="Nome"
              autoComplete="given-name"
            />
            <input
              data-student-field="data"
              value={student.data}
              onChange={e => setStudent({ ...student, data: e.target.value })}
              placeholder="Data (es. 31/07/2026)"
              aria-label="Data"
            />
            <input
              data-student-field="classe"
              value={student.classe}
              onChange={e => setStudent({ ...student, classe: e.target.value })}
              placeholder="Classe (es. 2A)"
              aria-label="Classe"
            />
          </div>
          <button
            type="button"
            className="clone-enter"
            disabled={!ready || !student.nome.trim() || !student.cognome.trim()}
            onClick={onEnter}
          >
            ENTRA
          </button>
          {!ready && (
            <p className="clone-session-loading" role="status">
              Preparazione della sessione in corso. Se il messaggio non scompare, ricarica la pagina.
            </p>
          )}
          <details className="clone-privacy">
            <summary>PRIVACY E IA</summary>
            <p>
              Le foto, il dettato, le proporzioni e la scrittura a mano possono essere inviati all’IA per la trascrizione o per preparare le indicazioni. Non includere dati personali nel testo o nelle immagini. Il nome e la classe restano nella sessione del browser.
            </p>
          </details>
        </section>
      </div>
    </div>
  );
}

/** Solo suggerimenti da una lista chiusa: l'IA non può introdurre conti o risposte. */
function approvedCoach(step: Step, tag: string | undefined): string {
  if (tag === 'coefficiente' && /coefficiente|termini|somma|differenza/i.test(step.title)) return 'Controllo anche il segno.';
  if (tag === 'formula' && step.formula) return 'Uso la formula come promemoria.';
  if (tag === 'verifica' && /verifica/i.test(step.title)) return 'Controllo con calma.';
  return '';
}

function localFallbackTag(step: Step): string {
  if (/coefficiente|termini|somma|differenza/i.test(step.title)) return 'coefficiente';
  if (step.formula) return 'formula';
  if (/verifica/i.test(step.title)) return 'verifica';
  return 'calcolo';
}

/** Feedback incoraggiante e orientativo per BES/discalculia, senza mai anticipare la risposta attesa. */
function supportiveWrongFeedback(step: Step, value: string, source: 'keyboard' | 'ink'): string {
  const prefix = source === 'ink' ? `Ho letto «${value.trim()}» dalla lavagna. ` : '';
  if (/delta|discriminante/i.test(step.title)) {
    return `${prefix}Non torna ancora: controlla b² e i segni di −4·a·c (puoi usare la calcolatrice scientifica).`;
  }
  if (/prodotto.*(?:medi|estremi)/i.test(step.title)) {
    return `${prefix}Non torna ancora: controlla la moltiplicazione e i segni (puoi usare la calcolatrice scientifica).`;
  }
  if (step.fractionSum) {
    return `${prefix}Non torna ancora: controlla il denominatore comune e i segni sopra.`;
  }
  return `${prefix}Non torna ancora: riprova con calma controllando i segni e il conto (puoi usare la calcolatrice scientifica).`;
}

function scrollFormulaWithKeyboard(event: React.KeyboardEvent<HTMLDivElement>) {
  const node = event.currentTarget;
  if (node.scrollWidth <= node.clientWidth + 1) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    node.scrollBy({
      left: (event.key === 'ArrowRight' ? 1 : -1) * Math.max(120, node.clientWidth * 0.8),
      behavior: 'auto',
    });
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    node.scrollTo({ left: event.key === 'End' ? node.scrollWidth : 0, behavior: 'auto' });
  }
}

function PreBoxEquationPill({ pill, index }: { pill: PreBoxHighlightPill; index: number }) {
  return (
    <div
      className="clone-context-pill"
      data-testid="pillola-equazione-calcolo"
      role="region"
      tabIndex={0}
      aria-label={`Proporzione aggiornata nel box ${index} con il calcolo da svolgere evidenziato. Se necessario scorri con le frecce della tastiera`}
      onKeyDown={scrollFormulaWithKeyboard}
    >
      <MathFormula latex={pill.highlighted} label={pill.plain} />
    </div>
  );
}

function BlueEquationPill({ latex, index }: { latex: string; index: number }) {
  return (
    <div
      className="clone-blue-pill"
      data-testid="pillola-formula-risolta"
      role="region"
      tabIndex={0}
      aria-label={`Passaggio dopo il box ${index}. Se necessario scorri con le frecce della tastiera`}
      onKeyDown={scrollFormulaWithKeyboard}
    >
      <MathFormula latex={latex} />
    </div>
  );
}

function StepCard({
  step,
  index,
  answer,
  freeMode = false,
  onConfirm,
  onCompleteAll,
  coach,
  original,
  equationProgress,
  preBoxPill,
}: {
  step: ProportionStep;
  index: number;
  answer?: Answer;
  freeMode?: boolean;
  onConfirm: (answer: Answer) => void;
  onCompleteAll: () => void;
  coach?: string;
  original: string;
  equationProgress: string;
  preBoxPill?: PreBoxHighlightPill;
}) {
  const [attempts, setAttempts] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [inkPenaltyRefundable, setInkPenaltyRefundable] = useState(false);

  function check(value: string, source: 'keyboard' | 'ink' = 'keyboard') {
    if (!value.trim()) {
      setInkPenaltyRefundable(false);
      setFeedback('Scrivi prima il risultato del calcolo.');
      return;
    }
    if (freeMode) {
      if (!canAcceptFreeRuleInput(step.ruleSpec, value)) {
        setInkPenaltyRefundable(false);
        setFeedback(
          `${source === 'ink' ? `Ho letto «${value.trim()}» dalla lavagna. ` : ''}${
            step.ruleSpec
              ? 'Controlla la struttura del passaggio scritto (simboli «:», «=» e parentesi).'
              : 'Non riesco a leggere un numero valido: controlla cifre e simboli.'
          }`,
        );
        return;
      }
      setInkPenaltyRefundable(false);
      setFeedback('');
      onConfirm({ value: value.trim(), attempts: 1, revealed: false });
      return;
    }
    if (step.ruleSpec) {
      const ruleRes = validateProportionRuleSpec(step.ruleSpec, value);
      const inkPrefix = source === 'ink' ? `Ho letto «${value.trim()}» dalla lavagna. ` : '';
      if (ruleRes.verdict === 'correct') {
        setInkPenaltyRefundable(false);
        setFeedback('');
        onConfirm({ value: value.trim(), attempts: attempts + 1, revealed });
        return;
      }
      if (ruleRes.verdict === 'incomplete') {
        setInkPenaltyRefundable(false);
        setFeedback(`${inkPrefix}${ruleRes.feedback || 'Completa prima l’applicazione della proprietà richiesta.'}`);
        return;
      }
      if (ruleRes.verdict === 'wrong') {
        setAttempts(n => n + 1);
        setInkPenaltyRefundable(source === 'ink');
        setFeedback(`${inkPrefix}${ruleRes.feedback || supportiveWrongFeedback(step, value, source)}`);
        return;
      }
      setInkPenaltyRefundable(false);
      setFeedback(
        `${inkPrefix}${ruleRes.feedback || 'Non riesco a verificare questa scrittura: controlla parentesi e simboli.'}`,
      );
      return;
    }
    const verdict = step.fractionSum
      ? fractionSumAnswer(value, step.expected)
      : step.kind === 'polynomial'
        ? polynomialAnswer(value, step.expected)
        : step.kind === 'monomial'
          ? monomialAnswer(value, step.expected)
          : step.kind === 'complex'
            ? complexAnswer(value, step.expected)
            : numericAnswer(value, step.expected);
    if (verdict === 'incomplete') {
      setInkPenaltyRefundable(false);
      setFeedback('ESEGUI LE MOLTIPLICAZIONI AL NUMERATORE E SCRIVI UNA SOLA FRAZIONE, ANCHE NON SEMPLIFICATA.');
      return;
    }
    if (verdict === 'correct' && step.requireReduced && !reducedAnswer(value)) {
      setInkPenaltyRefundable(false);
      setFeedback('IL VALORE È EQUIVALENTE: RIDUCI LA FRAZIONE AI MINIMI TERMINI.');
      return;
    }
    if (verdict === 'correct') {
      setInkPenaltyRefundable(false);
      setFeedback('');
      onConfirm({ value, attempts: attempts + 1, revealed });
    } else {
      if (verdict === 'wrong') {
        setAttempts(n => n + 1);
        setInkPenaltyRefundable(source === 'ink');
      } else {
        setInkPenaltyRefundable(false);
      }
      setFeedback(
        verdict === 'wrong'
          ? supportiveWrongFeedback(step, value, source)
          : `${source === 'ink' ? `Ho letto «${value.trim()}» dalla lavagna. ` : ''}Non riesco a verificare questa scrittura: controlla parentesi e simboli.`,
      );
    }
  }

  const title = step.title.replace(/^\d+\s*·\s*/, '');
  const visibleGuides = step.guideBefore ?? [];
  const operation = step.operationLatex || step.formula || equationToLatex(original);
  const progress = equationProgress || equationToLatex(original);
  const correctLatex = answer
    ? step.ruleSpec && answer.value.includes('=')
      ? equationToLatex(answer.value)
      : `${step.solvedLeftLatex || '\\text{Risultato}'}=${equationToLatex(answer.value)}`
    : '';

  return (
    <section className="clone-step-section" id={`step-${index}`}>
      <h3>{title}</h3>
      <div className="clone-step-card" data-box={index}>
        <p className="clone-box-number">BOX {index}</p>
        {preBoxPill && <PreBoxEquationPill pill={preBoxPill} index={index} />}
        {!!visibleGuides.length && (
          <div className="clone-step-guidance" aria-label="Indicazioni per il calcolo">
            {visibleGuides.map((guide, i) => (
              <div className="clone-guidance-item" key={`${i}-${guide.text}`}>
                <p>
                  <BoxInstructionText text={guide.text} />
                </p>
                {guide.latex && (
                  <div
                    className="clone-formula-scroll clone-box-formula"
                    role="region"
                    tabIndex={0}
                    aria-label="Trasformazione della proporzione: scorri se necessario"
                    onKeyDown={scrollFormulaWithKeyboard}
                  >
                    <MathFormula latex={guide.latex} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div
          className="clone-step-operation clone-box-formula"
          data-testid="operazione-box"
          tabIndex={0}
          role="region"
          aria-label={`Operazione del box ${index}: se necessario scorri con le frecce della tastiera`}
          onKeyDown={scrollFormulaWithKeyboard}
        >
          <div className="clone-formula-scroll">
            <MathFormula latex={operation} />
          </div>
        </div>
        {step.formula && step.formula !== operation && (
          <div className="clone-step-formula" tabIndex={0} role="region" aria-label={`Formula del box ${index}: scorri se necessario`}>
            {step.formulaLabel && <span className="clone-formula-label">{step.formulaLabel}</span>}
            <div className="clone-formula-scroll clone-box-formula">
              <MathFormula latex={step.formula} />
            </div>
          </div>
        )}
        <p className="clone-step-prompt">
          <BoxInstructionText text={`${step.prompt}${coach ? ` ${coach}` : ''}`} />
        </p>
        {answer ? (
          freeMode ? (
            <div className="clone-correct-answer clone-recorded-answer">
              <div className="clone-correct-line clone-recorded-line" role="region" aria-label={`Risultato inserito nel box ${index}`}>
                <MathFormula latex={correctLatex} />
              </div>
              <BlueEquationPill latex={progress} index={index} />
              <span className="clone-answer-result clone-recorded-badge">
                RISULTATO REGISTRATO
              </span>
            </div>
          ) : (
            <div className="clone-correct-answer">
              <div className="clone-correct-line" role="region" aria-label={`Risposta verificata del box ${index}`}>
                ✓ <MathFormula latex={correctLatex} />
              </div>
              <BlueEquationPill latex={progress} index={index} />
              <span className="clone-answer-result">
                {answer.autoCompleted
                  ? 'COMPLETATO AUTOMATICAMENTE'
                  : answer.revealed
                    ? 'SOLUZIONE CONSULTATA'
                    : answer.attempts === 1
                      ? 'CORRETTO AL PRIMO TENTATIVO'
                      : `CORRETTO DOPO ${answer.attempts} TENTATIVI`}
              </span>
            </div>
          )
        ) : (
          <Suspense fallback={<p className="clone-small" role="status">PREPARO LA LAVAGNA…</p>}>
            <EquationCanvasAnswer
              index={index}
              expected={step.expected}
              complex={step.kind === 'complex'}
              monomial={step.kind === 'monomial'}
              polynomial={step.kind === 'polynomial'}
              ruleMode={Boolean(step.ruleSpec)}
              inputPlaceholder={step.inputPlaceholder}
              freeMode={freeMode}
              onTry={check}
              onReveal={() => setRevealed(true)}
              onCompleteAll={freeMode ? undefined : onCompleteAll}
              onEdit={() => {
                setInkPenaltyRefundable(false);
                setFeedback('');
              }}
              canRefundInkAttempt={inkPenaltyRefundable}
              onRefundInkAttempt={() => {
                setAttempts(n => Math.max(0, n - 1));
                setInkPenaltyRefundable(false);
                setFeedback('');
              }}
            />
          </Suspense>
        )}
        {feedback && !answer && (
          <p className="clone-feedback" role="status">
            {feedback}
          </p>
        )}
      </div>
    </section>
  );
}

function ScrollableSolution({ latex }: { latex: string }) {
  return (
    <div
      className="clone-formula-scroll"
      data-testid="risultato-scorribile"
      role="region"
      tabIndex={0}
      aria-label="Risultato matematico: se necessario scorri con le frecce della tastiera"
      onKeyDown={scrollFormulaWithKeyboard}
    >
      <MathFormula latex={latex} />
    </div>
  );
}

function FinalSolution({ exercise }: { exercise: ProportionExercise }) {
  if (exercise.note) return <p>{exercise.note}</p>;
  if (exercise.solutionRows?.length) {
    return (
      <div className="clone-final-lines">
        {exercise.solutionRows.map((row, index) => (
          <div className="clone-final-line" key={index}>
            <ScrollableSolution latex={row} />
          </div>
        ))}
      </div>
    );
  }
  const latex = exercise.solutionLatex || exercise.answerLatex.map((s, i) => `x_${i + 1}=${s}`).join('\\qquad ');
  return <ScrollableSolution latex={latex} />;
}

function ExercisePage({
  exercise,
  student,
  answers,
  setAnswers,
  onConfirmStepAnswer,
  feedbackOpen,
  setFeedbackOpen,
  aiStatus,
  onNewExercise,
}: {
  exercise: ProportionExercise;
  student: Student;
  answers: Answer[];
  setAnswers: React.Dispatch<React.SetStateAction<Answer[]>>;
  onConfirmStepAnswer: (index: number, answer: Answer) => void;
  feedbackOpen: boolean;
  setFeedbackOpen: React.Dispatch<React.SetStateAction<boolean>>;
  aiStatus: string;
  onNewExercise: () => void;
}) {
  const [pdfError, setPdfError] = useState('');
  const [destinazioneInvio, setDestinazioneInvio] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_SHARE_EMAIL;
    try {
      const saved = localStorage.getItem(EMAIL_DESTINAZIONE_KEY);
      if (saved && isEmailDestination(saved)) {
        return saved.trim().replace(/^mailto:/i, '').trim();
      }
    } catch {
      /* storage non disponibile */
    }
    return DEFAULT_SHARE_EMAIL;
  });
  const [sendingShare, setSendingShare] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shareReturnOpen, setShareReturnOpen] = useState(false);
  const [pdfPublicUrl, setPdfPublicUrl] = useState<string | null>(null);
  const [localPdfUrl, setLocalPdfUrl] = useState<string | null>(null);
  const [pdfBuiltSig, setPdfBuiltSig] = useState('');
  const localPdfUrlRef = useRef<string | null>(null);
  const equationPills = useMemo(() => buildProportionBluePills(exercise, answers), [exercise, answers]);
  const preBoxPills = useMemo(() => buildProportionPreBoxPills(exercise), [exercise]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const done = answers.length === exercise.steps.length;
  const first = answers.filter(a => a.attempts === 1 && !a.revealed).length;
  const hasAutoCompleted = answers.some(a => a.autoCompleted);
  const stars = answers.length ? Math.round((5 * first) / answers.length) : 0;
  const freeMode = Boolean(exercise.allowWrongAnswers);
  const referenceExercise = useMemo(() => {
    if (!freeMode) return null;
    try {
      return buildProportion(exercise.original, exercise.selectedProperty);
    } catch {
      return null;
    }
  }, [freeMode, exercise.original, exercise.selectedProperty]);

  function completeEntireExercise() {
    setPdfError('');
    setAnswers(previous => {
      const kept = previous.slice(0, exercise.steps.length);
      const rest: Answer[] = exercise.steps.slice(kept.length).map(step => ({
        value: step.expected,
        attempts: 1,
        revealed: true,
        autoCompleted: true,
      }));
      return [...kept, ...rest];
    });
    setFeedbackOpen(true);
  }

  const studentLine = [
    `${student.cognome} ${student.nome}`.trim(),
    student.data,
    student.classe ? `Classe ${student.classe}` : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const pdfName = useMemo(() => {
    const tag = [student.cognome.trim(), student.nome.trim()]
      .filter(Boolean)
      .join('-')
      .replace(/[^a-zA-Z0-9_-]/g, '');
    return tag ? `Proporzione-${tag}.pdf` : 'Proporzione-svolta.pdf';
  }, [student.cognome, student.nome]);

  const currentPdfSig = useMemo(
    () =>
      JSON.stringify({
        student,
        original: exercise.original,
        prop: exercise.selectedProperty,
        free: Boolean(exercise.allowWrongAnswers),
        problemText: exercise.problemText ?? '',
        answers: answers.map(a => `${a.value}|${a.attempts}|${a.revealed ? 1 : 0}|${a.autoCompleted ? 1 : 0}`),
      }),
    [student, exercise.original, exercise.selectedProperty, exercise.allowWrongAnswers, exercise.problemText, answers],
  );

  useEffect(() => {
    localPdfUrlRef.current = localPdfUrl;
  }, [localPdfUrl]);

  useEffect(() => {
    return () => {
      if (localPdfUrlRef.current) {
        URL.revokeObjectURL(localPdfUrlRef.current);
      }
    };
  }, []);

  const updateDestinazione = useCallback((value: string) => {
    const cleaned = value.replace(/\r?\n/g, '');
    setDestinazioneInvio(cleaned);
    setShareError('');
    try {
      const trimmed = cleaned.trim().replace(/^mailto:/i, '').trim();
      if (trimmed && isEmailDestination(trimmed)) {
        localStorage.setItem(EMAIL_DESTINAZIONE_KEY, trimmed);
      } else if (!trimmed) {
        localStorage.removeItem(EMAIL_DESTINAZIONE_KEY);
      }
    } catch {
      /* storage non disponibile */
    }
  }, []);

  const resetDestinazioneDefault = useCallback(() => {
    setDestinazioneInvio(DEFAULT_SHARE_EMAIL);
    setShareError('');
    try {
      localStorage.removeItem(EMAIL_DESTINAZIONE_KEY);
    } catch {
      /* storage non disponibile */
    }
  }, []);

  const isCustomDest =
    destinazioneInvio.trim().toLowerCase() !== '' &&
    destinazioneInvio.trim().toLowerCase() !== DEFAULT_SHARE_EMAIL.toLowerCase();

  const buildShareLinks = useCallback(
    (destRaw: string, directPdfUrl: string | null) => {
      const trimmed = destRaw.trim() || DEFAULT_SHARE_EMAIL;
      const cleanEmail = (isEmailDestination(trimmed) ? trimmed : DEFAULT_SHARE_EMAIL)
        .replace(/^mailto:/i, '')
        .trim();
      const studentName = `${student.cognome} ${student.nome}`.trim();
      const subject = `Proporzione svolta${studentName ? ` — ${studentName}` : ''}${
        student.classe.trim() ? ` (${student.classe.trim()})` : ''
      }`;
      const lines = [
        'Buongiorno,',
        "invio il PDF dello svolgimento preparato con la Calcolatrice metacognitiva per proporzioni.",
        studentLine ? `Studente: ${studentLine}` : '',
        directPdfUrl
          ? `\nLink diretto per aprire e scaricare il PDF:\n${directPdfUrl}`
          : '\n(Allega il file PDF scaricato dalla pagina dell’app.)',
      ].filter(Boolean);
      const body = lines.join('\n');
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        cleanEmail,
      )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      return { gmailUrl, normalizedDest: cleanEmail };
    },
    [student.cognome, student.nome, student.classe, studentLine],
  );

  const shareLinks = useMemo(
    () => buildShareLinks(destinazioneInvio, pdfPublicUrl),
    [buildShareLinks, destinazioneInvio, pdfPublicUrl],
  );

  async function handleDirectSend() {
    if (sendingShare) return;
    setShareError('');
    const targetRaw = destinazioneInvio.trim() || DEFAULT_SHARE_EMAIL;
    if (!destinazioneInvio.trim()) {
      updateDestinazione(DEFAULT_SHARE_EMAIL);
    }
    if (!isEmailDestination(targetRaw)) {
      setShareError(`Inserisci un indirizzo email valido (es. ${DEFAULT_SHARE_EMAIL}).`);
      return;
    }

    const needsRebuild = !pdfPublicUrl || pdfBuiltSig !== currentPdfSig || !localPdfUrl;
    const gmailPopup = needsRebuild ? window.open('about:blank', '_blank') : null;

    setSendingShare(true);
    try {
      let readyPublicUrl = pdfPublicUrl;
      let readyLocalUrl = localPdfUrl;

      if (needsRebuild) {
        const { buildProportionPdfBytes, buildProportionPdfFileName, uint8ArrayToBase64 } = await import(
          '@/lib/proportionPdfDoc'
        );
        const bytes = await buildProportionPdfBytes({ student, exercise, answers });
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const nextBlobUrl = URL.createObjectURL(blob);
        setLocalPdfUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return nextBlobUrl;
        });
        readyLocalUrl = nextBlobUrl;

        readyPublicUrl = null;
        try {
          const res = await aiRequest(
            '/api/share-pdf',
            {
              pdfBase64: uint8ArrayToBase64(bytes),
              fileName: buildProportionPdfFileName(student),
            },
            AbortSignal.timeout(25_000),
          );
          const json = (await res.json().catch(() => ({}))) as { url?: string };
          if (res.ok && typeof json.url === 'string' && json.url.trim()) {
            readyPublicUrl = /^https?:\/\//i.test(json.url)
              ? json.url
              : `${window.location.origin}${json.url.startsWith('/') ? '' : '/'}${json.url}`;
          }
        } catch {
          /* se lo storage cloud non risponde, resta disponibile il PDF locale */
        }

        setPdfPublicUrl(readyPublicUrl);
        setPdfBuiltSig(currentPdfSig);
      }

      if (readyPublicUrl) {
        try {
          await navigator.clipboard.writeText(readyPublicUrl);
        } catch {
          /* clipboard best-effort */
        }
      }

      if (!readyLocalUrl && !readyPublicUrl) {
        throw new Error('Impossibile preparare il PDF per l’invio.');
      }

      setShareReturnOpen(true);
      const { gmailUrl } = buildShareLinks(targetRaw, readyPublicUrl);
      if (gmailPopup && !gmailPopup.closed) {
        gmailPopup.opener = null;
        gmailPopup.location.replace(gmailUrl);
      } else {
        window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      if (gmailPopup && !gmailPopup.closed) {
        gmailPopup.close();
      }
      setShareError(
        err instanceof Error && err.message
          ? err.message
          : 'Non riesco a preparare il PDF per l’email. Riprova tra un momento.',
      );
    } finally {
      setSendingShare(false);
    }
  }

  useEffect(() => {
    if (!answers.length || done || feedbackOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const panel = scrollRef.current;
      const next = document.getElementById(`step-${answers.length + 1}`);
      if (!panel || !next) return;
      const delta = next.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
      panel.scrollTo({ top: panel.scrollTop + delta, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [answers.length, done, feedbackOpen]);

  useEffect(() => {
    if (!feedbackOpen) return;
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    feedbackRef.current?.focus({ preventScroll: true });
  }, [feedbackOpen]);

  return (
    <div
      className="expr-exercise-scroll"
      ref={scrollRef}
      tabIndex={0}
      role="region"
      aria-label={feedbackOpen ? "Esito finale dell'esercizio" : 'Svolgimento della proporzione: area a scorrimento verticale'}
    >
      <main className="clone-exercise-content">
        {!feedbackOpen && <div className="clone-student-header">{studentLine}</div>}
        {feedbackOpen ? (
          <section className="clone-feedback-card" aria-labelledby="titolo-esito-finale">
            <div className="clone-party">
              <PartyPopper size={28} aria-hidden="true" />
            </div>
            <h1 id="titolo-esito-finale" ref={feedbackRef} tabIndex={-1}>
              HAI TERMINATO!
            </h1>
            {freeMode ? (
              <div className="clone-free-summary" data-testid="riepilogo-senza-feedback">
                <p className="clone-feedback-title">SVOLGIMENTO SENZA FEEDBACK IMMEDIATO</p>
                <div className="clone-free-comparison">
                  <div className="clone-free-comparison-block">
                    <span className="clone-free-comparison-label">RISULTATO OTTENUTO DAI TUOI CALCOLI</span>
                    <FinalSolution exercise={exercise} />
                  </div>
                  {referenceExercise && (
                    <div className="clone-free-comparison-block">
                      <span className="clone-free-comparison-label">SOLUZIONE MATEMATICA ESATTA</span>
                      <FinalSolution exercise={referenceExercise} />
                    </div>
                  )}
                </div>
              </div>
            ) : answers.length ? (
              hasAutoCompleted ? (
                <p>Esercizio completato automaticamente: tutto lo svolgimento è pronto nel PDF.</p>
              ) : (
                <>
                  <p className="clone-feedback-title">
                    {stars >= 5 ? 'ECCELLENTE!' : stars >= 4 ? 'OTTIMO LAVORO!' : stars >= 3 ? 'BENE!' : 'CONTINUA A ESERCITARTI!'}
                  </p>
                  <div className="clone-stars" role="img" aria-label={`${stars} stelle su 5`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        size={31}
                        strokeWidth={1.8}
                        fill={i < stars ? '#F7BA20' : 'transparent'}
                        color={i < stars ? '#B87900' : '#8A7D6C'}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p>
                    Risposte giuste al primo colpo: <strong>{first} su {answers.length}</strong>
                  </p>
                </>
              )
            ) : (
              <p>Questo percorso non richiede calcoli aggiuntivi.</p>
            )}
            <button
              type="button"
              className="clone-download"
              onClick={() =>
                setPdfError(
                  openEquationPdf({ student, exercise, answers })
                    ? ''
                    : 'Non riesco ad aprire il PDF. Consenti l’apertura di nuove schede e riprova.',
                )
              }
            >
              <FileDown size={22} aria-hidden="true" /> SCARICA PDF
            </button>
            {pdfError && (
              <p className="clone-feedback" role="alert">
                {pdfError}
              </p>
            )}

            {/* Invio diretto del PDF via email: pulsante + pannello modificabile come in Mappe Matematica e Fisica */}
            <div className="clone-share-block" data-testid="sezione-invio-email-pdf">
              <div className="clone-share-btn-wrap">
                <button
                  type="button"
                  data-testid="direct-send-btn"
                  className="clone-action-main"
                  disabled={sendingShare}
                  onClick={() => void handleDirectSend()}
                >
                  {sendingShare ? (
                    <>
                      <Loader2 className="clone-loading-icon" size={20} aria-hidden="true" />
                      PREPARO E INVIO IL PDF…
                    </>
                  ) : (
                    <>
                      <Mail size={20} aria-hidden="true" />
                      INVIA IL PDF PER EMAIL
                    </>
                  )}
                </button>
              </div>

              {shareError && (
                <p className="clone-feedback" data-testid="errore-invio-email" role="alert">
                  {shareError}
                </p>
              )}

              <details
                data-testid="share-destination-details"
                className="clone-privacy clone-share-details"
                onToggle={() => {
                  window.dispatchEvent(new Event('resize'));
                  window.dispatchEvent(new Event('ascolto:contenuto-cambiato'));
                }}
              >
                <summary data-testid="toggle-share-destination">
                  INDIRIZZO EMAIL DESTINATARIO
                </summary>

                <div className="clone-audio-box clone-share-box">
                  <div className="clone-share-label-row">
                    <label htmlFor="destinazione-invio" className="clone-box-label clone-share-label">
                      <Mail size={18} aria-hidden="true" />
                      <span>INDIRIZZO EMAIL DESTINATARIO</span>
                    </label>

                    {isCustomDest && (
                      <button
                        type="button"
                        data-testid="reset-email-default"
                        onClick={resetDestinazioneDefault}
                        className="clone-share-reset"
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                        <span>RIPRISTINA PREDEFINITO</span>
                      </button>
                    )}
                  </div>

                  <input
                    id="destinazione-invio"
                    data-testid="input-email-destinatario"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={destinazioneInvio}
                    onChange={e => updateDestinazione(e.target.value)}
                    placeholder={DEFAULT_SHARE_EMAIL}
                    aria-label="Indirizzo email destinatario"
                    className="clone-field-input clone-natural"
                  />
                </div>
              </details>
            </div>

            <button type="button" className="clone-review" onClick={() => setFeedbackOpen(false)}>
              RIVEDI I PASSAGGI
            </button>
            <button type="button" className="clone-review" onClick={onNewExercise}>
              NUOVA PROPORZIONE
            </button>
          </section>
        ) : (
          <>
            <div className="clone-total-boxes-banner" data-testid="totale-box-ia" role="status">
              {exercise.initialStepsCount === 1
                ? "L'IA HA COSTRUITO LA PROPORZIONE IN 1 BOX IN TOTALE"
                : `L'IA HA COSTRUITO LA PROPORZIONE IN ${exercise.initialStepsCount} BOX IN TOTALE`}
              {freeMode && exercise.steps.length !== exercise.initialStepsCount
                ? ` · BOX ATTUALI APERTI IN BASE AI TUOI RISULTATI: ${exercise.steps.length}`
                : ''}
            </div>
            {exercise.initialStepsCount > 15 && (
              <div className="clone-box-limit-warning" data-testid="avviso-superamento-15-box" role="alert">
                ATTENZIONE: QUESTO ESERCIZIO HA {exercise.initialStepsCount} BOX (PIÙ DI 15). PER UN PERCORSO PIÙ BREVE USA NUMERI PIÙ PICCOLI, OPPURE PROCEDI CON CALMA UN BOX ALLA VOLTA.
              </div>
            )}
            <h1 className="clone-original-title">
              {exercise.problemText
                ? 'IL PROBLEMA CON PROPORZIONE'
                : exercise.twoUnknowns
                  ? 'LA PROPORZIONE A DUE INCOGNITE'
                  : 'LA PROPORZIONE DA RISOLVERE'}
            </h1>
            <div className="clone-selected-property" data-testid="proprieta-scelta">
              PROPRIETÀ DA APPLICARE: {exercise.selectedPropertyLabel}
            </div>
            {freeMode && (
              <div className="clone-free-mode-pill" data-testid="modalita-senza-feedback">
                MODALITÀ SENZA FEEDBACK IMMEDIATO · AMMETTE ANCHE RISULTATI ERRATI
              </div>
            )}
            {exercise.problemText && (
              <div className="clone-problem-statement-card" data-testid="testo-problema-pagina-3">
                <span className="clone-problem-statement-label">TESTO DELL&apos;ESERCIZIO</span>
                <div>{exercise.problemText}</div>
              </div>
            )}
            <div className="clone-original-equation">
              <div className="clone-formula-scroll">
                <MathFormula latex={equationToLatex(exercise.original)} label={exercise.original} />
              </div>
            </div>
            {aiStatus && (
              <p className="clone-ai-status" role="status">
                {aiStatus}
              </p>
            )}
            <p className="sr-only">
              {answers.length} passaggi completati su {exercise.steps.length}.
            </p>
            <div className="clone-steps">
              {exercise.steps.slice(0, Math.min(exercise.steps.length, answers.length + 1)).map((step, i) => (
                <StepCard
                  key={i}
                  step={step}
                  index={i + 1}
                  answer={answers[i]}
                  freeMode={freeMode}
                  original={exercise.original}
                  equationProgress={equationPills[i]}
                  preBoxPill={preBoxPills[i]}
                  coach={freeMode ? undefined : (step as ProportionStep & { coach?: string }).coach}
                  onConfirm={answer => onConfirmStepAnswer(i, answer)}
                  onCompleteAll={completeEntireExercise}
                />
              ))}
            </div>
            {done && (
              <section className="clone-final">
                <h2>{freeMode ? 'RISULTATO OTTENUTO DAI TUOI CALCOLI' : 'RISULTATO FINALE'}</h2>
                {!!exercise.finalGuide?.length && (
                  <div className="clone-step-guidance" aria-label="Conclusione del percorso">
                    {exercise.finalGuide.map((guide, i) => (
                      <div className="clone-guidance-item" key={`${i}-${guide.text}`}>
                        <p>
                          <BoxInstructionText text={guide.text} />
                        </p>
                        {guide.latex && (
                          <div
                            className="clone-formula-scroll clone-box-formula"
                            role="region"
                            tabIndex={0}
                            aria-label="Trasformazione conclusiva"
                          >
                            <MathFormula latex={guide.latex} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <FinalSolution exercise={exercise} />
                <button type="button" className="clone-button primary" onClick={() => setFeedbackOpen(true)}>
                  CONTINUA
                </button>
              </section>
            )}
            <button type="button" className="clone-button pale clone-bottom-back" onClick={onNewExercise}>
              TORNA ALLA PAGINA 2 (TESTO E PROPRIETÀ)
            </button>
          </>
        )}
      </main>
      <ShareReturnPanel
        open={shareReturnOpen}
        destination={shareLinks.normalizedDest}
        sharePdfUrl={pdfPublicUrl}
        localPdfUrl={localPdfUrl}
        pdfName={pdfName}
        gmailUrl={shareLinks.gmailUrl}
        exerciseLabel={studentLine || undefined}
        onClose={() => setShareReturnOpen(false)}
      />
    </div>
  );
}

function Body() {
  const [page, setPage] = useState<Page>(0);
  const [student, setStudent] = useState<Student>({ nome: '', cognome: '', data: '', classe: '' });
  const [notation, setNotation] = useState('');
  const [explanation, setExplanation] = useState('');
  const [property, setProperty] = useState<ProportionProperty>('fondamentale');
  const [boxModeSelection, setBoxModeSelection] = useState<'' | 'guided' | 'free'>('');
  const allowWrongAnswers = boxModeSelection === 'free';
  const [exercise, setExercise] = useState<ProportionExercise | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [buildBusy, setBuildBusy] = useState(false);
  const [buildError, setBuildError] = useState('');
  const [buildStatus, setBuildStatus] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [loaded, setLoaded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRevision = useRef(0);
  const clearBuildError = useCallback(() => {
    inputRevision.current += 1;
    setBuildError('');
  }, []);
  const inputValue = useCallback(
    (value: string) => {
      setNotation(value);
      clearBuildError();
    },
    [clearBuildError],
  );

  useEffect(() => {
    const draft: Partial<Student> = {};
    for (const field of ['nome', 'cognome', 'data', 'classe'] as const) {
      const input = rootRef.current?.querySelector<HTMLInputElement>(`[data-student-field="${field}"]`);
      if (input?.value) draft[field] = input.value;
    }
    const hasDraft = Object.keys(draft).length > 0;
    try {
      const key = sessionStorageKey();
      if (window.self !== window.top) {
        if (key) sessionStorage.removeItem(key);
        setStudent(restoredStudent(null, draft));
        setLoaded(true);
        return;
      }
      const raw = key ? sessionStorage.getItem(key) : null;
      if (raw) {
        const data = JSON.parse(raw) as {
          page?: Page;
          student?: Student;
          notation?: string;
          explanation?: string;
          property?: ProportionProperty;
          boxModeSelection?: '' | 'guided' | 'free';
          allowWrongAnswers?: boolean;
          exercise?: ProportionExercise;
          answers?: Answer[];
          feedbackOpen?: boolean;
          aiStatus?: string;
        };
        setStudent(restoredStudent(data.student, draft));
        if (typeof data.notation === 'string') setNotation(data.notation);
        if (typeof data.explanation === 'string') setExplanation(data.explanation);
        const savedProp: ProportionProperty = isValidProperty(data.property) ? data.property : 'fondamentale';
        setProperty(savedProp);
        if (data.boxModeSelection === 'guided' || data.boxModeSelection === 'free') {
          setBoxModeSelection(data.boxModeSelection);
        } else if (data.allowWrongAnswers === true) {
          setBoxModeSelection('free');
        } else {
          setBoxModeSelection('');
        }
        let restored = false;
        if (data.exercise?.steps && Array.isArray(data.exercise.steps) && Array.isArray(data.answers)) {
          try {
            const exProp = isValidProperty(data.exercise.selectedProperty) ? data.exercise.selectedProperty : savedProp;
            const exAllowWrong = Boolean(data.exercise.allowWrongAnswers);
            const customVals = data.answers
              .filter((a): a is Answer => Boolean(a && typeof a.value === 'string' && a.value.trim()))
              .map(a => a.value.trim());
            const rebuilt = buildProportion(data.exercise.original, exProp, {
              allowWrongAnswers: exAllowWrong,
              customAnswers: customVals,
              initialStepsCount: data.exercise.initialStepsCount,
              problemText: data.exercise.problemText,
              aiExplanation: data.exercise.aiExplanation,
            });
            const restoredAnswers = restoreNumericAnswers(rebuilt, data.answers);
            setExercise(rebuilt);
            setAnswers(restoredAnswers);
            if (data.feedbackOpen === true && restoredAnswers.length === rebuilt.steps.length) {
              setFeedbackOpen(true);
            }
            restored = true;
          } catch {
            if (data.page === 2) {
              setBuildError('Modifica la proporzione o scegli la proprietà e avvia di nuovo il percorso.');
            }
          }
        }
        if (!hasDraft && data.page === 1) setPage(1);
        if (!hasDraft && data.page === 2) setPage(restored ? 2 : 1);
        if (typeof data.aiStatus === 'string' && data.exercise?.numericPathVersion === PROPORTION_ENGINE_VERSION) {
          setAiStatus(data.aiStatus);
        }
      } else {
        setStudent(restoredStudent(null, draft));
      }
    } catch {
      setStudent(restoredStudent(null, draft));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      const key = sessionStorageKey();
      if (key) {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            page,
            student,
            notation,
            explanation,
            property,
            boxModeSelection,
            allowWrongAnswers,
            exercise,
            answers,
            aiStatus,
            ...(feedbackOpen ? { feedbackOpen: true } : {}),
          }),
        );
      }
    } catch {
      /* lo svolgimento rimane nella pagina */
    }
  }, [loaded, page, student, notation, explanation, property, boxModeSelection, allowWrongAnswers, exercise, answers, feedbackOpen, aiStatus]);

  useEffect(() => {
    if (page !== 0 || window.self !== window.top) return;
    document.documentElement.classList.add('lf-welcome-top');
    return () => document.documentElement.classList.remove('lf-welcome-top');
  }, [page]);

  useEffect(() => {
    if (page === 0 || window.self !== window.top) return;
    const root = document.documentElement;
    const visual = window.visualViewport;
    const update = () => root.style.setProperty('--expr-visible-height', `${Math.floor(visual?.height ?? window.innerHeight)}px`);
    update();
    visual?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    return () => {
      visual?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      root.style.removeProperty('--expr-visible-height');
    };
  }, [page]);

  function startExercise(payload: StartExercisePayload) {
    if (buildBusy) return;
    setBuildError('');
    setBuildStatus('');
    let built: ProportionExercise;
    try {
      built = buildProportion(payload.extractedMath, payload.property, {
        allowWrongAnswers,
        problemText: payload.problemText,
        aiExplanation: payload.explanation,
      });
    } catch (error) {
      setBuildError(error instanceof Error ? error.message : 'Questa proporzione non è ancora verificabile.');
      return;
    }
    // Avvio immediato (<10 ms): il motore deterministico prepara i box e i
    // promemoria coerenti senza attendere una chiamata bloccante al server.
    const readyBuilt: ProportionExercise = {
      ...built,
      steps: built.steps.map(step => ({ ...step, coach: approvedCoach(step, localFallbackTag(step)) })),
    };
    setProperty(payload.property);
    setExplanation(payload.explanation);
    setNotation(payload.rawInput);
    setExercise(readyBuilt);
    setAnswers([]);
    setFeedbackOpen(false);
    setAiStatus('');
    setPage(2);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  return (
    <div
      ref={rootRef}
      className={
        'equation-widget ' +
        (page === 1 ? 'expr-input-frame' : page === 2 ? 'expr-exercise-frame' : 'clone-welcome-frame')
      }
      aria-busy={!loaded}
      data-ready={loaded ? 'true' : 'false'}
    >
      <AccessibilityToolbar page={page} />
      {page === 0 && (
        <Welcome
          student={student}
          setStudent={setStudent}
          ready={loaded}
          onEnter={() => {
            warmAiSession();
            setPage(1);
            setBuildError('');
          }}
        />
      )}
      {page === 1 && (
        <Suspense fallback={<div className="clone-loading" role="status">PREPARO LA LAVAGNA…</div>}>
          <EquationInput
            initialNotation={notation}
            initialExplanation={explanation}
            boxModeSelection={boxModeSelection}
            onBoxModeSelectionChange={value => {
              setBoxModeSelection(value);
              clearBuildError();
            }}
            onNotationChange={inputValue}
            onExplanationChange={value => setExplanation(value)}
            onInputEdit={clearBuildError}
            onStart={payload => void startExercise(payload)}
            onBack={() => {
              clearBuildError();
              setPage(0);
            }}
            buildBusy={buildBusy}
            buildError={buildError}
            buildStatus={buildStatus}
          />
        </Suspense>
      )}
      {page === 2 && exercise && (
        <ExercisePage
          key={`${exercise.original}::${exercise.selectedProperty}::${Boolean(exercise.allowWrongAnswers)}`}
          exercise={exercise}
          student={student}
          answers={answers}
          setAnswers={setAnswers}
          onConfirmStepAnswer={(index, answer) => {
            const currentStep = exercise.steps[index];
            if (!exercise.allowWrongAnswers && !currentStep?.ruleSpec) {
              setAnswers(previous => (previous.length === index ? [...previous, answer] : previous));
              return;
            }
            const nextAnswers = [...answers.slice(0, index), answer];
            try {
              const rebuilt = buildProportion(exercise.original, exercise.selectedProperty, {
                allowWrongAnswers: Boolean(exercise.allowWrongAnswers),
                customAnswers: nextAnswers.map(a => a.value),
                initialStepsCount: exercise.initialStepsCount,
                problemText: exercise.problemText,
                aiExplanation: exercise.aiExplanation,
              });
              const withCoach: ProportionExercise = {
                ...rebuilt,
                steps: rebuilt.steps.map((st, idx) => ({
                  ...st,
                  coach:
                    (exercise.steps[idx] as (ProportionStep & { coach?: string }) | undefined)?.coach ??
                    approvedCoach(st, localFallbackTag(st)),
                })),
              };
              setExercise(withCoach);
              setAnswers(nextAnswers);
            } catch {
              setAnswers(nextAnswers);
            }
          }}
          feedbackOpen={feedbackOpen}
          setFeedbackOpen={setFeedbackOpen}
          aiStatus={aiStatus}
          onNewExercise={() => {
            clearBuildError();
            setFeedbackOpen(false);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

export function EquationClone() {
  useEffect(() => initHeightSync(), []);
  return (
    <AccessibilityProvider>
      <Body />
    </AccessibilityProvider>
  );
}
