// QA end-to-end: schermo intero della cornice + zona di scrittura + avviso >15 box.
// Prerequisiti: dev server su :3000 e copia della cornice in /tmp/cornice-test/index.html
// (stesso HTML con APP_URL = 'http://localhost:3000/'). Uso: node scripts/qa-cornice-fullscreen.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const rootDir = path.dirname(execSync('npm root -g', { encoding: 'utf8' }).trim());
const { chromium } = createRequire(path.join(rootDir, 'noop.js'))('playwright');

const server = http.createServer((req, res) => {
  const file = path.join('/tmp/cornice-test', req.url === '/' ? 'index.html' : req.url);
  try {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise(r => server.listen(4545, r));

const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const logs = [];
page.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 160)));
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message.slice(0, 200)));

await page.goto('http://localhost:4545/', { waitUntil: 'domcontentloaded' });

// Attendere che la cornice dichiarhi l'app online
await page.waitForFunction(() => {
  const el = document.querySelector('[id^="lfStatoTesto-"]');
  return el && el.textContent.includes('buon lavoro');
}, null, { timeout: 45000 });

const frameH = page.frames().find(f => f.url().startsWith('http://localhost:3000'));
if (!frameH) throw new Error('iframe app non trovato');

// Welcome → ENTRA (cognome + nome, poi pulsante .clone-enter)
await frameH.waitForSelector('.clone-enter', { timeout: 30000 });
const cog = await frameH.$('input[placeholder="Cognome"]');
const nom = await frameH.$('input[placeholder="Nome"]');
if (cog && nom) {
  await cog.fill('Rossi');
  await nom.fill('Marco');
}
await frameH.evaluate(() => document.querySelector('.clone-enter').click());
await frameH.waitForFunction(() => !!document.querySelector('textarea'), null, { timeout: 20000 });

// Pagina 2: Lavagna 2 (tastiera) → esercizio pesante (>15 box)
const ta = await frameH.$('textarea');
await ta.fill('(2/3-x):(x-1/6)=(3/4+y):(y-1/8);2x-y=1/12');
await frameH.waitForTimeout(1500);

// Modalità di svolgimento dei box: selezione guidata
await frameH.evaluate(() => {
  const sel = document.querySelector('select');
  if (sel && sel.options.length > 1) { sel.selectedIndex = 1; sel.dispatchEvent(new Event('change', { bubbles: true })); }
});
await frameH.waitForTimeout(600);

// CONFERMA ESERCIZIO (attendi che il pulsante sia abilitato dopo il suggerimento IA)
await frameH.waitForFunction(() => {
  const b = Array.from(document.querySelectorAll('button')).find(x => /CONFERMA ESERCIZIO/.test(x.textContent || ''));
  return b && !b.disabled;
}, null, { timeout: 60000 });
await frameH.evaluate(() => {
  const b = Array.from(document.querySelectorAll('button')).find(x => /CONFERMA ESERCIZIO/.test(x.textContent || ''));
  if (b) b.click();
});
await frameH.waitForFunction(() => !!document.querySelector('[data-testid="totale-box-ia"]'), null, { timeout: 90000 });
const bannerText = await frameH.evaluate(() => document.querySelector('[data-testid="totale-box-ia"]').textContent.trim());
const warnVisible = await frameH.evaluate(() => {
  const w = document.querySelector('[data-testid="avviso-superamento-15-box"]');
  return w ? w.textContent.trim().slice(0, 120) : null;
});
console.log('BANNER:', bannerText);
console.log('AVVISO >15 BOX:', warnVisible);

const shotBefore = '/tmp/fs_prima.png';
await page.screenshot({ path: shotBefore });

// ---------- Schermo intero ----------
let realFS = true;
try {
  await page.evaluate(() => document.querySelector('.lf-cornice').requestFullscreen().then(() => 'ok'));
  await page.waitForTimeout(600);
  const fsEl = await page.evaluate(() => !!document.fullscreenElement);
  if (!fsEl) throw new Error('fullscreenElement assente');
} catch (err) {
  realFS = false;
  console.log('requestFullscreen reale non disponibile in headless → simulazione CSS+messaggio:', String(err).slice(0, 120));
  await page.evaluate(() => {
    const c = document.querySelector('.lf-cornice');
    const style = document.createElement('style');
    style.textContent = `
      .lf-fs { background: var(--lf-carta); border: none; border-radius: 0; display: flex; flex-direction: column; height: 100vh !important; max-width: none; overflow: auto; width: 100vw !important; }
      .lf-fs .lf-testata { background: var(--lf-carta); position: sticky; top: 0; z-index: 20; }
      .lf-fs .lf-iframe { flex: 1 0 auto; width: 100% !important; }
    `;
    document.head.appendChild(style);
    c.classList.add('lf-fs');
    const token = (document.querySelector('[id^="lfIframe-"]').id || '').replace('lfIframe-', '');
    const ifr = document.querySelector('.lf-iframe');
    ifr.contentWindow.postMessage({ type: 'labvisivo:fullscreen', active: true, cornice: token }, '*');
    ifr.contentWindow.postMessage({ type: 'labvisivo:ping', cornice: token }, '*');
  });
}

