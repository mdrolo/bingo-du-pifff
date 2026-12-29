// Associe chaque film à son affiche sur TMDB et réécrit affiches.js.
//
//   node outils/affiches.mjs    (Node 18 ou plus récent)
//
// Le jeton d'accès en lecture se crée sur https://www.themoviedb.org/settings/api et se range
// dans outils/.tmdb-token, ignoré par git : ne jamais le publier.
// La recherche se fait par identifiant IMDb : lancer d'abord outils/imdb.mjs.
// Une affiche déjà présente est gardée si TMDB n'en propose plus, ou si le film n'a pas de fiche IMDb.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { FILMS } = require("../films.js");
const { IMDB } = require("../imdb.js");
let AFFICHES = {};
try { ({ AFFICHES } = require("../affiches.js")); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; }
const token = readFileSync(new URL(".tmdb-token", import.meta.url), "utf8").trim();

async function poster(imdb) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.themoviedb.org/3/find/${imdb}?external_source=imdb_id&language=fr-FR`, { headers: { authorization: `Bearer ${token}` } });
    if (res.ok) {
      const found = await res.json();
      const path = [...found.movie_results, ...found.tv_results].find((r) => r.poster_path)?.poster_path;
      if (path && !/^\/[\w-]+\.(jpg|png)$/.test(path)) throw new Error(`${imdb} : adresse inattendue ${path}`);
      return path?.slice(1);
    }
    if (attempt === 4 || (res.status !== 429 && res.status < 500)) throw new Error(`${imdb} : réponse ${res.status}`);
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }
}

const queue = FILMS.map((_, id) => id).filter((id) => IMDB[id]);
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const id = queue.shift();
    const path = await poster(IMDB[id]);
    if (path) AFFICHES[id] = path;
  }
}));

const lines = FILMS.map(([title, , , year], i) => (AFFICHES[i] ? `  ${i}: "${AFFICHES[i]}", // ${title} (${year})` : `  // ${i}: "….jpg", // ${title} (${year}), sans affiche`));
writeFileSync(new URL("../affiches.js", import.meta.url), `// Affiches : position du film dans films.js -> nom de l'image sur https://image.tmdb.org.
// Rempli par « node outils/affiches.mjs ». Un film absent d'ici n'a pas d'affiche dans l'appli.
const AFFICHES = {
${lines.join("\n")}
};

if (typeof module !== "undefined") module.exports = { AFFICHES };
`);
console.log(`${Object.keys(AFFICHES).length} affiches sur ${FILMS.length}.`);
for (const [id, [title, , director, year]] of FILMS.entries()) if (!AFFICHES[id]) console.log(`   sans affiche : ${id}. ${title} (${year}), ${director}`);
