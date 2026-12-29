// Page de contrôle des fiches IMDb. Les choix restent dans ce navigateur jusqu'au téléchargement d'imdb.js.
const $ = (id) => document.getElementById(id);
const KEY = "bingo-pifff-verif";
const infos = typeof INFOS === "undefined" ? {} : INFOS;

const NOTES = {
  191: "Associé par déduction : seul film d'Akira Nagai daté de 2025. Est-ce l'homme arrêté par la police qui prédit des attentats à la bombe à Tokyo ?",
  362: "IMDb n'indique aucune réalisation : seuls le titre et l'année concordent.",
};
// Fiches choisies une par une, parce que le titre ou le nom du cinéaste ne concordait pas.
const MANUAL = new Set([76, 85, 147, 171, 188, 248, 268, 281, 282, 295, 334, 337, 344, 350, 355]);

// choix[id] = { ok: identifiant confirmé } ou { ok: "" } s'il n'existe pas de fiche
let choices = {};
try { choices = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* stockage vide ou bloqué */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch { toast("Ce navigateur bloque l'enregistrement. Télécharge imdb.js avant de fermer la page."); } }

const current = (id) => (choices[id] ? choices[id].ok : IMDB[id] || "");
const done = (id) => id in choices;
const changed = () => FILMS.map((_, id) => id).filter((id) => current(id) !== (IMDB[id] || ""));
const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ø/g, "o");
const key = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, "");
const words = (s) => fold(s).replace(/[.']/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

function differences(id) {
  const info = infos[current(id)];
  if (!info) return {};
  const [title, shown, director, year] = FILMS[id];
  const mine = [title, shown].filter(Boolean).map(key);
  const known = new Set(words(info[3]));
  return {
    title: ![info[0], info[1]].some((t) => t && mine.includes(key(t))),
    year: info[2] !== year,
    director: director !== "Collectif" && !words(director).every((w) => known.has(w)),
  };
}
const GROUPS = {
  doubt: ["À trancher", (id) => id in NOTES],
  manual: ["Choisies à la main", (id) => MANUAL.has(id)],
  director: ["Cinéaste différent", (id) => differences(id).director],
  year: ["Année différente", (id) => differences(id).year],
  title: ["Titre différent", (id) => differences(id).title],
  all: ["Tous les films", () => true],
};

function el(tag, props, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}
const out = (href, textContent) => el("a", { href, textContent, target: "_blank", rel: "noopener noreferrer" });
const mark = (text, on) => (on ? el("span", { className: "diff", textContent: text }) : text);

function row(id) {
  const [title, shown, director, year] = FILMS[id];
  const tt = current(id), info = infos[tt], diff = differences(id);
  const search = out(`https://www.imdb.com/find/?s=tt&q=${encodeURIComponent(`${shown || title} ${year}`)}`, "Chercher sur IMDb");
  const mine = el("div", {}, el("p", {}, el("b", { textContent: title }), shown ? ` (${shown})` : ""), el("p", { textContent: `${director}, ${year}` }));

  const theirs = el("div", {});
  if (!tt && LIENS[id]) theirs.append(el("p", { textContent: "Pas de fiche IMDb." }), el("p", {}, out(LIENS[id][1], `Ouvrir la fiche ${LIENS[id][0]}`)));
  else if (!tt) theirs.append(el("p", { textContent: done(id) ? "Pas de fiche. Le lien ouvre la recherche." : "Aucune fiche retenue." }));
  else {
    if (info) {
      theirs.append(
        el("p", {}, el("b", {}, mark(info[0], diff.title)), info[1] ? ` (${info[1]})` : ""),
        el("p", {}, mark(info[3] || "Réalisation non indiquée", diff.director || !info[3]), ", ", mark(String(info[2] || "année inconnue"), diff.year), info[4] ? `, ${info[4]}` : ""));
    } else theirs.append(el("p", { textContent: "Fiche saisie par toi : ouvre-la pour la contrôler." }));
    theirs.append(el("p", {}, out(`https://www.imdb.com/title/${tt}/`, `Ouvrir la fiche ${tt}`)));
  }

  const actions = el("div", {});
  if (done(id)) {
    actions.append(el("div", { className: "row" },
      el("span", { className: "state", textContent: !tt ? "Sans fiche" : tt === IMDB[id] ? "Vérifiée" : "Corrigée" }),
      el("button", { type: "button", textContent: "Revenir en arrière", onclick: () => { delete choices[id]; update(id); } })));
  } else {
    const buttons = el("div", { className: "row" });
    if (tt) buttons.append(el("button", { type: "button", className: "primary", textContent: "Bonne fiche", onclick: () => choose(id, tt) }));
    buttons.append(el("button", { type: "button", textContent: "Pas de fiche", onclick: () => choose(id, "") }), search);
    const input = el("input", { type: "text", placeholder: "Adresse IMDb de la bonne fiche", autocomplete: "off", spellcheck: false });
    input.setAttribute("aria-label", `Adresse IMDb pour ${title}`);
    const error = el("p", { className: "error" });
    error.setAttribute("role", "alert");
    const form = el("form", {}, input, el("button", { textContent: "Corriger" }), error);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const found = input.value.match(/\btt\d{7,9}\b/);
      if (!found) { error.textContent = "Il faut une adresse contenant tt suivi de chiffres, par exemple imdb.com/title/tt1234567."; return; }
      const twin = FILMS.findIndex((_, other) => other !== id && current(other) === found[0]);
      if (twin >= 0) { error.textContent = `Cette fiche est déjà celle de « ${FILMS[twin][0]} ».`; return; }
      choose(id, found[0]);
    });
    actions.append(buttons, form);
  }
  const li = el("li", { className: done(id) ? "done" : "" });
  li.id = `film-${id}`;
  if (NOTES[id] && !done(id)) li.append(el("p", { className: "note", textContent: NOTES[id] }));
  li.append(mine, theirs, actions);
  return li;
}

