const $ = (id) => document.getElementById(id);
const TOTAL = FILMS.length;
const KEY = "bingo-pifff";

/* Sauvegarde locale */
const me = { seen: new Set(), name: "" };
let storageOk = true;
function load() {
  me.seen = new Set();
  me.name = "";
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (Array.isArray(raw.seen)) me.seen = new Set(raw.seen.filter((i) => Number.isInteger(i) && i >= 0 && i < TOTAL));
    me.name = Codec.cleanName(raw.name);
  } catch { /* stockage vide, illisible ou bloqué */ }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ seen: [...me.seen], name: me.name })); }
  catch {
    if (storageOk) toast("Ce navigateur bloque l'enregistrement. Copie ton code avant de fermer la page.");
    storageOk = false;
  }
}

/* Liste */
let friend = null; // { seen, name } pendant une comparaison
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").replace(/[’']/g, "'").toLowerCase();
const films = FILMS.map(([title, shown, director, year], id) => ({ id, title, shown, director, year, text: fold(`${title} ${shown} ${director} ${year}`) }));
const surname = (f) => f.director.split(",")[0].trim().split(" ").pop();
const friendName = () => friend.name || "l'autre liste";
const initial = (s) => { const c = fold(s).replace(/^[^a-z0-9]+/, "")[0]; return /[a-z]/.test(c) ? c.toUpperCase() : "0–9"; };
const compare = new Intl.Collator("fr", { numeric: true }).compare;
const SORTS = {
  title: { by: (a, b) => compare(initial(a.title), initial(b.title)) || compare(a.title, b.title), group: (f) => initial(f.title) },
  year: { by: (a, b) => b.year - a.year || compare(a.title, b.title), group: (f) => `Années ${Math.floor(f.year / 10) * 10}` },
  director: { by: (a, b) => compare(fold(surname(a)), fold(surname(b))) || compare(a.director, b.director) || a.year - b.year, group: (f) => initial(surname(f)) },
};
const FILTERS = {
  all: () => true,
  seen: (f) => me.seen.has(f.id),
  unseen: (f) => !me.seen.has(f.id),
  both: (f) => me.seen.has(f.id) && friend.seen.has(f.id),
  mine: (f) => me.seen.has(f.id) && !friend.seen.has(f.id),
  theirs: (f) => !me.seen.has(f.id) && friend.seen.has(f.id),
  neither: (f) => !me.seen.has(f.id) && !friend.seen.has(f.id),
};

