// Code de sauvegarde : toute la liste tient dans le code, rien n'est stocké ailleurs.
//
// Le code est un seul grand nombre écrit avec 0-9, A-Z, a-z (majuscules et minuscules comptent).
// On y empile, du plus haut au plus bas :
//   nom, rang, nombre de films vus, édition, contrôle CRC-16
// Le rang est le numéro de la combinaison cochée parmi toutes celles qui ont le même
// nombre de films vus : c'est l'écriture la plus courte possible sans perte.
const Codec = (() => {
  // édition -> nombre de films de la liste. Ne jamais modifier une ligne existante. 15 éditions au plus.
  const EDITIONS = { 1: 396 };
  const CURRENT = 1;
  const NAME_MAX = 20;
  const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  function binomial(n, k) {
    let r = 1n;
    for (let i = 1; i <= k; i++) r = (r * BigInt(n - k + i)) / BigInt(i);
    return r;
  }

  // Parcourt les positions de n-1 à 0 en tenant à jour v = C(position, restants).
  function walk(n, k, isPicked) {
    let left = k, v = left ? binomial(n - 1, left) : 0n;
    for (let c = n - 1; c >= 0 && left > 0; c--) {
      const picked = isPicked(c, v);
      if (c > 0) v = (v * BigInt(picked ? left : c - left)) / BigInt(c);
      if (picked) left--;
      if (v < 0n) v = 0n;
    }
  }
  function rankOf(seen, n, k) {
    let rank = 0n;
    walk(n, k, (c, v) => { if (!seen.has(c)) return false; rank += v; return true; });
    return rank;
  }
  function seenFrom(rank, n, k) {
    const seen = new Set();
    walk(n, k, (c, v) => { if (rank < v) return false; rank -= v; seen.add(c); return true; });
    return seen;
  }

  function crc16(bytes) {
    let crc = 0xffff;
    for (const b of bytes) {
      crc ^= b << 8;
      for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc;
  }
  function toBytes(x) {
    const bytes = [];
    for (; x > 0n; x >>= 8n) bytes.unshift(Number(x & 255n));
    return bytes;
  }
  const toNumber = (bytes) => bytes.reduce((x, b) => (x << 8n) | BigInt(b), 0n);
  function readName(bytes) {
    try { return cleanName(new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes))); } catch { return null; }
  }

  function cleanName(name) {
    return Array.from(String(name || "").replace(/[\p{C}\s]+/gu, " ").trim()).slice(0, NAME_MAX).join("").trim();
  }

  function encode(seen, name) {
    const n = EDITIONS[CURRENT];
    let k = 0;
    for (let i = 0; i < n; i++) if (seen.has(i)) k++;
    const label = new TextEncoder().encode(cleanName(name));
    let x = label.length ? toNumber([1, ...label]) : 0n; // le 1 marque le début du nom
    x = x * binomial(n, k) + rankOf(seen, n, k);
    x = x * BigInt(n + 1) + BigInt(k);
    x = x * 16n + BigInt(CURRENT);
    x = x * 65536n + BigInt(crc16(toBytes(x)));
    let code = "";
    for (; x > 0n; x /= 62n) code = DIGITS[Number(x % 62n)] + code;
    return code;
  }

  function decodeCurrent(code) {
    if (!/^[0-9A-Za-z]{3,160}$/.test(code)) return null;
    let x = 0n;
    for (const ch of code) x = x * 62n + BigInt(DIGITS.indexOf(ch));
    const crc = Number(x % 65536n);
    x /= 65536n;
    if (crc16(toBytes(x)) !== crc) return null;
    const n = EDITIONS[Number(x % 16n)];
    if (!n) return null;
    x /= 16n;
    const k = Number(x % BigInt(n + 1));
    x /= BigInt(n + 1);
    const total = binomial(n, k);
    const label = toBytes(x / total);
    if (label.length && label[0] !== 1) return null;
    const name = readName(label.slice(1));
    return name === null ? null : { seen: seenFrom(x % total, n, k), name };
  }

  // Premier format, abandonné parce que plus long : base 32 par blocs de 4. Lecture seule.
  function decodeFirst(text) {
    const code = text.toUpperCase().replace(/-/g, "").replace(/[IL]/g, "1").replace(/O/g, "0");
    if (!/^[0-9A-HJKMNP-TV-Z]{8,240}$/.test(code)) return null;
    const bytes = [];
    let acc = 0, bits = 0;
    for (const ch of code) {
      acc = (acc << 5) | "0123456789ABCDEFGHJKMNPQRSTVWXYZ".indexOf(ch); bits += 5;
      if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
    }
    const body = bytes.slice(0, -2);
    if (acc !== 0 || crc16(body) !== ((bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1])) return null;
    const n = 396, k = (body[1] << 8) | body[2];
    if (body[0] !== 1 || k > n) return null;
    const total = binomial(n, k), len = toBytes(total - 1n).length;
    const rank = toNumber(body.slice(3, 3 + len));
    const name = readName(body.slice(3 + len));
    return body.length < 3 + len || rank >= total || name === null ? null : { seen: seenFrom(rank, n, k), name };
  }

  // Un défi s'ajoute au code après un point : CODE.217, où 217 est la position du film dans films.js.
  const withFilm = (code, film) => `${code}.${film}`;

  // Renvoie { seen, name }, plus film si le code porte un défi, ou null si le code est incomplet ou altéré.
  function decode(text) {
    const code = text.replace(/\s/g, "");
    const defi = /^([0-9A-Za-z]+)\.(\d{1,4})$/.exec(code);
    if (defi) {
      const hit = decodeCurrent(defi[1]), film = Number(defi[2]);
      return hit && film < EDITIONS[CURRENT] ? { ...hit, film } : hit;
    }
    return decodeCurrent(code) || decodeFirst(code);
  }

  // Accepte un code seul, coupé par des espaces, un lien, ou un message WhatsApp entier.
  function find(text) {
    const runs = (text.match(/[0-9A-Za-z-]{3,}(?:\.\d{1,4}(?![0-9A-Za-z]))?/g) || []).sort((a, b) => b.length - a.length);
    for (const candidate of [text, ...runs]) {
      const hit = decode(candidate);
      if (hit) return hit;
    }
    return null;
  }

  return { encode, decode, find, withFilm, cleanName, EDITIONS, CURRENT, NAME_MAX };
})();

if (typeof module !== "undefined") module.exports = { Codec };