function choose(id, tt) { choices[id] = { ok: tt }; update(id); }
// La ligne traitée reste en place, pour pouvoir revenir en arrière ; elle part au prochain changement d'affichage.
function update(id) {
  save();
  const fresh = row(id);
  $(`film-${id}`).replaceWith(fresh);
  fresh.querySelector("button").focus({ preventScroll: true });
  renderHead();
}

function renderHead() {
  $("done").textContent = Object.keys(choices).length;
  $("total").textContent = `/ ${FILMS.length} vérifiées`;
  const n = changed().length;
  $("file").hidden = !n;
  $("file-text").textContent = `${n} correction${n > 1 ? "s" : ""} à enregistrer. Télécharge le fichier, puis remplace imdb.js dans le dossier du projet.`;
  const chosen = $("group").value || "doubt";
  $("group").replaceChildren(...Object.entries(GROUPS).map(([value, [label, test]]) => {
    const left = FILMS.filter((_, id) => test(id) && !done(id)).length;
    return el("option", { value, textContent: `${label} (${left})` });
  }));
  $("group").value = chosen;
}
function renderList() {
  const typed = fold($("search").value).split(/\s+/).filter(Boolean);
  const state = $("state").value;
  // Une recherche porte sur toute la liste, quel que soit le groupe choisi.
  const test = typed.length ? (id) => { const t = fold(FILMS[id].join(" ")); return typed.every((w) => t.includes(w)); } : (id) => GROUPS[$("group").value][1](id) && (state === "all" || done(id) === (state === "done"));
  const ids = FILMS.map((_, id) => id).filter(test);
  $("list").replaceChildren(...(ids.length ? ids.map(row) : [el("li", { className: "empty", textContent: typed.length ? "Aucun film ne correspond à cette recherche." : "Rien dans cet affichage. Choisis un autre groupe ou un autre état." })]));
}
$("search").addEventListener("input", renderList);
$("group").addEventListener("change", renderList);
$("state").addEventListener("change", renderList);

let toastTimer;
function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 6000);
}
function fileText() {
  const lines = FILMS.map(([title, , , year], id) => (current(id)
    ? `  ${id}: "${current(id)}", // ${title} (${year})`
    : `  // ${id}: "tt…", // ${title} (${year}), ${LIENS[id] ? "voir liens.js" : done(id) ? "pas de fiche" : "à compléter"}`));
  return `// Fiches IMDb : position du film dans films.js -> identifiant.
// Rempli par « node outils/imdb.mjs », corrigé avec outils/verif.html.
// Un film absent d'ici renvoie vers la recherche IMDb.
const IMDB = {
${lines.join("\n")}
};

if (typeof module !== "undefined") module.exports = { IMDB };
`;
}
$("download").addEventListener("click", () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([fileText()], { type: "text/javascript" })), download: "imdb.js" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("imdb.js téléchargé. Remplace celui du dossier du projet, puis recharge cette page.");
});
$("forget").addEventListener("click", () => {
  const ids = changed();
  for (const id of ids) delete choices[id];
  save(); renderHead(); renderList();
  toast(ids.length > 1 ? `${ids.length} corrections annulées.` : "Correction annulée.");
});

renderHead();
renderList();
