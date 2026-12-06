import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, LoaderCircle, Mic, RefreshCw, Trash2, Upload } from 'lucide-react';
import { MathDrawCanvas, type Stroke } from '@/components/MathDrawCanvas';
import { CropDialog } from '@/components/CropDialog';
import { useMathRecognition } from '@/hooks/useMathRecognition';
import { useRecorder } from '@/hooks/useRecorder';
import { finalizePiece } from '@/lib/recognizePiece';
import { normalizeHandwritingEquation, prefetchHandwritingWithAi, readHandwritingWithAi } from '@/lib/handwritingInk';
import { equationToLatex, MathFormula } from '@/components/EquationMath';
import { aiRequest, warmAiSession } from '@/lib/aiRequest';
import { photoNeedsSystemCorrection } from '@/lib/photoTranscription';
import {
  cleanMixedDisplayText,
  containsNarrativeSentences,
  extractProportionFromInput,
  getPropertyInfo,
  hasProportionExerciseInText,
  recommendProportionAnalysis,
  resolvePropertyFromText,
} from '@/lib/mixedExercise';
import { buildProportion, type ProportionProperty } from '@/lib/proporzioni';

export type StartExercisePayload = {
  rawInput: string;
  extractedMath: string;
  property: ProportionProperty;
  explanation: string;
  problemText?: string;
};

type ProposalStatus = 'idle' | 'waiting' | 'loading' | 'ready' | 'review' | 'error';
const BOX_MODE_OPTIONS = [
  { value: '', label: 'SELEZIONA MODALITÀ DI SVOLGIMENTO' },
  { value: 'guided', label: 'CON FEEDBACK IMMEDIATO SUI BOX' },
  { value: 'free', label: 'SENZA FEEDBACK IMMEDIATO (RISPOSTE LIBERE)' },
] as const;
const BOX_MODE_LABEL = BOX_MODE_OPTIONS[0].label;

