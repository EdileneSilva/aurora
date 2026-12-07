"""Sources de données de l'Aurora.

Le jeu ne parle qu'à une `SourceDonnees` : donner une liste de zones
traversées, recevoir une série temporelle par variable. Aujourd'hui c'est
`SourceSimulee` ; demain une `SourceFichier` lira les vraies mesures de
l'Aurora (CSV, NetCDF...) sans rien changer au jeu.
"""
import random

from zones import VARIABLES, ZONES

PAS_PAR_CASE = 30  # nombre de mesures enregistrées pendant la traversée d'une case


class SourceDonnees:
    def serie(self, zones, graine):
        """Retourne {"serie": {cle: [valeurs...]}, "segments": [[debut, fin, zone], ...]}."""
        raise NotImplementedError


class SourceSimulee(SourceDonnees):
    """Données inventées à partir des profils de `zones.py`.

    Pour chaque case : niveau moyen de la zone × variation du jour × variation
    de la case, + bruit de mesure, + pics (véhicule, panache, décollage...).
    Un lissage simule le temps de réponse des instruments et le mélange de
    l'air entre deux zones. Le tirage d'une case dépend seulement de (graine,
    numéro de la case) : prolonger un parcours ne modifie pas le début.
    """

    def __init__(self, pas_par_case=PAS_PAR_CASE):
        self.n = pas_par_case

    def serie(self, zones, graine):
        jour = random.Random(f"{graine}-jour")
        facteur_jour = {v["cle"]: jour.uniform(0.85, 1.15) for v in VARIABLES}
        serie = {v["cle"]: [] for v in VARIABLES}
        precedent = {}
        evenements_actifs = []  # [pas restants, ajouts]
        segments = []

        for i, z in enumerate(zones):
            profil = ZONES[z]
            rng = random.Random(f"{graine}-case-{i}")
            facteur_case = {v["cle"]: rng.uniform(0.9, 1.1) for v in VARIABLES}
            debut = len(serie["no2"])
            for _ in range(self.n):
                for ev in profil["evenements"]:
                    if rng.random() < ev["proba"]:
                        force = rng.uniform(0.6, 1.3)
                        evenements_actifs.append([ev["duree"], {k: a * force for k, a in ev["ajout"].items()}])
                ajouts = {}
                for ev in evenements_actifs:
                    for k, a in ev[1].items():
                        ajouts[k] = ajouts.get(k, 0) + a
                    ev[0] -= 1
                evenements_actifs = [ev for ev in evenements_actifs if ev[0] > 0]

                for v in VARIABLES:
                    k = v["cle"]
                    moyenne = profil["moyenne"][k]
                    if k == "bruit":  # décibels : variations additives
                        cible = moyenne + (facteur_jour[k] - 1) * 10 + (facteur_case[k] - 1) * 10
                    elif k == "co2":  # fond de 410 ppm : on ne fait varier que l'excès
                        cible = 410 + (moyenne - 410) * facteur_jour[k] * facteur_case[k]
                    else:
                        cible = moyenne * facteur_jour[k] * facteur_case[k]
                    cible += ajouts.get(k, 0)
                    a = v["lissage"]
                    valeur = precedent.get(k, cible) + a * (cible - precedent.get(k, cible))
                    precedent[k] = valeur
                    if "bruit_abs" in v:
                        mesure = valeur + rng.gauss(0, v["bruit_abs"])
                    else:
                        mesure = valeur * (1 + rng.gauss(0, v["bruit_rel"]))
                    serie[k].append(round(max(mesure, 0), 2))
            segments.append([debut, len(serie["no2"]), z])

        return {"serie": serie, "segments": segments, "pas_par_case": self.n,
                "simule": True}
