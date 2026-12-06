import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { buildProportion } from '../src/lib/proporzioni';
import { buildProportionPdfBytes, buildProportionPdfFileName, uint8ArrayToBase64 } from '../src/lib/proportionPdfDoc';

const root = process.cwd();
const outDir = '/tmp/qa-pdf-proporzioni';
fs.mkdirSync(outDir, { recursive: true });

const fonts = {
  regular: new Uint8Array(fs.readFileSync(path.join(root, 'public/fonts/OpenDyslexic-Regular.ttf'))),
  bold: new Uint8Array(fs.readFileSync(path.join(root, 'public/fonts/OpenDyslexic-Bold.ttf'))),
  mathRegular: new Uint8Array(fs.readFileSync(path.join(root, 'public/katex/fonts/KaTeX_Main-Regular.ttf'))),
  mathBold: new Uint8Array(fs.readFileSync(path.join(root, 'public/katex/fonts/KaTeX_Main-Bold.ttf'))),
};

const student = { cognome: 'Rossi', nome: 'Mario', classe: '2A', data: '06/12/2026' };
assert.equal(buildProportionPdfFileName(student), 'Proporzione-Rossi-Mario.pdf');

// Caso A: proporzione con frazioni
const exA = buildProportion('3/2 : x = 5/4 : 10/3', 'fondamentale');
const ansA = exA.steps.map(s => ({ value: s.expected, attempts: 1, revealed: false }));
const pdfA = await buildProportionPdfBytes({ student, exercise: exA, answers: ansA }, fonts);
assert.equal(Buffer.from(pdfA.slice(0, 5)).toString('ascii'), '%PDF-');
const docA = await PDFDocument.load(pdfA);
assert.ok(docA.getPageCount() >= 1);
const fileA = path.join(outDir, 'caso-a-frazioni.pdf');
fs.writeFileSync(fileA, pdfA);
const textA = execFileSync('pdftotext', [fileA, '-'], { encoding: 'utf8' });
assert.match(textA, /Rossi Mario/);
assert.match(textA, /RISULTATO FINALE/);
assert.doesNotMatch(textA, /PROPRIETÀ APPLICATA/i);
assert.doesNotMatch(textA, /BOX IN TOTALE/i);
execFileSync('pdftoppm', ['-png', '-r', '150', fileA, path.join(outDir, 'caso-a')]);

// Caso B: problema testuale a 2 incognite (scomporre)
const exB = buildProportion('(5/3 - x) : x = (1/2 + y) : y; x - y = 1/6', 'comporre', {
  problemText: 'Trova due numeri x e y sapendo che (5/3 - x) : x = (1/2 + y) : y e che la loro differenza x - y vale 1/6.',
  aiExplanation: 'Questa spiegazione IA non deve mai finire nel PDF.',
});
const ansB = exB.steps.map(s => ({ value: s.expected, attempts: 1, revealed: false }));
const pdfB = await buildProportionPdfBytes({ student, exercise: exB, answers: ansB }, fonts);
assert.equal(Buffer.from(pdfB.slice(0, 5)).toString('ascii'), '%PDF-');
const fileB = path.join(outDir, 'caso-b-problema.pdf');
fs.writeFileSync(fileB, pdfB);
const textB = execFileSync('pdftotext', [fileB, '-'], { encoding: 'utf8' });
assert.match(textB, /TESTO DELL.ESERCIZIO/);
assert.match(textB, /RISULTATO FINALE/);
assert.doesNotMatch(textB, /spiegazione IA non deve mai finire/i);
assert.doesNotMatch(textB, /PROPRIETÀ APPLICATA/i);
assert.doesNotMatch(textB, /BOX IN TOTALE/i);
execFileSync('pdftoppm', ['-png', '-r', '150', fileB, path.join(outDir, 'caso-b')]);

// Caso C: medio proporzionale (radice) + modalità libera
const exC = buildProportion('4 : x = x : 9', 'fondamentale', { allowWrongAnswers: true });
const ansC = exC.steps.map(s => ({ value: s.expected, attempts: 1, revealed: false }));
const pdfC = await buildProportionPdfBytes({ student, exercise: exC, answers: ansC }, fonts);
const b64C = uint8ArrayToBase64(pdfC);
assert.ok(b64C.length > 5000);
const fileC = path.join(outDir, 'caso-c-libera.pdf');
fs.writeFileSync(fileC, pdfC);
const textC = execFileSync('pdftotext', [fileC, '-'], { encoding: 'utf8' });
assert.match(textC, /SOLUZIONE MATEMATICA DI RIFERIMENTO/);
execFileSync('pdftoppm', ['-png', '-r', '150', fileC, path.join(outDir, 'caso-c')]);

console.log(
  JSON.stringify(
    {
      ok: true,
      casoA_bytes: pdfA.length,
      casoA_pages: docA.getPageCount(),
      casoB_bytes: pdfB.length,
      casoB_pages: (await PDFDocument.load(pdfB)).getPageCount(),
      casoC_bytes: pdfC.length,
      pngs: fs.readdirSync(outDir).filter(f => f.endsWith('.png')).sort(),
    },
    null,
    2,
  ),
);
