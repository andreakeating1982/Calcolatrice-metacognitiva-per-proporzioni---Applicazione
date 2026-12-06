#!/usr/bin/env python3
"""Test stdlib per cornice-dinamica/genera-cornice.py (nessuna rete, nessun effetto sul repo)."""

import importlib.util
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("genera_cornice", HERE / "genera-cornice.py")
assert _spec and _spec.loader
gc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gc)


class TestGeneraCornice(unittest.TestCase):
    def test_check_modello_proporzioni(self):
        rep = gc.verifica_html(
            gc.TEMPLATE.read_text(encoding="utf-8"),
            atteso_url=gc.DONOR_URL,
            atteso_titolo=gc.DONOR_TITLE,
            attesa_famiglia=gc.DONOR_FONT,
        )
        self.assertTrue(rep["ok"])
        self.assertEqual(rep["righe"], 612)
        self.assertEqual(rep["famiglia_font"], "OpenDyslexicProporzioniCornice")

    def test_genera_cornice_equazioni_cdn(self):
        html_eq = gc.genera_contenuto(
            url="https://widget-metacognitivo-equazioni.easy-peasy.site",
            titolo="WIDGET METACOGNITIVO PER IL CALCOLO DI EQUAZIONI",
            famiglia_font="OpenDyslexicEquazioniCornice",
        )
        self.assertIn("var APP_URL = 'https://widget-metacognitivo-equazioni.easy-peasy.site/';", html_eq)
        self.assertIn("font-family: 'OpenDyslexicEquazioniCornice';", html_eq)
        self.assertIn("type: 'labvisivo:fullscreen'", html_eq)
        self.assertIn("position: sticky;", html_eq)
        self.assertIn("flex: 1 0 auto;", html_eq)
        self.assertIn("congelatoFino = 0;", html_eq)
        self.assertIn('allow="microphone"', html_eq)
        self.assertNotIn("widget-metacognitivo-proporzioni", html_eq)
        self.assertNotIn("OpenDyslexicProporzioniCornice", html_eq)
        self.assertNotIn("Codice 16", html_eq)

    def test_genera_cornice_espressioni_cdn_e_app(self):
        html_es = gc.genera_contenuto(
            url="https://espressioni-monomi-polinomi.easy-peasy.site/",
            titolo="WIDGET METACOGNITIVO PER IL CALCOLO DI ESPRESSIONI",
            famiglia_font="OpenDyslexicEspressioniCornice",
            font_source="app",
        )
        self.assertIn("var APP_URL = 'https://espressioni-monomi-polinomi.easy-peasy.site/';", html_es)
        self.assertIn(
            "https://espressioni-monomi-polinomi.easy-peasy.site/fonts/OpenDyslexic-Regular-v2.woff2",
            html_es,
        )
        self.assertIn("font-family: 'OpenDyslexicEspressioniCornice';", html_es)
        self.assertNotIn("widget-metacognitivo-proporzioni", html_es)

    def test_rifiuta_famiglia_generica_opendyslexic(self):
        with self.assertRaises(ValueError):
            gc.genera_contenuto(
                url="https://widget-metacognitivo-equazioni.easy-peasy.site/",
                titolo="WIDGET METACOGNITIVO PER IL CALCOLO DI EQUAZIONI",
                famiglia_font="OpenDyslexic",
            )

    def test_rifiuta_url_non_https_senza_flag_locale(self):
        with self.assertRaises(ValueError):
            gc.genera_contenuto(
                url="http://localhost:3000/",
                titolo="TEST LOCALE EQUAZIONI",
                famiglia_font="OpenDyslexicTestCornice",
            )
        # Con allow_http_locale invece funziona per prove locali
        html_loc = gc.genera_contenuto(
            url="http://localhost:3000/",
            titolo="TEST LOCALE EQUAZIONI",
            famiglia_font="OpenDyslexicTestCornice",
            allow_http_locale=True,
        )
        self.assertIn("var APP_URL = 'http://localhost:3000/';", html_loc)

    def test_cli_genera_e_verifica(self):
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "embed-equazioni-nuova.html"
            res = subprocess.run(
                [
                    sys.executable,
                    str(HERE / "genera-cornice.py"),
                    "--url",
                    "https://widget-metacognitivo-equazioni.easy-peasy.site/",
                    "--titolo",
                    "WIDGET METACOGNITIVO PER IL CALCOLO DI EQUAZIONI",
                    "--famiglia-font",
                    "OpenDyslexicEquazioniCornice",
                    "--out",
                    str(out),
                ],
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn('"ok": true', res.stdout)
            self.assertTrue(out.is_file())
            ver = subprocess.run(
                [
                    sys.executable,
                    str(HERE / "genera-cornice.py"),
                    "--verifica",
                    str(out),
                    "--url",
                    "https://widget-metacognitivo-equazioni.easy-peasy.site/",
                ],
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn('"fullscreen_labvisivo": true', ver.stdout)


if __name__ == "__main__":
    unittest.main()
