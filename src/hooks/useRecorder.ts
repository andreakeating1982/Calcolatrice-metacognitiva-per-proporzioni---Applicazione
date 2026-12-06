/**
 * useRecorder.ts — registrazione vocale dal microfono per DETTATURA VOCALE.
 *
 * Registra con MediaRecorder direttamente nel browser, converte la
 * registrazione in WAV PCM 16 kHz mono in memoria (senza fetch su blob: URL,
 * così funziona anche con CSP restrittive e in iframe) e la invia a
 * /api/ai/audio, restituendo la sola trascrizione letteraria fedele di quanto
 * registrato dal microfono.
 *
 * La registrazione si ferma da sola dopo MAX_RECORDING_SECONDS (20 s) e avvia
 * automaticamente la trascrizione pubblicando il risultato in `autoResult`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { aiRequest } from "@/lib/aiRequest";

export interface TranscribeResult {
  spoken: string;
}

/** Durata massima di una singola registrazione, in secondi */
export const MAX_RECORDING_SECONDS = 20;

/** Converte un Blob audio in WAV (PCM 16-bit mono a 16 kHz); null se non supportato */
async function blobToWav(blob: Blob, sampleRate = 16000): Promise<Blob | null> {
  if (!blob.size) return null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx || typeof OfflineAudioContext === "undefined") return null;
    const arr = await blob.arrayBuffer();
    if (!arr.byteLength) return null;
    const ctx = new Ctx();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(arr.slice(0));
    } finally {
      await ctx.close().catch(() => undefined);
    }
    const frameCount = Math.max(1, Math.ceil(Math.min(decoded.duration, 60) * sampleRate));
    const offline = new OfflineAudioContext(1, frameCount, sampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return bufferToWavBlob(rendered);
  } catch {
    return null;
  }
}

function bufferToWavBlob(buf: AudioBuffer): Blob {
  const channel = buf.getChannelData(0);
  const bytesPer = 2;
  const data = new DataView(new ArrayBuffer(44 + channel.length * bytesPer));
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) data.setUint8(off, s.charCodeAt(i)), off++;
  };
  writeStr(0, "RIFF");
  data.setUint32(4, 36 + channel.length * bytesPer, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, buf.sampleRate, true);
  data.setUint32(28, buf.sampleRate * bytesPer, true);
  data.setUint16(32, bytesPer, true);
  data.setUint16(34, 16, true);
  writeStr(36, "data");
  data.setUint32(40, channel.length * bytesPer, true);
  for (let i = 0; i < channel.length; i++) {
    const s = Math.max(-1, Math.min(1, channel[i]));
    data.setInt16(44 + i * bytesPer, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}

export function useRecorder() {
  const [requesting, setRequesting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [autoResult, setAutoResult] = useState<TranscribeResult | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<(() => Promise<void>) | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (recorderRef.current?.state === "recording" || requesting) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Questo browser non consente la registrazione dal microfono.");
      return;
    }
    setRequesting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg", ""];
      const mime =
        types.find((t) => t === "" || (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(t))) ?? "";
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => setRecording(false);
      recorderRef.current = rec;
      streamRef.current = stream;
      rec.start(250);
      setRecording(true);

      setElapsed(0);
      clearTimer();
      const t0 = Date.now();
      timerRef.current = window.setInterval(() => {
        const s = Math.min(MAX_RECORDING_SECONDS, Math.floor((Date.now() - t0) / 1000));
        setElapsed(s);
        if (s >= MAX_RECORDING_SECONDS) {
          clearTimer();
          void autoStopRef.current?.();
        }
      }, 250);
    } catch {
      setError(
        "Non riesco ad accedere al microfono. Consenti il permesso nel browser (oppure apri l'app in una scheda separata se la cornice blocca il microfono) e riprova.",
      );
      stopStream();
    } finally {
      setRequesting(false);
    }
  }, [requesting, stopStream, clearTimer]);

  /** Invia un WAV già pronto a /api/ai/audio (JSON base64) e restituisce la trascrizione letteraria */
  const sendWavForTranscription = useCallback(async (wav: Blob): Promise<TranscribeResult | null> => {
    setTranscribing(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error("Lettura dell'audio non riuscita."));
        fr.readAsDataURL(wav);
      });
      const res = await aiRequest("/api/ai/audio", { audio: dataUrl }, AbortSignal.timeout(90_000));
      const json = (await res.json().catch(() => ({}))) as {
        spoken?: string;
        error?: string;
      };
      const spokenText = typeof json.spoken === "string" ? json.spoken.trim() : "";
      if (!res.ok || !spokenText) {
        throw new Error(json.error ?? `Trascrizione fallita (${res.status})`);
      }
      return { spoken: spokenText };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Trascrizione non riuscita. Riprova.");
      return null;
    } finally {
      setTranscribing(false);
    }
  }, []);

  const stopAndTranscribe = useCallback(async (): Promise<TranscribeResult | null> => {
    clearTimer();
    const rec = recorderRef.current;
    if (!rec) return null;
    recorderRef.current = null;

    let raw: Blob;
    if (rec.state === "inactive") {
      raw = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
    } else {
      const done = new Promise<Blob>((resolve) => {
        const prev = rec.onstop;
        rec.onstop = (ev: Event) => {
          prev?.call(rec, ev);
          resolve(new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" }));
        };
      });
      try {
        if (rec.state === "recording") rec.requestData();
      } catch {
        /* requestData opzionale su alcuni browser */
      }
      rec.stop();
      raw = await done;
    }
    setRecording(false);
    setElapsed(0);
    stopStream();

    if (!raw.size) {
      setError("Registrazione troppo breve o vuota: tieni attivo il microfono mentre parli e riprova.");
      return null;
    }

    const wav = await blobToWav(raw);
    if (!wav) {
      setError("Non riesco a elaborare la registrazione audio: riprova a dettare.");
      return null;
    }
    return sendWavForTranscription(wav);
  }, [stopStream, clearTimer, sendWavForTranscription]);

  const autoStop = useCallback(async (): Promise<void> => {
    const res = await stopAndTranscribe();
    if (res) setAutoResult(res);
  }, [stopAndTranscribe]);

  useEffect(() => {
    autoStopRef.current = autoStop;
  }, [autoStop]);

  useEffect(
    () => () => {
      clearTimer();
      try {
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      } catch {
        /* già fermo */
      }
      stopStream();
    },
    [clearTimer, stopStream],
  );

  const reset = useCallback(() => {
    clearTimer();
    try {
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    } catch {
      /* non registrava */
    }
    stopStream();
    recorderRef.current = null;
    chunksRef.current = [];
    setRequesting(false);
    setRecording(false);
    setTranscribing(false);
    setElapsed(0);
    setError(null);
    setAutoResult(null);
  }, [stopStream, clearTimer]);

  return {
    requesting,
    recording,
    transcribing,
    elapsed,
    maxSeconds: MAX_RECORDING_SECONDS,
    error,
    autoResult,
    start,
    stopAndTranscribe,
    reset,
    setError,
  };
}