function el(tag, props, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

// Fiche IMDb si elle est connue, sinon fiche d'un autre site, sinon recherche IMDb.
function filmLink(f) {
  if (IMDB[f.id]) return { site: "IMDb", href: `https://www.imdb.com/title/${IMDB[f.id]}/`, title: "Fiche IMDb" };
  if (LIENS[f.id]) return { site: LIENS[f.id][0], href: LIENS[f.id][1], title: `Fiche ${LIENS[f.id][0]}` };
  return { site: "IMDb", href: `https://www.imdb.com/find/?s=tt&q=${encodeURIComponent(`${f.shown || f.title} ${f.year}`)}`, title: "Chercher sur IMDb" };
}

function row(f) {
  const box = el("input", { type: "checkbox", checked: me.seen.has(f.id) });
  box.dataset.id = f.id;
  const text = el("span", {}, el("b", { textContent: f.title }), f.shown ? ` (${f.shown})` : "", el("small", { textContent: f.director }));
  if (friend && friend.seen.has(f.id)) text.append(el("small", { className: "also", textContent: friend.name ? `Vu par ${friend.name}` : "Dans l'autre liste" }));
  const { site, href, title } = filmLink(f);
  const link = el("a", { className: "imdb", href, title, target: "_blank", rel: "noopener noreferrer", textContent: site });
  link.setAttribute("aria-label", `${site} : ${f.title}`);
  const li = el("li", {}, el("label", { className: "film" }, box, text, el("span", { className: "year", textContent: f.year })));
  if (AFFICHES[f.id]) {
    // Visible seulement sur écran tactile : ailleurs, l'affiche vient au survol.
    const button = el("button", { type: "button", className: "show-poster", textContent: "Affiche" });
    button.setAttribute("aria-label", `Affiche : ${f.title}`);
    li.append(button);
  }
  li.append(link);
  li.id = `film-${f.id}`;
  return li;
}

function renderList() {
  const words = fold($("search").value).split(/\s+/).filter(Boolean);
  const sort = SORTS[$("sort").value];
  const keep = FILTERS[$("filter").value];
  const shown = films.filter((f) => keep(f) && words.every((w) => f.text.includes(w))).sort(sort.by);
  const out = document.createDocumentFragment();
  let current, ul;
  for (const f of shown) {
    const g = sort.group(f);
    if (g !== current) {
      current = g;
      ul = el("ul", {});
      out.append(el("section", {}, el("h2", { textContent: g }), ul));
    }
    ul.append(row(f));
  }
  if (!shown.length) out.append(el("p", { className: "empty", textContent: words.length ? "Aucun film ne correspond à cette recherche dans l'affichage choisi." : "Aucun film dans cet affichage pour l'instant." }));
  hidePoster();
  $("list").replaceChildren(out);
}

/* Mur de tranches : une par film */
const spines = films.map((f) => {
  const i = el("i", { title: f.title });
  i.dataset.id = f.id;
  $("wall").append(i);
  return i;
});
const count = (test) => films.filter(test).length;
const plural = (n) => (n > 1 ? "s" : "");
// Affinité : part des films en commun parmi ceux que l'un ou l'autre a vus.
function duel() {
  const both = count(FILTERS.both), mine = count(FILTERS.mine), theirs = count(FILTERS.theirs);
  const union = both + mine + theirs;
  let percent = union ? Math.round((both / union) * 100) : 0;
  if (both) percent = Math.max(1, both < union ? Math.min(99, percent) : 100);
  const verdict = both && both === union ? "Listes identiques. Qui a copié sur l'autre\u00a0?"
    : percent >= 50 ? "Âmes sœurs du bis."
    : percent >= 30 ? "Vous avez dû partager le pop-corn."
    : percent >= 15 ? "Vous avez sûrement fait la même file d'attente."
    : both ? "Vous n'étiez pas souvent dans la même salle."
    : "Vous n'étiez pas dans la même salle.";
  return { both, mine, theirs, union, percent, verdict };
}
function renderScore() {
  $("score").textContent = me.seen.size;
  $("total").textContent = `/ ${TOTAL}`;
  for (const f of films) {
    spines[f.id].classList.toggle("me", me.seen.has(f.id));
    spines[f.id].classList.toggle("them", !!friend && friend.seen.has(f.id));
  }
  if (friend) {
    const d = duel();
    const line = (cls, n, label) => el("li", {}, el("span", { className: `swatch ${cls}` }), `${n} ${label}`);
    $("legend").replaceChildren(
      line("me", d.mine, `vu${plural(d.mine)} seulement par toi`),
      line("both", d.both, "en commun"),
      line("them", d.theirs, friend.name ? `vu${plural(d.theirs)} seulement par ${friend.name}` : "seulement dans l'autre liste"));
    $("duel-me").textContent = me.seen.size;
    $("duel-them").textContent = friend.seen.size;
    $("duel-friend").textContent = friend.name || "L'autre liste";
    $("duel-percent").textContent = `${d.percent}\u00a0%`;
    const parts = [d.mine, d.both, d.theirs];
    [...$("duel-bar").children].forEach((part, i) => { part.style.flexGrow = parts[i]; part.hidden = !parts[i]; });
    // Une liste vide n'a rien à comparer ni à renvoyer.
    const empty = !me.seen.size;
    $("duel-affinity").classList.toggle("off", empty);
    $("versus-reply").hidden = empty;
    $("verdict").textContent = empty ? "Coche les films que tu as vus : le duel se remplit au fur et à mesure." : d.verdict;
  }
}

function renderFrame() {
  document.body.classList.toggle("versus-on", !!friend);
  $("versus").hidden = !friend;
  $("intro").hidden = !!friend;
  const options = [["all", "Tous les films"], ["seen", "Vus"], ["unseen", "Pas encore vus"]];
  if (friend) {
    $("versus-title").textContent = `Duel avec ${friendName()}`;
    $("versus-reply").textContent = friend.name ? `Renvoyer ma liste à ${friend.name}` : "Renvoyer ma liste";
    options.push(["both", "En commun"], ["mine", "Seulement moi"], ["theirs", `Seulement ${friendName()}`], ["neither", "Ni l'un ni l'autre"]);
  }
  const previous = $("filter").value;
  $("filter").replaceChildren(...options.map(([value, textContent]) => el("option", { value, textContent })));
  $("filter").value = options.some(([v]) => v === previous) ? previous : "all";
}
function render() { renderFrame(); renderScore(); renderList(); }

$("list").addEventListener("change", (e) => {
  const id = Number(e.target.dataset.id);
  if (e.target.checked) me.seen.add(id); else me.seen.delete(id);
  save();
  if (friend) renderFrame();
  renderScore();
});
$("search").addEventListener("input", renderList);
$("filter").addEventListener("change", renderList);
$("sort").addEventListener("change", renderList);
$("wall").addEventListener("click", (e) => {
  if (!e.target.dataset.id) return;
  if (!$(`film-${e.target.dataset.id}`)) { $("search").value = ""; $("filter").value = "all"; renderList(); }
  const li = $(`film-${e.target.dataset.id}`);
  li.scrollIntoView({ block: "center" });
  li.querySelector("input").focus({ preventScroll: true, focusVisible: true });
});
// Deux onglets ouverts : le plus récent fait foi.
addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { load(); render(); } });

