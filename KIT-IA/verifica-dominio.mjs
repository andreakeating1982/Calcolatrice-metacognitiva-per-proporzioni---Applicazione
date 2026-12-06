// Esecuzione: pnpm exec tsx KIT-IA/verifica-dominio.mjs PROFILO PERCORSO_ADATTATORE
// L'adattatore è codice LOCALE fidato, scritto a fronte del motore del checkout.
import fs from 'node:fs'; import path from 'node:path'; import {pathToFileURL} from 'node:url'; import assert from 'node:assert/strict';
const [profilo,file]=process.argv.slice(2);const dati=JSON.parse(fs.readFileSync(new URL('./casi.json',import.meta.url),'utf8'));
if (!['proporzioni','equazioni','espressioni'].includes(profilo)||!file) throw new Error('Uso: PROFILO ADATTATORE (file del progetto, non URL)');
const {esegui}=await import(pathToFileURL(path.resolve(file)).href);if(typeof esegui!=='function')throw new Error('Esporta esegui(testo) dall’adattatore del motore reale');
let ok=0;
for(const c of dati[profilo]){
  const r=await esegui(c.testo); // MAI passare le soluzioni della fixture all’app
  assert.equal(r.originale,c.testo,`${c.id}: conserva l'originale`);
  assert.equal(r.verificato,true,`${c.id}: validatore reale della materia`);
  assert.ok(Number.isSafeInteger(r.box)&&r.box>0,`${c.id}: conta le risposte richieste`);
  if(c.box!=null)assert.equal(r.box,c.box,`${c.id}: numero di box`);
  if(c.breve)assert.ok(r.box<=15,`${c.id}: esempio breve impropriamente allungato`);
  assert.equal(r.avviso,r.box>15,`${c.id}: soglia stretta`);
  assert.deepEqual([...r.soluzioni].sort(),[...c.soluzioni].sort(),`${c.id}: confronta risultati esatti, non arrotondati`);
  console.log(`${c.id}: ${r.box} box; ${r.avviso?'avviso necessario':'nessun avviso'}`);ok++;
}
console.log(`${profilo}: ${ok} casi superati. Il contratto motore NON verifica da solo UI, servizi o PDF.`);
