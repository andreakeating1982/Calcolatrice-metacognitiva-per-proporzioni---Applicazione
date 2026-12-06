# Cornice dinamica dedicata — Calcolatrice metacognitiva per proporzioni

`embed-proporzioni-dedicata.html` è la cornice dinamica dedicata (**Codice 16** della raccolta blog) per `https://widget-metacognitivo-proporzioni.easy-peasy.site/`.

## Caratteristiche e modifiche recenti incluse

- **612 righe pulite** in HTML, CSS scoped (`.lf-cornice`) e JavaScript auto-contenuto, senza blocchi Base64 multiriga né continuazioni `\` che creano errori in Word o nell’editor HTML di Blogger.
- **Famiglia font dedicata e isolata (`OpenDyslexicProporzioniCornice`)**: usa WOFF2 CORS-friendly (`@fontsource/opendyslexic@5` su jsDelivr con `local('OpenDyslexic')`) limitati alla sola `.lf-cornice`, senza alterare il testo del post di Blogger né produrre errori CORS.
- **Schermo intero senza area di scrittura tagliata (`labvisivo:fullscreen`)**: `.lf-testata` resta fissa (`position: sticky; top: 0; z-index: 20`), `.lf-iframe` usa `flex: 1 0 auto` conservando l’altezza inline dell’app, e `notificaFullscreen()` verifica `fsEl === cornice` (isolamento multi-istanza) prima di inviare `{ type: 'labvisivo:fullscreen', active, cornice: token }` all’app (`src/lib/heightSync.ts` + `html.lf-fullscreen` in `src/clone-widget.css`).
- **Anti-loop con sblocco automatico su crescite reali**: `valorePrecedente` + `setTimeout(ping, 350)` + azzeramento `congelatoFino = 0` appena la misura si stabilizza (`<= 2 px`), così l’apertura consecutiva di nuovi box non rimane bloccata per 5 s.
- **Isolamento multi-istanza (`v4`) e microfono**: token univoco per istanza (`lf…`), scoping via `document.currentScript`, filtro `e.source === iframe.contentWindow`, `allow="microphone"`, punto e virgola corretto prima del commento sullo stato online, pulsanti con area tattile 44 px e SVG a singolo `<path>` chiuso esplicitamente.

## Clonare le modifiche della cornice su Equazioni ed Espressioni

Leggi [CORNICE-PORTABILITA-IA.md](CORNICE-PORTABILITA-IA.md) e usa lo script parametrico `genera-cornice.py` (con verifica integrata e test `test_genera_cornice.py`), più il collaudo cross-origin `../KIT-IA/qa-cornice.mjs`:

```sh
python3 cornice-dinamica/genera-cornice.py --check
python3 -m unittest cornice-dinamica/test_genera_cornice.py -v
```

## Come usarla su Blogger (solo per Proporzioni)

Apri il post in **Visualizzazione HTML** e incolla l’intero contenuto di `embed-proporzioni-dedicata.html` (senza modificare automaticamente altre pagine o il DOCX generale).
