# Bingo du PIFFF

Application web statique : chacun coche les films passés au festival (PIFFF) qu'il a vus, puis partage son score. Interface et commentaires en français. Présentation et usage : voir `README.md`.

## Contraintes

- Aucun stockage côté serveur. La liste vit dans `localStorage`, le partage passe par un code placé après le `#` du lien.
- Pas de dépendance, pas d'étape de build. L'appli doit marcher en ouvrant `index.html` depuis le disque : scripts classiques, pas de modules ES.
- Les textes venant d'un code partagé (le pseudo) s'affichent avec `textContent`, jamais `innerHTML`.

## Règles à ne pas casser

- `films.js` : la position d'un film est son identifiant dans les codes partagés, `imdb.js`, `liens.js`, `affiches.js` et les listes enregistrées. Ne jamais réordonner ni supprimer une ligne. Ajouter à la fin.
- `codec.js` : ne jamais modifier une ligne existante d'`EDITIONS`. Les codes déjà partagés doivent rester lisibles, ceux du premier format compris (`decodeFirst`).
- Ne pas inventer d'identifiant IMDb : passer par `outils/imdb.mjs` ou vérifier la fiche.

## Fichiers

- `app.js` : liste, comparaison, défis, partage, images à partager. Un défi voyage après le code : `#CODE.217` (`Codec.withFilm`).
- `aide.html` : mode d'emploi, données personnelles, mentions légales. À mettre à jour si l'appli stocke ou transmet autre chose, ou change d'hébergeur.
- `imdb.js` : fiches IMDb. `liens.js` : films renvoyés vers un autre site.
- `affiches.js` : affiches chargées depuis TMDB, au survol (souris, clavier) ou par le bouton « Affiche » (tactile). Rempli par `outils/affiches.mjs`. Aucune image ne doit se charger sans action du visiteur : `aide.html` le promet.
- `apercu.png` : image d'aperçu des liens (WhatsApp, réseaux), la même pour tous. Source : `outils/apercu.html`, à capturer en 1200 × 630.
- `outils/` : association et vérification des fiches IMDb, inutile en ligne.

## Vérifier

- `node codec.test.js` après toute modification de `codec.js` ou `films.js`.
- Contrôler l'affichage à 390 px et 1280 px de large.

## Git

- `origin` = Forgejo, pour le développement : `git push` lance les tests (`.forgejo/workflows/test.yml`).
- `github` = production : `git push github main` teste puis publie sur GitHub Pages (`.github/workflows/pages.yml`). Ne le faire qu'avec l'accord explicite de l'utilisateur, après des tests réussis sur Forgejo.
- Ne pas versionner le PDF scanné ni `outils/imdb-infos.js` ni le jeton `outils/.tmdb-token` (voir `.gitignore`).
- Messages de commit en français.
