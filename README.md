# Bingo du PIFFF

Application web statique : pas de serveur, pas de compte, pas de dépendance, pas d'étape de build.

- **Essayer** : ouvrir `index.html`.
- **Mettre en ligne** : déposer le dossier sur n'importe quel hébergement statique en HTTPS. Les liens de partage ne fonctionnent qu'une fois la page en ligne ; ouverte depuis le disque, l'appli partage le code.
- **Tester le format de code** : `node codec.test.js`

## Du développement à la production

1. Développer en local, vérifier dans le navigateur, lancer `node codec.test.js`.
2. `git push` envoie sur Forgejo, qui relance les tests.
3. `git push github main` met en production : GitHub relance les tests puis publie sur <https://mdrolo.github.io/bingo-du-pifff/>. Si les tests échouent, la version en ligne ne change pas.

## Partage

Le lien est `https://…/#CODE`. Ce qui suit le `#` n'est jamais envoyé à l'hébergeur : la liste passe directement d'un navigateur à l'autre. Le format du code est décrit en tête de `codec.js`.

L'aperçu affiché par WhatsApp vient des balises `og:` de `index.html`, qui contiennent l'adresse complète du site : à changer si le site déménage.

## Liens IMDb

Chaque film a un lien. Sans identifiant dans `imdb.js`, il ouvre la recherche IMDb sur le titre et l'année ; avec, il ouvre directement la fiche.

`node outils/imdb.mjs` remplit `imdb.js` depuis les [données officielles d'IMDb](https://datasets.imdbws.com) (usage non commercial) et liste les cas à vérifier à la main.

Pour un film absent d'IMDb, ajouter le nom du site et l'adresse de sa fiche dans `liens.js`.

Pour contrôler ou corriger les fiches : ouvrir `outils/verif.html`. La page compare chaque film à sa fiche, puis produit un nouveau `imdb.js` à déposer dans le dossier. Le dossier `outils` n'a pas besoin d'être mis en ligne.

## Affiches

`node outils/affiches.mjs` remplit `affiches.js` depuis [TMDB](https://www.themoviedb.org) (usage non commercial, mention obligatoire dans `aide.html`). Il faut un jeton d'accès en lecture dans `outils/.tmdb-token`, à ne jamais publier. Les images restent chez TMDB.

## Ajouter une édition

1. Ajouter les nouveaux films **à la fin** de `films.js`, sans réordonner ni supprimer de ligne.
2. Dans `codec.js`, ajouter `2: <nouveau total>` à `EDITIONS` et passer `CURRENT` à `2`.
3. Changer « 396 » dans les descriptions et les dates dans le pied de page de `index.html`.
4. Lancer `node codec.test.js`, puis `node outils/imdb.mjs` et `node outils/affiches.mjs`.

Les anciens codes et les listes déjà enregistrées restent lisibles.
