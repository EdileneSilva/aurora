"""Variables mesurées par l'Aurora et profils types de chaque zone.

Les ordres de grandeur sont inspirés de mesures mobiles publiées (campagnes
de mesures embarquées, réseaux de surveillance type AASQA), arrondis et
simplifiés pour le jeu. Ce sont des valeurs SIMULÉES : elles servent à valider
le jeu avant de brancher les vraies données de l'Aurora.
"""

# ---------------------------------------------------------------------------
# Variables : clé, nom affiché, formule/terme, unité, bornes du graphique,
# décimales, bruit de mesure (relatif, sauf "bruit_abs" en unité absolue),
# lissage (0..1 : plus c'est petit, plus la mesure réagit lentement),
# et si la variable est affichée par défaut.
# ---------------------------------------------------------------------------
VARIABLES = [
    {"cle": "no2", "nom": "Dioxyde d'azote", "terme": "NO₂", "unite": "µg/m³",
     "min": 0, "max": 200, "dec": 0, "bruit_rel": 0.10, "lissage": 0.35, "defaut": True},
    {"cle": "o3", "nom": "Ozone", "terme": "O₃", "unite": "µg/m³",
     "min": 0, "max": 140, "dec": 0, "bruit_rel": 0.06, "lissage": 0.30, "defaut": True},
    {"cle": "pm10", "nom": "Particules", "terme": "PM10", "unite": "µg/m³",
     "min": 0, "max": 100, "dec": 0, "bruit_rel": 0.12, "lissage": 0.35, "defaut": True},
    {"cle": "pm25", "nom": "Particules fines", "terme": "PM2.5", "unite": "µg/m³",
     "min": 0, "max": 60, "dec": 0, "bruit_rel": 0.10, "lissage": 0.35, "defaut": True},
    {"cle": "bc", "nom": "Carbone suie", "terme": "BC", "unite": "µg/m³",
     "min": 0, "max": 12, "dec": 1, "bruit_rel": 0.15, "lissage": 0.40, "defaut": True},
    {"cle": "pn", "nom": "Particules ultrafines", "terme": "nombre", "unite": "×1000 /cm³",
     "min": 0, "max": 120, "dec": 0, "bruit_rel": 0.12, "lissage": 0.45, "defaut": True},
    {"cle": "so2", "nom": "Dioxyde de soufre", "terme": "SO₂", "unite": "µg/m³",
     "min": 0, "max": 100, "dec": 0, "bruit_rel": 0.12, "lissage": 0.35, "defaut": True},
    {"cle": "nh3", "nom": "Ammoniac", "terme": "NH₃", "unite": "µg/m³",
     "min": 0, "max": 70, "dec": 0, "bruit_rel": 0.10, "lissage": 0.30, "defaut": True},
    {"cle": "co2", "nom": "Dioxyde de carbone", "terme": "CO₂", "unite": "ppm",
     "min": 400, "max": 520, "dec": 0, "bruit_rel": 0.004, "lissage": 0.35, "defaut": False},
    {"cle": "bruit", "nom": "Bruit", "terme": "niveau sonore", "unite": "dB(A)",
     "min": 30, "max": 95, "dec": 0, "bruit_abs": 1.8, "lissage": 0.85, "defaut": True},
]

# ---------------------------------------------------------------------------
# Zones : niveau moyen de chaque variable + "événements" (pics) possibles.
# Un événement ajoute ses valeurs pendant `duree` pas de mesure, avec une
# probabilité `proba` de démarrer à chaque pas.
# ---------------------------------------------------------------------------
_TRAFIC = {"nom": "véhicule", "proba": 0.05, "duree": 3,
           "ajout": {"no2": 70, "bc": 5, "pn": 35, "o3": -15, "co2": 30, "bruit": 8}}

