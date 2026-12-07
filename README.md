# Aurora · sur la piste de l'air

Jeu pédagogique (sciences de l'atmosphère, niveau licence). Le camion-laboratoire
**Aurora** traverse différentes zones : ville, autoroute, campagne, forêt, littoral,
port, zone industrielle et aéroport. Il mesure NO₂, O₃, PM10, PM2.5, carbone suie,
particules ultrafines, SO₂, NH₃, CO₂ et le bruit.

- **Phase 1, Formation** : le tour guidé passe par les 8 zones pendant que les courbes
  se tracent, et une fiche explique la « signature » de chaque zone. On peut ensuite
  conduire librement l'Aurora en cliquant sur les cases voisines.
- **Phase 2, Mission** : l'Aurora roule en secret. À chaque carrefour, l'étudiant
  lit les nouvelles courbes (bande hachurée) et clique sur la case où il pense que le
  camion est passé. Un indice est disponible, contre une partie des points. À la fin :
  score, pseudo et classement.

## Lancer le jeu

Il faut seulement Python 3.9 ou plus récent, sans aucune installation de paquets.

```bash
cd aurora
python3 serveur.py                    # puis ouvrir http://localhost:8000
python3 serveur.py --hote 0.0.0.0     # les étudiants jouent depuis leur téléphone :
                                      # http://<ip-de-cette-machine>:8000
```

## Version autonome : un seul fichier HTML

```bash
python3 exporter_html.py      # crée aurora.html (jeu + logo + données, environ 350 Ko)
```

`aurora.html` s'ouvre par double-clic, sans Python ni serveur. On peut l'envoyer par
e-mail ou le déposer sur Moodle. Deux différences avec la version serveur :
- le classement reste dans le navigateur de chaque ordinateur, il n'est pas partagé ;
- relancez `exporter_html.py` après toute modification de `zones.py`, `carte.py` ou `static/`.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `zones.py` | Variables mesurées (unités, échelles) et **profils des zones** : niveaux moyens, pics (véhicule, panache, navire, décollage…), textes pédagogiques et indices |
| `carte.py` | Grille de la carte (modifiable), tour guidé, génération des missions |
| `donnees.py` | **Sources de données** : `SourceSimulee` aujourd'hui. Les vraies mesures passeront par une nouvelle classe qui hérite de `SourceDonnees` |
| `serveur.py` | Serveur web et API JSON (`/api/config`, `/api/serie`, `/api/mission`, `/api/scores`) |
| `static/` | Interface (HTML/CSS/JS) : carte SVG, graphiques, déroulement du jeu. `local.js` remplace le serveur dans la version autonome |
| `exporter_html.py` | Génère `aurora.html`, la version en un seul fichier |
| `donnees_jeu/scores.json` | Classement, créé automatiquement |

## Brancher les vraies données (plus tard)

1. Écrire dans `donnees.py` une classe `SourceFichier(SourceDonnees)` dont la méthode
   `serie(zones, graine)` renvoie le même format que `SourceSimulee` : un extrait de
   mesures réelles pour chaque zone traversée.
2. Dans `serveur.py`, remplacer `SOURCE = SourceSimulee()` par la nouvelle source.

Si les mesures arrivent avec le GPS, on pourra aussi remplacer la grille par de vrais
trajets.

## Réglages (bouton ⚙)

Nombre d'étapes par mission, vitesse d'animation, choix des mesures affichées (3 à 9),
export des mesures en CSV. Le classement s'exporte en CSV et peut être effacé.
