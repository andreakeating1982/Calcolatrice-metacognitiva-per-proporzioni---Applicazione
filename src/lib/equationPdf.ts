import katex from 'katex';
import { equationToLatex } from '@/lib/equationNotationLatex';
import { schoolMonomialNotation } from '@/lib/schoolMonomialNotation';
import { buildProportion, buildProportionBluePills, type ProportionExercise } from '@/lib/proporzioni';

export type PdfStudent = { nome: string; cognome: string; data: string; classe: string };
export type PdfAnswer = { value: string; attempts: number; revealed: boolean; autoCompleted?: boolean };

type PdfInput = { student: PdfStudent; exercise: ProportionExercise; answers: PdfAnswer[] };

/** I dati digitati dallo studente non devono mai diventare markup eseguibile. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mathHtml(latex: string): string {
  try {
    return katex.renderToString(schoolMonomialNotation(latex), {
      displayMode: true,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<span>${escapeHtml(latex)}</span>`;
  }
}

function initialProportionPdfLatex(original: string): string {
  const parts = original
    .split(';')
    .map(p => p.trim())
    .filter(Boolean);
  if (parts.length === 2) {
    return `${equationToLatex(parts[0])} \\quad \\text{con} \\quad ${equationToLatex(parts[1])}`;
  }
  return equationToLatex(original);
}

/** Il quaderno contiene il testo dell'esercizio (oppure la proporzione iniziale
 * quando non è un problema testuale) seguito dalle pillole blu già confermate,
 * senza intestazioni sulle proprietà/conteggio box IA e senza riquadro di spiegazione IA. */
function rowsOfWork(exercise: ProportionExercise, answers: PdfAnswer[]): string {
  const rows: string[] = exercise.problemText
    ? [
        `<div class="pdf-testo-problema"><strong>TESTO DELL’ESERCIZIO:</strong><br>${escapeHtml(exercise.problemText).replace(/\n/g, '<br>')}</div>`,
      ]
    : [`<div class="pdf-riga pdf-prima-riga">${mathHtml(initialProportionPdfLatex(exercise.original))}</div>`];
  const pills = buildProportionBluePills(exercise, answers);
  exercise.steps.slice(0, answers.length).forEach((_step, index) => {
    if (!answers[index]) return;
    const latex = pills[index];
    if (latex) {
      rows.push(`<div class="pdf-riga" data-pdf-box="${index + 1}">${mathHtml(latex)}</div>`);
    }
  });
  return rows.join('');
}

