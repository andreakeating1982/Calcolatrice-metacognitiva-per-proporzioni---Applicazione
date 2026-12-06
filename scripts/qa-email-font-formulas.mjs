// QA completo per i 3 requisiti:
// 1. Invio PDF via email nell'ultima pagina con indirizzo predefinito modificabile + upload reale /api/share-pdf + ShareReturnPanel.
// 2. Scala proporzionale font >= 14pt (18.67px) e interlinea >= 1.5 su TUTTA l'app (inclusa Pagina 1).
// 3. Formule nei box (blocchi KaTeX e formule inline nelle istruzioni) sempre in grassetto marrone #8B3A1A (e #ffdb7b in alto contrasto).
// Uso: node scripts/qa-email-font-formulas.mjs http://localhost:3000 /tmp/qa-3req
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pw = require(
  process.env.PLAYWRIGHT_PATH ||
    path.join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright'),
);

const BASE_URL = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const OUT_DIR = process.argv[3] || '/tmp/qa-3req';
fs.mkdirSync(OUT_DIR, { recursive: true });

const TOOLBAR_BASELINE = {
  '.clone-access-toolbar': { fontSize: '16px', lineHeight: '26.4px' },
  '.clone-toolbar-label': { fontSize: '10px', lineHeight: '16.5px' },
  '.clone-access-toolbar button': { fontSize: '11px', lineHeight: '18.15px' },
  '.clone-toolbar-percent': { fontSize: '11px', lineHeight: '18.15px' },
};

async function auditTypography(page, rootSelector, label) {
  const issues = await page.evaluate(sel => {
    const root = document.querySelector(sel);
    if (!root) return [{ error: `Missing root ${sel}` }];
    const violations = [];
    const MIN_PX = 18.65; // 14pt = 18.6667px (tolleranza 0.02px per subpixel)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const el = node.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      if (el.closest('[role="toolbar"], .sr-only, .katex-mathml, .katex-html, script, style')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const fs = parseFloat(cs.fontSize);
      const lh = cs.lineHeight === 'normal' ? fs * 1.2 : parseFloat(cs.lineHeight);
      const ratio = lh / fs;
      if (fs < MIN_PX || ratio < 1.49) {
        violations.push({
          tag: el.tagName,
          cls: typeof el.className === 'string' ? el.className : '',
          text: el.textContent?.trim().slice(0, 60),
          fontSize: Number(fs.toFixed(2)),
          lineHeight: Number(lh.toFixed(2)),
          ratio: Number(ratio.toFixed(3)),
        });
      }
    }
    // Controlla anche input/textarea/select visibili
    for (const ctrl of root.querySelectorAll('input, textarea, select')) {
      if (ctrl.closest('[role="toolbar"], .sr-only') || ctrl.type === 'hidden') continue;
      const cs = getComputedStyle(ctrl);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const rect = ctrl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const fs = parseFloat(cs.fontSize);
      const lh = cs.lineHeight === 'normal' ? fs * 1.2 : parseFloat(cs.lineHeight);
      const ratio = lh / fs;
      if (fs < MIN_PX || ratio < 1.49) {
        violations.push({
          tag: ctrl.tagName,
          cls: typeof ctrl.className === 'string' ? ctrl.className : '',
          text: ctrl.getAttribute('placeholder') || ctrl.getAttribute('aria-label') || '',
          fontSize: Number(fs.toFixed(2)),
          lineHeight: Number(lh.toFixed(2)),
          ratio: Number(ratio.toFixed(3)),
        });
      }
    }
    const overflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return { violations, overflowX };
  }, rootSelector);

  if (issues.violations?.length) {
    console.error(`TYPO VIOLATIONS [${label}]:`, JSON.stringify(issues.violations, null, 2));
  }
  assert.equal(issues.violations?.length, 0, `Violazioni tipografia (>=14pt, lh>=1.5) in ${label}`);
  assert.ok(issues.overflowX <= 1, `Overflow orizzontale (${issues.overflowX}px) in ${label}`);
}

