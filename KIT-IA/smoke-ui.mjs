// Browser Chromium, solo loopback. Test UI donatore; API e microfono simulati, motore e componenti reali.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
let pw;try{pw=require(process.env.PLAYWRIGHT_PATH||'playwright')}catch{pw=require(path.join(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'playwright'))}
const base=new URL(process.argv[2]||'http://localhost:4100');if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname))throw new Error('Questo collaudo è solo per una copia locale.');
const fixture=JSON.parse(readFileSync(new URL('./casi.json',import.meta.url),'utf8')).proporzioni;
const B=await pw.chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const esiti=[];
async function session(width,scenario){
 const ctx=await B.newContext({viewport:{width,height:900},permissions:['microphone'],serviceWorkers:'block'}); const page=await ctx.newPage();page.setDefaultTimeout(14000);
 let preparazioni=0, proposte=0, audio=0, visioni=0, altAudio='tre quarti';const errori=[], payloadErr=[];
 await ctx.route('**/*',async r=>{const req=r.request();const u=new URL(req.url());
   if(u.origin!==base.origin)return r.abort();
   const ok=(json,headers={})=>r.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(json)});
   if(u.pathname==='/api/auth/sign-in/anonymous')return ok({},{'set-auth-token':'simulazione-locale'});
   if(u.pathname==='/api/ai/audio'){audio++;const data=req.postDataJSON(); if(Object.keys(data).join()!=='audio'||!data.audio?.startsWith('data:audio/wav;base64,UklGR'))payloadErr.push('Audio fuori contratto');return ok({spoken:altAudio});}
   if(u.pathname==='/api/ai/transcribe'){visioni++;const data=req.postDataJSON();if(Object.keys(data).sort().join()!=='bias,image,kind'||data.kind!=='ink')payloadErr.push('Tratti fuori contratto');await new Promise(done=>setTimeout(done,400));return ok({text:'?'});}
   if(u.pathname==='/api/ai/parse-spoken')return ok({notation:'3/4'});
   if(u.pathname==='/api/ai/proponi-proprieta'){proposte++;return ok({extractedMath:'2:6=4:x',property:'fondamentale',description:'È un problema sulle torte. Usa la proprietà fondamentale.'});}
   if(u.pathname==='/api/ai/prepara'){preparazioni++;return r.fulfill({status:503,body:'{}'});}
   if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,body:'{}'});
   return r.continue();
 });
 page.on('pageerror',e=>errori.push(e.message));
 const id=s=>page.getByTestId(s);
 async function registra(btn,ta){await btn.click();await page.waitForFunction(el=>el?.getAttribute('aria-pressed')==='true',await btn.elementHandle());await page.waitForTimeout(850);await btn.click();await page.waitForFunction(el=>el?.value.length>0,await ta.elementHandle());assert.equal(await ta.getAttribute('readonly'),'');}
 try{
  await page.goto(base.href);assert.match(await page.title(),/Calcolatrice metacognitiva per proporzioni/i);
  await page.locator('[data-student-field="cognome"]').fill('Prova');await page.locator('[data-student-field="nome"]').fill('Demo');await page.locator('.clone-enter').click();
  const input=id('testo-esercizio'), question='Per fare 2 torte servono 6 uova. Quante uova servono per 4 torte?';await input.waitFor();
  if(scenario==='problema'){
    altAudio=question;await id('pulsante-dettatura-vocale').click();await registra(id('pulsante-microfono'),id('trascrizione-letteraria'));assert.equal(await id('trascrizione-letteraria').inputValue(),question);assert.equal(await input.inputValue(),'');await id('inserisci-dettato').click();assert.equal(await input.inputValue(),question);
    await page.waitForFunction(()=>document.querySelector('[data-testid="proposta-ia-proprieta"]')?.value?.includes('torte'));assert.equal(proposte,1);
  } else {const dati=fixture.find(c=>c.id===scenario);await input.fill(dati.testo);await page.waitForFunction(()=>!!document.querySelector('[data-testid="proposta-ia-proprieta"]')?.value?.trim());assert.equal(proposte,0);}
  const n=scenario==='P15'?15:scenario==='P16'?16:3;
  assert.equal(await id('avviso-superamento-15-box-pagina-2').count(),n>15?1:0);
  await id('select-modalita-box').selectOption('guided');await id('vai-pagina-3').click();await id('totale-box-ia').waitFor();assert.match(await id('totale-box-ia').innerText(),new RegExp(`\\b${n} BOX`));assert.equal(await id('avviso-superamento-15-box').count(),n>15?1:0);assert.equal(preparazioni,0);
  const mic=page.locator('[data-testid^="pulsante-dettatura-box-"]').first(), digit=page.locator('[data-testid^="digita-valore-box-"]').first();await mic.waitFor();assert.equal(await digit.evaluate(el=>el.nextElementSibling?.textContent?.includes('DETTATURA VOCALE')),true);assert.match(await id('calculator-open').first().innerText(),/CALCOLATRICE SCIENTIFICA/);
  if(width>=1000){const a=await digit.boundingBox(), b=await mic.boundingBox();assert.ok(Math.abs(a.y-b.y)<3,'desktop: devono essere affiancati');}
  else {assert.ok(await mic.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1),'microfono tagliato su telefono');}
  assert.equal(await id('soluzione-calcolatrice').count(),0);
  if(scenario==='P1'){
    await mic.click();const btn=page.locator('[data-testid^="pulsante-microfono-box-"]').first(), ta=page.locator('[data-testid^="trascrizione-letteraria-box-"]').first();await registra(btn,ta);assert.equal(await ta.inputValue(),'tre quarti');assert.equal(await page.locator('[data-testid="pillola-formula-risolta"]').count(),0);await page.locator('[data-testid^="inserisci-dettato-box-"]').first().click();const edit=page.getByRole('textbox',{name:'Digita il valore da tastiera'});await edit.waitFor();assert.equal(await edit.inputValue(),'3⁄4','la frazione usa il segno di frazione del widget, non i due punti');assert.equal(await page.locator('[data-testid="pillola-formula-risolta"]').count(),0);await edit.press('Escape');
    // Disegno fittizio; il modello remoto simulato dichiara incertezza. Hover + clic non duplicano il POST.
    const cv=page.locator('.clone-answer-canvas canvas').first();await cv.scrollIntoViewIfNeeded();const rect=await cv.boundingBox();const x=rect.x+rect.width/2,y=rect.y+rect.height/3;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+10,y+30,{steps:6});await page.mouse.up();const leggi=page.getByRole('button',{name:'RICONOSCI',exact:true}).first();await leggi.hover();await leggi.click();await page.getByText(/Non riesco a leggere con sicurezza/).first().waitFor();assert.equal(visioni,1);assert.equal(await id('pillola-formula-risolta').count(),0);
  }
  assert.deepEqual(errori,[]);assert.deepEqual(payloadErr,[]);esiti.push({scenario,width,box:n,avviso:n>15,audioSimulato:audio,richiesteGrafia:visioni,proposteSimulate:proposte});
 }finally{await ctx.close();}
}
try{await session(1280,'P1');await session(390,'problema');await session(390,'P15');await session(1280,'P16');console.log(JSON.stringify(esiti,null,2));}finally{await B.close();}
