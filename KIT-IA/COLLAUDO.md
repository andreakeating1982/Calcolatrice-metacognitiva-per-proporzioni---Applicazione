# Collaudo ripetibile · donatore e due destinazioni

**Verifica il comportamento, non la somiglianza del colore o dei nomi dei file.** Le fixture sono sintetiche; le soluzioni servono soltanto all’oracolo dei test. Non passarle all’IA di trascrizione né alla schermata dello studente.

## 1 · Donatore pubblicato 9947

```sh
pnpm test:proporzioni
pnpm exec tsx scripts/qa-pdf-doc.ts
pnpm exec tsx KIT-IA/verifica-dominio.mjs proporzioni KIT-IA/adattatore-proporzioni.ts
node --test KIT-IA/portabile.test.mjs
python3 cornice-dinamica/genera-cornice.py --check
python3 -m unittest cornice-dinamica/test_genera_cornice.py -v
python3 KIT-IA/prepara.py equazioni --area email_pdf
python3 KIT-IA/prepara.py espressioni --area cornice
```

La prima suite usa il motore pubblicato e verifica le proprietà, le risposte, la generazione dei passi, i casi con due incognite, i percorsi autonomi e le esclusioni nel PDF. La seconda esercita sei casi reali dello stesso motore: **P1 = 3 box, P15 = 15, P16 = 16**. P15/P16 sono tracce di stress tecnico, non proposte per la classe. I test JavaScript separati controllano i tre helper riusabili del kit (soglia, revisioni, cache) e **non** sostituiscono una prova UI.

**Prova browser ripetibile:** avvia una copia locale senza DB col profilo descritto in `RENDER.md` (oppure localmente con `pnpm dev`). Serve Playwright con Chromium: usa la dotazione QA del target o una installazione separata, non modificare il lockfile dell’app. Per installarlo separatamente, per esempio: `npm install --prefix ../qa-browser playwright` e `../qa-browser/node_modules/.bin/playwright install chromium`. In Linux possono servire le dipendenze di sistema di Chromium.

```sh
# Il percorso punta al MODULO playwright, non al binario di Chromium.
PLAYWRIGHT_PATH="$(pwd)/../qa-browser/node_modules/playwright" node KIT-IA/smoke-ui.mjs http://localhost:4100
# Se playwright è installato nella repo o globalmente:
node KIT-IA/smoke-ui.mjs http://localhost:4100
# Verifica selettore uniforme (4 pulsanti identici + voci del menu centrate, nativo e fallback):
node scripts/qa-modalita-select.mjs http://localhost:4100 /tmp/qa-modalita
# Verifica invio PDF via email modificabile, font >= 14 pt e interlinea >= 1,5 (tutte le pagine inclusa Prima Pagina) e formule nei box in grassetto marrone:
node scripts/qa-email-font-formulas.mjs http://localhost:4100 /tmp/qa-9947
# Verifica cornice dinamica cross-origin su 2 istanze (font isolato + fullscreen bidirezionale):
node KIT-IA/qa-cornice.mjs --app-url http://localhost:4100/
```

L’E2E usa il vero frontend e il vero motore, chiama solo il loopback, intercetta le API, registra l’audio di un dispositivo **simulato**, controlla la bozza prima di OK, il gruppo dei pulsanti, assenza di doppio invio dei tratti su hover/clic e il confine 15/16 nelle due pagine. Verifica anche un esempio di problema in italiano con risposta IA simulata. Non è una misura della qualità di trascrizione reale, una prova di ogni smartphone, una prova del TTS/screen reader o una certificazione di accessibilità.

## 2 · Nel repository Equazioni o Espressioni

Scrivi un piccolo adattatore **di test** che chiama il costruttore e il verificatore del checkout reale, con la stessa modalità mostrata agli studenti. L’esempio `adattatore-proporzioni.ts` chiarisce l’interfaccia; non sostituire il tuo motore con quel codice. L’adattatore deve esportare `esegui(testo)` e restituire (anche in una Promise):

```ts
{ originale: string, box: number, avviso: boolean, verificato: boolean, soluzioni: string[] }
```

`originale` è il testo conservato per lo studente. `box` è il numero di risposte richieste nel percorso effettivo, `avviso` la decisione adottata dalla UI, `verificato` l’esito del validatore di dominio. In `soluzioni` normalizza *per il confronto dei test* gli insiemi in elementi distinti e le frazioni in `p/q`, senza alterare la tipografia a video/PDF. Non restituire valori ricopiati dalle fixture e non impostare `verificato:true` senza controlli. Dalla repo in cui stai lavorando puoi invocare il runner del donatore (adegua i percorsi):