ZONES = {
    "ville": {
        "nom": "Centre-ville", "court": "Ville", "couleur": "#D6D1CA",
        "moyenne": {"no2": 55, "o3": 40, "pm10": 26, "pm25": 15, "bc": 2.5, "pn": 18,
                    "so2": 3, "nh3": 5, "co2": 445, "bruit": 66},
        "evenements": [dict(_TRAFIC, nom="bus, scooter")],
        "description": (
            "Trafic dense, bus, chauffage : le NO₂ et le carbone suie (BC) sont élevés "
            "et montent en pics à chaque véhicule qui passe. L'ozone est plus bas qu'à la "
            "campagne : le NO sorti des pots d'échappement le détruit "
            "(titration : NO + O₃ → NO₂ + O₂). Bruit soutenu."),
        "indice": "NO₂ et BC élevés avec des pics fréquents, O₃ plutôt bas, bruit autour de 65 dB(A).",
    },
    "autoroute": {
        "nom": "Autoroute", "court": "Autoroute", "couleur": "#BFD6A6",
        "moyenne": {"no2": 95, "o3": 22, "pm10": 32, "pm25": 18, "bc": 4.5, "pn": 40,
                    "so2": 3, "nh3": 9, "co2": 465, "bruit": 76},
        "evenements": [dict(_TRAFIC, nom="poids lourd", proba=0.07,
                            ajout={"no2": 60, "bc": 6, "pn": 40, "o3": -10, "co2": 30, "bruit": 5})],
        "description": (
            "Flux continu de véhicules rapides, dont des poids lourds diesel : NO₂, BC et "
            "particules ultrafines au plus haut, sans jamais redescendre car le trafic ne "
            "s'arrête pas. L'ozone est fortement consommé par le NO. Un peu d'ammoniac (NH₃), "
            "émis par les pots catalytiques. Bruit de roulement très élevé."),
        "indice": "NO₂, BC et particules ultrafines très hauts en continu, O₃ très bas, bruit fort.",
    },
    "campagne": {
        "nom": "Campagne agricole", "court": "Champs", "couleur": "#EBE08A",
        "moyenne": {"no2": 10, "o3": 80, "pm10": 20, "pm25": 11, "bc": 0.5, "pn": 4,
                    "so2": 1, "nh3": 28, "co2": 418, "bruit": 44},
        "evenements": [{"nom": "épandage, tracteur", "proba": 0.02, "duree": 8,
                        "ajout": {"nh3": 35, "pm10": 15, "pm25": 4, "bc": 1, "bruit": 6}}],
        "description": (
            "Peu de trafic, donc NO₂ et BC très bas. Mais l'ammoniac (NH₃) est élevé : il "
            "vient des engrais et des effluents d'élevage (épandage). L'ozone est haut : il est "
            "formé plus loin, transporté par le vent, et il n'y a pas de NO local pour le "
            "détruire. Calme."),
        "indice": "NH₃ élevé (épandages), O₃ haut, NO₂ et BC très bas, peu de bruit.",
    },
    "foret": {
        "nom": "Forêt", "court": "Forêt", "couleur": "#9CC48A",
        "moyenne": {"no2": 5, "o3": 78, "pm10": 11, "pm25": 7, "bc": 0.3, "pn": 2.5,
                    "so2": 1, "nh3": 4, "co2": 422, "bruit": 38},
        "evenements": [],
        "description": (
            "L'air le plus « propre » du parcours : presque pas de NO₂, de BC ni de SO₂. "
            "L'ozone reste élevé : pas de NO pour le détruire, et les arbres émettent des "
            "composés organiques volatils (isoprène, terpènes) qui participent à sa formation. "
            "Très calme."),
        "indice": "Tout est bas sauf l'O₃ ; NH₃ faible (contrairement aux champs) ; le plus silencieux.",
    },
    "littoral": {
        "nom": "Littoral", "court": "Littoral", "couleur": "#F6D7B0",
        "moyenne": {"no2": 8, "o3": 72, "pm10": 38, "pm25": 8, "bc": 0.4, "pn": 3.5,
                    "so2": 2, "nh3": 3, "co2": 413, "bruit": 55},
        "evenements": [{"nom": "embruns", "proba": 0.04, "duree": 6,
                        "ajout": {"pm10": 25, "pm25": 2, "bruit": 4}}],
        "description": (
            "Bord de mer : l'air marin est pauvre en gaz polluants, mais les embruns apportent "
            "du sel marin. Ce sont des particules plutôt grosses : les PM10 sont élevées alors que "
            "les PM2.5 et le BC restent bas. Ozone haut. Bruit des vagues et du vent."),
        "indice": "PM10 haut mais PM2.5 et BC bas (sel marin = grosses particules), NO₂ très bas.",
    },
    "port": {
        "nom": "Port", "court": "Port", "couleur": "#B9D0DE",
        "moyenne": {"no2": 50, "o3": 45, "pm10": 30, "pm25": 14, "bc": 2.8, "pn": 25,
                    "so2": 22, "nh3": 4, "co2": 440, "bruit": 64},
        "evenements": [{"nom": "navire", "proba": 0.035, "duree": 7,
                        "ajout": {"so2": 55, "no2": 45, "bc": 4, "pn": 45, "o3": -10,
                                  "co2": 25, "bruit": 6}}],
        "description": (
            "Navires et camions : les moteurs des bateaux brûlent un fioul riche en soufre, "
            "d'où des pics de SO₂ accompagnés de NO₂, de BC et de particules ultrafines "
            "(combustion). Manutention des conteneurs bruyante."),
        "indice": "Pics de SO₂ qui montent EN MÊME TEMPS que NO₂, BC et ultrafines : moteurs de navires.",
    },
    "industrie": {
        "nom": "Zone industrielle", "court": "Industrie", "couleur": "#D9BCAE",
        "moyenne": {"no2": 40, "o3": 45, "pm10": 45, "pm25": 24, "bc": 1.8, "pn": 15,
                    "so2": 35, "nh3": 7, "co2": 455, "bruit": 62},
        "evenements": [{"nom": "panache de cheminée", "proba": 0.045, "duree": 6,
                        "ajout": {"so2": 60, "pm10": 35, "pm25": 15, "no2": 20, "co2": 25}}],
        "description": (
            "Cheminées d'usines (raffinerie, sidérurgie, chimie) : SO₂ et particules (PM10, "
            "PM2.5) élevés, en bouffées quand le panache rabat vers la route. NO₂ moyen, BC "
            "modéré. Le CO₂ monte aussi (combustion)."),
        "indice": "SO₂ ET particules PM10/PM2.5 élevés, en bouffées ; BC et ultrafines modérés.",
    },
    "aeroport": {
        "nom": "Aéroport", "court": "Aéroport", "couleur": "#DCD3EC",
        "moyenne": {"no2": 65, "o3": 38, "pm10": 20, "pm25": 12, "bc": 1.8, "pn": 55,
                    "so2": 5, "nh3": 4, "co2": 435, "bruit": 70},
        "evenements": [{"nom": "décollage", "proba": 0.045, "duree": 6,
                        "ajout": {"bruit": 18, "pn": 70, "no2": 45, "o3": -10}}],
        "description": (
            "Avions au décollage : bruit très fort par pics, et énormément de particules "
            "ultrafines (en NOMBRE) émises par les réacteurs, alors que leur MASSE (PM2.5) reste "
            "modeste : elles sont minuscules. NO₂ élevé."),
        "indice": "Pics de bruit très forts et particules ultrafines au maximum, mais PM2.5 modestes.",
    },
}

# La mer n'est pas une zone mesurable : l'Aurora ne roule pas dessus.
MER = "mer"