const browser = await pw.chromium.launch({ headless: true });
const report = { desktop: {}, phone: {}, emailRealUpload: null, login: {} };

for (const profile of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
]) {
  const ctx = await browser.newContext({ viewport: { width: profile.width, height: profile.height } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => consoleErrors.push(err.message));

  // Intercetta window.open per catturare l'URL Gmail senza bloccare il test
  await page.addInitScript(() => {
    window.__openedPopups = [];
    const origOpen = window.open.bind(window);
    window.open = function (url, target, features) {
      const rec = { initialUrl: String(url || ''), finalUrl: String(url || ''), closed: false };
      window.__openedPopups.push(rec);
      if (String(url || '') === 'about:blank') {
        return {
          closed: false,
          opener: window,
          location: {
            replace(nextUrl) {
              rec.finalUrl = String(nextUrl);
            },
          },
          close() {
            rec.closed = true;
            this.closed = true;
          },
        };
      }
      return { closed: false, close() { rec.closed = true; } };
    };
    window.__origOpen = origOpen;
  });

  // 1. PAGINA 1: scala proporzionale >= 14pt e interlinea >= 1.5 (inclusa Privacy aperta)
  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.clone-welcome-card');
  if (profile.name === 'desktop') {
    const tbNow = await page.evaluate(sels => {
      const out = {};
      for (const s of sels) {
        const el = document.querySelector(s);
        const cs = el ? getComputedStyle(el) : null;
        out[s] = cs ? { fontSize: cs.fontSize, lineHeight: cs.lineHeight } : null;
      }
      return out;
    }, Object.keys(TOOLBAR_BASELINE));
    for (const [sel, expected] of Object.entries(TOOLBAR_BASELINE)) {
      assert.deepEqual(tbNow[sel], expected, `Toolbar accessibilità alterata su ${sel}`);
    }
  }
  await auditTypography(page, '.lf-welcome', `Pagina 1 (${profile.name})`);
  // Verifica anche la proporzione gerarchica: h1 > input/enter > sub/privacy >= 14pt
  const p1Metrics = await page.evaluate(() => {
    const m = sel => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      const lh = parseFloat(cs.lineHeight);
      return {
        fontSize: Number(fs.toFixed(2)),
        lineHeight: Number(lh.toFixed(2)),
        ratio: Number((lh / fs).toFixed(3)),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    };
    return {
      h1: m('.clone-welcome-card h1'),
      sub: m('.clone-welcome-sub'),
      input: m('.clone-welcome-grid input'),
      enter: m('.clone-enter'),
      privacySummary: m('.clone-privacy summary'),
    };
  });
  assert.ok(p1Metrics.h1.fontSize > p1Metrics.input.fontSize, 'H1 pagina 1 deve essere più grande degli input');
  assert.ok(p1Metrics.input.fontSize > p1Metrics.sub.fontSize, 'Input/ENTRA pagina 1 devono essere più grandi del sottotitolo');
  assert.ok(p1Metrics.sub.fontSize >= 18.65, 'Sottotitolo pagina 1 deve essere almeno 14pt');
  assert.ok(p1Metrics.privacySummary.fontSize >= 18.65, 'Privacy pagina 1 deve essere almeno 14pt');
  await page.screenshot({ path: path.join(OUT_DIR, `p1-${profile.name}.png`), fullPage: true });
  // Controlla anche il testo interno di PRIVACY E IA aperto
  await page.click('.clone-privacy summary');
  await auditTypography(page, '.lf-welcome', `Pagina 1 con privacy aperta (${profile.name})`);
  await page.click('.clone-privacy summary');

  // Entra in Pagina 2
  await page.fill('[data-student-field="cognome"]', 'Rossi');
  await page.fill('[data-student-field="nome"]', 'Mario');
  await page.fill('[data-student-field="classe"]', '2A');
  await page.click('.clone-enter');
  await page.waitForSelector('[data-testid="testo-esercizio"]');

  // 2. PAGINA 2: inserisci proporzione e controlla tipografia >= 14pt + lh >= 1.5
  await page.fill('[data-testid="testo-esercizio"]', '(5/3 - x) : x = (1/2 + y) : y; x - y = 1/6');
  await page.waitForSelector('[data-testid="riquadro-proposta-ia"]');
  await page.waitForSelector('[data-testid="anteprima-proporzione-estratta"]');
  await auditTypography(page, '.expr-input-page', `Pagina 2 (${profile.name})`);
  await page.screenshot({ path: path.join(OUT_DIR, `p2-${profile.name}.png`), fullPage: true });

  // Scegli modalità guidata e conferma esercizio -> Pagina 3
  const hasNativeSelect = (await page.locator('[data-testid="select-modalita-box"]').count()) > 0;
  if (hasNativeSelect) {
    await page.selectOption('[data-testid="select-modalita-box"]', 'guided');
  } else {
    await page.click('[data-testid="sezione-modalita-box"] button');
    await page.click('[role="option"]:has-text("CON FEEDBACK IMMEDIATO")');
  }
  await page.click('[data-testid="vai-pagina-3"]');
  await page.waitForSelector('[data-testid="operazione-box"]');

  // 3. PAGINA 3: controlla tipografia >= 14pt + lh >= 1.5 + formule in grassetto marrone!
  // Apri anche MOSTRA SOLUZIONE nel box 1 per verificare la formula marrone grassetto anche lì
  await page.click('[data-testid="mostra-soluzione"]');
  await page.waitForSelector('[data-testid="soluzione-calcolatrice"]');
  await auditTypography(page, '.expr-exercise-scroll', `Pagina 3 (${profile.name})`);

  const formulaCheck = await page.evaluate(() => {
    const card = document.querySelector('.clone-step-card');
    const opKatex = card?.querySelector('.clone-step-operation .katex');
    const formulaKatex = card?.querySelector('.clone-step-formula .katex');
    const solKatex = card?.querySelector('.clone-solution-math .katex');
    const inlineFormulas = Array.from(card?.querySelectorAll('.clone-inline-formula') || []);
    const redSpan = card?.querySelector('.clone-context-pill [style*="C81E1E" i], .clone-context-pill [style*="200, 30, 30"]');
    const info = el => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { color: cs.color, fontWeight: cs.fontWeight, text: el.textContent?.trim().slice(0, 50) };
    };
    return {
      opKatex: info(opKatex),
      formulaKatex: info(formulaKatex),
      solKatex: info(solKatex),
      inlineCount: inlineFormulas.length,
      inlineSample: inlineFormulas.slice(0, 4).map(info),
      redStillRed: redSpan ? getComputedStyle(redSpan).color : null,
    };
  });
  assert.equal(formulaCheck.opKatex?.color, 'rgb(139, 58, 26)', 'Operazione nel box deve essere marrone #8B3A1A');
  assert.equal(formulaCheck.opKatex?.fontWeight, '700', 'Operazione nel box deve essere grassetto');
  if (formulaCheck.formulaKatex) {
    assert.equal(formulaCheck.formulaKatex.color, 'rgb(139, 58, 26)', 'Formula di riferimento deve essere marrone #8B3A1A');
    assert.equal(formulaCheck.formulaKatex.fontWeight, '700', 'Formula di riferimento deve essere grassetto');
  }
  assert.equal(formulaCheck.solKatex?.color, 'rgb(139, 58, 26)', 'Soluzione nel box deve essere marrone #8B3A1A');
  assert.equal(formulaCheck.solKatex?.fontWeight, '700', 'Soluzione nel box deve essere grassetto');
  if (formulaCheck.inlineCount > 0) {
    for (const s of formulaCheck.inlineSample) {
      assert.equal(s.color, 'rgb(139, 58, 26)', `Formula inline non marrone: ${s.text}`);
      assert.equal(s.fontWeight, '700', `Formula inline non grassetto: ${s.text}`);
    }
  }
  if (formulaCheck.redStillRed) {
    assert.equal(formulaCheck.redStillRed, 'rgb(200, 30, 30)', 'Pillola pre-calcolo deve conservare il rosso #C81E1E');
  }
  // Scorri al bordo superiore del BOX 1 per fotografare pillola pre-box, operazione marrone grassetto, formula e istruzioni
  await page.locator('#step-1').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT_DIR, `p3-box-top-${profile.name}.png`), fullPage: false });
  // Verifica anche la soluzione da tastiera in marrone grassetto
  const solKbdColor = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="soluzione-da-tastiera"]');
    return el ? { color: getComputedStyle(el).color, weight: getComputedStyle(el).fontWeight } : null;
  });
  assert.equal(solKbdColor?.color, 'rgb(139, 58, 26)', 'Formula da tastiera in MOSTRA SOLUZIONE deve essere marrone #8B3A1A');
  assert.equal(solKbdColor?.weight, '700');

  // Verifica anche un box con formule inline nel prompt (es. proprietà fondamentale: B · C = A · D) + calcolatrice modal
  await page.click('[data-testid="calculator-open"]');
  await page.waitForSelector('[data-testid="calculator-overlay"]');
  await auditTypography(page, '.lf-return-dialog', `CalculatorPanel (${profile.name})`);
  await page.click('[data-testid="calculator-close"]');

  // 4. ULTIMA PAGINA: completa esercizio -> vai all'esito finale
  await page.click('[data-testid="completa-esercizio"]');
  await page.waitForSelector('[data-testid="direct-send-btn"]');

  // Apri il pannello INDIRIZZO EMAIL DESTINATARIO, verifica default andrea.centinaro@gmail.com e cambio indirizzo
  await page.click('[data-testid="toggle-share-destination"]');
  await page.waitForSelector('[data-testid="input-email-destinatario"]');
  const defaultEmail = await page.inputValue('[data-testid="input-email-destinatario"]');
  assert.equal(defaultEmail, 'andrea.centinaro@gmail.com', 'Email predefinita deve essere andrea.centinaro@gmail.com');

  // Test validazione indirizzo non valido
  await page.fill('[data-testid="input-email-destinatario"]', 'non-valida');
  await page.click('[data-testid="direct-send-btn"]');
  await page.waitForSelector('[data-testid="errore-invio-email"]');

  // Cambia indirizzo e verifica pulsante RIPRISTINA PREDEFINITO
  await page.fill('[data-testid="input-email-destinatario"]', 'docente.test@scuola.it');
  await page.waitForSelector('[data-testid="reset-email-default"]');
  await auditTypography(page, '.expr-exercise-scroll', `Ultima pagina (${profile.name})`);
  await page.screenshot({ path: path.join(OUT_DIR, `p4-lastpage-${profile.name}.png`), fullPage: true });

  // Test invio PDF reale (upload verso /api/share-pdf solo su desktop, su mobile verifica ripristino default + click)
  if (profile.name === 'desktop') {
    await page.click('[data-testid="direct-send-btn"]');
    await page.waitForSelector('[data-testid="share-return-overlay"]', { timeout: 30000 });
    await auditTypography(page, '.lf-return-dialog', `ShareReturnPanel (${profile.name})`);
    await page.screenshot({ path: path.join(OUT_DIR, `p4-share-modal-${profile.name}.png`) });

    const modalCheck = await page.evaluate(() => {
      const overlay = document.querySelector('[data-testid="share-return-overlay"]');
      const gmailHref = overlay?.querySelector('[data-testid="share-open-gmail"]')?.getAttribute('href') || '';
      const dlHref = overlay?.querySelector('[data-testid="share-download-pdf"]')?.getAttribute('href') || '';
      const copyBtn = overlay?.querySelector('[data-testid="copy-pdf-link-btn"]');
      const text = overlay?.textContent || '';
      const popups = window.__openedPopups || [];
      return {
        gmailHref,
        dlHref,
        hasCopyBtn: Boolean(copyBtn),
        hasApriAppEmail: /APRI APP EMAIL/i.test(text),
        hasClassroom: /CLASSROOM/i.test(text),
        mentionsDest: text.includes('docente.test@scuola.it'),
        lastPopupUrl: popups[popups.length - 1]?.finalUrl || '',
      };
    });
    assert.ok(modalCheck.mentionsDest, 'Modale deve confermare il destinatario modificato');
    assert.ok(modalCheck.gmailHref.startsWith('https://mail.google.com/mail/?view=cm&fs=1&to=docente.test%40scuola.it'), 'Link Gmail errato');
    assert.equal(modalCheck.hasApriAppEmail, false, 'NON deve esistere APRI APP EMAIL');
    assert.equal(modalCheck.hasClassroom, false, 'NON deve esistere Google Classroom');
    assert.ok(modalCheck.hasCopyBtn, 'Deve esserci il pulsante COPIA LINK DIRETTO DEL PDF (upload cloud riuscito)');

    // Estrai URL pubblico del PDF dal link Gmail e verifica che sia davvero scaricabile (HTTP 200 + %PDF-)
    const bodyParam = new URL(modalCheck.gmailHref).searchParams.get('body') || '';
    const urlMatch = bodyParam.match(/https?:\/\/[^\s]+\.pdf/);
    assert.ok(urlMatch, `Link diretto PDF mancante nel corpo Gmail: ${bodyParam}`);
    const publicPdfUrl = urlMatch[0];
    const pdfResp = await fetch(publicPdfUrl);
    assert.equal(pdfResp.status, 200, `URL PDF pubblico non raggiungibile: ${pdfResp.status}`);
    const pdfBuf = Buffer.from(await pdfResp.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-', 'Il file caricato su R2 non inizia con %PDF-');
    report.emailRealUpload = { publicPdfUrl, status: pdfResp.status, bytes: pdfBuf.length };

    await page.click('[data-testid="share-return-btn"]');
    await page.waitForSelector('[data-testid="share-return-overlay"]', { state: 'detached' });

    // Verifica RIPRISTINA PREDEFINITO
    await page.click('[data-testid="reset-email-default"]');
    assert.equal(await page.inputValue('[data-testid="input-email-destinatario"]'), 'andrea.centinaro@gmail.com');
  } else {
    // Su mobile testa anche il modale ShareReturnPanel (ripristina prima il default)
    await page.click('[data-testid="reset-email-default"]');
    assert.equal(await page.inputValue('[data-testid="input-email-destinatario"]'), 'andrea.centinaro@gmail.com');
    await page.click('[data-testid="direct-send-btn"]');
    await page.waitForSelector('[data-testid="share-return-overlay"]', { timeout: 30000 });
    await auditTypography(page, '.lf-return-dialog', `ShareReturnPanel (${profile.name})`);
    await page.screenshot({ path: path.join(OUT_DIR, `p4-share-modal-${profile.name}.png`) });
    await page.click('[data-testid="share-return-btn"]');
  }

  // Verifica anche alto contrasto su Pagina 3 box (formule #ffdb7b)
  await page.click('.clone-review:has-text("RIVEDI I PASSAGGI")');
  await page.waitForSelector('.clone-step-card');
  await page.click('button[aria-label="Cambia la modalità di lettura"]');
  const hcColor = await page.evaluate(() => {
    const el = document.querySelector('.clone-step-card .clone-box-formula .katex');
    return el ? { color: getComputedStyle(el).color, weight: getComputedStyle(el).fontWeight } : null;
  });
  assert.equal(hcColor?.color, 'rgb(255, 219, 123)', 'In alto contrasto le formule nei box devono essere giallo oro #ffdb7b');
  assert.equal(hcColor?.weight, '700');

  assert.equal(consoleErrors.length, 0, `Errori console in ${profile.name}: ${consoleErrors.join(' | ')}`);
  report[profile.name] = { ok: true, formulaCheck, hcColor };
  await ctx.close();
}

// 5. Controlla anche /login (font >= 14pt e lh >= 1.5)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.clone-login-card');
  await auditTypography(page, '.clone-login-page', 'Login (desktop)');
  report.login = { ok: true };
  await ctx.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 2));
