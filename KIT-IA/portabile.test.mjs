import test from 'node:test';
import assert from 'node:assert/strict';
import {caricoBox, proposteConRevisione, lettureCondivise} from './portabile.mjs';
const ok = text => ({status:'ok',text});
test('soglia: nessun avviso a 0, 14 e 15; avviso a 16; sconosciuto non è zero',()=>{
  for(const n of [0,14,15,16,28]) assert.deepEqual(caricoBox(n),{totale:n,avvisa:n>15});
  assert.deepEqual(caricoBox(null),{totale:null,avvisa:false}); for(const v of [NaN,-1,1.3,'16']) assert.throws(()=>caricoBox(v));
});
test('esercizio riconosciuto: zero proposte remote; sorgente intatta',async()=>{
  let r=0; const p=proposteConRevisione({locale:s=>({originale:s}),remoto:()=>{r++;},convalida:()=>null});
  const a=await p.prepara(' 2x + 3 = 11 ');assert.equal(a.piano.originale,' 2x + 3 = 11 '); assert.equal(a.origine,'locale'); assert.equal(r,0);
});
test('se il verificatore rifiuta, nessun piano IA entra nei box',async()=>{
  const p=proposteConRevisione({locale:()=>null,remoto:()=>({incoerente:true}),convalida:()=>null});assert.equal((await p.prepara('testo')).stato,'non-supportato');
});
test('testo vuoto e API indisponibili non inventano un esercizio',async()=>{
  const p=proposteConRevisione({locale:()=>null});assert.equal((await p.prepara('  ')).stato,'vuoto');assert.equal((await p.prepara('testo')).stato,'non-supportato');
});
test('non applicare un vecchio risultato anche se la rete ignora AbortSignal',async()=>{
  let resolve, partito;const partenza=new Promise(r=>partito=r);const p=proposteConRevisione({locale:s=>s==='A'?null:s,remoto:()=>new Promise(r=>{resolve=r;partito();}),convalida:v=>v});
  const a=p.prepara('A');await partenza;assert.equal((await p.prepara('B')).piano,'B');resolve('A');assert.equal((await a).stato,'superato');
});
test('prima la convalida della destinazione anche se la richiesta ha successo',async()=>{
  const p=proposteConRevisione({locale:()=>null,remoto:async()=>({bozza:7}),convalida:(v,originale)=>({valore:v.bozza,originale})});const r=await p.prepara('testo');assert.equal(r.origine,'proposta-verificata');assert.equal(r.piano.originale,'testo');
});
test('hover, pressione e clic contemporanei: una lettura per la stessa firma; cambia il bias, cambia la richiesta',async()=>{
  let n=0;const read=lettureCondivise(async v=>{n++;return ok(v)});const p=read('cifra:ab','8');assert.strictEqual(p,read('cifra:ab','8'));await p;await read('cifra:ab','8');await read('lettera:ab','B');assert.equal(n,2);
});
test('cache limitata: incertezza o indisponibilità non diventano risposte permanenti',async()=>{
  let n=0;const read=lettureCondivise(async v=>{n++;return v==='?'?{status:'uncertain'}:v==='!'?{status:'unavailable'}:ok(v);},1);for(const v of ['?','?','!','!','8','9','8'])await read(v,v);assert.equal(n,7);
});
