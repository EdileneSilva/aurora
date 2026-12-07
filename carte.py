"""La carte du jeu : une grille de cases, chacune d'un type de zone.

L'Aurora roule de case en case (haut, bas, gauche, droite). Les cases "mer"
ne sont pas praticables.
"""
import random

from zones import MER

# Grille (ligne 0 = en haut). Modifiez-la librement : le jeu s'adapte.
GRILLE = [
    ["foret",    "foret",     "campagne", "campagne", "campagne",  "aeroport",  "aeroport"],
    ["foret",    "campagne",  "ville",    "ville",    "campagne",  "campagne",  "industrie"],
    ["autoroute", "autoroute", "ville",   "ville",    "autoroute", "autoroute", "industrie"],
    ["littoral", "littoral",  "ville",    "port",     "port",      "industrie", "littoral"],
    [MER, MER, MER, MER, MER, MER, MER],
]
LIGNES = len(GRILLE)
COLONNES = len(GRILLE[0])

# Tour guidé de la phase 1 : passe par les 8 types de zones.
TOUR_FORMATION = [
    "3-0", "3-1", "2-1", "1-1", "0-1", "0-2", "1-2", "2-2", "3-2",
    "3-3", "3-4", "3-5", "2-5", "1-5", "0-5", "0-6", "1-6",
]


def zone(case):
    l, c = (int(x) for x in case.split("-"))
    return GRILLE[l][c]


def praticable(l, c):
    return 0 <= l < LIGNES and 0 <= c < COLONNES and GRILLE[l][c] != MER


def voisines(case):
    l, c = (int(x) for x in case.split("-"))
    return [f"{l + dl}-{c + dc}" for dl, dc in ((-1, 0), (0, 1), (1, 0), (0, -1))
            if praticable(l + dl, c + dc)]


def choix_possibles(chemin_parcouru):
    """Cases proposées au joueur : voisines de la dernière case, non encore visitées."""
    return [v for v in voisines(chemin_parcouru[-1]) if v not in chemin_parcouru]


def generer_mission(etapes, graine):
    """Tire un parcours de `etapes` déplacements, intéressant à deviner :
    à chaque carrefour il y a au moins 2 choix, dont au moins un d'un AUTRE
    type de zone que la bonne réponse (sinon il n'y a rien à deviner)."""
    rng = random.Random(graine)
    cases = [f"{l}-{c}" for l in range(LIGNES) for c in range(COLONNES) if praticable(l, c)]
    for _ in range(5000):
        chemin = [rng.choice(cases)]
        choix = []
        while len(chemin) <= etapes:
            options = choix_possibles(chemin)
            types = {zone(o) for o in options}
            if len(options) < 2 or len(types) < 2:
                break
            # On préfère changer de zone : c'est plus parlant sur les courbes.
            differentes = [o for o in options if zone(o) != zone(chemin[-1])]
            suivante = rng.choice(differentes if differentes and rng.random() < 0.7 else options)
            choix.append(options)
            chemin.append(suivante)
        if len(chemin) == etapes + 1:
            return {"chemin": chemin, "choix": choix, "graine": graine}
    raise ValueError("Impossible de générer un parcours de cette longueur sur cette carte.")


def description_carte():
    return {"lignes": LIGNES, "colonnes": COLONNES, "grille": GRILLE,
            "formation": TOUR_FORMATION}
