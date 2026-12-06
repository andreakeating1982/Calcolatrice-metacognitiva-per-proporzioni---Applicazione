// Uso: node scripts/qa-modalita-select.mjs http://localhost:3000 /tmp/qa-modalita
// Solo loopback. Misura nel popup aperto ogni linea di testo (Range), su menu nativo e fallback, e confronta i quattro pulsanti.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try {pw = require('playwright');} catch {pw = require(path.join(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'playwright'));}
const url = new URL(process.argv[2] || 'http://localhost:3000');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const out = process.argv[3] || '/tmp/qa-modalita'; await mkdir(out,{recursive:true});
const title = 'SELEZIONA MODALITÀ DI SVOLGIMENTO';
const labels = [title,'CON FEEDBACK IMMEDIATO SUI BOX','SENZA FEEDBACK IMMEDIATO (RISPOSTE LIBERE)'];
const browser = await pw.chromium.launch();
const summary = [];
try {
 for (const [width,scale,hc,finalChoice,fb] of [[1440,1,false,'guided',false],[390,1,false,'free',false],[360,1.6,true,'guided',false],[1440,1,false,'free',true],[390,1,false,'guided',true],[360,1.6,true,'free',true]]) {
  const name = `${width}-${hc?'contrasto':'normale'}-${fb?'compatibile':'nativo'}`;
  const ctx = await browser.newContext({viewport:{width,height:900},hasTouch:width<600,isMobile:width<600,deviceScaleFactor:1, serviceWorkers:'block'});
  await ctx.addInitScript(({scale,hc})=>localStorage.setItem('widget_equazioni_access', JSON.stringify({fontScale:scale,mode:hc?'contrasto':'normale',lineHeight:1.65,ruler:false})),{scale,hc});
  if(fb) await ctx.addInitScript(()=>{const supports=CSS.supports.bind(CSS);CSS.supports=(...a)=>a.join(' ').includes('base-select')?false:supports(...a);});
  await ctx.route('**/api/**',route=>route.fulfill({status:200,contentType:'application/json',headers:{'set-auth-token':'qa-locale'},body:'{}'}));
  const page=await ctx.newPage(); const errors=[]; page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(12000);
  await page.goto(url.href);await page.getByRole('textbox',{name:'Cognome',exact:true}).fill('Test');
  await page.getByRole('textbox',{name:'Nome',exact:true}).fill('Menu');await page.locator('.clone-enter').click();
  const group=page.locator('.clone-input-buttons'), select=page.getByRole('combobox',{name:title,exact:true}), face=page.locator('.clone-mode-control > .clone-action-main'), note=page.getByTestId('spiegazione-modalita-box');
  await page.locator(`${fb?'button':'select'}#modalita-svolgimento-select`).waitFor();await page.evaluate(()=>document.fonts.ready);
  assert.equal(await note.count(),0);assert.equal(await face.innerText(),title);
  const rows=page.locator(fb?'.clone-mode-option':'#modalita-svolgimento-select option');
  const isOpen=on=>page.waitForFunction(({fb,on})=>{const s=document.querySelector('#modalita-svolgimento-select');return (fb?s?.getAttribute('aria-expanded')==='true':s?.matches(':open'))===on;},{fb,on});
  async function open(key=false){if(key)await select.press('Space');else if(width<600)await select.tap();else await select.click();await isOpen(true);await rows.last().waitFor({state:'visible'});}
  async function chooseKey(k,pattern){
    await open(true);
    const q=fb?'.clone-mode-option':'#modalita-svolgimento-select option';
    await page.waitForFunction(q=>document.activeElement?.matches(q),q);
    for(const key of k){
      await page.keyboard.press(key);
      const index=key==='Home'?0:key==='End'?2:1;
      await page.waitForFunction(({q,index})=>document.activeElement===document.querySelectorAll(q)[index],{q,index});
    }
    await page.keyboard.press('Enter');await isOpen(false);
    if(pattern){await note.waitFor();assert.match(await note.innerText(),pattern);}else assert.equal(await note.count(),0);
  }
  assert.equal(await group.getByText('MODALITÀ DI SVOLGIMENTO DEI BOX',{exact:true}).count(),0);
  assert.equal(await group.getByText('SELEZIONA UNA MODALITÀ',{exact:true}).count(),0);
  const measure = () => group.evaluate(g=>{
    const surfaces=[...g.querySelectorAll(':scope > button.clone-action-main:not(.clone-confirm-exercise),:scope > .clone-mode-control > .clone-action-main')];
    const keys=['fontFamily','fontSize','fontWeight','letterSpacing','lineHeight','color','backgroundColor','borderTopColor','borderTopWidth','borderRadius','boxShadow','paddingTop','paddingRight','paddingBottom','paddingLeft','columnGap','alignItems','justifyContent'];
    return surfaces.map(s=>{const rect=s.getBoundingClientRect(),css=getComputedStyle(s);return {x:rect.x,w:rect.width,h:rect.height,style:keys.map(k=>css[k]),overflow:s.scrollWidth>s.clientWidth+1};});
  });
  async function parity(){const m=await measure(); assert.equal(m.length,4);for(const item of m){assert.ok(!item.overflow);assert.deepEqual(item,m[0]);}return [m[0].w,m[0].h];}
  const dims=await parity();const active=await select.boundingBox(), painted=await face.boundingBox();assert.deepEqual(active,painted);
  await group.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await page.mouse.move(0,0);
  if(scale===1)await group.screenshot({path:path.join(out,`pulsanti-${name}.png`)});
  await face.scrollIntoViewIfNeeded();
  assert.ok(await select.evaluate(el=>{const r=el.getBoundingClientRect();return [0.05,0.5,0.95].every(f=>el.contains(document.elementFromPoint(r.left+r.width*f,r.top+r.height/2)));}));
  await open();assert.deepEqual(await rows.allTextContents(),labels);
  const measured = await rows.evaluateAll(nodes=>{
    const trigger=document.querySelector('#modalita-svolgimento-select').getBoundingClientRect(),center=(trigger.left+trigger.right)/2;
    return nodes.map(el=>{const r=el.getBoundingClientRect(),range=new Range(),text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();range.selectNodeContents(text);
      return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,offsets:[...range.getClientRects()].map(t=>(t.left+t.right)/2-center),within:[...range.getClientRects()].every(t=>t.left>=r.left-.5&&t.right<=r.right+.5&&t.top>=r.top-1&&t.bottom<=r.bottom+1)};});
  });
  for(const m of measured){assert.ok(m.height>=44&&m.offsets.length>0&&m.within,`${name}: testo tagliato: ${JSON.stringify(m)}`);assert.ok(m.offsets.every(d=>Math.abs(d)<1),`${name}: linea non centrata: ${m.offsets}`);}
  // A popup aperto il fallback nasconde ai lettori di schermo il resto della pagina, incluso il trigger.
  const bounds=await page.locator('#modalita-svolgimento-select').boundingBox();const bottom=Math.max(bounds.y+bounds.height,...measured.map(m=>m.bottom)),top=Math.min(bounds.y,...measured.map(m=>m.top)),l=Math.min(bounds.x,...measured.map(m=>m.left));
  const viewport=page.viewportSize(),x=Math.max(0,Math.floor(l-4)),y=Math.max(0,Math.floor(top-4));const clip={x,y,width:Math.min(viewport.width-x,Math.ceil(Math.max(bounds.x+bounds.width,...measured.map(m=>m.right))+4-x)),height:Math.min(viewport.height-y,Math.ceil(bottom+4-y))};
  assert.ok(clip.width>0&&clip.height>0);await page.screenshot({path:path.join(out,`menu-aperto-${name}.png`),clip});
  await page.keyboard.press('Escape');await isOpen(false);
  // Un solo arresto Tab dal terzo pulsante. Evidenza visibile sulla superficie, non sul campo trasparente.
  await page.getByTestId('pulsante-carica-foto').focus();await page.keyboard.press('Tab');
  assert.ok(await select.evaluate(el=>document.activeElement===el));assert.equal(await face.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
  await chooseKey(['Home','ArrowDown'],/Svolgimento guidato/);
  await chooseKey(['End'],/Svolgimento autonomo/);
  assert.equal(await select.getAttribute('aria-describedby'),'modalita-nota');assert.equal(await face.innerText(),title);await parity();
  if(scale>1)await face.screenshot({path:path.join(out,`selettore-${name}.png`)});
  await chooseKey(['Home'],null);assert.equal(await select.getAttribute('aria-describedby'),null);
  await page.getByTestId('pulsante-dettatura-vocale').click();await parity();await page.getByTestId('pulsante-dettatura-vocale').click();
  await page.getByTestId('testo-esercizio').fill('3:x=6:8');await open();
  const target=await rows.nth(finalChoice==='guided'?1:2).boundingBox();const tapX=target.x+target.width/2,tapY=target.y+target.height/2;
  if(width<600)await page.touchscreen.tap(tapX,tapY);else await page.mouse.click(tapX,tapY);await isOpen(false);
  await page.getByTestId('vai-pagina-3').click();await page.getByTestId('totale-box-ia').waitFor();
  assert.equal(await page.locator('.clone-free-mode-pill').count(),finalChoice==='free'?1:0);assert.deepEqual(errors,[]);
  summary.push({larghezzaSchermo:width,scala:scale,contrasto:hc,larghezzaPulsanti:dims[0],altezzaPulsanti:dims[1],menu:fb?'compatibile':'nativo',righePerVoce:measured.map(r=>r.offsets.length),scartoMassimoPx:Math.max(...measured.flatMap(m=>m.offsets.map(Math.abs))),tastiera:'ok',modalitaPagina3:finalChoice});await ctx.close();
 }
 console.log(JSON.stringify(summary,null,2));
} finally {await browser.close();}
