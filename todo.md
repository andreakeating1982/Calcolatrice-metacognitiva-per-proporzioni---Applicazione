# Widget metacognitivo per il calcolo delle proporzioni — TODO

## Fase 1 — Infrastruttura, design e asset statici
- [x] Analisi repository sorgente `Widget-metacognitivo-per-il-calcolo-di-equazioni` e tabella allegata delle 5 proprietà
- [x] Scrivere `design.md` fedele al sistema visivo accessibile BES/DSA del Widget Equazioni
- [x] Installare dipendenze (`katex`, `ink-on`, `onnxruntime-web`, `html-to-image`, `tesseract.js`, `tsx`)
- [x] Copiare font auto-ospitati `OpenDyslexic`, `katex` per stampa PDF, modelli `ONNX` per scrittura a mano e stili (`clone-widget.css`, `photo-crop.css`, `styles.css`)
- [x] Aggiornare schema DB (`is_anonymous` in `user`, tabella `ai_rate_limit`) ed eseguire `pnpm db:push`
- [x] Configurare sessione anonima Better Auth, rate limit HMAC e route `/api/ai/$action`

## Fase 2 — Motore matematico deterministico per le proporzioni (`src/lib/proporzioni.ts`)
- [x] Rappresentazione esatta in aritmetica razionale (`BigInt`) senza errori floating-point
- [x] Parser delle proporzioni `A : B = C : D` con supporto a interi, frazioni impilate (`/`, `⁄`), decimali con virgola/punto, numeri periodici (`0,3per`), potenze intere, radici esatte ed espressioni algebriche lineari nei singoli termini
- [x] Supporto per **proporzioni con una incognita**:
  - Incognita in un solo termine (`3 : x = 6 : 8`, `(12 - x) : x = 5 : 1`, `(1/2 + 1/3) : x = 5 : 2`, ecc.)
  - Incognita in due termini / equazione di primo grado risultante (`(x + 2) : 3 = (x - 1) : 2`, ecc.)
  - Proporzione continua / secondo grado puro (`4 : x = x : 9`, `(x - 1) : 2 = 8 : (x - 1)`, ecc. con soluzioni ±)
- [x] Supporto per **proporzioni con due incognite** (`x` e `y` o qualsiasi coppia di lettere):
  - Con somma nota (`x : y = 3 : 5; x + y = 24`, oppure combinazioni lineari `2x + 3y = ...`)
  - Con differenza nota (`x : y = 7 : 3; x - y = 16`, anche quando `A < B` o `x < y`)
- [x] Implementazione esplicita e fedele di tutte le **5 proprietà della tabella allegata**:
  1. **Proprietà fondamentale** — *Il prodotto dei medi è uguale al prodotto degli estremi*
  2. **Proprietà dell'invertire** — *Se si scambia ogni antecedente con il proprio conseguente si ottiene un'altra proporzione*
  3. **Proprietà del permutare** — *Se si scambiano tra loro i medi, o gli estremi, o entrambi, si ottengono altre proporzioni*
  4. **Proprietà del comporre** — *La somma dei primi due termini sta al primo oppure al secondo termine come la somma degli ultimi due termini sta al terzo oppure al quarto termine*
  5. **Proprietà dello scomporre** — *La differenza dei primi due termini sta al primo oppure al secondo termine come la differenza degli ultimi due termini sta al terzo oppure al quarto termine*
- [x] Generazione per ogni box della **pillola rossa pre-calcolo** (che evidenzia in rosso solo il calcolo richiesto senza anticipare risultati) e della **pillola blu post-conferma** (che mostra lo stato aggiornato della proporzione)

## Fase 3 — Interfaccia utente, accessibilità, voce, foto e PDF
- [x] Pagina 1 (Welcome): titolo `WIDGET METACOGNITIVO PER IL CALCOLO DI PROPORZIONI`, anagrafica studente, barra accessibilità 5 moduli, informativa Privacy e IA
- [x] Pagina 2 (Input): inserimento a pezzi a mano (ONNX + IA), foto con `CropDialog`, dettatura vocale («sta a», «come», «con x più y uguale...») e tastiera + **selettore delle 5 proprietà** con enunciato esatto della tabella allegata
- [x] Pagina 3 (Svolgimento): visualizzazione proprietà scelta, pillola rossa pre-calcolo, box numerici con lavagna/tastiera/calcolatrice/`MOSTRA SOLUZIONE`/`COMPLETA ESERCIZIO`, esito finale stellare e `SCARICA PDF` (con indicazione della proprietà utilizzata)
- [x] Rigenerare i PDF scaricabili (`guida-notazioni-matematiche.pdf` e `tipologie-supportate-e-limiti.pdf`) con OpenDyslexic incorporato per le proporzioni