/* Affiches : chargées depuis TMDB, une par une, seulement quand on les demande */
const posterImage = (id, alt) => el("img", { alt, width: 342, height: 513, referrerPolicy: "no-referrer", src: `https://image.tmdb.org/t/p/w342/${AFFICHES[id]}` });
const canHover = matchMedia("(hover: hover)");
let posterTimer, posterRow = null;
function hidePoster() {
  clearTimeout(posterTimer);
  posterRow = null;
  $("hover-poster").hidden = true;
}
function hoverPoster(li, delay) {
  if (li === posterRow) return;
  hidePoster();
  const id = li.querySelector("input").dataset.id;
  if (!AFFICHES[id]) return;
  posterRow = li;
  posterTimer = setTimeout(() => {
    const img = posterImage(id, "");
    // Rien ne s'affiche tant que l'image n'est pas là, ni si elle est introuvable.
    img.onload = () => {
      if (posterRow !== li || !li.isConnected) return;
      const box = $("hover-poster");
      box.replaceChildren(img);
      box.hidden = false;
      const r = li.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, gap = 8;
      const width = document.documentElement.clientWidth;
      const beside = r.right + gap + w <= width ? r.right + gap : r.left - gap - w;
      const fits = beside >= 0;
      const top = fits ? r.top + r.height / 2 - h / 2 : r.bottom + gap + h <= innerHeight ? r.bottom + gap : r.top - gap - h;
      box.style.left = `${fits ? beside : Math.max(gap, r.right - w)}px`;
      box.style.top = `${Math.max(gap, Math.min(top, innerHeight - h - gap))}px`;
    };
  }, delay);
}
$("list").addEventListener("mouseover", (e) => {
  if (!canHover.matches) return;
  const film = e.target.closest(".film");
  if (film) hoverPoster(film.parentElement, 250); else hidePoster();
});
$("list").addEventListener("mouseleave", hidePoster);
$("list").addEventListener("focusin", (e) => {
  if (canHover.matches && e.target.matches("input:focus-visible")) hoverPoster(e.target.closest("li"), 400);
});
$("list").addEventListener("focusout", hidePoster);
// Une affiche encore en attente est gardée : la touche Tab fait souvent défiler la page.
addEventListener("scroll", () => { if (!$("hover-poster").hidden) hidePoster(); }, { passive: true });
addEventListener("keydown", (e) => { if (e.key === "Escape") hidePoster(); });

$("list").addEventListener("click", (e) => {
  if (!e.target.matches(".show-poster")) return;
  const f = films[e.target.closest("li").querySelector("input").dataset.id];
  const img = posterImage(f.id, `Affiche de ${f.title}`);
  $("poster-title").textContent = f.title;
  $("poster-status").textContent = "Chargement…";
  $("poster-image").replaceChildren(img);
  img.hidden = true;
  // Une image demandée plus tôt ne doit pas toucher au message de la suivante.
  img.onload = () => { if (img.isConnected) { img.hidden = false; $("poster-status").textContent = ""; } };
  img.onerror = () => { if (img.isConnected) $("poster-status").textContent = "Affiche indisponible pour le moment."; };
  $("poster").showModal();
});
// Toucher en dehors de l'affiche la ferme.
$("poster").addEventListener("click", (e) => { if (e.target === $("poster")) $("poster").close(); });

