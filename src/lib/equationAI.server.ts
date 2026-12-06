import { env } from 'cloudflare:workers';
import { handwritingPrompt, type InkBias } from '@/lib/handwritingPrompt';
import { normalizePhotoTranscription } from '@/lib/photoTranscription';
import {
  cleanMixedDisplayText,
  containsNarrativeSentences,
  extractProportionFromInput,
  recommendProportionAnalysis,
  resolvePropertyFromText,
} from '@/lib/mixedExercise';
import {
  buildProportion,
  getPropertyInfo,
  parseProportionStructure,
  type ProportionProperty,
} from '@/lib/proporzioni';

/** Solo server: nessun nome dello studente, segreto, immagine o audio viene salvato. */
type Part =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: 'wav' } };

const buckets = new Map<string, { since: number; count: number; active: number }>();
/** Limite per IP e richieste simultanee, locale all'istanza Worker. */
export function enterRateLimit(id: string): (() => void) | null {
  const now = Date.now();
  if (buckets.size > 3000) {
    for (const [key, b] of buckets) {
      if (now - b.since > 120_000 && b.active === 0) buckets.delete(key);
    }
  }
  let b = buckets.get(id);
  if (!b || now - b.since > 60_000) {
    b = { since: now, count: 0, active: 0 };
    buckets.set(id, b);
  }
  if (b.count >= 30 || b.active >= 4) return null;
  b.count++;
  b.active++;
  const bucket = b;
  return () => {
    bucket.active = Math.max(0, bucket.active - 1);
  };
}