## Fase 4 — Verifica, test, checkpoint e anteprima
- [x] Scrivere ed eseguire test unitari sul motore delle proporzioni (`pnpm test:proporzioni`: 1 e 2 incognite × tutte le 5 proprietà)
- [x] Eseguire `pnpm verify` (`check-source`, `vite build`, `tsc --noEmit`)
- [x] Controllo screenshot desktop (1440px) e smartphone (390px) e flusso E2E Playwright
- [x] Salvare checkpoint e generare anteprima (`webdev_deploy` con `mode="preview"`)

## Fase 5 — Nuove funzionalità richieste (conteggio box, proporzioni non in forma normale, modalità senza feedback immediato)
- [x] Banner in alto alla terza pagina che indica il numero totale di box in cui l'IA ha costruito la proporzione (e, in modalità senza feedback immediato, l'eventuale variazione dinamica dei box aperti)
- [x] Riduzione guidata passo-passo in forma normale (`src/lib/proportionAst.ts` + `src/lib/proporzioni.ts`) per proporzioni inizialmente non ridotte in forma normale (una e due incognite, parentesi, proprietà distributiva, divisioni per costante, potenze, radici, decimali/periodici, riduzione monomi simili e rapporti in forma frazionaria)
- [x] Selettore in seconda pagina della modalità senza feedback immediato (accettazione anche di risposte errate senza giudizio immediato sui box e generazione dinamica dei box successivi in base ai risultati inseriti dall'utente, con confronto finale e nel PDF)
- [x] Test unitari (`pnpm test:proporzioni`), verifica statica (`pnpm verify`) e collaudo E2E Playwright a 1440px e 390px

## Fase 6 — Proposta IA editabile della proprietà, problemi misti testo+numeri (stile Lingue Facili) e menu a tendina modalità box
- [x] Rimozione dei pulsanti di selezione proprietà in seconda pagina e inserimento del riquadro automatico ed editabile in cui l'IA descrive in poche righe il tipo di esercizio e suggerisce la proprietà più indicata (con rilevamento live della proprietà anche se l'utente modifica il testo)
- [x] Supporto in seconda e terza pagina (e nel PDF) a esercizi misti con frasi e parti numeriche/algebriche come `Problema_uno.png` e `problema_due.png` (inclusi sistemi a due incognite che conducono a equazioni di 2° grado per sostituzione)
- [x] Trasformazione di `MODALITÀ DI SVOLGIMENTO DEI BOX` in menu a tendina `<select>` selezionabile e pulsante dedicato per confermare e andare alla pagina 3
- [x] Collaudo E2E completo su desktop (1440px) e smartphone (390px) con le due foto reali allegate dall'utente


## Fase 7 — Layout lavagne impilate (Lavagna 1, Lavagna 2, Lavagna 3 condizionale), Modalità svolgimento sotto Carica Foto e pulsante CONFERMA ESERCIZIO
- [x] Lavagna 2 (`IL TESTO O LA PROPORZIONE DELL'ESERCIZIO`) posizionata subito sotto la lavagna della scrittura a mano (Lavagna 1) con la stessa esatta ampiezza (`width: 100%`)
- [x] Lavagna 3 (`SUGGERIMENTO DELL'IA SU ESERCIZIO E PROPRIETÀ DA APPLICARE`) nascosta inizialmente e mostrata solo quando l'utente scrive un problema o un esercizio alfanumerico con proporzioni nella Lavagna 2, con la stessa ampiezza delle altre 2 lavagne
- [x] Sezione `MODALITÀ DI SVOLGIMENTO DEI BOX` posizionata sotto il tasto `CARICA UNA FOTO` con la stessa ampiezza e lo stesso colore di `CARICA UNA FOTO`, e spiegazioni visibili solo dopo che l'utente seleziona una delle opzioni del menu a tendina
- [x] Pulsante finale rinominato semplicemente `CONFERMA ESERCIZIO`, posizionato alla fine degli altri tasti con la stessa ampiezza e colore leggermente più scuro (`#7A3415`) rispetto agli altri pulsanti della pagina