/* Remplacement, avec retour arrière */
let toastTimer;
function toast(message, undo) {
  const box = $("toast");
  box.querySelector("span").textContent = message;
  const button = box.querySelector("button");
  button.hidden = !undo;
  button.onclick = () => { box.hidden = true; undo(); };
  // Un dialogue modal recouvre le reste de la page : le message s'affiche dedans.
  (document.querySelector("dialog[open]") || document.body).append(box);
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, undo ? 12000 : 5000);
}
function replaceMine(seen, name, message) {
  const before = { seen: new Set(me.seen), name: me.name };
  me.seen = new Set(seen);
  me.name = name;
  save();
  render();
  toast(message, () => { Object.assign(me, before); save(); render(); });
}
$("reset").addEventListener("click", () => {
  if (me.seen.size) replaceMine([], me.name, "Tous les films sont décochés.");
});

/* Comparaison */
function closeVersus() {
  friend = null;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
}
$("versus-close").addEventListener("click", () => { closeVersus(); render(); });
$("versus-replace").addEventListener("click", () => {
  const { seen, name } = friend;
  closeVersus();
  replaceMine(seen, name || me.name, "Ta liste a été remplacée.");
});
function readHash() {
  const hash = location.hash.slice(1);
  if (!hash) return;
  const found = Codec.decode(hash);
  if (found) friend = found;
  else toast("Ce lien est incomplet. Demande à la personne de te renvoyer son code.");
}
addEventListener("hashchange", () => { readHash(); render(); });

$("open-import").addEventListener("click", () => { $("import-text").value = ""; $("import-error").textContent = ""; $("import").showModal(); $("import-text").focus(); });
$("import-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const found = Codec.find($("import-text").value);
  if (!found) { $("import-error").textContent = "Aucun code valide ici. Vérifie qu'il est complet et sans faute de frappe."; return; }
  friend = found;
  $("import").close();
  render();
  scrollTo(0, 0);
});