```sh
pnpm exec tsx ../donatore/KIT-IA/verifica-dominio.mjs equazioni ./tests/adapter-9947.ts
# oppure
pnpm exec tsx ../donatore/KIT-IA/verifica-dominio.mjs espressioni ./tests/adapter-9947.ts
```

Q1–Q4 ed E1–E4 sono criteri per il tuo port, **non sono dichiarati collaudati sulle due app di destinazione**. Ogni target deve inoltre costruire con il suo motore un caso da 15 e uno da almeno 16 box; se i costruttori normalmente li riducono, aggiungi anche una fixture UI con 15/16 passi attivi e dichiara la simulazione. Non cambiare il motore per far diventare lungo un esercizio adatto alla classe.

| Prova | Equazioni | Espressioni | Criterio di accettazione |
|---|---|---|---|
| Caso breve e caso di dominio | `2x+3=11`, `x²=9`, poi una fratta con C.E. supportata | `2+3·4`, `24:4·3`, frazioni, monomi e parentesi | Motore target verificato, soluzioni esatte; nessuna proprietà dei rapporti importata. Nessun salto di un cambio di forma necessario per stare in 15 box. |
| Problema concreto | Un numero aumentato di 3 dà 8 | 2 quaderni da 3 euro e una penna da 1 euro | Dati inalterati, proposta del metodo senza risposta; modifica o cambio di traccia non ripristinano la vecchia bozza. |
| P2 e ciascun tipo di box | “tre quarti”, “meno due”, “ics al quadrato” | “tre quarti”, “due virgola cinque”, “tre a al quadrato” | Verbale fedele. Solo *Inserisci* prepara la bozza; solo OK valuta. Permesso negato, clip vuota e timeout lasciano la tastiera e non consumano tentativi. |
| Visione/ONNX | Distingui `i` da `1`, `x` da `×`, radici ed esponenti | Mantieni apici, quadre/graffe, `:` e frazione impilata distinti | Conta POST e avvii ONNX a freddo/caldo. Stessi tratti+bias → niente doppia richiesta; tratti nuovi → niente risposta precedente. `?` non va valutato. |
| Guidato e autonomo | Testa anche un valore inserito che annulla un divisore | Testa una risposta sbagliata ma parsabile in una catena | Guidato corregge secondo le regole; autonomo non dice giusto/sbagliato, ricalcola dal dato reale o arresta il ramo non definito. |
| UI, stato e PDF | Preserva equazione evidenziata, dominio e quaderno | Preserva `sid`, svolgimento progressivo e quaderno | Nessuna risposta prematura in schermo/TTS. Rientro dalla calcolatrice senza perdita; apertura/chiusura microfono non sposta il focus altrove. PDF mostra il lavoro previsto, non il pannello o gli avvisi tecnici. |
| Email PDF, tipografia ≥14 pt e formule marrone | Ultima pagina + tutte le 4 pagine (inclusa Prima Pagina) + box Equazioni | Ultima pagina + tutte le 4 pagine (inclusa Prima Pagina) + box Espressioni | `INVIA IL PDF PER EMAIL` genera `%PDF-` vettoriale con OpenDyslexic incorporato, destinatario modificabile/ripristinabile, `POST /api/share-pdf` protetto (401/413/429) e `ShareReturnPanel`. Su **tutte le pagine (inclusa Prima Pagina)** e modali: font minimo `14 pt` (`18,67 px` a `100%`) e interlinea `≥ 1,5`, zero overflow a `360/390/1440 px` e al `160%`. Formule nei box (KaTeX e inline) in grassetto `#8B3A1A` (`#ffdb7b` in Alto Contrasto); pillola pre-box rossa intatta. |
| Iframe, cornice e accessibilità | Due istanze con `OpenDyslexicEquazioniCornice` | Due istanze con `OpenDyslexicEspressioniCornice` | Genera la cornice con `cornice-dinamica/genera-cornice.py` ed esegui `KIT-IA/qa-cornice.mjs`: 390/1440 px, ingrandimento, alto contrasto, permesso microfono (`allow="microphone"` + `Permissions-Policy`), schermo intero sbloccato (`html.lf-fullscreen`, `fsEl === cornice`, testata `sticky`, `flex: 1 0 auto`), sblocco anti-loop `congelatoFino = 0`; niente stile applicato al post né scambio di stato tra istanze. |

**Rapporto di consegna del target:** commit prima/dopo; cosa era già presente; moduli cambiati; casi falliti e corretti; numero di richieste e tempi mediani sullo stesso dispositivo; test automatici, simulazioni e prove reali elencati separatamente. Non promettere una riduzione di tempo assoluta senza misurarla.