## Fase 8 — Centratura titoli e selettore modalità, rinomina Lavagna 1 e Lavagna 2 ed eliminazione istruzioni ridondanti
- [x] Centrata la scritta `SELEZIONA UNA MODALITÀ` (senza puntini di sospensione) nel menu a tendina
- [x] Centrati tutti i titoli della Pagina 2 (`SCRIVI LA PROPORZIONE O IL PROBLEMA`, Lavagna 1, Lavagna 2, Lavagna 3, `MODALITÀ DI SVOLGIMENTO DEI BOX`, pannello dettatura/tastiera)
- [x] Rinominate e differenziate chiaramente Lavagna 1 (`DISEGNA A MANO LE FORMULE (DITO, PENNA O MOUSE)`) e Lavagna 2 (`SCRIVI DA TASTIERA PROPORZIONI O PROBLEMI CON TESTO`)
- [x] Eliminate tutte e tre le istruzioni testuali indicate nella Pagina 2



## Fase 9 — Correzione pulsante DETTATURA VOCALE e specchietto sola lettura TRASCRIZIONE LETTERARIA
- [x] Corretto il pulsante `DETTATURA VOCALE` (rimossa icona tastiera e dicitura tastiera guidata, apertura inline subito sotto il pulsante senza far scomparire le lavagne e gli altri pulsanti, gestione permessi microfono `Permissions-Policy: microphone=*` e reset errori)
- [x] Aggiornati `useRecorder.ts` (decodifica diretta `arrayBuffer()` in WAV PCM 16 kHz mono senza `fetch(blob:)`, stato `requesting`, flush `requestData()`) e `/api/ai/audio` (restituzione della sola trascrizione letteraria fedele dal microfono)
- [x] Eliminata interamente la sezione `2 · TRASCRIZIONE MATEMATICA` (e il pulsante `ANALIZZA CON IA`)
- [x] Reso lo specchietto `TRASCRIZIONE LETTERARIA` di sola lettura (`readOnly`) per riportare esclusivamente quanto registrato dal microfono, con `INSERISCI NELL’ESERCIZIO` e `CANCELLA`



