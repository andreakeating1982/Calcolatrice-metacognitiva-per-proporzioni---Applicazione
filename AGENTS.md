# Regole per l’IA che riceve questo repository

**Prima scelta:** ricostruzione di Proporzioni → `REBUILD.md`; aggiornamento di Equazioni/Espressioni → `INIZIA-QUI.md` e il prompt del target. Le indicazioni specifiche dell’ultima versione del target prevalgono sulle ipotesi di nome dei file di `KIT-IA/mappa.json`.

## Confini

- Donatore: produzione Proporzioni **9947**, runtime `7a0f562`. L’esportazione non è un deploy. `src/routes/index.tsx` monta `EquationClone`, non il componente storico `EquationApp.tsx`. Il fatto che esistano anche `equazioni.ts` e `espressioni.ts` non rende questa applicazione il checkout aggiornato degli altri due prodotti.
- Durante il trapianto conserva parse/valutazione/controllo, gestione degli errori, C.E., notazione, sessioni, branding e PDF della materia di destinazione. La traccia non si cambia per far tornare il conto. Nessuna verifica “perché lo dice il modello”.
- UI accessibile: aiuti facoltativi, niente soluzione anticipata, voce letteraria distinta dall’inserimento, limite **orientativo** di 15 passi e avviso preventivo oltre soglia. Mantieni impostazioni e rimozioni approvate; in Proporzioni niente pulsanti delle cinque proprietà, niente riquadro di spiegazione duplicato né conteggio/metodo aggiunto al PDF.
- `src/routes/api/ai/$action.ts` e `src/routes/api/share-pdf.ts` applicano sessione, rate-limit, limiti di dimensione e validazione formato (`%PDF-`) prima di ogni operazione: preserva un controllo server almeno equivalente nel target. Non copiare segreti, token, identificativi, bucket o database. Usa input sintetici; niente nomi o soluzioni attese nelle richieste di riconoscimento. Non disabilitare errori 401/413/429 per far passare i test.
- Zero interventi su siti, post, servizi o dati reali per collaudare. Scegli una copia locale/branch; se serve un nuovo progetto, crealo separatamente nella sua chat. Non applicare le `.diff` alla cieca. Anteprima e conferma separata prima di pubblicare.

## Percorsi operativi

| Responsabilità | Punti di ingresso |
|---|---|
| Schermata 2 / schermata 3 | `src/components/EquationInput.tsx`, `src/components/BoxModeMenuFallback.tsx`, `src/components/EquationClone.tsx`, `src/components/EquationCanvasAnswer.tsx` |
| Motore/validazione Proporzioni | `src/lib/proporzioni.ts`, `proportionAst.ts`, `proportionPropertySteps.ts`, `mixedExercise.ts` |
| Grafia / dettato | `src/components/MathDrawCanvas.tsx`, `src/lib/handwritingInk.ts`, `src/hooks/useMathRecognition.ts`, `src/hooks/useRecorder.ts`, `src/lib/spokenEquation.ts` |
| Cornice dinamica e porting | `cornice-dinamica/embed-proporzioni-dedicata.html`, `cornice-dinamica/CORNICE-PORTABILITA-IA.md`, `cornice-dinamica/genera-cornice.py`, `src/lib/heightSync.ts`, `KIT-IA/qa-cornice.mjs` |
| Email PDF, tipografia ≥14 pt e formule marrone | `src/routes/api/share-pdf.ts`, `src/lib/proportionPdfDoc.ts`, `src/components/CalculatorPanel.tsx` (`ShareReturnPanel`), `src/lib/boxInlineFormulas.ts`, `src/clone-widget.css`, `src/photo-crop.css` |
| PDF/lettura/accessibilità | `src/lib/equationPdf.ts`, `src/lib/proportionPdfDoc.ts`, `src/hooks/useReadAloud.ts`, `src/contexts/AccessibilityContext.tsx`, `src/clone-widget.css` |
| Contratti del kit | `KIT-IA/prepara.py`, `portabile.mjs`, `portabile.test.mjs`, `casi.json`, `verifica-dominio.mjs`, `smoke-ui.mjs`, `qa-cornice.mjs`, `scripts/qa-modalita-select.mjs`, `scripts/qa-email-font-formulas.mjs`, `scripts/qa-pdf-doc.ts` |

## Prima della consegna

- [ ] Misura la situazione di partenza e annota commit del target e copertura. Per il donatore: `pnpm test:proporzioni && pnpm exec tsx scripts/qa-pdf-doc.ts && pnpm verify`. Per il kit e la cornice: `node --test KIT-IA/portabile.test.mjs && python3 cornice-dinamica/genera-cornice.py --check && python3 -m unittest cornice-dinamica/test_genera_cornice.py -v`.
- [ ] Ripeti l’installazione dal lockfile in una cartella vuota; distingui controlli reali di core/UI da API simulate e da funzioni non provate.
- [ ] Se cambi dominio, crea un adattatore e usa `KIT-IA/verifica-dominio.mjs`; esegui anche le suite native. Conferma a parte un esempio negativo e una modalità autonoma del target.
- [ ] Controlla font, modelli, guide PDF, cornice, esclusione dei dati privati, CRC e SHA-256; non inserire `.env`, build, dipendenze, log o copie di altre app. Consegna file e limiti verificati.