async function imageData(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(4, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Immagine non disponibile');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    bitmap.close();
  }
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export default function EquationInput({
  initialNotation,
  initialExplanation,
  boxModeSelection,
  onBoxModeSelectionChange,
  onNotationChange,
  onExplanationChange,
  onInputEdit,
  onStart,
  onBack,
  buildBusy,
  buildError,
  buildStatus,
}: {
  initialNotation: string;
  initialExplanation: string;
  boxModeSelection: '' | 'guided' | 'free';
  onBoxModeSelectionChange: (value: '' | 'guided' | 'free') => void;
  onNotationChange: (text: string) => void;
  onExplanationChange: (text: string) => void;
  onInputEdit: () => void;
  onStart: (payload: StartExercisePayload) => void;
  onBack: () => void;
  buildBusy: boolean;
  buildError: string;
  buildStatus: string;
}) {
  const [sourceText, setSourceText] = useState<string>(() => initialNotation);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [eraser, setEraser] = useState(false);
  const [ready, setReady] = useState(false);
  const [pieceBusy, setPieceBusy] = useState(false);
  const [pieceError, setPieceError] = useState('');
  const [audioPanel, setAudioPanel] = useState(false);
  const [spoken, setSpoken] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [FallbackMenu, setFallbackMenu] = useState<typeof import('./BoxModeMenuFallback').default | null>(null);
  useEffect(() => {
    if (window.CSS?.supports('appearance: base-select') && window.CSS.supports('selector(::picker(select))')) return;
    let active = true;
    // Nessun JS aggiuntivo per il picker personalizzabile. Il select resta funzionante anche durante il caricamento del fallback.
    import('./BoxModeMenuFallback').then(({ default: Menu }) => { if (active) setFallbackMenu(() => Menu); })
      .catch(() => { /* Connessione interrotta: resta disponibile il select nativo. */ });
    return () => { active = false; };
  }, []);

  // Stato della proposta IA editabile (stile Lingue Facili)
  const [explanation, setExplanation] = useState<string>(() => initialExplanation);
  const [proposalStatus, setProposalStatus] = useState<ProposalStatus>(() =>
    initialNotation.trim() && initialExplanation.trim() ? 'ready' : 'idle',
  );
  const [pendingProposal, setPendingProposal] = useState('');
  const [aiSuggestedMath, setAiSuggestedMath] = useState('');
  const [aiRecommendedProp, setAiRecommendedProp] = useState<ProportionProperty>('fondamentale');
  const [proposalRetryTick, setProposalRetryTick] = useState(0);

  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const sourceTextareaRef = useRef<HTMLTextAreaElement>(null);
  const proposalTextareaRef = useRef<HTMLTextAreaElement>(null);
  const spokenTextareaRef = useRef<HTMLTextAreaElement>(null);
  const seenAuto = useRef<{ spoken: string } | null>(null);

  const explanationRef = useRef(explanation);
  explanationRef.current = explanation;
  const userEditedProposalRef = useRef(Boolean(initialExplanation.trim()));
  const proposalRevRef = useRef(0);
  const forceAiProposalRef = useRef(false);
  const completedSourceKeyRef = useRef(
    initialNotation.trim() && initialExplanation.trim() ? initialNotation.trim() : '',
  );
  const lastMathSignatureRef = useRef('');

  const { recognize, isLoading } = useMathRecognition();
  const audio = useRecorder();

  const micBlockedInFrame = useMemo(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    try {
      if (window.top === window.self) return false;
      const doc = document as Document & {
        permissionsPolicy?: { allowsFeature: (name: string) => boolean };
        featurePolicy?: { allowsFeature: (name: string) => boolean };
      };
      const policy = doc.permissionsPolicy ?? doc.featurePolicy;
      return policy ? !policy.allowsFeature('microphone') : false;
    } catch {
      return false;
    }
  }, []);

  const effectiveSource = useMemo(() => {
    if (sourceText.trim()) return sourceText;
    if (audioPanel && spoken.trim()) return spoken.trim();
    return sourceText;
  }, [sourceText, audioPanel, spoken]);

  useEffect(() => {
    // Pre-riscalda la sessione anonima IA appena si apre Pagina 2
    // così il primo riconoscimento a mano o dettato è subito pronto.
    warmAiSession();
  }, []);

  useEffect(() => {
    onNotationChange(sourceText);
  }, [sourceText, onNotationChange]);

  useEffect(() => {
    onExplanationChange(explanation);
  }, [explanation, onExplanationChange]);

  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  // Analisi deterministica istantanea sul testo corrente (quando già forma una proporzione valida)
  const localAnalysis = useMemo(() => {
    const trimmed = effectiveSource.trim();
    if (!trimmed) return null;
    try {
      return recommendProportionAnalysis(trimmed);
    } catch {
      return null;
    }
  }, [effectiveSource]);

  useEffect(() => {
    const nextSig = localAnalysis?.extractedMath ?? '';
    if (nextSig && lastMathSignatureRef.current && nextSig !== lastMathSignatureRef.current) {
      // L'utente ha cambiato la proporzione: consentiamo all'IA di aggiornare il suggerimento
      userEditedProposalRef.current = false;
    }
    if (nextSig) {
      lastMathSignatureRef.current = nextSig;
    }
  }, [localAnalysis?.extractedMath]);

  const showLavagna3 = useMemo(() => {
    const trimmed = sourceText.trim();
    if (!trimmed) return false;
    if (localAnalysis || aiSuggestedMath) return true;
    return hasProportionExerciseInText(trimmed);
  }, [sourceText, localAnalysis, aiSuggestedMath]);

  // Adatta automaticamente l'altezza delle textarea (Lavagna 2, Lavagna 3 e specchietto dettatura) su desktop e mobile
  useEffect(() => {
    const el = sourceTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(124, el.scrollHeight + 4)}px`;
  }, [sourceText]);

  useEffect(() => {
    const el = proposalTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(118, el.scrollHeight + 4)}px`;
  }, [explanation, showLavagna3]);

  useEffect(() => {
    const el = spokenTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(76, el.scrollHeight + 4)}px`;
  }, [spoken, audioPanel]);

  const pausedForInput =
    buildBusy || pieceBusy || photoBusy || !!photoUrl || audio.requesting || audio.recording || audio.transcribing;

  // Hook automatico: appena l'utente scrive una proporzione o un problema nella Lavagna 2,
  // prepara subito la Lavagna 3. Quando il motore locale riconosce già la proporzione
  // risponde istantaneamente (0 ms, senza bloccare CONFERMA ESERCIZIO); per i problemi
  // puramente testuali (es. vita quotidiana) o su clic di RIGENERA PROPOSTA IA interroga l'IA veloce.
  useEffect(() => {
    const trimmed = effectiveSource.trim();
    if (!trimmed || !showLavagna3) {
      setProposalStatus('idle');
      setPendingProposal('');
      forceAiProposalRef.current = false;
      if (!trimmed) {
        setAiSuggestedMath('');
        completedSourceKeyRef.current = '';
        userEditedProposalRef.current = false;
        if (explanationRef.current) {
          setExplanation('');
        }
      }
      return;
    }
    if (pausedForInput) return;

    const forceAi = forceAiProposalRef.current;
    if (!forceAi && completedSourceKeyRef.current === trimmed && explanationRef.current.trim()) {
      return;
    }

    // Percorso istantaneo (0 ms): se il motore locale ha già estratto esattamente
    // la proporzione e non è stata chiesta la rigenerazione IA esplicita, popola
    // subito la Lavagna 3 con una spiegazione breve e chiara per DSA.
    if (!forceAi && localAnalysis) {
      completedSourceKeyRef.current = trimmed;
      setAiSuggestedMath(localAnalysis.extractedMath);
      setAiRecommendedProp(localAnalysis.recommendedProperty);
      if (!userEditedProposalRef.current || !explanationRef.current.trim()) {
        setExplanation(localAnalysis.explanation);
      }
      setPendingProposal('');
      setProposalStatus('ready');
      return;
    }

    let cancelled = false;
    // Evita di mostrare anteprima o suggerimento stantii dell'esercizio precedente
    // mentre l'IA analizza il nuovo problema testuale.
    if (completedSourceKeyRef.current !== trimmed) {
      setAiSuggestedMath('');
      if (!userEditedProposalRef.current && explanationRef.current) {
        setExplanation('');
      }
    }
    setPendingProposal('');
    setProposalStatus('waiting');

    const timer = window.setTimeout(() => {
      forceAiProposalRef.current = false;
      const snapshotRev = proposalRevRef.current;
      const notes = userEditedProposalRef.current ? explanationRef.current.trim() : undefined;
      setProposalStatus('loading');

      void (async () => {
        try {
          const res = await aiRequest(
            '/api/ai/proponi-proprieta',
            { text: trimmed, ...(notes ? { notes } : {}) },
            AbortSignal.timeout(20_000),
          );
          const json = (await res.json()) as {
            extractedMath?: string;
            property?: ProportionProperty;
            description?: string;
            error?: string;
          };
          if (!res.ok || !json.description || !json.extractedMath || !json.property) {
            throw new Error(json.error || 'Proposta IA non disponibile.');
          }
          if (cancelled) return;
          completedSourceKeyRef.current = trimmed;
          setAiSuggestedMath(json.extractedMath);
          setAiRecommendedProp(json.property);

          if (proposalRevRef.current !== snapshotRev && explanationRef.current.trim()) {
            setPendingProposal(json.description.trim());
            setProposalStatus('review');
            return;
          }
          userEditedProposalRef.current = false;
          setExplanation(json.description.trim());
          setProposalStatus('ready');
        } catch {
          if (cancelled) return;
          // Fallback deterministico immediato: se il motore riconosce la proporzione, propone comunque il testo!
          if (localAnalysis) {
            completedSourceKeyRef.current = trimmed;
            setAiSuggestedMath(localAnalysis.extractedMath);
            setAiRecommendedProp(localAnalysis.recommendedProperty);
            if (proposalRevRef.current === snapshotRev || !explanationRef.current.trim()) {
              setExplanation(localAnalysis.explanation);
              setProposalStatus('ready');
            } else {
              setPendingProposal(localAnalysis.explanation);
              setProposalStatus('review');
            }
          } else {
            setProposalStatus('error');
          }
        }
      })();
    }, forceAi ? 40 : 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveSource, showLavagna3, localAnalysis, pausedForInput, proposalRetryTick]);

  const setManualExplanation = useCallback((value: string) => {
    userEditedProposalRef.current = true;
    proposalRevRef.current += 1;
    setExplanation(value);
  }, []);

  const regenerateProposal = useCallback(() => {
    forceAiProposalRef.current = true;
    completedSourceKeyRef.current = '';
    userEditedProposalRef.current = false;
    proposalRevRef.current += 1;
    setPendingProposal('');
    setProposalRetryTick(n => n + 1);
  }, []);

  const applyPendingProposal = useCallback(() => {
    if (!pendingProposal) return;
    userEditedProposalRef.current = false;
    proposalRevRef.current += 1;
    setExplanation(pendingProposal);
    setPendingProposal('');
    setProposalStatus('ready');
  }, [pendingProposal]);

  const choosePhoto = useCallback((file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPieceError('Scegli una foto JPG, PNG o WEBP.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      setPieceError('La foto è troppo grande: scegli un file inferiore a 18 MB.');
      return;
    }
    setPieceError('');
    setNotice('');
    setPhotoUrl(URL.createObjectURL(file));
  }, []);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find(x => x.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) {
        event.preventDefault();
        choosePhoto(file);
      }
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [choosePhoto]);

  function appendToExerciseText(addition: string, asMathPiece = false) {
    const clean = addition.trim();
    if (!clean) return;
    setSourceText(prev => {
      if (!prev.trim()) return clean;
      if (asMathPiece && !containsNarrativeSentences(prev) && !containsNarrativeSentences(clean)) {
        return `${prev}${clean}`;
      }
      return `${prev.trim()}\n${clean}`;
    });
    onInputEdit();
  }

  async function addHand() {
    if (!strokes.length || pieceBusy) return;
    setPieceBusy(true);
    setPieceError('');
    setNotice('');
    try {
      const ai = await readHandwritingWithAi(strokes, 'equazione');
      let raw = '';
      let usedLocal = false;
      if (ai.status === 'ok') raw = normalizeHandwritingEquation(ai.text);
      else if (ai.status === 'uncertain') {
        throw new Error('Non riesco a leggere con sicurezza il pezzo. Riprova oppure usa la tastiera.');
      } else {
        usedLocal = true;
        setNotice('IA non disponibile: uso il riconoscimento locale.');
        raw = normalizeHandwritingEquation(finalizePiece(await recognize(strokes, 'expression'), strokes));
      }
      if (!raw || raw.includes('?')) {
        throw new Error('Non riesco a leggere il pezzo. Riprova oppure usa la tastiera.');
      }
      appendToExerciseText(raw, true);
      setStrokes([]);
      setEraser(false);
      if (usedLocal) {
        setPieceError(
          'IA non disponibile: ho usato il riconoscimento locale. Controlla e, se necessario, correggi il testo sotto.',
        );
      }
      setNotice('Pezzo aggiunto al testo dell’esercizio.');
    } catch (error) {
      setPieceError(error instanceof Error ? error.message : 'Riconoscimento non disponibile.');
    } finally {
      setPieceBusy(false);
    }
  }

  async function readPhoto(file: File) {
    setPhotoUrl(null);
    setPhotoBusy(true);
    setPieceError('');
    setNotice('LETTURA DELLA FOTO IN CORSO…');
    try {
      const image = await imageData(file);
      const res = await aiRequest('/api/ai/transcribe', { image, kind: 'photo' }, AbortSignal.timeout(90_000));
      const json = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !json.text) throw new Error(json.error || 'L’IA non riesce a leggere la foto. Riprova.');
      const result = json.text.trim();
      if (!result) throw new Error('Non riesco a leggere la foto. Riprova o usa la tastiera.');
      appendToExerciseText(result, false);
      if (!containsNarrativeSentences(result) && photoNeedsSystemCorrection(result)) {
        setPieceError(
          'Controlla la foto nel riquadro del testo: separa la proporzione dalla somma o differenza con un punto e virgola (;).',
        );
      }
      setNotice('Foto trascritta: controlla il testo dell’esercizio e la proposta dell’IA.');
    } catch (error) {
      setPieceError(error instanceof Error ? error.message : 'Non riesco a leggere la foto.');
      setNotice('');
    } finally {
      setPhotoBusy(false);
    }
  }

  const appendAudio = useCallback(
    (result: { spoken: string }) => {
      const recorded = result.spoken.trim();
      if (!recorded) return;
      setSpoken(previous => (previous.trim() ? `${previous.trim()} ${recorded}` : recorded));
      onInputEdit();
      setNotice('Audio registrato e trascritto nello specchietto della trascrizione letteraria.');
    },
    [onInputEdit],
  );

  useEffect(() => {
    const result = audio.autoResult;
    if (!result) {
      seenAuto.current = null;
      return;
    }
    if (seenAuto.current !== result) {
      seenAuto.current = result;
      appendAudio(result);
    }
  }, [audio.autoResult, appendAudio]);

  async function toggleMicrophone() {
    if (audio.requesting || audio.transcribing) return;
    if (audio.recording) {
      const result = await audio.stopAndTranscribe();
      if (result) appendAudio(result);
    } else {
      await audio.start();
    }
  }

  function insertSpokenIntoExercise() {
    if (!spoken.trim()) return;
    appendToExerciseText(spoken, false);
    setSpoken('');
    setAudioPanel(false);
    audio.reset();
    setNotice('Trascrizione inserita nel testo dell’esercizio.');
    setPieceError('');
  }

  const fallbackProp = localAnalysis?.recommendedProperty ?? aiRecommendedProp;
  const activeProperty = useMemo(
    () => resolvePropertyFromText(explanation, fallbackProp),
    [explanation, fallbackProp],
  );
  const activePropInfo = getPropertyInfo(activeProperty);

  const previewCanonicalMath = localAnalysis?.extractedMath ?? aiSuggestedMath;
  const estimatedBoxCount = useMemo(() => {
    if (!previewCanonicalMath) return null;
    try {
      return buildProportion(previewCanonicalMath, activeProperty).steps.length;
    } catch {
      return null;
    }
  }, [previewCanonicalMath, activeProperty]);
  const proposalBusy = proposalStatus === 'waiting' || proposalStatus === 'loading';
  const busy = buildBusy || pieceBusy || photoBusy || audio.requesting || audio.recording || audio.transcribing;

  function handleConfirmAndProceed() {
    const rawTrimmed = effectiveSource.trim();
    if (!rawTrimmed || busy || proposalBusy) return;
    setPieceError('');

    let finalMath = localAnalysis?.extractedMath || aiSuggestedMath || '';
    let problemText = localAnalysis?.problemText;

    if (!finalMath) {
      try {
        const extracted = extractProportionFromInput(rawTrimmed);
        finalMath = extracted.canonicalMath;
        problemText = extracted.problemText;
      } catch (err) {
        setPieceError(
          err instanceof Error
            ? err.message
            : 'Controlla il testo dell’esercizio: non riesco a individuare una proporzione valida.',
        );
        return;
      }
    } else if (!problemText && containsNarrativeSentences(rawTrimmed)) {
      problemText = cleanMixedDisplayText(rawTrimmed);
    }

    const finalExplanation =
      explanation.trim() ||
      localAnalysis?.explanation ||
      `Applico la ${activePropInfo.tableName.toLowerCase()}.`;

    const chosenProp = resolvePropertyFromText(finalExplanation, fallbackProp);

    onStart({
      rawInput: rawTrimmed,
      extractedMath: finalMath,
      property: chosenProp,
      explanation: finalExplanation,
      problemText,
    });
  }

  const canProceedToPage3 = Boolean(effectiveSource.trim()) && !busy && !proposalBusy;

  return (
    <div
      className="expr-input-page paper-grain"
      role="region"
      tabIndex={0}
      aria-label="Inserimento della proporzione o del problema: area a scorrimento verticale"
    >
      <header className="clone-input-header">
        <button type="button" className="clone-back" onClick={onBack}>
          INDIETRO
        </button>
      </header>
      <main className="clone-input-content">
        <h1 className="clone-input-title">SCRIVI LA PROPORZIONE O IL PROBLEMA</h1>

            {/* Lavagna 1: Scrittura a mano delle formule */}
            <section
              className="clone-piece-editor"
              data-testid="lavagna-1-scrittura"
              aria-labelledby="label-lavagna-scrittura-mano"
            >
              <h2 id="label-lavagna-scrittura-mano" className="clone-piece-label">
                DISEGNA A MANO LE FORMULE (DITO, PENNA O MOUSE)
              </h2>
              <div className="clone-piece-canvas">
                <MathDrawCanvas
                  strokes={strokes}
                  onStrokesChange={s => {
                    setStrokes(s);
                    setPieceError('');
                    setNotice('');
                    onInputEdit();
                  }}
                  tool={eraser ? 'erase' : 'write'}
                  hideWatermark
                  onReady={() => setReady(true)}
                  className="border-0 rounded-none"
                  disabled={pieceBusy || isLoading}
                />
              </div>
              <div className="clone-piece-actions">
                <button
                  type="button"
                  className="clone-button primary add-piece"
                  onPointerEnter={() => {
                    if (strokes.length && !pieceBusy) prefetchHandwritingWithAi(strokes, 'equazione');
                  }}
                  onPointerDown={() => {
                    if (strokes.length && !pieceBusy) prefetchHandwritingWithAi(strokes, 'equazione');
                  }}
                  onClick={() => void addHand()}
                  disabled={!strokes.length || pieceBusy || !ready}
                >
                  {pieceBusy ? 'RICONOSCIMENTO…' : 'AGGIUNGI PEZZO ALL’ESERCIZIO'}
                </button>
                <div className="clone-piece-minor">
                  <button
                    type="button"
                    className="clone-button pale"
                    aria-pressed={eraser}
                    onClick={() => setEraser(v => !v)}
                    disabled={pieceBusy || (!strokes.length && !eraser)}
                  >
                    {eraser ? '✕ GOMMA' : 'GOMMA'}
                  </button>
                  <button
                    type="button"
                    className="clone-button pale"
                    onClick={() => {
                      setStrokes([]);
                      setEraser(false);
                      setPieceError('');
                    }}
                    disabled={pieceBusy || !strokes.length}
                  >
                    CANCELLA
                  </button>
                </div>
              </div>
            </section>

            {/* Lavagna 2: subito sotto la lavagna della scrittura a mano, stessa ampiezza */}
            <section
              className="clone-domain clone-board-wide clone-mixed-source-box"
              aria-labelledby="label-testo-esercizio"
              data-testid="sezione-testo-esercizio"
            >
              <label id="label-testo-esercizio" htmlFor="testo-esercizio" className="clone-domain-heading">
                SCRIVI DA TASTIERA PROPORZIONI O PROBLEMI CON TESTO
              </label>
              <textarea
                ref={sourceTextareaRef}
                id="testo-esercizio"
                data-testid="testo-esercizio"
                className="clone-mixed-textarea"
                rows={5}
                value={sourceText}
                disabled={busy}
                onChange={e => {
                  setSourceText(e.target.value);
                  setPieceError('');
                  onInputEdit();
                }}
                placeholder={
                  'Esempi semplici:\n• 3 : x = 6 : 8\n• Per fare 2 torte servono 6 uova. Quante uova servono per 4 torte?\n• x : y = 3 : 5; x + y = 24'
                }
              />
              <div className="clone-mixed-meta">
                <span>{countWords(effectiveSource)} parole</span>
                <div className="clone-mixed-meta-right">
                  <a
                    className="clone-keyboard-guide"
                    href="/guida-notazioni-matematiche.pdf"
                    download="Guida alla conversione delle notazioni matematiche - Calcolatrice metacognitiva per proporzioni.pdf"
                  >
                    ▸ GUIDA NOTAZIONI DA TASTIERA
                  </a>
                  {sourceText.trim().length > 0 && (
                    <button
                      type="button"
                      className="clone-button pale compact"
                      disabled={busy}
                      onClick={() => {
                        setSourceText('');
                        setExplanation('');
                        setPieceError('');
                        onInputEdit();
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" /> SVUOTA
                    </button>
                  )}
                </div>
              </div>

              {photoBusy && (
                <div className="clone-proposal-loading" role="status" aria-live="polite">
                  <div className="clone-build-status-message">
                    <LoaderCircle className="clone-loading-icon" size={16} aria-hidden="true" />
                    <span>Sto leggendo il testo e le formule dalla foto…</span>
                  </div>
                  <div className="clone-build-progress" aria-hidden="true">
                    <div />
                  </div>
                </div>
              )}

              {previewCanonicalMath && (
                <div
                  className="clone-extracted-preview"
                  role="status"
                  aria-live="polite"
                  data-testid="anteprima-proporzione-estratta"
                >
                  <span className="clone-extracted-preview-label">PROPORZIONE INDIVIDUATA NELL&apos;ESERCIZIO</span>
                  <div className="clone-formula-scroll">
                    <MathFormula latex={equationToLatex(previewCanonicalMath)} label={previewCanonicalMath} />
                  </div>
                </div>
              )}

              {estimatedBoxCount !== null && estimatedBoxCount > 15 && (
                <div className="clone-box-limit-warning" data-testid="avviso-superamento-15-box-pagina-2" role="alert">
                  ATTENZIONE: QUESTA PROPORZIONE RICHIEDE {estimatedBoxCount} BOX (PIÙ DI 15). PER ALLEGGERIRE IL LAVORO PUOI SEMPLIFICARE I NUMERI PRIMA DI INIZIARE.
                </div>
              )}
            </section>

            {/* Lavagna 3: compare solo quando nella Lavagna 2 è scritto un problema o un esercizio alfanumerico con proporzioni, stessa ampiezza */}
            {showLavagna3 && (
              <section
                className="clone-domain clone-board-wide clone-ai-proposal-box"
                aria-labelledby="titolo-proposta-ia"
                data-testid="riquadro-proposta-ia"
              >
                <label id="titolo-proposta-ia" htmlFor="proposta-ia-proprieta" className="clone-domain-heading">
                  SUGGERIMENTO DELL&apos;IA SU ESERCIZIO E PROPRIETÀ DA APPLICARE
                </label>

                <textarea
                  ref={proposalTextareaRef}
                  id="proposta-ia-proprieta"
                  data-testid="proposta-ia-proprieta"
                  className="clone-proposal-textarea"
                  rows={5}
                  value={explanation}
                  disabled={busy}
                  onChange={e => setManualExplanation(e.target.value)}
                  placeholder="Scrivi o acquisisci prima la proporzione o il problema: qui comparirà automaticamente il suggerimento modificabile dell'IA."
                />

                {proposalBusy ? (
                  <div className="clone-proposal-loading" role="status" aria-live="polite">
                    <div className="clone-build-status-message">
                      <LoaderCircle className="clone-loading-icon" size={16} aria-hidden="true" />
                      <span>L’IA sta analizzando l’esercizio e scegliendo la proprietà più indicata…</span>
                    </div>
                    <div className="clone-build-progress" aria-hidden="true">
                      <div />
                    </div>
                  </div>
                ) : (
                  proposalStatus !== 'idle' && (
                    <p className="clone-proposal-status" role="status" aria-live="polite">
                      {proposalStatus === 'ready'
                        ? 'Suggerimento pronto: se va bene puoi procedere, altrimenti modifica il testo qui sopra.'
                        : proposalStatus === 'review'
                          ? 'Hai modificato il testo mentre l’IA lavorava: le tue modifiche sono state conservate.'
                          : proposalStatus === 'error'
                            ? 'Completa la proporzione nel testo dell’esercizio oppure riprova il suggerimento dell’IA.'
                            : ''}
                    </p>
                  )
                )}

                <div className="clone-proposal-actions">
                  {proposalStatus === 'review' && pendingProposal && (
                    <button
                      type="button"
                      className="clone-button primary compact"
                      disabled={busy}
                      onClick={applyPendingProposal}
                    >
                      USA LA PROPOSTA DELL&apos;IA
                    </button>
                  )}
                  <button
                    type="button"
                    className="clone-button pale compact"
                    disabled={busy || proposalBusy}
                    onClick={regenerateProposal}
                  >
                    <RefreshCw size={14} aria-hidden="true" /> RIGENERA PROPOSTA IA
                  </button>
                </div>
              </section>
            )}

        {(pieceError || (!audioPanel && audio.error) || buildError) && (
          <div className="clone-input-error" role="alert">
            {pieceError || audio.error || buildError}
          </div>
        )}
        {notice && (
          <p className="sr-only" role="status">
            {notice}
          </p>
        )}

        <div className="clone-input-buttons">
          <button
            type="button"
            className="clone-action-main"
            data-testid="pulsante-dettatura-vocale"
            aria-expanded={audioPanel}
            aria-controls="pannello-audio"
            onClick={() => {
              audio.reset();
              setAudioPanel(v => !v);
              setPieceError('');
              setNotice('');
              onInputEdit();
            }}
          >
            <Mic size={16} aria-hidden="true" />
            {audioPanel ? 'CHIUDI DETTATURA VOCALE' : 'DETTATURA VOCALE'}
          </button>

          {audioPanel && (
            <section
              className="clone-audio-panel"
              id="pannello-audio"
              data-testid="pannello-dettatura-vocale"
              aria-label="Dettatura vocale"
            >
              <div className="clone-mic-row">
                <button
                  type="button"
                  data-testid="pulsante-microfono"
                  className={'clone-mic ' + (audio.recording ? 'recording' : '')}
                  aria-pressed={audio.recording}
                  aria-label={audio.recording ? 'Ferma la registrazione e trascrivi' : 'Inizia a registrare dal microfono'}
                  disabled={audio.requesting || audio.transcribing}
                  onClick={() => void toggleMicrophone()}
                >
                  <Mic size={28} aria-hidden="true" />
                </button>
                <div>
                  <p role="status">
                    {audio.requesting
                      ? 'ATTENDO IL PERMESSO DEL MICROFONO…'
                      : audio.transcribing
                        ? 'L’IA STA TRASCRIVENDO IL DETTATO…'
                        : audio.recording
                          ? 'REGISTRAZIONE IN CORSO: PARLA NEL MICROFONO, POI RIPREMI PER TERMINARE'
                          : 'PREMI IL MICROFONO, DETTA L’ESERCIZIO E RIPREMI QUANDO HAI FINITO'}
                  </p>
                  {audio.recording && (
                    <p className="clone-small">
                      {audio.elapsed} s / {audio.maxSeconds} s — poi la registrazione si ferma da sola
                    </p>
                  )}
                </div>
              </div>

              {audio.error && (
                <div className="clone-input-error" data-testid="errore-microfono" role="alert">
                  {audio.error}
                </div>
              )}

              {micBlockedInFrame && (
                <p className="clone-mic-frame-warning" role="alert">
                  Il microfono è bloccato dai permessi della cornice esterna.{' '}
                  <a href={typeof window !== 'undefined' ? window.location.href : '/'} target="_blank" rel="noopener noreferrer">
                    Apri l’app in una nuova scheda
                  </a>{' '}
                  per usare la dettatura vocale.
                </p>
              )}

              <div className="clone-audio-box" data-testid="box-trascrizione-letteraria">
                <label htmlFor="trascrizione-letteraria-microfono" className="clone-box-label">
                  TRASCRIZIONE LETTERARIA
                </label>
                <textarea
                  ref={spokenTextareaRef}
                  id="trascrizione-letteraria-microfono"
                  data-testid="trascrizione-letteraria"
                  className="clone-spoken-readonly"
                  aria-label="Trascrizione letteraria di quanto registrato dal microfono"
                  readOnly
                  rows={3}
                  value={spoken}
                  placeholder="Qui comparirà quanto registrato dal microfono."
                />
                <div className="clone-audio-actions">
                  <button
                    type="button"
                    data-testid="inserisci-dettato"
                    className="clone-button primary compact"
                    disabled={!spoken.trim() || audio.recording || audio.transcribing}
                    onClick={insertSpokenIntoExercise}
                  >
                    ✓ INSERISCI NELL’ESERCIZIO
                  </button>
                  <button
                    type="button"
                    data-testid="cancella-dettato"
                    className="clone-button danger compact"
                    disabled={(!spoken.trim() && !audio.error) || audio.recording || audio.transcribing}
                    onClick={() => {
                      audio.reset();
                      setSpoken('');
                      setPieceError('');
                      setNotice('');
                      onInputEdit();
                    }}
                  >
                    CANCELLA
                  </button>
                </div>
              </div>
            </section>
          )}

          <button
            type="button"
            className="clone-action-main"
            disabled={photoBusy}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera size={16} aria-hidden="true" />
            {photoBusy ? 'LETTURA DELLA FOTO…' : 'SCATTA UNA FOTO'}
          </button>
          <button
            type="button"
            className="clone-action-main"
            data-testid="pulsante-carica-foto"
            disabled={photoBusy}
            onClick={() => uploadRef.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            CARICA UNA FOTO
          </button>

          <div className="clone-mode-control" data-testid="sezione-modalita-box">
            {FallbackMenu ? (
              <FallbackMenu value={boxModeSelection} onChange={onBoxModeSelectionChange} disabled={busy} options={BOX_MODE_OPTIONS} />
            ) : (
              <>
                <select
                  id="modalita-svolgimento-select"
                  data-testid="select-modalita-box"
                  className="clone-mode-select"
                  aria-label={BOX_MODE_LABEL}
                  aria-describedby={boxModeSelection ? 'modalita-nota' : undefined}
                  value={boxModeSelection}
                  disabled={busy}
                  onChange={e => onBoxModeSelectionChange(e.target.value as '' | 'guided' | 'free')}
                >
                  {BOX_MODE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <span className="clone-action-main" aria-hidden="true">
                  <ChevronDown size={16} aria-hidden="true" /><span>{BOX_MODE_LABEL}</span>
                </span>
              </>
            )}
          </div>
          {boxModeSelection !== '' && (
            <p id="modalita-nota" data-testid="spiegazione-modalita-box" className="clone-mode-explanation">
              {boxModeSelection === 'free' ? (
                <>
                  <strong>Svolgimento autonomo:</strong> l’app non mostra subito se il conto è giusto o sbagliato e
                  prosegue con i risultati che inserisci.
                </>
              ) : (
                <>
                  <strong>Svolgimento guidato:</strong> l’app controlla subito ogni box prima di passare al
                  successivo.
                </>
              )}
            </p>
          )}

          {/* Pulsante finale CONFERMA ESERCIZIO: stessa ampiezza degli altri tasti e colore leggermente più scuro */}
          <button
            type="button"
            className="clone-action-main clone-confirm-exercise"
            data-testid="vai-pagina-3"
            disabled={!canProceedToPage3}
            onClick={handleConfirmAndProceed}
          >
            CONFERMA ESERCIZIO
          </button>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={e => {
            choosePhoto(e.target.files?.[0]);
            e.currentTarget.value = '';
          }}
        />
        <input
          ref={uploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={e => {
            choosePhoto(e.target.files?.[0]);
            e.currentTarget.value = '';
          }}
        />
        <CropDialog open={!!photoUrl} imageUrl={photoUrl} onConfirm={f => void readPhoto(f)} onClose={() => setPhotoUrl(null)} />

        {buildBusy && (
          <div className="clone-build-status" role="status" aria-live="polite">
            <span className="clone-build-status-title">L&apos;IA STA COSTRUENDO L&apos;ESERCIZIO</span>
            <div className="clone-build-status-message">
              <LoaderCircle className="clone-loading-icon" size={16} aria-hidden="true" />
              <span>{buildStatus || 'PREPARO E VERIFICO IL PERCORSO…'}</span>
            </div>
            <div className="clone-build-progress" aria-hidden="true">
              <div />
            </div>
          </div>
        )}

        <a
          className="clone-scope-download"
          href="/tipologie-supportate-e-limiti.pdf"
          download="Tipologie supportate e limiti - Calcolatrice metacognitiva per proporzioni.pdf"
          aria-label="Scarica il PDF: tipologie supportate e limiti"
        >
          <span className="clone-scope-marker" aria-hidden="true">
            ▸
          </span>
          <span>TIPOLOGIE SUPPORTATE E LIMITI</span>
        </a>
      </main>
    </div>
  );
}