/** HTML autonomo come il PDF di riferimento: OpenDyslexic e KaTeX locali. */
export function buildEquationPdfHtml({ student, exercise, answers }: PdfInput, origin: string): string {
  const safeOrigin = new URL('/', origin).href;
  const completedAnswers = answers.slice(0, exercise.steps.length);
  const complete = completedAnswers.length === exercise.steps.length;
  const first = completedAnswers.filter(a => a.attempts === 1 && !a.revealed).length;
  const hasAutoCompleted = completedAnswers.some(a => a.autoCompleted);
  const fields: string[] = [];
  const name = [student.cognome.trim(), student.nome.trim()].filter(Boolean).join(' ');
  if (name) fields.push(`<span class="pdf-studente-nome">${escapeHtml(name)}</span>`);
  if (student.classe.trim()) fields.push(`<span>Classe ${escapeHtml(student.classe.trim())}</span>`);
  if (student.data.trim()) fields.push(`<span>${escapeHtml(student.data.trim())}</span>`);
  const statistics = exercise.allowWrongAnswers
    ? `<div class="pdf-primo-colpo">Modalità senza feedback immediato · Box svolti: <strong>${completedAnswers.length}</strong></div>`
    : complete && completedAnswers.length && !hasAutoCompleted
      ? `<div class="pdf-primo-colpo">Risposte giuste al primo colpo: <strong>${first} su ${completedAnswers.length}</strong></div>`
      : '';
  const header =
    fields.length || statistics
      ? `<header class="pdf-intestazione"><div class="pdf-dati-studente">${fields.join(' ')}</div>${statistics}</header>`
      : '';

  const renderExerciseSolutionBlock = (ex: ProportionExercise): string => {
    const solution = ex.solutionLatex || ex.answerLatex.map((s, i) => `x_${i + 1}=${s}`).join('\\qquad ');
    return ex.note
      ? `<div class="pdf-risultato-testo">${escapeHtml(ex.note)}</div>`
      : ex.solutionRows?.length
        ? ex.solutionRows.map(row => `<div class="pdf-risultato-formula">${mathHtml(row)}</div>`).join('')
        : `<div class="pdf-risultato-formula">${mathHtml(solution)}</div>`;
  };

  let final = '';
  if (complete) {
    if (exercise.allowWrongAnswers) {
      let refBlock = '';
      try {
        const refEx = buildProportion(exercise.original, exercise.selectedProperty);
        refBlock = `<div class="pdf-risultato-titolo" style="margin-top:14px">SOLUZIONE MATEMATICA DI RIFERIMENTO</div>${renderExerciseSolutionBlock(refEx)}`;
      } catch {
        refBlock = '';
      }
      final = `<section class="pdf-risultato"><div class="pdf-risultato-titolo">RISULTATO FINALE OTTENUTO DAI CALCOLI INSERITI</div>${renderExerciseSolutionBlock(exercise)}${refBlock}</section>`;
    } else {
      final = `<section class="pdf-risultato"><div class="pdf-risultato-titolo">RISULTATO FINALE</div>${renderExerciseSolutionBlock(exercise)}</section>`;
    }
  }

  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><base href="${escapeHtml(safeOrigin)}"><title>Proporzione svolta — Calcolatrice metacognitiva per proporzioni</title>
<link rel="stylesheet" href="katex/katex.min.css" data-pdf-katex>
<style>
@font-face{font-family:OpenDyslexic;src:url('fonts/OpenDyslexic-Regular-v2.woff2') format('woff2');font-weight:400;font-style:normal}
@font-face{font-family:OpenDyslexic;src:url('fonts/OpenDyslexic-Bold-v2.woff2') format('woff2');font-weight:700;font-style:normal}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:OpenDyslexic,'Cambria Math',Cambria,serif;color:#1a1a1a;background:#fff;padding:12px 18px;max-width:100%;margin:0 auto;text-align:center;line-height:1.65}
.pdf-intestazione{margin-bottom:18px;padding-bottom:10px;border-bottom:1px solid #E5E0D8;font-size:14pt;line-height:1.5;break-inside:avoid;page-break-inside:avoid}
.pdf-dati-studente{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:4px 18px}
.pdf-dati-studente>span{min-width:0;max-width:100%;overflow-wrap:anywhere}
.pdf-studente-nome{font-weight:700}
.pdf-primo-colpo{margin-top:6px}
.pdf-testo-problema{margin:10px auto 6px;padding:10px 14px;border:1px solid #E5D8C9;border-radius:10px;background:#FAF8F5;font-size:11.5pt;line-height:1.55;text-align:left;break-inside:avoid;page-break-inside:avoid}
.pdf-riga{margin:10px 0;break-inside:avoid;page-break-inside:avoid;color:#1a1a1a}
.pdf-prima-riga{margin-top:12px}
.pdf-risultato{margin-top:18px;color:#8B4513;font-weight:700}
.pdf-risultato-titolo{font-size:17px;break-after:avoid;page-break-after:avoid}
.pdf-risultato-formula,.pdf-risultato-testo{margin-top:6px;break-inside:avoid;page-break-inside:avoid}
.katex{font-size:1.3em}
.katex-display{margin:0}
.katex-display>.katex{display:inline-block;max-width:none;white-space:nowrap}
@media print{body{padding:0}@page{size:A4;margin-top:1.8cm;margin-bottom:2.2cm;margin-left:2cm;margin-right:2cm}}
</style>
<style id="pdf-numeri-pagina" media="print">@page{@bottom-center{content:counter(page);font-family:OpenDyslexic,'Cambria Math',Cambria,serif;font-size:11pt;color:#1a1a1a;vertical-align:middle}}</style>
</head><body>${header}${rowsOfWork(exercise, completedAnswers)}${final}</body></html>`;
}

function preparePrintLayout(doc: Document): void {
  const body = doc.body;
  const original = { width: body.style.width, maxWidth: body.style.maxWidth, padding: body.style.padding };
  body.style.width = '170mm';
  body.style.maxWidth = '170mm';
  body.style.padding = '0';
  const available = body.getBoundingClientRect().width;
  doc.querySelectorAll<HTMLElement>('.katex-display > .katex').forEach(math => {
    math.style.fontSize = '1.3em';
    const naturalWidth = math.getBoundingClientRect().width;
    if (naturalWidth > available - 2) math.style.fontSize = `${1.3 * ((available - 2) / naturalWidth)}em`;
  });
  const usableHeight = ((29.7 - 1.8 - 2.2) * 96) / 2.54;
  const height = Math.max(body.scrollHeight, body.getBoundingClientRect().height);
  const style = doc.getElementById('pdf-numeri-pagina') as HTMLStyleElement | null;
  if (style?.sheet) style.sheet.disabled = height <= usableHeight;
  body.style.width = original.width;
  body.style.maxWidth = original.maxWidth;
  body.style.padding = original.padding;
}

/** Apre e stampa un documento separato: come nell'originale anche in iframe. */
export function openEquationPdf(input: PdfInput): boolean {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  try {
    const doc = printWindow.document;
    doc.open();
    doc.write(buildEquationPdfHtml(input, window.location.origin));
    doc.close();

    const whenReady = async () => {
      const styleLink = doc.querySelector<HTMLLinkElement>('link[data-pdf-katex]');
      if (styleLink && !styleLink.sheet) {
        await new Promise<void>(resolve => {
          const finish = () => resolve();
          styleLink.addEventListener('load', finish, { once: true });
          styleLink.addEventListener('error', finish, { once: true });
          printWindow.setTimeout(finish, 6000);
        });
      }
      if (!styleLink?.sheet) throw new Error('Stile matematico non disponibile');
      if (doc.fonts?.ready) {
        const fontsReady = await Promise.race([
          doc.fonts.ready.then(() => true, () => false),
          new Promise<boolean>(resolve => printWindow.setTimeout(() => resolve(false), 8000)),
        ]);
        if (!fontsReady || !doc.fonts.check('16px OpenDyslexic')) throw new Error('Font non disponibili');
      }
      preparePrintLayout(doc);
      printWindow.setTimeout(() => {
        if (!printWindow.closed) {
          printWindow.focus();
          printWindow.print();
        }
      }, 200);
    };
    void whenReady().catch(() => {
      if (printWindow.closed) return;
      doc.title = 'PDF non disponibile';
      const notice = doc.createElement('main');
      notice.setAttribute('role', 'alert');
      notice.style.cssText =
        'max-width:36rem;margin:3rem auto;padding:1.5rem;border:1px solid #8B3A1A;border-radius:12px;line-height:1.7';
      notice.textContent =
        'Non riesco a preparare correttamente il PDF. Controlla la connessione, torna alla calcolatrice metacognitiva e premi di nuovo SCARICA PDF.';
      doc.body.replaceChildren(notice);
      printWindow.focus();
    });
    return true;
  } catch {
    printWindow.close();
    return false;
  }
}
