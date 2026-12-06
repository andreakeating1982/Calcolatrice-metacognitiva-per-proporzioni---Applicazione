#!/usr/bin/env python3
"""Genera e verifica una cornice dinamica Blogger aggiornata (v4 + fullscreen + font isolato)
partendo dal modello verificato della Calcolatrice metacognitiva per proporzioni (produzione 9947).

Solo libreria standard Python: nessuna rete, nessuna scrittura sul blog o su file di destinazione
esistenti (salvo --force). Utile per clonare in sicurezza tutte le modifiche della cornice
dinamica su Equazioni, Espressioni o altre app didattiche della stessa famiglia.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "embed-proporzioni-dedicata.html"

DONOR_URL = "https://widget-metacognitivo-proporzioni.easy-peasy.site/"
DONOR_TITLE = "CALCOLATRICE METACOGNITIVA PER PROPORZIONI"
DONOR_IFRAME_TITLE = "Calcolatrice metacognitiva per proporzioni — app in cornice"
DONOR_FONT = "OpenDyslexicProporzioniCornice"
DONOR_COMMENT_HEADER = (
    "CORNICE DINAMICA — CALCOLATRICE METACOGNITIVA PER PROPORZIONI"
)
DONOR_COMMENT_DESC = (
    "     ⭐ Versione DEDICATA: serve SOLO la Calcolatrice Metacognitiva per\n"
    "        Proporzioni. L'app accompagna lo studente nei passaggi,"
)
DONOR_COMMENT_FONT_REF = (
    "     famiglia esiste SOLO dentro la cornice, come nel Codice 16 originale. */"
)
DONOR_COMMENT_CONFIG = (
    "/* ================= ⚙️ CONFIGURAZIONE — DEDICATA alla Calcolatrice Metacognitiva per Proporzioni ================= */"
)

CDN_REGULAR = (
    "src: local('OpenDyslexic'), "
    "url('https://cdn.jsdelivr.net/npm/@fontsource/opendyslexic@5/files/opendyslexic-latin-400-normal.woff2') format('woff2');"
)
CDN_BOLD = (
    "src: local('OpenDyslexic Bold'), local('OpenDyslexic-Bold'), "
    "url('https://cdn.jsdelivr.net/npm/@fontsource/opendyslexic@5/files/opendyslexic-latin-700-normal.woff2') format('woff2');"
)


def fail(msg: str) -> None:
    raise ValueError(msg)


def normalizza_url(raw: str, allow_http_locale: bool = False) -> str:
    s = raw.strip()
    if not s or any(c in s for c in ("'", '"', "<", ">", "\n", "\r", " ")):
        fail("URL non valido: niente spazi, virgolette o a capo.")
    parsed = urlparse(s)
    if parsed.scheme == "https" and parsed.netloc:
        pass
    elif (
        allow_http_locale
        and parsed.scheme == "http"
        and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    ):
        pass
    else:
        fail("APP_URL deve essere un indirizzo HTTPS completo (HTTP ammesso solo in locale con --allow-http-locale).")
    if parsed.query or parsed.fragment or parsed.username or parsed.password:
        fail("APP_URL non deve contenere query, frammenti o credenziali.")
    if not s.endswith("/"):
        s += "/"
    return s


def valida_famiglia_font(famiglia: str) -> str:
    f = famiglia.strip()
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{4,63}", f):
        fail(
            "Famiglia font non valida: usare un identificatore dedicato senza spazi "
            "(es. OpenDyslexicEquazioniCornice)."
        )
    if f.lower().replace("-", "").replace("_", "") in {
        "opendyslexic",
        "opendyslexicbold",
        "opendyslexicregular",
    }:
        fail(
            "Vietato usare il nome generico 'OpenDyslexic': altererebbe il font di tutto il post Blogger. "
            "Usa un nome dedicato (es. OpenDyslexicEquazioniCornice o OpenDyslexicEspressioniCornice)."
        )
    return f


def valida_titolo(titolo: str) -> str:
    t = " ".join(titolo.split()).strip()
    if len(t) < 4 or len(t) > 120:
        fail("Il titolo deve avere tra 4 e 120 caratteri.")
    if any(c in t for c in ("\n", "\r", "<", ">")):
        fail("Il titolo non deve contenere tag HTML o ritorni a capo.")
    return t


def sentence_case(titolo: str) -> str:
    s = titolo.strip()
    return s[0].upper() + s[1:].lower() if s else s


def verifica_html(
    contenuto: str,
    *,
    atteso_url: str | None = None,
    atteso_titolo: str | None = None,
    attesa_famiglia: str | None = None,
    escludi_residui_donatore: bool = False,
) -> dict:
    errori: list[str] = []

    if contenuto.count("<style>") != 1 or contenuto.count("</style>") != 1:
        errori.append("Deve esserci esattamente un blocco <style>...</style>.")
    if len(re.findall(r'^\s*<div class="lf-cornice">\s*$', contenuto, flags=re.M)) != 1:
        errori.append('Deve esserci esattamente un contenitore <div class="lf-cornice">.')
    if contenuto.count("<script>") != 1 or contenuto.count("</script>") != 1:
        errori.append("Deve esserci esattamente un blocco <script>...</script>.")

    if "data:font/" in contenuto or "base64," in contenuto:
        errori.append("Trovato blocco Base64 inline: usare WOFF2 puliti senza Base64 multiriga.")
    if "\\\n" in contenuto:
        errori.append("Trovata continuazione CSS multiriga '\\': incompatibile con Word/Blogger.")

    famiglie = re.findall(r"@font-face\s*\{[^}]*font-family:\s*'([^']+)'", contenuto, flags=re.S)
    if len(famiglie) != 2 or len(set(famiglie)) != 1:
        errori.append(f"Attesi 2 @font-face con la stessa famiglia dedicata, trovati: {famiglie}.")
        famiglia = None
    else:
        famiglia = famiglie[0]
        if famiglia.lower() == "opendyslexic":
            errori.append("Famiglia font generica 'OpenDyslexic' vietata: altera il post Blogger.")
        if f"font-family: '{famiglia}'," not in contenuto:
            errori.append(f"La regola .lf-cornice non usa la famiglia dedicata '{famiglia}'.")
        if attesa_famiglia and famiglia != attesa_famiglia:
            errori.append(f"Famiglia font attesa '{attesa_famiglia}', trovata '{famiglia}'.")

    # Controlli modifiche recenti della cornice (fullscreen + anti-loop + microfono + sintassi)
    obbligatori = [
        ("position: sticky;", "Testata sticky a schermo intero assente."),
        ("flex: 1 0 auto;", "Regola iframe flex: 1 0 auto a schermo intero assente."),
        ("function notificaFullscreen()", "Funzione notificaFullscreen() assente."),
        ("var attivo = fsEl === cornice;", "Isolamento fullscreen per istanza (fsEl === cornice) assente."),
        ("type: 'labvisivo:fullscreen'", "Messaggio postMessage labvisivo:fullscreen assente."),
        ("document.addEventListener('fullscreenchange', notificaFullscreen);", "Listener fullscreenchange assente."),
        ("var valorePrecedente = ultimoValore;", "Variabile valorePrecedente per sblocco anti-loop assente."),
        ("setTimeout(ping, 350);", "Ping di controllo stabilizzazione durante congelamento assente."),
        ("congelatoFino = 0;", "Sblocco automatico congelatoFino su misura stabile assente."),
        ('allow="microphone"', 'Attributo allow="microphone" sull\'iframe assente.'),
        (
            "statoT.textContent = 'App online \\u2014 buon lavoro!';",
            "Punto e virgola prima del commento su stato online assente.",
        ),
        ("document.currentScript", "Isolamento v4 tramite document.currentScript assente."),
        ("e.source !== iframe.contentWindow", "Filtro e.source per isolamento istanze assente."),
        ("e.data.cornice !== token", "Filtro token cornice per isolamento istanze assente."),
        ("e.data.type === 'labvisivo:height'", "Protocollo labvisivo:height assente."),
        ("type: 'labvisivo:ping'", "Protocollo labvisivo:ping assente."),
        ("</path>", "SVG a singolo <path> chiuso esplicitamente assente."),
    ]
    for ago, msg in obbligatori:
        if ago not in contenuto:
            errori.append(msg)

    fs_iframe = re.search(
        r"\.lf-cornice:fullscreen\s+\.lf-iframe[^{]*\{([^}]*)\}", contenuto, flags=re.S
    )
    if not fs_iframe or "height: 100%" in fs_iframe.group(1):
        errori.append("In :fullscreen .lf-iframe non deve forzare height: 100% (taglia la zona di scrittura).")

    m_url = re.findall(r"var\s+APP_URL\s*=\s*'([^']+)';", contenuto)
    if len(m_url) != 1:
        errori.append(f"Attesa una sola definizione var APP_URL, trovate {len(m_url)}.")
        url_trovato = None
    else:
        url_trovato = m_url[0]
        if atteso_url and url_trovato != atteso_url:
            errori.append(f"APP_URL atteso '{atteso_url}', trovato '{url_trovato}'.")

    m_tit = re.findall(r'<p class="lf-titolo">([^<]+)</p>', contenuto)
    if len(m_tit) != 1:
        errori.append("Atteso un solo titolo <p class=\"lf-titolo\">.")
        titolo_trovato = None
    else:
        titolo_trovato = html.unescape(m_tit[0])
        if atteso_titolo and titolo_trovato != atteso_titolo:
            errori.append(f"Titolo atteso '{atteso_titolo}', trovato '{titolo_trovato}'.")

    if escludi_residui_donatore:
        residui_vietati = [
            "widget-metacognitivo-proporzioni",
            DONOR_FONT,
            DONOR_TITLE,
            "Calcolatrice Metacognitiva per\n        Proporzioni",
            "Calcolatrice Metacognitiva per Proporzioni",
            "Calcolatrice metacognitiva per proporzioni",
            "Codice 16",
        ]
        for r in residui_vietati:
            if r in contenuto:
                errori.append(f"Residuo del donatore Proporzioni trovato: {r!r}.")

    if errori:
        fail("Verifica cornice fallita:\n- " + "\n- ".join(errori))

    return {
        "ok": True,
        "righe": len(contenuto.splitlines()),
        "byte": len(contenuto.encode("utf-8")),
        "app_url": url_trovato,
        "titolo": titolo_trovato,
        "famiglia_font": famiglia,
        "fullscreen_labvisivo": True,
        "sblocco_antiloop": True,
        "allow_microphone": True,
    }


def genera_contenuto(
    *,
    url: str,
    titolo: str,
    famiglia_font: str,
    iframe_title: str | None = None,
    font_source: str = "cdn",
    allow_http_locale: bool = False,
) -> str:
    url_ok = normalizza_url(url, allow_http_locale=allow_http_locale)
    titolo_ok = valida_titolo(titolo)
    famiglia_ok = valida_famiglia_font(famiglia_font)
    iframe_ok = valida_titolo(iframe_title) if iframe_title else f"{sentence_case(titolo_ok)} — app in cornice"

    src = TEMPLATE.read_text(encoding="utf-8")

    # Controlla che il modello sorgente abbia ancora le ancore esatte
    for ago in (
        DONOR_URL,
        DONOR_TITLE,
        DONOR_IFRAME_TITLE,
        DONOR_FONT,
        DONOR_COMMENT_HEADER,
        DONOR_COMMENT_DESC,
        DONOR_COMMENT_FONT_REF,
        DONOR_COMMENT_CONFIG,
        CDN_REGULAR,
        CDN_BOLD,
    ):
        if ago not in src:
            fail(f"Modello cornice inatteso: ancora mancante ({ago[:60]}…).")

    out = src
    out = out.replace(
        DONOR_COMMENT_HEADER,
        f"CORNICE DINAMICA — {titolo_ok}",
        1,
    )
    out = out.replace(
        DONOR_COMMENT_DESC,
        f"     ⭐ Versione DEDICATA: serve SOLO {sentence_case(titolo_ok)}.\n"
        f"        L'app accompagna lo studente nei passaggi,",
        1,
    )
    out = out.replace(
        DONOR_COMMENT_FONT_REF,
        "     famiglia esiste SOLO dentro la cornice, senza alterare il post del blog. */",
        1,
    )
    out = out.replace(DONOR_FONT, famiglia_ok)
    out = out.replace(
        f'<p class="lf-titolo">{DONOR_TITLE}</p>',
        f'<p class="lf-titolo">{html.escape(titolo_ok, quote=False)}</p>',
        1,
    )
    out = out.replace(
        f'title="{DONOR_IFRAME_TITLE}"',
        f'title="{html.escape(iframe_ok, quote=True)}"',
        1,
    )
    out = out.replace(
        DONOR_COMMENT_CONFIG,
        f"/* ================= ⚙️ CONFIGURAZIONE — DEDICATA a {sentence_case(titolo_ok)} ================= */",
        1,
    )
    out = out.replace(f"var APP_URL = '{DONOR_URL}';", f"var APP_URL = '{url_ok}';", 1)

    if font_source == "app":
        out = out.replace(
            CDN_REGULAR,
            f"src: local('OpenDyslexic'), url('{url_ok}fonts/OpenDyslexic-Regular-v2.woff2') format('woff2');",
            1,
        )
        out = out.replace(
            CDN_BOLD,
            f"src: local('OpenDyslexic Bold'), local('OpenDyslexic-Bold'), url('{url_ok}fonts/OpenDyslexic-Bold-v2.woff2') format('woff2');",
            1,
        )
    elif font_source != "cdn":
        fail("--font-source accetta solo 'cdn' o 'app'.")

    verifica_html(
        out,
        atteso_url=url_ok,
        atteso_titolo=titolo_ok,
        attesa_famiglia=famiglia_ok,
        escludi_residui_donatore=(url_ok != DONOR_URL),
    )
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="Verifica la cornice di Proporzioni nel repository.")
    ap.add_argument("--verifica", type=Path, help="Verifica un file HTML di cornice già esistente.")
    ap.add_argument("--url", help="URL HTTPS di produzione dell'app destinataria (es. https://widget-metacognitivo-equazioni.easy-peasy.site/).")
    ap.add_argument("--titolo", help="Titolo visibile nella testata della cornice (es. WIDGET METACOGNITIVO PER IL CALCOLO DI EQUAZIONI).")
    ap.add_argument("--famiglia-font", help="Nome famiglia CSS dedicato (es. OpenDyslexicEquazioniCornice; mai 'OpenDyslexic').")
    ap.add_argument("--iframe-title", help="Attributo title accessibile dell'iframe (facoltativo).")
    ap.add_argument(
        "--font-source",
        choices=["cdn", "app"],
        default="cdn",
        help="Sorgente WOFF2: 'cdn' (@fontsource su jsDelivr, CORS garantito; predefinito) oppure 'app' (solo se /fonts/* invia Access-Control-Allow-Origin).",
    )
    ap.add_argument("--allow-http-locale", action="store_true", help="Consente http://localhost solo per prove locali.")
    ap.add_argument("--out", type=Path, help="Percorso del nuovo file HTML da scrivere.")
    ap.add_argument("--force", action="store_true", help="Consente di sovrascrivere --out (mai il file modello).")
    args = ap.parse_args(argv)

    try:
        if args.check:
            report = verifica_html(
                TEMPLATE.read_text(encoding="utf-8"),
                atteso_url=DONOR_URL,
                atteso_titolo=DONOR_TITLE,
                attesa_famiglia=DONOR_FONT,
                escludi_residui_donatore=False,
            )
            print(json.dumps(report, ensure_ascii=False, indent=2))
            return 0

        if args.verifica:
            contenuto = args.verifica.read_text(encoding="utf-8")
            report = verifica_html(
                contenuto,
                atteso_url=normalizza_url(args.url, allow_http_locale=args.allow_http_locale) if args.url else None,
                atteso_titolo=valida_titolo(args.titolo) if args.titolo else None,
                attesa_famiglia=valida_famiglia_font(args.famiglia_font) if args.famiglia_font else None,
                escludi_residui_donatore=bool(args.url and normalizza_url(args.url, allow_http_locale=args.allow_http_locale) != DONOR_URL),
            )
            print(json.dumps(report, ensure_ascii=False, indent=2))
            return 0

        if not (args.url and args.titolo and args.famiglia_font and args.out):
            ap.error("Per generare una cornice servono --url, --titolo, --famiglia-font e --out (oppure usa --check / --verifica).")

        out_path = args.out.resolve()
        if out_path == TEMPLATE.resolve():
            fail("Non sovrascrivere cornice-dinamica/embed-proporzioni-dedicata.html: scegli un nuovo file.")
        if out_path.exists() and not args.force:
            fail(f"Il file {out_path} esiste già: scegli un nuovo nome o passa --force.")

        html_out = genera_contenuto(
            url=args.url,
            titolo=args.titolo,
            famiglia_font=args.famiglia_font,
            iframe_title=args.iframe_title,
            font_source=args.font_source,
            allow_http_locale=args.allow_http_locale,
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(html_out, encoding="utf-8")
        report = verifica_html(
            html_out,
            atteso_url=normalizza_url(args.url, allow_http_locale=args.allow_http_locale),
            atteso_titolo=valida_titolo(args.titolo),
            attesa_famiglia=valida_famiglia_font(args.famiglia_font),
            escludi_residui_donatore=(normalizza_url(args.url, allow_http_locale=args.allow_http_locale) != DONOR_URL),
        )
        report["file"] = str(out_path)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