## Fase 10 — Pulizia PDF (togli.png / togliere.png) e guida interattiva all'applicazione delle proprietà in Pagina 3
- [x] Rimossi sempre dal PDF (`src/lib/equationPdf.ts`) gli elementi mostrati nelle foto `togli.png` e `togliere.png` (dicitura sul totale box costruiti dall'IA, riga «PROPRIETÀ APPLICATA: ...», sistema estratto iniziale sotto il testo del problema e riquadro spiegazione IA con bordo laterale)
- [x] Creato il modulo di validazione deterministica delle proprietà (`src/lib/proportionPropertySteps.ts`) ed esteso `StepRecorder` (`emitRuleBox` in `src/lib/proportionAst.ts`)
- [x] Aggiornato il motore della Pagina 3 (`src/lib/proporzioni.ts`) e i componenti (`EquationClone.tsx`, `EquationCanvasAnswer.tsx`) affinché nessuna proprietà delle proporzioni (fondamentale, invertire, permutare, comporre, scomporre) né le sostituzioni intermedie siano mai applicate automaticamente, ma guidino passo-passo l'utente all'impostazione della proprietà e ai successivi calcoli (sia in modalità guidata sia in modalità senza feedback immediato)
- [x] Aggiornati e superati tutti i test automatici (`pnpm test:proporzioni`) e la verifica di produzione (`pnpm verify`)



## Fase 11 — Rimozione dall'app delle sezioni e scritte mostrate nelle 4 foto allegate
- [x] Eliminato dalla Pagina 2 (`EquationInput.tsx`) il riquadro `PROPRIETÀ RILEVATA DAL TESTO: ...` (`ELIMINA_3.png`), mantenendo attivo il rilevamento automatico della proprietà dal testo editato
- [x] Eliminato dalla Pagina 3 (`EquationClone.tsx`) il riquadro esplicativo dell'IA ripetuto sotto la proporzione (`ELIMINA_-_NON_OCCORRE_RISCRIVERLO_NELLA_TERZA_PAGINA.png`)
- [x] Eliminati dal riepilogo finale in modalità senza feedback immediato (`EquationClone.tsx`) sia il contatore `Box costruiti inizialmente dall’IA: ... · Box svolti nel tuo percorso: ...` (`ELIMINA_1.png`) sia il verdetto `Il risultato finale ottenuto coincide con la soluzione matematica esatta! / differisce...` (`ELIMINA_2.png`)
- [x] Ripuliti gli stili CSS associati in `src/clone-widget.css`

## Fase 12 — Cornice dinamica Blogger e aggiornamento DOCX codici del blog
- [x] Creata `cornice-dinamica/embed-proporzioni-template.html`, `cornice-dinamica/embed-proporzioni-dedicata.html` e `scripts/genera-cornice-font-inline.py` identici al modello dell'app originaria (`Widget-metacognitivo-per-il-calcolo-di-equazioni`), con URL di produzione `https://widget-metacognitivo-proporzioni.easy-peasy.site/`, font `OpenDyslexic` WOFF2 incorporati (`OpenDyslexicProporzioniCornice`), `allow="microphone"`, protocollo `labvisivo:height`/`labvisivo:ping` e isolamento multi-istanza
- [x] Collaudata la cornice dinamica con verifiche assert e QA Playwright su due istanze simultanee (1440 px e 390 px, zero errori CORS/console, adattamento dinamico dell'altezza e isolamento del token)
- [x] Inserito il `Codice 16 — WIDGET METACOGNITIVO PER IL CALCOLO DI PROPORZIONI` (e la riga dell'indice `MATEMATICA — Widget metacognitivo per il calcolo di proporzioni | Codice 16`) nel documento allegato `Codici_html_delle_cornici_dinamiche_del_blog_aggiornato.docx` preservando `Consolas 7pt`, sfondo `#F7F5F0` e tabelle `1..15` intatte

## Fase 14 — Schermo intero cornice e limite 15 box (1° dicembre 2026)
- [x] Schermo intero: la cornice segnala `labvisivo:fullscreen` all'app (listener `fullscreenchange` + ping), l'app aggiunge `html.lf-fullscreen` (heightSync), le aree di lavoro non restano più bloccate a 640 px, l'iframe conserva l'altezza inline e la cornice a schermo intero scorre con testata sticky — QA Playwright reale: zona di scrittura completamente visibile (screenTop 328, bottom 520, viewport 800), uscita pulita
- [x] Limite 15 box: avviso `clone-box-limit-warning` (role=alert, testid `avviso-superamento-15-box`) in testa alla pagina 3 quando `initialStepsCount > 15` (verificato con esercizio a 21 box), mai nel PDF; IA guidata a conti semplici/personalizzati (interi fino a 12, frazioni elementari, risultati interi) nel prompt `proponi-proprieta`
- [x] `pnpm check`, `pnpm test:proporzioni`, `pnpm verify` superati; Codice 16 nel DOCX aggiornato con la cornice corretta (verify_cornice OK, 0 paraId duplicati)

## Fase 13 — Correzione Codice 16 nel DOCX e materiali per il post Blogger
- [x] Individuati e corretti tutti gli errori del Codice 16 nel DOCX: rimossi i ~680 paragrafi Base64 WOFF2 con continuazioni `\` (che producevano 22 pagine di errori rossi in Word e rompevano il copia-incolla nell'editor HTML di Blogger), riallineata `cornice-dinamica/embed-proporzioni-dedicata.html` alle 570 righe pulite del Codice 2 pubblicato sul blog con font `OpenDyslexic` WOFF2 CORS-enabled (`Access-Control-Allow-Origin: *`, zero errori console), corretto il `;` in `segnaOnline()`, eliminati i `w14:paraId` duplicati e il `Titolo1` vuoto residuo in `word/document.xml`, aggiunto `<w:noProof/>` sui paragrafi `Consolas 7pt`
- [x] Testo del post riscritto in stile differenziato (apertura con dialogo in classe, focus su «sapere scegliere», chiusura senza formula dei commenti); DOCX di presentazione rigenerato: 12 righe totali ≤ 15, 166 parole
- [x] Prodotta la copertina clay adulta `1376×768` coerente con la serie `MATEMATICA` del blog e la presentazione breve `Presentazione_Widget_Metacognitivo_Proporzioni.docx` (12 righe totali ≤ 15, con hyperlink cliccabile)

## Export della Calcolatrice metacognitiva per proporzioni · produzione 9920
- [x] Separati i sorgenti pubblicati (`230c96d`) dalle guide di portabilità e dagli strumenti del kit IA.
- [x] Inclusi prompt per Equazioni ed Espressioni, mappa delle funzioni, differenze mirate, esempi e contratti di regressione; soglia verificabile a 15/16 box.
- [x] Aggiunti profilo Node/Render separato, istruzioni di ricostruzione, verifica dell’archivio e materiali editoriali dell’ultima versione. I dettagli delle verifiche sullo ZIP definitivo sono nel rapporto esterno di consegna; nessun deploy.

## Pagina 2 · selettore della modalità come quarto pulsante
- [x] Un solo comando «SELEZIONA MODALITÀ DI SVOLGIMENTO», stesso stile di dettatura e dei due comandi foto, senza pannello né seconda etichetta.
- [x] Verificate entrambe le modalità fino alla pagina 3, apertura nativa con clic e tocco emulato, focus e frecce da tastiera, testo grande al 160% e alto contrasto. I quattro comandi misurano tutti 448×48 px a viewport 1440 e 354×64 px a viewport 390. `node scripts/qa-modalita-select.mjs`, test motore, soglia 15/16 e `pnpm verify` superati.

## Pagina 2 · allineamento nel menu aperto
- [x] Intestazione e due modalità centrate su ogni riga, anche a capo. Pulsante chiuso identico ai tre vicini. Popup nativo stilizzabile e tendina accessibile caricata solo sui browser che non possono impaginare le option.
- [x] Verificate con `Range.getClientRects()` tutte le righe visibili rispetto al centro del pulsante: scarto massimo 0 px a 1440, 390 e 360 px (ultimo al 160% e alto contrasto), sia per il popup nativo sia per quello compatibile. Provate tastiera, tocco, annullamento e passaggio alla pagina 3 in entrambe le modalità. `pnpm verify`, test del motore e smoke UI 15/16 superati.


## Invio PDF via email, scala tipografica (min 14 pt, interlinea ≥ 1,5) e formule in grassetto marrone nei box
- [x] Ultima pagina (`EquationClone.tsx`, `CalculatorPanel.tsx`, `src/lib/proportionPdfDoc.ts`, `src/routes/api/share-pdf.ts`): aggiunto il pulsante «INVIA IL PDF PER EMAIL» con indirizzo predefinito (`andrea.centinaro@gmail.com`) modificabile e ripristinabile, salvataggio locale, generazione vettoriale reale del PDF (OpenDyslexic incorporato, frazioni impilate, sistemi con graffe, radici, zero elementi esclusi), upload reale su `/api/share-pdf` e modale `ShareReturnPanel` (copia link, apri con Gmail, scarica PDF, torna all'esercizio), sullo stesso modello dell'app Mappe Concettuali Matematica e Fisica.
- [x] Tipografia (`src/clone-widget.css`, `src/photo-crop.css`, `src/components/CropDialog.tsx`): scalato proporzionalmente tutto il testo dell'app oltre la Prima Pagina con dimensione minima di 14 pt (`1.17rem` = 18,72 px) e interlinea minima `1.5`, lasciando la Prima Pagina (`.lf-welcome` / `.clone-welcome-*`) completamente invariata al pixel.
- [x] Formule nei box (`src/lib/boxInlineFormulas.ts`, `src/components/EquationClone.tsx`, `src/components/EquationCanvasAnswer.tsx`, `src/clone-widget.css`): tutte le formule nei box — sia i blocchi KaTeX (operazione, formula della proprietà, guida, soluzione) sia le formule inline dentro le istruzioni (es. `B : A = D : C`, `ax² + bx + c = 0`, `Δ = b² − 4·a·c`) e la notazione da tastiera in «MOSTRA SOLUZIONE» — rese in grassetto marrone (`#8B3A1A`, e `#ffdb7b` in alto contrasto) per distinguerle nettamente dal resto delle istruzioni.
- [x] Collaudo completo superato: `pnpm verify`, `pnpm test:proporzioni`, `scripts/qa-pdf-doc.ts`, `scripts/qa-email-font-formulas.mjs`, `scripts/qa-modalita-select.mjs`, `KIT-IA/smoke-ui.mjs`, `KIT-IA/qa-cornice.mjs` e `check_site.mjs` (desktop + telefono + alto contrasto + 160%).


## Estensione scala tipografica (min 14 pt) e interlinea ≥ 1,5 alla Prima Pagina
- [x] Estesa anche alla Prima Pagina (`.lf-welcome` / `.clone-welcome-*`) la stessa scala proporzionale (`1,56×`) del resto dell'app: sottotitolo, privacy e avviso sessione a `1.17rem` (`14,04 pt` = `18,72 px`), campi studente e pulsante `ENTRA` a `1.37rem` (`16,44 pt` = `21,92 px`), titolo `h1` a `1.56rem` (`18,72 pt` = `24,96 px`), interlinea `≥ 1,5` (`var(--lf-lh, 1.65)` su titolo/sottotitolo/privacy, `1.5` su input e `ENTRA`).
- [x] Larghezza della card adattata proporzionalmente (`min(100%, 600px)`) con griglia 2×2 su desktop/Blogger e impilamento automatico a 1 colonna su smartphone (`≤ 540px`) e testo grande (`lf-large-text`), più contrasto dedicato per input e `ENTRA` in modalità Alto Contrasto (`lf-hc`).
- [x] Aggiornato `scripts/qa-email-font-formulas.mjs` per verificare `font >= 14pt` e `interlinea >= 1.5` su TUTTE le pagine (inclusa Pagina 1 con Privacy aperta); superati `pnpm verify`, `pnpm test:proporzioni`, Playwright desktop/phone/360px/160%/HC e ispezione visiva.