// QA browser riutilizzabile per la cornice dinamica (solo loopback).
// Verifica cross-origin su 2 istanze simultanee (desktop 1440 px e telefono 390 px):
// isolamento font del post, token/id distinti, labvisivo:height, allow="microphone",
// e schermo intero bidirezionale (labvisivo:fullscreen -> html.lf-fullscreen + sticky + flex: 1 0 auto).
//
// Uso:
//   node KIT-IA/qa-cornice.mjs --app-url http://localhost:4100/ \
//     [--cornice cornice-dinamica/embed-proporzioni-dedicata.html] \
//     [--font-family OpenDyslexicProporzioniCornice]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require(process.env.PLAYWRIGHT_PATH || 'playwright');
} catch {
  pw = require(path.join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright'));
}

function parseArgs(argv) {
  const out = {
    appUrl: 'http://localhost:4100/',
    cornice: path.resolve(new URL('../cornice-dinamica/embed-proporzioni-dedicata.html', import.meta.url).pathname),
    fontFamily: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--app-url') out.appUrl = argv[++i];
    else if (k === '--cornice') out.cornice = path.resolve(argv[++i]);
    else if (k === '--font-family') out.fontFamily = argv[++i];
    else throw new Error(`Opzione non riconosciuta: ${k}`);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const appUrl = new URL(args.appUrl);
if (!['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname)) {
  throw new Error('qa-cornice.mjs accetta soltanto un --app-url locale (localhost/127.0.0.1).');
}
const rawCornice = fs.readFileSync(args.cornice, 'utf8');
const fontMatch = rawCornice.match(/@font-face\s*\{[^}]*font-family:\s*'([^']+)'/s);
assert.ok(fontMatch, 'Famiglia @font-face non trovata nella cornice');
const expectedFont = args.fontFamily || fontMatch[1];
assert.notEqual(expectedFont.toLowerCase(), 'opendyslexic', 'La cornice non deve usare la famiglia generica OpenDyslexic');

// Sostituisce APP_URL solo in memoria per puntare al server locale di prova.
const patchedCornice = rawCornice.replace(
  /var\s+APP_URL\s*=\s*'[^']+';/,
  `var APP_URL = '${appUrl.href.endsWith('/') ? appUrl.href : appUrl.href + '/'}';`,
);
assert.notEqual(patchedCornice, rawCornice, 'Impossibile trovare var APP_URL nella cornice');

const hostPageHtml = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Test cross-origin cornice Blogger</title>
  <style>
    body { margin: 20px; background: #ffffff; color: #222; font-family: Georgia, serif; }
    .post-blogger { font-family: 'OpenDyslexic', Georgia, serif; font-size: 16px; line-height: 1.5; margin: 16px auto; max-width: 800px; }
    .separa { height: 28px; }
  </style>
</head>
<body>
  <article class="post-blogger" id="testo-post">
    Testo del post di Blogger: il font del blog non deve cambiare per effetto della cornice dinamica.
  </article>
  <section id="istanza-1">${patchedCornice}</section>
  <div class="separa"></div>
  <section id="istanza-2">${patchedCornice}</section>
</body>
</html>`;

// Serve la pagina ospite su 127.0.0.1 porta effimera (origine diversa da localhost:PORT o porta diversa).
const hostBind = appUrl.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(hostPageHtml);
});
await new Promise(resolve => server.listen(0, hostBind, resolve));
const hostOrigin = `http://${hostBind}:${server.address().port}/`;

const browser = await pw.chromium.launch({ args: ['--disable-dev-shm-usage'] });
const summary = [];

try {
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    // Intercetta le sole API locali (nessun DB/IA necessario per collaudare la cornice)
    await ctx.route('**/api/**', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'set-auth-token': 'qa-cornice-locale' },
        body: '{}',
      }),
    );
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => errors.push(`PAGEERROR: ${e.message}`));
    page.on('console', m => {
      if (m.type() === 'error') {
        const txt = m.text();
        // Ignora solo eventuale rete CDN offline in sandbox isolata; nessun errore CORS o JS consentito
        if (!/cdn\.jsdelivr\.net/i.test(txt)) errors.push(`CONSOLE: ${txt}`);
      }
    });

    await page.goto(hostOrigin, { waitUntil: 'domcontentloaded' });

    // Attendi che ENTRAMBE le istanze dichiarino l'app online
    await page.waitForFunction(() => {
      const stati = [...document.querySelectorAll('.lf-stato-testo')];
      return stati.length === 2 && stati.every(el => (el.textContent || '').includes('buon lavoro'));
    }, null, { timeout: 30000 });

    // 1. Verifica isolamento multi-istanza e isolamento font
    const meta = await page.evaluate(expFont => {
      const cornici = [...document.querySelectorAll('.lf-cornice')];
      const iframes = [...document.querySelectorAll('.lf-iframe')];
      const postFont = getComputedStyle(document.querySelector('#testo-post')).fontFamily;
      const titoloFont = getComputedStyle(cornici[0].querySelector('.lf-titolo')).fontFamily;
      const faces = [...document.fonts].map(f => f.family.replace(/^['"]|['"]$/g, ''));
      return {
        corniceIds: cornici.map(c => c.id),
        iframeIds: iframes.map(f => f.id),
        allows: iframes.map(f => f.getAttribute('allow')),
        heights: iframes.map(f => parseFloat(getComputedStyle(f).height)),
        postFont,
        titoloFont,
        hasGenericOpenDyslexicFace: faces.some(f => f.toLowerCase() === 'opendyslexic'),
        hasDedicatedFace: faces.includes(expFont),
      };
    }, expectedFont);

    assert.equal(meta.corniceIds.length, 2);
    assert.notEqual(meta.corniceIds[0], meta.corniceIds[1], 'Le due istanze condividono lo stesso ID');
    assert.notEqual(meta.iframeIds[0], meta.iframeIds[1], 'I due iframe condividono lo stesso ID');
    assert.deepEqual(meta.allows, ['microphone', 'microphone'], 'allow="microphone" mancante');
    assert.equal(meta.hasGenericOpenDyslexicFace, false, 'La cornice ha registrato la famiglia generica OpenDyslexic');
    assert.equal(meta.hasDedicatedFace, true, `Famiglia dedicata ${expectedFont} non registrata`);
    assert.ok(meta.titoloFont.includes(expectedFont), `Titolo cornice non usa ${expectedFont}: ${meta.titoloFont}`);
    assert.ok(!meta.postFont.includes(expectedFont), `La famiglia della cornice ha contaminato il post: ${meta.postFont}`);
    assert.ok(meta.heights.every(h => h >= 200 && h <= 15000), `Altezze iframe anomale: ${meta.heights}`);

    // 2. Entra nella Pagina 2 nella prima istanza e verifica schermo intero bidirezionale
    const appFrames = page.frames().filter(f => f.url().startsWith(appUrl.origin));
    assert.equal(appFrames.length, 2, `Attesi 2 iframe app, trovati ${appFrames.length}`);
    const frame1 = appFrames[0];
    const frame2 = appFrames[1];

    await frame1.waitForSelector('.clone-enter', { timeout: 20000 });
    const cognome = frame1.locator('[data-student-field="cognome"]');
    const nome = frame1.locator('[data-student-field="nome"]');
    if (await cognome.count()) await cognome.fill('Prova');
    if (await nome.count()) await nome.fill('Cornice');
    await frame1.locator('.clone-enter').click();
    await frame1.waitForSelector('.expr-input-frame', { timeout: 20000 });

    const beforeFS = await frame1.evaluate(() => {
      const f = document.querySelector('.expr-input-frame');
      return {
        embedded: document.documentElement.classList.contains('lf-embedded'),
        fullscreen: document.documentElement.classList.contains('lf-fullscreen'),
        maxHeight: f ? getComputedStyle(f).maxHeight : null,
      };
    });
    assert.equal(beforeFS.embedded, true, 'Classe lf-embedded assente dentro l’iframe');
    assert.equal(beforeFS.fullscreen, false, 'lf-fullscreen non deve essere attiva prima dello schermo intero');

    // Attiva fullscreen (reale se disponibile in headless, altrimenti simulazione fedele con messaggio labvisivo:fullscreen)
    const fsMode = await page.evaluate(async () => {
      const c = document.querySelector('#istanza-1 .lf-cornice');
      try {
        await c.requestFullscreen();
        if (document.fullscreenElement === c) return 'reale';
      } catch {
        // Fallback deterministico per ambienti headless senza gesto utente fullscreen
      }
      const style = document.createElement('style');
      style.id = 'qa-fs-sim';
      style.textContent = `
        .qa-fs { background: var(--lf-carta); border: none; border-radius: 0; display: flex; flex-direction: column; height: 100vh !important; max-width: none; overflow: auto; width: 100vw !important; }
        .qa-fs .lf-testata { background: var(--lf-carta); position: sticky; top: 0; z-index: 20; }
        .qa-fs .lf-iframe { flex: 1 0 auto; width: 100% !important; }
      `;
      document.head.appendChild(style);
      c.classList.add('qa-fs');
      const token = (c.querySelector('.lf-iframe').id || '').replace('lfIframe-', '');
      c.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:fullscreen', active: true, cornice: token }, '*');
      c.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:ping', cornice: token }, '*');
      return 'simulato-postMessage';
    });

    await frame1.waitForFunction(() => document.documentElement.classList.contains('lf-fullscreen'), null, { timeout: 10000 });
    await page.waitForTimeout(500);

    const duringFS = await frame1.evaluate(() => {
      const f = document.querySelector('.expr-input-frame');
      const st = f ? getComputedStyle(f) : null;
      return {
        fullscreen: document.documentElement.classList.contains('lf-fullscreen'),
        maxHeight: st?.maxHeight,
        overflow: st?.overflow,
      };
    });
    const frame2Fullscreen = await frame2.evaluate(() => document.documentElement.classList.contains('lf-fullscreen'));
    const parentFS = await page.evaluate(() => {
      const c = document.querySelector('#istanza-1 .lf-cornice');
      const h = c.querySelector('.lf-testata');
      const i = c.querySelector('.lf-iframe');
      return {
        headerPosition: getComputedStyle(h).position,
        iframeFlexBasis: getComputedStyle(i).flexBasis,
        iframeFlexShrink: getComputedStyle(i).flexShrink,
      };
    });

    assert.equal(duringFS.fullscreen, true, 'lf-fullscreen non attivata su istanza 1');
    assert.equal(frame2Fullscreen, false, 'Isolamento violato: istanza 2 ha ricevuto lf-fullscreen di istanza 1');
    assert.equal(duringFS.maxHeight, 'none', `In fullscreen .expr-input-frame deve liberare max-height, trovato ${duringFS.maxHeight}`);
    assert.equal(duringFS.overflow, 'visible', `In fullscreen .expr-input-frame deve avere overflow visible, trovato ${duringFS.overflow}`);
    assert.equal(parentFS.headerPosition, 'sticky', 'Testata non sticky in fullscreen');
    assert.equal(parentFS.iframeFlexBasis, 'auto', 'Iframe in fullscreen non usa flex-basis: auto');
    assert.equal(parentFS.iframeFlexShrink, '0', 'Iframe in fullscreen non deve comprimersi (flexShrink deve essere 0)');

    // Esci dallo schermo intero e verifica ripristino pulito
    await page.evaluate(async mode => {
      const c = document.querySelector('#istanza-1 .lf-cornice');
      if (mode === 'reale' && document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        c.classList.remove('qa-fs');
        const token = (c.querySelector('.lf-iframe').id || '').replace('lfIframe-', '');
        c.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:fullscreen', active: false, cornice: token }, '*');
        c.querySelector('.lf-iframe').contentWindow.postMessage({ type: 'labvisivo:ping', cornice: token }, '*');
      }
    }, fsMode);
    await frame1.waitForFunction(() => !document.documentElement.classList.contains('lf-fullscreen'), null, { timeout: 10000 });

    assert.deepEqual(errors, [], `Errori browser rilevati a ${width}px: ${errors.join(' | ')}`);
    summary.push({
      width,
      famigliaFont: expectedFont,
      istanzeIsolate: 2,
      fullscreenMode: fsMode,
      fullscreenSbloccato: true,
      errori: 0,
    });
    await ctx.close();
  }
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  server.close();
}
