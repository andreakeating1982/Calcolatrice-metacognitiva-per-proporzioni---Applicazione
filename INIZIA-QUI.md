# Da dove iniziare

**Calcolatrice metacognitiva per proporzioni · produzione 9947 · 6 dicembre 2026**  
Questa cartella ha due funzioni: ricostruire la calcolatrice pubblicata oppure usarla come *donatrice* di miglioramenti — inclusi l’**invio del PDF finale per email con destinatario modificabile**, la **scala tipografica proporzionale (font minimo 14 pt e interlinea ≥ 1,5 su tutte le pagine inclusa la prima)**, le **formule nei box sempre in grassetto marrone**, il pulsante selettore uniforme con voci centrate e **tutte le modifiche recenti della cornice dinamica**. Per aggiornare un’altra app, la base su cui lavorare è **il repository di quell’app**, non una copia rinominata di Proporzioni.

| Voglio… | Cosa dare all’IA |
|---|---|
| Aggiornare la mia app **Equazioni** (email PDF, tipografia ≥14 pt, formule marrone, voce, grafia, 15 box, selettore e cornice) | Apri la chat/progetto di Equazioni. Allega questo ZIP e incolla [il prompt per Equazioni](KIT-IA/PROMPT-EQUAZIONI.md). |
| Aggiornare la mia app **Espressioni** (email PDF, tipografia ≥14 pt, formule marrone, voce, grafia, 15 box, selettore e cornice) | Apri la chat/progetto di Espressioni. Allega questo ZIP e incolla [il prompt per Espressioni](KIT-IA/PROMPT-ESPRESSIONI.md). |
| Clonare **solo le modifiche della cornice dinamica** su Equazioni/Espressioni | Leggi [CORNICE-PORTABILITA-IA.md](cornice-dinamica/CORNICE-PORTABILITA-IA.md), usa `cornice-dinamica/genera-cornice.py` e collauda con `KIT-IA/qa-cornice.mjs`. |
| Ricostruire **Proporzioni** | Segui [REBUILD](REBUILD.md). Per l’avvio su Render trovi un profilo Node separato in [RENDER](RENDER.md). |

**Istruzione breve da incollare:** «Lavora sull’app di questa chat. Usa lo ZIP 9947 come riferimento, leggi `INIZIA-QUI.md` e `cornice-dinamica/CORNICE-PORTABILITA-IA.md`, e segui il prompt della mia materia. Porta solo i miglioramenti mancanti (inclusi invio email PDF modificabile, scala font ≥ 14 pt e interlinea ≥ 1,5 su tutte le pagine inclusa la prima, formule nei box in grassetto marrone e cornice dinamica aggiornata). Mantieni motore, notazione, sessioni e PDF dell’app. Mostrami i test e l’anteprima; non pubblicare».

### Strumenti per l’IA

1. `python3 KIT-IA/prepara.py equazioni` oppure `python3 KIT-IA/prepara.py espressioni`: produce una mappa di **file, funzioni e righe effettive** nel donatore. Aggiungi `--repo ../mia-app` per verificare in sola lettura quali file candidati esistono; `--area email_pdf`, `--area tipografia`, `--area formule_box`, `--area cornice` (o `voce`, `grafia`, `box`, …) per lavorare su una sola miglioria, `--json` per l’output strutturato. Non installa né sovrascrive nulla.
2. `python3 cornice-dinamica/genera-cornice.py --url <URL> --titolo <TITOLO> --famiglia-font <NOME_DEDICATO> --out <FILE>`: genera e valida automaticamente la nuova cornice dinamica (612 righe pulite, font isolato dal post Blogger, schermo intero `labvisivo:fullscreen` con `fsEl === cornice`, sblocco anti-loop `congelatoFino = 0`, `allow="microphone"`).
3. [ADATTARE](ADATTARE.md): sequenza consigliata e distinzione tra componenti riusabili e regole matematiche. [ACCESSIBILITA](ACCESSIBILITA.md): misure da preservare (incluso font minimo 14 pt, interlinea ≥ 1,5 e formule marrone in grassetto) anche su telefono e dentro la cornice.
4. [COLLAUDO](KIT-IA/COLLAUDO.md): casi matematici per ciascuna materia, prove su soglia 15/16, voce, grafia, selettore (`scripts/qa-modalita-select.mjs`), email PDF/tipografia/formule (`scripts/qa-email-font-formulas.mjs`, `scripts/qa-pdf-doc.ts`) e cornice cross-origin (`KIT-IA/qa-cornice.mjs`). Il kit contiene codice riusabile, generatori e test, **non due app già aggiornate**.

Il link della produzione Proporzioni resta `https://widget-metacognitivo-proporzioni.easy-peasy.site/`. Il pacchetto non contiene chiavi o dati degli studenti e non modifica automaticamente siti, repository o post del blog.
