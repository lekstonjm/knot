# Dénoue — puzzle de nœuds (PWA · three.js)

Une corde fermée est emmêlée. **Touchez un croisement** pour faire passer la corde
dessus ↔ dessous. Le but : obtenir une simple boucle (le *nœud trivial*) **en un
minimum de coups**. Chaque niveau affiche l’objectif, calculé exhaustivement ;
l’atteindre donne ★★★.

Glisser pour tourner la vue, pincer/molette pour zoomer, `R` pour recommencer.

## Lancer

Aucune compilation : servir le dossier en HTTP.

```sh
python3 -m http.server 8000   # puis http://localhost:8000
```

L’application est installable (manifeste + service worker) et joue hors ligne.

## Comment ça marche

- `src/knot.js` — moteur mathématique : détection des croisements de la courbe
  projetée, construction du diagramme, **crochet de Kauffman** (somme sur les 2ⁿ
  états). Le diagramme est dénoué ⇔ le crochet est un monôme (⇔ polynôme de Jones
  trivial ; aucun nœud non trivial de < 24 croisements n’a un Jones trivial, et
  nos niveaux en ont ≤ 13).
- `src/main.js` — rendu three.js (corde en `TubeGeometry`, bosses aux passages
  dessus/dessous, assombrissement des passages dessous), interaction, progression
  sauvegardée dans `localStorage`, animation de victoire.
- `tools/generate-levels.mjs` — génère `src/levels.json` : nœuds classiques
  (trèfle, huit, tores) + courbes de Fourier aléatoires + clôtures de tresses
  aléatoires, filtrées pour la lisibilité, puis l’objectif (nombre minimal
  d’inversions) est trouvé par recherche exhaustive.

```sh
node tools/generate-levels.mjs   # ~3 min
node tools/test-knot.mjs         # tests du moteur + vérification des niveaux
```

three.js r170 est inclus dans `vendor/` (licence MIT, `vendor/three-LICENSE`).

## Hébergement GitHub Pages

Le workflow `.github/workflows/pages.yml` publie le jeu à chaque push.
À activer une fois : **Settings → Pages → Build and deployment → Source : GitHub Actions**,
puis relancer le workflow (onglet Actions → « Déployer sur GitHub Pages » → Run workflow).
Le jeu est alors servi sur `https://<utilisateur>.github.io/knot/` (chemins relatifs, PWA comprise).
