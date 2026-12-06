# Design Document — Calcolatrice metacognitiva per proporzioni

## Direzione progettuale
Replica fedele e gemella del **Widget metacognitivo per il calcolo di equazioni** (`andreakeating1982/Widget-metacognitivo-per-il-calcolo-di-equazioni`, produzione 9670), progettata per studenti con BES, DSA e discalculia della scuola secondaria di I e II grado. L'estetica è quella di un quaderno di laboratorio matematico calmo, leggibile e privo di distrazioni visive, con contrasto caldo su carta avorio e gerarchia tipografica pensata per ridurre il carico cognitivo.

## Palette e Token Colore
- **Sfondo pagina (`--background`)**: `#F8F1E4` / bianco caldo `#FAF8F5` nelle card principali, `#FDFBF8` nella barra di accessibilità e nei box di calcolo, con leggera trama puntinata `.paper-grain`.
- **Testo principale (`--foreground`)**: marrone scuro caldo `#2E2118` (contrasto elevato AAA senza il riverbero del nero puro su bianco per dislessia).
- **Colore primario (`--primary`)**: terracotta caldo `#8B3A1A` per intestazioni di box, pulsanti primari, bordi attivi e badge numerati.
- **Evidenziazione pre-calcolo**: rosso didattico `#C81E1E` nella pillola superiore pre-box, applicato esclusivamente al singolo calcolo richiesto nel box corrente.
- **Progressione confermata**: blu quaderno `#2563EB` nella pillola post-conferma e verde verifica `#258142` per il risultato confermato.
- **Modalità Alto Contrasto (`html.lf-hc`)**: sfondo `#000000` / card `#111111` con bordi bianchi `#FFFFFF`, accenti giallo caldo `#FFDB7B` / `#FFDF80`, rosso chiaro `#FF9D9D` e verde chiaro `#A9F6B8`, mantenendo la lavagna di scrittura su fondo bianco per la leggibilità del tratto.

## Tipografia e Accessibilità
- **Font unico dell'interfaccia e del PDF**: `OpenDyslexic` auto-ospitato (`OpenDyslexic-Regular-v2.woff2` e `OpenDyslexic-Bold-v2.woff2`), con `KaTeX` per la tipografia matematica.
- **Barra di accessibilità persistente a 5 moduli**:
  1. `FONT` (scala da `80%` a `160%` con adattamento `.lf-large-text` a colonna singola su mobile)
  2. `INTERLINEA` (`1,6`, `1,9`, `2,2`, `2,6`)
  3. `RIGHELLO` (fascia di lettura che segue il puntatore)
  4. `MODALITÀ` (`Normale` / `Contrasto`)
  5. `ASCOLTO` (sintesi vocale italiana Web Speech API con lettura naturale delle proporzioni: «sta a ... come ... sta a ...»)

## Layout delle 3 Pagine
1. **Pagina 1 — Accoglienza (`Welcome`)**: card centrata `max-width: 400px` con icona libro su badge `#F0E5DF`, titolo su tre righe `CALCOLATRICE METACOGNITIVA PER PROPORZIONI`, sottotitolo `RISOLVI LA PROPORZIONE PASSO DOPO PASSO`, griglia 2×2 campi studente (`Cognome`, `Nome`, `Data`, `Classe`), pulsante `ENTRA` e tendina `PRIVACY E IA`.
2. **Pagina 2 — Inserimento e modalità di svolgimento (`EquationInput`)**:
   - Contenitore scorrevole `max-width: 672px` (`height: min(640px, 100dvh)`). Lavagna a mano, testo da tastiera, suggerimento editabile sul metodo quando disponibile. Nessun menu di scelta delle proprietà.
   - `DETTATURA VOCALE`, `SCATTA UNA FOTO`, `CARICA UNA FOTO`, `SELEZIONA MODALITÀ DI SVOLGIMENTO`: quattro comandi impilati con la stessa classe visiva, larghezza, altezza e distanza. Se il testo va a capo, tutti e quattro si adeguano all’altezza del più lungo.
   - Il quarto comando ha una sola etichetta visibile e un’icona a freccia. L’intestazione e le due modalità nel menu aperto sono centrate rispetto all’intera riga, anche se il testo va a capo. Si usa il `<select>` nativo dove il browser permette di impaginarne il popup, altrimenti una tendina accessibile con lo stesso aspetto. La spiegazione della modalità guidata o autonoma appare solo dopo la scelta. `CONFERMA ESERCIZIO` resta un comando separato in fondo.
3. **Pagina 3 — Svolgimento Guidato ed Esito (`ExercisePage`)**:
   - Intestazione studente, card della proporzione iniziale (singola o con seconda condizione per due incognite) e indicazione della proprietà scelta.
   - Sequenza progressiva `BOX 1..N`: pillola rossa pre-calcolo, eventuale indicazione della trasformazione applicata, operazione del box, lavagna risposta + tastiera + calcolatrice Desmos + `MOSTRA SOLUZIONE` + `COMPLETA ESERCIZIO`, pillola blu post-conferma.
   - Card `RISULTATO FINALE` e schermata conclusiva `HAI TERMINATO!` con stelle, conteggio risposte al primo tentativo, `SCARICA PDF` (quaderno A4 in OpenDyslexic + KaTeX) e `RIVEDI I PASSAGGI`.
