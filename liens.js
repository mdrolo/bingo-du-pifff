// Films renvoyés vers un autre site qu'IMDb : position du film dans films.js -> [nom du site, adresse].
// Utilisé seulement si le film n'a pas d'identifiant dans imdb.js.
const LIENS = {
  217: ["AlloCiné", "https://www.allocine.fr/film/fichefilm_gen_cfilm=298601.html"], // Message d'Outre-Espace (2021)
  384: ["AlloCiné", "https://www.allocine.fr/film/fichefilm_gen_cfilm=320542.html"], // Wake Up (2023)
};

if (typeof module !== "undefined") module.exports = { LIENS };