await page.waitForTimeout(2500);
const state = await frameH.evaluate(() => {
  const html = document.documentElement;
  const frame = document.querySelector('.expr-exercise-frame');
  const canvas = document.querySelector('.math-grid-pattern') || document.querySelector('canvas');
  const st = getComputedStyle(frame);
  return {
    lfFullscreen: html.classList.contains('lf-fullscreen'),
    frameMaxHeight: st.maxHeight,
    frameOverflow: st.overflow,
    canvasFound: !!canvas,
    canvasH: canvas ? canvas.getBoundingClientRect().height : 0,
    bodyScrollH: document.body.scrollHeight,
  };
});
console.log('STATO APP IN FULLSCREEN:', JSON.stringify(state));

const outer = await page.evaluate(() => {
  const c = document.querySelector('.lf-cornice');
  const ifr = document.querySelector('.lf-iframe');
  const rect = ifr.getBoundingClientRect();
  return {
    isFS: !!document.fullscreenElement || c.classList.contains('lf-fs'),
    scrollable: c.scrollHeight > c.clientHeight + 5,
    iframeInlineH: ifr.style.height,
    iframeRectTop: Math.round(rect.top),
    iframeRectBottom: Math.round(rect.bottom),
    viewportH: window.innerHeight,
  };
});
console.log('STATO CORNICE IN FULLSCREEN:', JSON.stringify(outer));

// Portare la zona di scrittura in vista e verificare che sia COMPLETAMENTE visibile
// (misura dentro il frame per evitare il cross-origin, calcolo sul parent)
const canvasInfo = await frameH.evaluate(() => {
  const canvas = document.querySelector('.math-grid-pattern') || document.querySelector('canvas');
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  return { topInDoc: Math.round(r.top + window.scrollY), h: Math.round(r.height) };
});
if (!canvasInfo) throw new Error('canvas di scrittura non trovato');
const canvasVisible = await page.evaluate((info) => {
  const c = document.querySelector('.lf-cornice');
  const ifr = c.querySelector('.lf-iframe');
  const ifrDocTop = ifr.getBoundingClientRect().top + c.scrollTop;
  c.scrollTop = Math.max(0, ifrDocTop + info.topInDoc - 120);
  return new Promise(res => setTimeout(() => {
    const r = ifr.getBoundingClientRect();
    const screenTop = r.top + info.topInDoc;
    res({
      found: true,
      fullyVisible: screenTop >= 58 && (screenTop + info.h) <= window.innerHeight,
      screenTop: Math.round(screenTop), screenBottom: Math.round(screenTop + info.h),
      h: info.h, viewportH: window.innerHeight,
    });
  }, 400));
}, canvasInfo);
console.log('ZONA DI SCRITTURA:', JSON.stringify(canvasVisible));

const shotAfter = '/tmp/fs_dopo.png';
await page.screenshot({ path: shotAfter });

// ---------- Uscita dallo schermo intero ----------
if (realFS) {
  await page.evaluate(() => document.exitFullscreen());
} else {
  await page.evaluate(() => {
    const c = document.querySelector('.lf-cornice');
    c.classList.remove('lf-fs');
    const token = (document.querySelector('[id^="lfIframe-"]').id || '').replace('lfIframe-', '');
    document.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:fullscreen', active: false, cornice: token }, '*');
    document.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:ping', cornice: token }, '*');
  });
}
await page.waitForTimeout(2000);
const after = await frameH.evaluate(() => ({
  lfFullscreen: document.documentElement.classList.contains('lf-fullscreen'),
  frameMaxHeight: getComputedStyle(document.querySelector('.expr-exercise-frame')).maxHeight,
}));
console.log('DOPO USCITA:', JSON.stringify(after));

console.log('FULLSCREEN REALE:', realFS);
console.log('CONSOLE:', logs.slice(0, 12).join(' | '));
await browser.close();
server.close();
console.log('QA COMPLETATA');
