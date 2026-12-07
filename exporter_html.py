"""Crée aurora.html : le jeu complet en UN seul fichier, sans serveur.

    python3 exporter_html.py            -> écrit aurora.html à côté de ce script

Le fichier peut être ouvert par double-clic, envoyé par e-mail ou déposé sur
Moodle. Les profils viennent de zones.py et la carte de carte.py : après une
modification, relancez ce script pour mettre le HTML à jour.

Différence avec la version serveur : le classement est enregistré dans le
navigateur de chaque ordinateur, il n'est donc pas partagé entre les étudiants.
Les polices (Arvo, Arimo) se chargent depuis Internet ; hors ligne, le
navigateur utilise Helvetica ou Arial.
"""
import base64
import json
import re
from pathlib import Path

import carte
from zones import VARIABLES, ZONES

ICI = Path(__file__).resolve().parent
STATIQUE = ICI / "static"
SORTIE = ICI / "aurora.html"


def main():
    html = (STATIQUE / "index.html").read_text(encoding="utf-8")
    css = (STATIQUE / "style.css").read_text(encoding="utf-8")
    app = (STATIQUE / "app.js").read_text(encoding="utf-8")
    local = (STATIQUE / "local.js").read_text(encoding="utf-8")
    config = {"variables": VARIABLES, "zones": ZONES, "carte": carte.description_carte()}

    # Feuille de style intégrée
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")

    # Logo intégré (data URI)
    logo = STATIQUE / "Logo_IMT_Nord_Europe.png"
    if logo.exists():
        donnees = base64.b64encode(logo.read_bytes()).decode("ascii")
        html = html.replace('src="Logo_IMT_Nord_Europe.png"', 'src="data:image/png;base64,' + donnees + '"')

    # Scripts intégrés : configuration, API locale, puis le jeu
    def bloc(js):  # évite qu'un "</script>" dans le code ferme la balise
        return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>"

    scripts = (bloc("window.AURORA_CONFIG = " + json.dumps(config, ensure_ascii=False) + ";")
               + "\n" + bloc(local) + "\n" + bloc(app))
    html, n = re.subn(r'<script src="app\.js"></script>', lambda _: scripts, html)
    if n != 1:
        raise SystemExit("Balise <script src=\"app.js\"> introuvable dans index.html")

    SORTIE.write_text(html, encoding="utf-8")
    print(f"Écrit : {SORTIE}  ({SORTIE.stat().st_size // 1024} Ko)")


if __name__ == "__main__":
    main()