/* Partage */
// Un lien n'a de sens que si la page est en ligne, pas ouverte depuis le disque.
const online = /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
let share = {};
let duelShare = false; // le dialogue de partage montre le duel au lieu du score
function refreshShare() {
  const code = Codec.encode(me.seen, me.name);
  const n = me.seen.size;
  // Au retour de la page d'aide, l'adresse finit par index.html : inutile dans le lien.
  const link = location.origin + location.pathname.replace(/\/index\.html$/, "/") + "#" + code;
  const boast = `J'ai vu ${n} film${n > 1 ? "s" : ""} sur ${TOTAL} au Bingo du PIFFF.`;
  share = { link, code, boast };
  if (duelShare) {
    const d = duel();
    share.boast += ` ${friend.name || "L'autre liste"} : ${friend.seen.size}. En commun : ${d.both}, soit ${d.percent} % d'affinité.`;
    share.text = online ? `${share.boast}\nMa liste :\n${link}` : `${share.boast} Mon code à coller dans l'appli :\n${code}`;
  } else share.text = online ? `${boast} Et toi ?\n${link}` : `${boast} Mon code à coller dans l'appli :\n${share.code}`;
  $("code").value = share.code;
  $("whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(share.text);
  $("copy-link").hidden = !online;
  $("link-help").textContent = online
    ? duelShare ? `Le message contient un lien. En l'ouvrant, ${friend.name || "la personne"} voit le duel de son côté.`
      : "Le message contient un lien. En l'ouvrant, tes amis voient ta liste et la comparent à la leur."
    : "La page n'est pas en ligne : le message contient ton code au lieu d'un lien.";
  $("picture").setAttribute("aria-label", duelShare ? "Image du duel" : "Image de ton score");
  if (duelShare) drawDuel(); else drawPicture();
}
async function openShare(isDuel) {
  duelShare = isDuel;
  $("share-title").textContent = isDuel ? $("versus-reply").textContent : "Partager ma liste";
  $("name").value = me.name;
  $("share").showModal();
  refreshShare();
  await document.fonts.load('100px "League Gothic"').catch(() => {});
  refreshShare();
}
$("open-share").addEventListener("click", () => openShare(false));
$("versus-reply").addEventListener("click", () => openShare(true));
$("name").addEventListener("input", () => { me.name = Codec.cleanName($("name").value); save(); refreshShare(); });

async function copy(text, field, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { field.focus(); field.select(); toast(document.execCommand("copy") ? done : "Copie impossible : sélectionne le code à la main."); }
}
$("copy-code").addEventListener("click", () => copy(share.code, $("code"), "Code copié."));
$("copy-link").addEventListener("click", () => copy(share.link, $("code"), "Lien copié."));

// Fond, titre et mur de films, communs aux deux images. shade(film) donne le nom d'une couleur de style.css.
function drawWall(shade) {
  const c = $("picture"), g = c.getContext("2d"), W = c.width, M = 70, inner = W - 2 * M;
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const font = (size) => `${size}px "League Gothic", Impact, sans-serif`;
  const fit = (text, size, max) => { do g.font = font(size); while (g.measureText(text).width > max && (size -= 4) > 20); };
  g.fillStyle = color("--giallo"); g.fillRect(0, 0, W, c.height);
  g.textBaseline = "alphabetic";
  g.fillStyle = color("--ink");
  fit("Bingo du PIFFF", 240, inner); g.fillText("Bingo du PIFFF", M, 235);
  const cols = 44, rows = TOTAL / cols, top = 300, gap = 4, w = (inner - gap * (cols - 1)) / cols, h = 52;
  films.forEach((f) => {
    g.fillStyle = color(shade(f));
    g.fillRect(M + (f.id % cols) * (w + gap), top + Math.floor(f.id / cols) * (h + gap), w, h);
  });
  const bottom = top + Math.ceil(rows) * (h + gap);
  g.fillStyle = color("--ink"); g.fillRect(M, bottom, inner, 12);
  return { g, W, M, inner, bottom, color, font, fit };
}
function drawPicture() {
  const { g, W, M, bottom, color, font, fit } = drawWall((f) => (me.seen.has(f.id) ? "--blood" : "--shelf"));
  g.fillStyle = color("--blood"); g.font = font(420);
  g.fillText(me.seen.size, M - 8, bottom + 400);
  const x = M + g.measureText(me.seen.size).width + 24;
  g.fillStyle = color("--ink");
  fit(`films vus sur ${TOTAL}`, 100, W - M - x); g.fillText(`films vus sur ${TOTAL}`, x, bottom + 400);
  if (me.name) { fit(me.name, 130, W - M - x); g.fillText(me.name, x, bottom + 280); }
}
function drawDuel() {
  const d = duel();
  const { g, W, M, inner, bottom, color, font, fit } = drawWall((f) => {
    const mine = me.seen.has(f.id), theirs = friend.seen.has(f.id);
    return mine && theirs ? "--blood" : mine ? "--ink" : theirs ? "--white" : "--shelf";
  });
  // Trois colonnes : moi à gauche, l'affinité au centre, l'autre à droite.
  const cols = [["left", M], ["center", W / 2], ["right", W - M]];
  const write = (texts, size, y, max, paint) => texts.forEach((text, i) => {
    g.fillStyle = color(paint[i]);
    fit(text, size, max);
    g.textAlign = cols[i][0];
    g.fillText(text, cols[i][1], y);
  });
  const paint = ["--ink", "--blood", "--ink"];
  write([me.name || "Moi", "Affinité", friend.name || "L'autre liste"], 72, bottom + 95, 310, paint);
  write([String(me.seen.size), `${d.percent}\u00a0%`, String(friend.seen.size)], 210, bottom + 285, 360, paint);
  let x = M;
  const bar = bottom + 320;
  for (const [n, shade] of [[d.mine, "--ink"], [d.both, "--blood"], [d.theirs, "--white"]]) {
    const w = (inner * n) / d.union;
    g.fillStyle = color(shade); g.fillRect(x, bar, w, 48);
    x += w;
  }
  write([`${d.mine} à part`, `${d.both} en commun`, `${d.theirs} à part`], 54, bar + 108, 310, paint);
  g.fillStyle = color("--ink"); g.textAlign = "center";
  fit(d.verdict, 60, inner); g.fillText(d.verdict, W / 2, bar + 188);
  g.textAlign = "left";
}
$("send-picture").addEventListener("click", () => {
  $("picture").toBlob(async (blob) => {
    const file = new File([blob], duelShare ? "bingo-pifff-duel.png" : "bingo-pifff.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: share.text }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    const a = el("a", { href: URL.createObjectURL(blob), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("Image téléchargée.");
  });
});

load();
readHash();
render();
