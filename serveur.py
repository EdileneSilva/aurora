"""Aurora : sur la piste de l'air. Serveur du jeu (Python standard, sans dépendance).

Lancement :  python3 serveur.py            puis ouvrir http://localhost:8000
Options   :  python3 serveur.py --port 8080 --hote 0.0.0.0
             (--hote 0.0.0.0 permet aux étudiants de jouer depuis leur téléphone
              sur le même réseau, à l'adresse http://<ip-de-la-machine>:8080)
"""
import argparse
import json
import random
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import carte
from donnees import SourceSimulee
from zones import VARIABLES, ZONES

ICI = Path(__file__).resolve().parent
STATIQUE = ICI / "static"
FICHIER_SCORES = ICI / "donnees_jeu" / "scores.json"
VERROU = threading.Lock()

SOURCE = SourceSimulee()  # <- remplacer ici par une source de vraies données


def lire_scores():
    try:
        return json.loads(FICHIER_SCORES.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def enregistrer_score(entree):
    pseudo = str(entree.get("pseudo", "")).strip()[:20]
    if not pseudo:
        raise ValueError("pseudo vide")
    score = {
        "pseudo": pseudo,
        "score": max(0, min(100, round(float(entree.get("score", 0))))),
        "etapes": int(entree.get("etapes", 0)),
        "indices": int(entree.get("indices", 0)),
        "date": time.strftime("%Y-%m-%d %H:%M"),
    }
    with VERROU:
        scores = lire_scores()
        scores.append(score)
        scores.sort(key=lambda s: (-s["score"], s["date"]))
        FICHIER_SCORES.parent.mkdir(exist_ok=True)
        FICHIER_SCORES.write_text(json.dumps(scores[:500], ensure_ascii=False, indent=1), encoding="utf-8")
    return score


class Gestionnaire(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIQUE), **kwargs)

    def log_message(self, fmt, *args):  # console plus calme
        pass

    def repondre(self, donnees, code=200):
        corps = json.dumps(donnees, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            if url.path == "/api/config":
                return self.repondre({"variables": VARIABLES, "zones": ZONES,
                                      "carte": carte.description_carte()})
            if url.path == "/api/serie":
                chemin = [c for c in q.get("chemin", "").split(",") if c]
                if not chemin:
                    raise ValueError("chemin vide")
                return self.repondre(SOURCE.serie([carte.zone(c) for c in chemin], q.get("graine", "0")))
            if url.path == "/api/mission":
                etapes = max(3, min(20, int(q.get("etapes", 8))))
                graine = q.get("graine") or str(random.randrange(10**9))
                return self.repondre(carte.generer_mission(etapes, graine))
            if url.path == "/api/scores":
                return self.repondre(lire_scores())
        except (ValueError, IndexError, KeyError) as e:
            return self.repondre({"erreur": str(e)}, 400)
        if url.path.startswith("/api/"):
            return self.repondre({"erreur": "inconnu"}, 404)
        return super().do_GET()

    def do_POST(self):
        url = urlparse(self.path)
        try:
            longueur = min(int(self.headers.get("Content-Length", 0)), 10_000)
            entree = json.loads(self.rfile.read(longueur) or b"{}")
            if url.path == "/api/scores":
                return self.repondre(enregistrer_score(entree))
            if url.path == "/api/scores/effacer":
                with VERROU:
                    FICHIER_SCORES.unlink(missing_ok=True)
                return self.repondre({"ok": True})
        except (ValueError, TypeError) as e:
            return self.repondre({"erreur": str(e)}, 400)
        return self.repondre({"erreur": "inconnu"}, 404)


def main():
    p = argparse.ArgumentParser(description="Serveur du jeu Aurora")
    p.add_argument("--port", type=int, default=8001)
    p.add_argument("--hote", default="127.0.0.1")
    a = p.parse_args()
    serveur = ThreadingHTTPServer((a.hote, a.port), Gestionnaire)
    print(f"Aurora prêt : http://{'localhost' if a.hote == '127.0.0.1' else a.hote}:{a.port}  (Ctrl+C pour arrêter)")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nAu revoir !")


if __name__ == "__main__":
    main()