async function callModel(
  content: string | Part[],
  timeoutMs = 45_000,
  temperature = 0,
  options?: { model?: string; maxTokens?: number },
): Promise<string> {
  const apiKey = env.EASY_PEASY_API_KEY;
  if (!apiKey) throw new Error('Servizio IA non disponibile.');
  const response = await fetch('https://easy-peasy.ai/api/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify({
      model: options?.model ?? 'gemini-3-flash',
      temperature,
      max_tokens: options?.maxTokens ?? 3000,
      reasoning_effort: 'none',
      messages: [{ role: 'user', content }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error('Servizio IA temporaneamente non disponibile.');
  const payload = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  const text = payload.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) throw new Error('La risposta IA è vuota.');
  return text;
}

/** Percorso rapido per riconoscimento tratti/dettato: usa gemini-2.5-flash
 * (oltre 2x più veloce su immagini brevi) con fallback trasparente a gemini-3-flash. */
async function callFastModel(content: string | Part[], maxTokens = 120, timeoutMs = 14_000): Promise<string> {
  try {
    return await callModel(content, timeoutMs, 0, { model: 'gemini-2.5-flash', maxTokens });
  } catch {
    return await callModel(content, Math.max(timeoutMs, 20_000), 0, { model: 'gemini-3-flash', maxTokens: 3000 });
  }
}

function oneLine(text: string): string {
  return text
    .replace(/^```(?:json|text)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
    .replace(/^["'«]+|["'»]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 1600);
}

const transcriptionRules = `Trascrivi fedelmente TUTTA la PROPORZIONE matematica fino alla fine (compresi tutti i quattro termini e l'eventuale somma o differenza delle due incognite), non risolvere, non calcolare e non semplificare. Nelle proporzioni: "sta a" (oppure "diviso" o il simbolo : o ÷) si scrive SEMPRE con i due punti : (MAI con /); "come" (oppure "uguale") si scrive con =. Esempio: "tre sta a x come sei sta a otto" diventa 3:x=6:8; "aperta tonda dodici meno x chiusa tonda sta a x come cinque sta a uno" diventa (12-x):x=5:1. Se ci sono due incognite con una seconda condizione (es. "x sta a y come tre sta a cinque con x più y uguale ventiquattro" o "punto e virgola x meno y uguale sedici"), separa le due uguaglianze con ; senza parole: x:y=3:5;x+y=24. Conserva esattamente tutte le lettere pronunciate o viste (x, y, z, a, b...): non sostituirle. Usa + e -, * per moltiplicare, / SOLO per le frazioni ("fratto", "mezzi/terzi/quarti..." o linea di frazione orizzontale), ^ per gli esponenti, sqrt(...) per la radice quadrata, parentesi per i gruppi composti, virgola per i decimali. Non inventare né cancellare simboli, cifre o parentesi. Se un simbolo è incerto usa ?. Rispondi SOLO con la notazione matematica lineare, senza spiegazioni o risultato.`;

const mixedPhotoPrompt = [
  'Leggi attentamente questa fotografia di un esercizio sulle proporzioni (può contenere solo una proporzione numerica/algebrica oppure un problema con frasi in italiano e formule matematiche).',
  'Trascrivi in modo fedele TUTTO il testo in italiano e TUTTE le formule effettivamente visibili parola per parola, senza omettere né riassumere alcuna frase e mantenendo lo stesso ordine e le andate a capo.',
  'Nelle parti matematiche NON usare LaTeX (niente \\frac, \\left, $): scrivi i rapporti della proporzione e le divisioni in riga con i due punti : (MAI con /), usa la barra / SOLO per le frazioni con linea di frazione (racchiudendo tra parentesi numeratori o denominatori composti, es. (5/3 - x) : x = (1/2 + y) : y), usa * per la moltiplicazione, ^ per le potenze e sqrt(...) per le radici quadrate.',
  'Non risolvere mai l’esercizio e non aggiungere calcoli. Restituisci esclusivamente JSON valido nella forma {"text":"trascrizione fedele integrale"}.',
].join(' ');

export async function parseSpoken(spoken: string): Promise<string> {
  const result = await callFastModel(`${transcriptionRules}\nTesto dettato: ${spoken}\nNotazione:`, 200, 15_000);
  return oneLine(result).replace(/\s/g, '');
}

export async function transcribeImage(
  image: string,
  kind: 'photo' | 'ink' = 'photo',
  bias: InkBias = 'cifra',
): Promise<string> {
  if (kind === 'ink') {
    const maxTokens = bias === 'equazione' || bias === 'polinomio' ? 200 : 80;
    const result = await callFastModel(
      [
        { type: 'text', text: handwritingPrompt(bias) },
        { type: 'image_url', image_url: { url: image } },
      ],
      maxTokens,
      14_000,
    );
    return oneLine(result).replace(/\s/g, '');
  }

  const raw = await callModel(
    [
      { type: 'text', text: mixedPhotoPrompt },
      { type: 'image_url', image_url: { url: image } },
    ],
    60_000,
  );
  const clean = raw.trim().replace(/^```(?:json|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
  let extractedText = clean;
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(clean.slice(start, end + 1)) as { text?: unknown };
      if (typeof parsed.text === 'string') extractedText = parsed.text.trim();
    } catch {
      /* fallback al testo grezzo pulito */
    }
  }
  if (!extractedText) throw new Error('La foto non contiene testo o formule riconoscibili.');
  if (containsNarrativeSentences(extractedText)) {
    return cleanMixedDisplayText(extractedText);
  }
  return normalizePhotoTranscription(extractedText);
}

/** Verifica PCM WAV mono: non inviare silenzio all'IA, che potrebbe inventare. */
export function wavIsSilent(base64: string): boolean {
  try {
    const raw = atob(base64);
    if (raw.length < 44 || raw.slice(0, 4) !== 'RIFF' || raw.slice(8, 12) !== 'WAVE') return true;
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const tag = String.fromCharCode(...bytes.subarray(pos, pos + 4));
      const size = view.getUint32(pos + 4, true);
      if (tag === 'data') {
        for (let i = pos + 8; i + 1 < Math.min(pos + 8 + size, bytes.length); i += 2) {
          if (Math.abs(view.getInt16(i, true)) > 120) return false;
        }
        return true;
      }
      pos += 8 + size + (size % 2);
    }
    return true;
  } catch {
    return true;
  }
}

export async function transcribeAudio(wavBase64: string): Promise<{ spoken: string }> {
  const spoken = oneLine(
    await callFastModel(
      [
        {
          type: 'text',
          text: 'Trascrivi fedelmente soltanto quanto registrato dal microfono in italiano, parola per parola e senza commenti, aggiunte o risoluzioni matematiche.',
        },
        { type: 'input_audio', input_audio: { data: wavBase64, format: 'wav' } },
      ],
      400,
      25_000,
    ),
  );
  if (!spoken) throw new Error('Non ho sentito nulla: riprova vicino al microfono.');
  return { spoken };
}

const VALID_PROPERTIES = new Set<ProportionProperty>([
  'fondamentale',
  'invertire',
  'permutare',
  'comporre',
  'scomporre',
]);

export type SuggestPropertyResult = {
  extractedMath: string;
  property: ProportionProperty;
  description: string;
};

/** Analizza il testo o la proporzione inserita nella seconda pagina (anche mista frasi + numeri)
 * e propone un testo breve e modificabile che indica il tipo di esercizio e quale proprietà
 * tra le 5 della tabella è più indicato applicare, senza mai anticipare la soluzione. */
export async function suggestProportionExplanation(
  sourceText: string,
  userNotes?: string,
): Promise<SuggestPropertyResult> {
  let localSuggestion: ReturnType<typeof recommendProportionAnalysis> | null = null;
  try {
    localSuggestion = recommendProportionAnalysis(sourceText);
  } catch {
    localSuggestion = null;
  }

  const prompt = [
    'Sei un docente di sostegno esperto di matematica inclusiva per alunni con DSA e disabilità intellettiva grave.',
    'Analizza l’esercizio (una proporzione oppure un problema con testo della vita quotidiana, es. torte/uova, spesa, chilometri, ripartizioni).',
    'Compiti:',
    '1) Estrai o imposta in "extractedMath" la proporzione più semplice possibile in notazione lineare con i numeri dati (usa : per i rapporti, / per le frazioni, * per moltiplicare; es. "2:6=4:x" per un problema diretto, oppure "x:y=3:5;x+y=24" se ci sono due incognite). Non inventare né cambiare i numeri dati.',
    '2) Scegli in "property" UNA SOLA proprietà tra: "fondamentale", "invertire", "permutare", "comporre", "scomporre", preferendo sempre il percorso più corto e con meno box (entro 15 box).',
    localSuggestion
      ? `Nota verificata: proporzione "${localSuggestion.extractedMath}", proprietà consigliata "${localSuggestion.recommendedProperty}" (${getPropertyInfo(localSuggestion.recommendedProperty).tableName}), salvo diversa indicazione nelle note dell’utente.`
      : '',
    '3) Scrivi in "description" 2 frasi BREVI e SEMPLICISSIME in italiano facile da leggere (massimo 45 parole, parole concrete, niente elenchi) che dicano di che esercizio si tratta e nominino chiaramente la proprietà scelta ("proprietà fondamentale", "proprietà del comporre", "proprietà dello scomporre", "proprietà dell\'invertire" o "proprietà del permutare").',
    'REGOLA TASSATIVA: NON fare conti e NON scrivere MAI il risultato finale o il valore di x o y.',
    userNotes?.trim()
      ? `Indicazioni già scritte dall’utente da rispettare: """${userNotes.trim().slice(0, 600)}"""`
      : '',
    'Rispondi SOLO con JSON valido: {"extractedMath":"...","property":"...","description":"..."}.',
    'ESERCIZIO:',
    '"""',
    sourceText.slice(0, 2500),
    '"""',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const raw = await callFastModel(prompt, 350, 14_000);
    const clean = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const parsed = JSON.parse(clean.slice(start, end + 1)) as {
        extractedMath?: unknown;
        property?: unknown;
        description?: unknown;
      };

      // Il motore matematico resta l'autorità sui numeri: se l'estrattore deterministico ha trovato la formula, usiamo quella!
      let finalMath = localSuggestion?.extractedMath ?? '';
      if (!finalMath && typeof parsed.extractedMath === 'string' && parsed.extractedMath.trim()) {
        const aiMath = extractProportionFromInput(parsed.extractedMath.trim()).canonicalMath;
        parseProportionStructure(aiMath);
        finalMath = aiMath;
      }
      if (!finalMath) {
        throw new Error('Impossibile individuare una proporzione valida nel testo inserito.');
      }

      const rawProp = typeof parsed.property === 'string' ? (parsed.property.trim().toLowerCase() as ProportionProperty) : null;
      let finalProp: ProportionProperty =
        rawProp && VALID_PROPERTIES.has(rawProp)
          ? rawProp
          : localSuggestion?.recommendedProperty ?? 'fondamentale';

      let description = typeof parsed.description === 'string' ? parsed.description.trim().replace(/\s+/g, ' ') : '';
      // Difesa anti-spoiler DSA: rimuove eventuali frasi che anticipano un risultato finale
      description = description
        .replace(/[^.?!]*\b(?:il risultato [eè]|la soluzione [eè]|quindi\s+[xy]\s*=|si ottiene\s+[xy]\s*=|servono\s+\d+|costano\s+\d+)[^.?!]*[.?!]?/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (description) {
        const detectedInText = resolvePropertyFromText(description, finalProp);
        finalProp = detectedInText;
      }

      // Verifichiamo che il motore riesca a costruire la proporzione con finalProp
      try {
        buildProportion(finalMath, finalProp);
      } catch {
        finalProp = localSuggestion?.recommendedProperty ?? 'fondamentale';
        buildProportion(finalMath, finalProp);
      }

      if (!description || description.length < 15) {
        description =
          localSuggestion?.explanation ??
          `Si tratta di una proporzione risolvibile passo dopo passo. È più indicato applicare la ${getPropertyInfo(finalProp).tableName.toLowerCase()}.`;
      } else if (resolvePropertyFromText(description, finalProp) !== finalProp) {
        description = `${description.replace(/\.*$/, '')}. È indicato applicare la ${getPropertyInfo(finalProp).tableName.toLowerCase()}.`;
      }

      return {
        extractedMath: finalMath,
        property: finalProp,
        description: description.slice(0, 800),
      };
    }
  } catch (err) {
    if (localSuggestion) {
      return {
        extractedMath: localSuggestion.extractedMath,
        property: localSuggestion.recommendedProperty,
        description: localSuggestion.explanation,
      };
    }
    throw err instanceof Error ? err : new Error('Non riesco ad analizzare l’esercizio.');
  }

  if (localSuggestion) {
    return {
      extractedMath: localSuggestion.extractedMath,
      property: localSuggestion.recommendedProperty,
      description: localSuggestion.explanation,
    };
  }
  throw new Error('Impossibile individuare una proporzione valida nel testo inserito.');
}

export type SafeStep = { title: string; prompt: string; formula?: string; kind: 'number' | 'choice' };
/** L'IA propone solo una classificazione didattica. Nessuna risposta attesa è inviata.
 * La UI accetta solo etichette predefinite e il motore matematico resta l'autorità. */
export async function reviewSteps(equation: string, steps: SafeStep[]): Promise<string[]> {
  const prompt = `Sei un assistente didattico. Il motore ha già preparato questa equazione e i passi. Per ogni passo scegli una SOLA etichetta adatta tra: coefficiente, formula, verifica, scelta, calcolo. Rispondi ESCLUSIVAMENTE come JSON {"tags":["..."]}, una etichetta per ogni passo e nello stesso ordine. Non calcolare né scrivere risultati.\nEquazione: ${equation}\nPassi: ${JSON.stringify(steps)}`;
  const answer = await callModel(prompt, 30_000);
  const match = answer.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Revisione IA non disponibile.');
  const data = JSON.parse(match[0]) as { tags?: unknown };
  if (!Array.isArray(data.tags) || data.tags.length !== steps.length) throw new Error('Revisione IA non valida.');
  const valid = new Set(['coefficiente', 'formula', 'verifica', 'scelta', 'calcolo']);
  return data.tags.map(tag => (typeof tag === 'string' && valid.has(tag.toLowerCase()) ? tag.toLowerCase() : 'calcolo'));
}
