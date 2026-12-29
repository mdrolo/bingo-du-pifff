// Associe chaque film à sa fiche IMDb et réécrit imdb.js.
//
//   node outils/imdb.mjs        (Node 18 ou plus récent)
//
// Lit en flux quatre fichiers officiels de https://datasets.imdbws.com (usage non commercial),
// soit plus d'un gigaoctet téléchargé, rien n'est conservé sur le disque.
// Une fiche n'est retenue que si la réalisation ET le titre concordent, à deux ans près.
// Les cas douteux sont listés à la fin. Pour en régler un, ajoute sa ligne dans imdb.js :
// les identifiants déjà présents sont conservés aux passages suivants.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInterface } from "node:readline";

const require = createRequire(import.meta.url);
const { FILMS } = require("../films.js");
const { IMDB } = require("../imdb.js");
const { LIENS } = require("../liens.js");
const SOURCE = process.env.IMDB_SOURCE || "https://datasets.imdbws.com";
const TYPES = new Set(["movie", "tvMovie", "video", "tvSpecial"]);

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ø/g, "o");
const titleKey = (s) => plain(s).replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
// Mots triés : « Kim Jee-woon » et « Jee-woon Kim » donnent la même clé.
const nameKey = (s) => plain(s).replace(/[.'’]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
function directors(text) {
  if (text === "Collectif") return [];
  return text.split(", ").flatMap((part) => {
    const pair = part.split(" & ");
    if (pair.length === 1) return pair;
    const last = pair[1].split(" ").pop();
    return [pair[0].includes(" ") ? pair[0] : `${pair[0]} ${last}`, pair[1]];
  });
}
const add = (map, key, value) => (map.get(key) || map.set(key, new Set()).get(key)).add(value);

async function each(file, onRow) {
  process.stdout.write(`${file}… `);
  const res = await fetch(`${SOURCE}/${file}.tsv.gz`);
  if (!res.ok) throw new Error(`${file} : réponse ${res.status}`);
  const gunzip = createGunzip();
  const done = pipeline(Readable.fromWeb(res.body), gunzip);
  done.catch(() => {});
  let first = true, n = 0;
  for await (const line of createInterface({ input: gunzip, crlfDelay: Infinity })) {
    if (first) { first = false; continue; }
    n++;
    onRow(line.split("\t"));
  }
  await done;
  console.log(`${n} lignes`);
}

const todo = FILMS.map(([title, shown, director, year], id) => ({ id, title, shown, director, year, names: directors(director), found: [] })).filter((f) => !IMDB[f.id] && !LIENS[f.id]);
if (!todo.length) { console.log("Tous les films ont déjà leur fiche."); process.exit(); }

const byName = new Map(), byTitle = new Map();
for (const f of todo) {
  for (const n of f.names) add(byName, nameKey(n), f);
  for (const t of [f.title, f.shown]) if (t) add(byTitle, titleKey(t), f);
}

const byPerson = new Map(); // nm… -> films
await each("name.basics", ([id, name]) => {
  const hit = byName.get(nameKey(name));
  if (hit) byPerson.set(id, hit);
});
const directed = new Map(); // tt… -> films dont la réalisation concorde
await each("title.crew", ([id, people]) => {
  for (const p of people.split(",")) for (const f of byPerson.get(p) || []) add(directed, id, f);
});
const titled = new Map(); // tt… -> films dont un titre concorde
await each("title.akas", ([id, , title]) => {
  for (const f of byTitle.get(titleKey(title)) || []) add(titled, id, f);
});
await each("title.basics", ([id, type, primary, original, , year]) => {
  if (!TYPES.has(type)) return;
  const same = new Set(titled.get(id));
  for (const t of [primary, original]) for (const f of byTitle.get(titleKey(t)) || []) same.add(f);
  const by = directed.get(id) || new Set();
  for (const f of new Set([...same, ...by])) {
    const gap = Math.abs(Number(year) - f.year);
    if (!(gap <= 2)) continue;
    f.found.push({ id, name: primary, year, by: by.has(f), title: same.has(f), gap });
  }
});

const doubtful = [];
for (const f of todo) {
  let good = f.found.filter((c) => c.title && (c.by || (!f.names.length && c.gap <= 1)));
  const closest = Math.min(...good.map((c) => c.gap));
  good = good.filter((c) => c.gap === closest);
  if (good.length === 1) IMDB[f.id] = good[0].id;
  else doubtful.push(f);
}
// Une même fiche pour deux films est forcément une erreur : les deux redeviennent douteux.
for (const f of todo) {
  if (IMDB[f.id] && Object.values(IMDB).filter((v) => v === IMDB[f.id]).length > 1) f.clash = true;
}
for (const f of todo) if (f.clash) { delete IMDB[f.id]; doubtful.push(f); }

const lines = FILMS.map(([title, , , year], i) => (IMDB[i] ? `  ${i}: "${IMDB[i]}", // ${title} (${year})` : `  // ${i}: "tt…", // ${title} (${year}), ${LIENS[i] ? "voir liens.js" : "à compléter"}`));
writeFileSync(new URL("../imdb.js", import.meta.url), `// Fiches IMDb : position du film dans films.js -> identifiant.
// Rempli par « node outils/imdb.mjs ». Un film absent d'ici renvoie vers la recherche IMDb.
const IMDB = {
${lines.join("\n")}
};

if (typeof module !== "undefined") module.exports = { IMDB };
`);

console.log(`\n${Object.keys(IMDB).length} fiches sur ${FILMS.length}.`);
if (doubtful.length) console.log(`\n${doubtful.length} à vérifier à la main dans imdb.js :`);
for (const f of doubtful) {
  console.log(`\n${f.id}. ${f.title} (${f.year}), ${f.director}`);
  const score = (c) => c.by * 3 + c.title * 2 - c.gap;
  const top = f.found.sort((a, b) => score(b) - score(a)).slice(0, 4);
  for (const c of top) console.log(`   ${c.id}  ${c.name} (${c.year})${c.by ? "" : ", autre réalisation"}${c.title ? "" : ", autre titre"}`);
  if (!top.length) console.log(`   https://www.imdb.com/find/?s=tt&q=${encodeURIComponent(f.shown || f.title)}`);
}
