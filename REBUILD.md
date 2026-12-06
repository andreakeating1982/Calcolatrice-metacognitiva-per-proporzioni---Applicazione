# Ricostruire questa identica app

**Riferimento:** produzione pubblicata **9947**, runtime `7a0f5624e15f1a3ae27cd27b5281554a79db1da8`. I file applicativi e gli asset Cloudflare sono identici al rilascio; il kit IA, gli strumenti della cornice e il profilo Node sono materiale di esportazione. Non sono necessari altri repository o vecchi ZIP. Scompatta in una **cartella nuova**, entra nella radice contenente `package.json`, non installare niente nella produzione.

## Riproduzione Cloudflare / sviluppo locale

Linux/macOS (o WSL), Node **22.23.4**, pnpm **10.4.1** dal campo `packageManager`, Python **3.9+** per le mappe, il generatore cornice e la verifica. Per l’installazione iniziale occorrono internet o una cache pnpm completa. Non servono account o database per questi controlli.

```sh
corepack enable
pnpm --version
pnpm install --frozen-lockfile --prod=false
pnpm check
pnpm test:proporzioni
pnpm exec tsx scripts/qa-pdf-doc.ts
node --test KIT-IA/portabile.test.mjs
python3 cornice-dinamica/genera-cornice.py --check
python3 -m unittest cornice-dinamica/test_genera_cornice.py -v
pnpm exec tsx KIT-IA/verifica-dominio.mjs proporzioni KIT-IA/adattatore-proporzioni.ts
pnpm verify
```

`pnpm verify` esegue controlli delle route/form, build Vite (client e Worker), TypeScript. Non risolve le dipendenze a versioni nuove. Non modificare le versioni di `ink-on`, ONNX, KaTeX o il lockfile per zittire un avviso. Non è previsto `pnpm start` nel pacchetto Cloudflare. Per provare l’interfaccia:

```sh
pnpm dev                         # http://localhost:3000
# oppure, per provare la build Worker, a dev server spento:
pnpm preview                     # http://localhost:3000
```

**Dati:** usa solo dati fittizi. I test locali non richiedono `.env`; senza `DATABASE_URL` e `BETTER_AUTH_SECRET`, sessioni IA e login non sono operativi. L’immagine degli appunti non è un database. I due file SQL in `drizzle/` descrivono uno schema; non trasferiscono utenti, sessioni o credenziali. Per attivare servizi sul proprio hosting: [RENDER](RENDER.md). Non lanciare `db:push` come passo della ricostruzione.

## Contratto di identità

| Parte | Cosa controllare |
|---|---|
| Runtime | `src/` (comprese le route `/api/share-pdf`, `BoxModeMenuFallback.tsx`, `proportionPdfDoc.ts`, `boxInlineFormulas.ts`), `vite.config.ts`, `package.json`, `pnpm-lock.yaml`, `wrangler.jsonc`, `scripts/`, schema/migrazioni e `public/`: impronte dei sorgenti bloccate alla 9947 (`7a0f562`) in `KIT-IA/impronte-runtime.json`. |
| Artefatti | Dopo `pnpm verify`, `python3 portabilita/verifica-build.py dist/client`. Confronta l’insieme dei file e le impronte contro `KIT-IA/build-9947.sha256`, non solo il JS principale. Le due pagine HTML prerenderizzate contengono timestamp del router: se variano, normalizza esclusivamente il campo temporale `u` degli stati noti (`KIT-IA/html-stabile-9947.json`). Anche una differenza nel resto dell’HTML deve far fallire il controllo. |
| Modelli | In `public/models/comer/` devono esserci encoder, decoder e vocabolario reali; in `public/wasm/` i moduli `.mjs` e binari della stessa versione. Non devono essere pagine HTML di fallback. Per l’OCR foto conservare `public/tess/` e `public/tessdata/`. |
| UI, email PDF, tipografia, formule, selettore e cornice | Titolo esatto, scala tipografica proporzionale (font minimo 14 pt e interlinea ≥ 1,5 su tutte le pagine inclusa la prima), formule nei box in grassetto marrone, invio PDF via email modificabile con `ShareReturnPanel` (`scripts/qa-email-font-formulas.mjs`, `scripts/qa-pdf-doc.ts`), quarto pulsante uniforme `SELEZIONA MODALITÀ DI SVOLGIMENTO` con voci del menu centrate (`scripts/qa-modalita-select.mjs`), proposta editabile, conferma separata, numero iniziale di box, conferma del dettato, cornice cross-origin (`KIT-IA/qa-cornice.mjs`). Vedi le prove riutilizzabili in [COLLAUDO](KIT-IA/COLLAUDO.md). |

**Controllo e riesportazione:** `python3 portabilita/archivio.py verifica ../pacchetto.zip` verifica percorsi, CRC, inventario e tutte le impronte. Per riesportare da un tuo repository Git già pulito: `python3 portabilita/archivio.py crea ../copia-9947.zip`. Il file di uscita deve essere nuovo. Il controllo confronta i file applicativi bloccati alla 9947: se vuoi una nuova versione, aggiorna prima riferimento, test e impronte, non disattivare il controllo. `MANIFEST-EXPORT.json` è generato per ogni ZIP; non versionarlo in un nuovo repository, verrà rigenerato.

Non esiste una migrazione automatica tra lo ZIP, GitHub, Render, Blogger e l’app già pubblicata.
