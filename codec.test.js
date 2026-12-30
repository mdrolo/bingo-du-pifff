// node codec.test.js
const assert = require("node:assert");
const { Codec } = require("./codec.js");
const { FILMS } = require("./films.js");
const n = Codec.EDITIONS[Codec.CURRENT];
assert.equal(FILMS.length, n, "EDITIONS doit suivre le nombre de films");
const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const pick = (p) => new Set([...Array(n).keys()].filter(() => Math.random() < p));
let longest = 0;
const cases = [new Set(), new Set([0]), new Set([n - 1]), new Set([0, 1, 2]), new Set(Array(n).keys()), new Set([...Array(n).keys()].slice(1))];
for (const p of [0.02, 0.1, 0.25, 0.5, 0.75, 0.98]) for (let i = 0; i < 60; i++) cases.push(pick(p));
for (const s of cases) for (const name of ["", "Zoé 🧛"]) {
  const code = Codec.encode(s, name);
  const back = Codec.decode(code);
  assert(back && same(back.seen, s) && back.name === name);
  assert(same(Codec.find(`J'ai vu ${s.size} films sur 396 au Bingo du PIFFF. Et toi ?\nhttps://exemple.fr/bingo/#${code}`).seen, s));
  assert(same(Codec.find(`Mon code à coller dans l'appli :\n${code}\n`).seen, s));
  assert(same(Codec.find(code.replace(/(.{10})/g, "$1\n")).seen, s));
  if (!name) longest = Math.max(longest, code.length);
}
// Code produit par le premier format : films 0, 5 et 395, nom « Zoé ».
const first = Codec.find("0400-76WB-DXD6-ZGX9-6W6G");
assert(first && same(first.seen, new Set([0, 5, 395])) && first.name === "Zoé");
// Défi : la position d'un film après le code. Le code seul ne change pas.
const list = pick(0.3), plainCode = Codec.encode(list, "Zoé");
assert.equal(Codec.decode(plainCode).film, undefined);
for (const film of [0, 217, n - 1]) for (const text of [Codec.withFilm(plainCode, film), `Cap ou pas cap ?\nhttps://exemple.fr/bingo/#${Codec.withFilm(plainCode, film)}`, `Mon code : ${Codec.withFilm(plainCode, film)}. À toi !`]) {
  const hit = Codec.find(text);
  assert(hit && same(hit.seen, list) && hit.name === "Zoé" && hit.film === film, text);
}
assert.equal(Codec.decode(Codec.withFilm(plainCode, n)).film, undefined, "un film inconnu est ignoré");
assert.equal(Codec.decode(`${plainCode}x.12`), null);
// Le contrôle laisse passer environ une faute de frappe sur 65 000.
let missed = 0;
const ref = Codec.encode(pick(0.3), "Marc");
for (let i = 0; i < ref.length; i++) for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz") if (c !== ref[i] && Codec.decode(ref.slice(0, i) + c + ref.slice(i + 1))) missed++;
assert(missed <= 3, "les fautes d'un caractère doivent être détectées");
assert.equal(Codec.find("Bonjour, pas de code ici, simplement une phrase"), null);
console.log(`OK. ${cases.length} listes testées, code le plus long sans nom : ${longest} caractères`);
