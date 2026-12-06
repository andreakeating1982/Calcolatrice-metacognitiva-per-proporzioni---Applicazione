import { useState } from 'react';
import { MathDrawCanvas, type Stroke } from '@/components/MathDrawCanvas';
import { useMathRecognition } from '@/hooks/useMathRecognition';
import { finalizePiece } from '@/lib/recognizePiece';

export function HandInput({ onRecognized }: { onRecognized: (text: string) => void }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [tool, setTool] = useState<'write' | 'erase'>('write');
  const [message, setMessage] = useState('');
  const { recognize, isLoading } = useMathRecognition();
  async function read() {
    if (!strokes.length) { setMessage('Scrivi prima un pezzo nella lavagna.'); return; }
    setMessage('Riconoscimento in corso…');
    const result = await recognize(strokes, 'expression');
    const text = finalizePiece(result, strokes);
    if (!text) { setMessage('Non riesco a leggere questo pezzo: riprova oppure usa la tastiera.'); return; }
    onRecognized(text);
    setStrokes([]);
    setMessage('Pezzo aggiunto. Controlla e correggi la trascrizione.');
  }
  return <section className="draw-section" aria-label="Scrittura a mano">
    <p>Scrivi un pezzo alla volta e premi <b>TRASCRIVI</b>. Controlla sempre quello che viene letto.</p>
    <div className="draw-tools"><button type="button" className="secondary-btn" onClick={() => setTool('write')} aria-pressed={tool==='write'}>✎ Scrivi</button><button type="button" className="secondary-btn" onClick={() => setTool('erase')} aria-pressed={tool==='erase'}>Gomma</button><button type="button" className="secondary-btn" onClick={() => setStrokes([])}>Pulisci</button></div>
    <div className="draw-area"><MathDrawCanvas strokes={strokes} onStrokesChange={setStrokes} tool={tool} /></div>
    <button type="button" className="secondary-btn" onClick={read} disabled={isLoading}>{isLoading ? 'RICONOSCO…' : 'TRASCRIVI IL PEZZO'}</button>
    <p className="small" role="status">{message}</p>
  </section>;
}

