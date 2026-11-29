// Builds data/bible/dra.json.gz from the public-domain Douay-Rheims 1899 (Challoner) USFM files
// published by eBible.org (https://ebible.org/details.php?id=engDRA).
//
// Numbering: the Douay-Rheims follows the Latin Vulgate. We store every verse under the modern
// Catholic (Hebrew/Greek, NABRE-style) number, using the Paratext Vulgate→Original mapping in
// data/bible/source/vul.vrs (United Bible Societies, MIT). So Psalm 23 is "The Lord ruleth me"
// (Douay Psalm 22), Malachi 3:19-24 is Douay Malachi 4, Micah 5:1 is "And thou, Bethlehem".
// Each verse keeps its Douay number ("native") so the reader can show it as an alias.
// Kept as in modern Catholic Bibles (not split into separate books): the Greek additions to Daniel
// (3:24-90, chapters 13 and 14), Baruch 6, and Esther 10:4-16:24 (RSV-CE placement).
//
// Usage: node scripts/build-bible.mjs [path/to/engDRA_usfm.zip]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC_URL = "https://ebible.org/Scriptures/engDRA_usfm.zip";
let zip = process.argv[2];
if (!zip) {
  zip = "/tmp/engDRA_usfm.zip";
  if (!fs.existsSync(zip)) { console.log("Downloading", SRC_URL); execFileSync("curl", ["-sSL", "-o", zip, SRC_URL]); }
}
const list = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".usfm"));

const clean = (s) => s
  .replace(/\\\+?w ([^|\\]*)\|[^\\]*\\\+?w\*/g, "$1")
  .replace(/\\f .*?\\f\*/g, "").replace(/\\x .*?\\x\*/g, "")
  .replace(/\\\+?[a-z0-9]+\*?/g, "")
  .replace(/\s+/g, " ").trim();

/** native[code] = [[chapter, verse, text], ...] in Douay numbering */
const native = {};
for (const f of list) {
  const src = execFileSync("unzip", ["-p", zip, f], { encoding: "utf8", maxBuffer: 64 << 20 });
  let code = null, ch = 0, cur = null; const verses = [];
  for (const raw of src.split("\n")) {
    const line = raw.replace(/\r$/, "");
    const m = line.match(/^\\(\w+)\s?(.*)$/);
    if (!m) { if (cur) cur[2] += " " + line; continue; }
    const [, tag, rest] = m;
    if (tag === "id") code = rest.split(/\s+/)[0];
    else if (tag === "c") ch = parseInt(rest, 10);
    else if (tag === "v") { const mm = rest.match(/^(\d+)\s*(.*)$/); cur = [ch, parseInt(mm[1], 10), mm[2]]; verses.push(cur); }
    else if (cur && rest.trim() && !["h", "toc1", "toc2", "toc3", "mt1", "mt2", "mt3", "cl", "id"].includes(tag)) cur[2] += " " + rest;
  }
  native[code] = verses.map(([c, v, t]) => [c, v, clean(t)]);
}

// ---- Vulgate → modern mapping -------------------------------------------------------------
const SKIP_BOOKS = new Set(["EST", "ESG", "JON", "SIR", "TOB"]); // engDRA Esther is already Hebrew-numbered for 1:1-10:3; additions keep 10:4-16:24
const map = new Map(); // "BOOK c:v" -> [[c, v], ...]
const parseRef = (s) => { const m = s.trim().match(/^([1-4A-Z]{3}) (\d+):(\d+)(?:-(\d+))?$/); return m && { book: m[1], c: +m[2], v1: +m[3], v2: m[4] ? +m[4] : +m[3] }; };
for (const line of fs.readFileSync(path.join(ROOT, "data/bible/source/vul.vrs"), "utf8").split("\n")) {
  if (!line.includes("=") || line.startsWith("#")) continue;
  const [l, r] = line.split("=").map(parseRef);
  if (!l || !r || l.book !== r.book || SKIP_BOOKS.has(l.book)) continue;
  if (l.book === "DAN" && !(l.c === 5 || l.c === 6)) continue; // keep Vulgate/NABRE Daniel 3 (with 24-90), 13, 14
  const ln = l.v2 - l.v1, rn = r.v2 - r.v1;
  const pairs = [];
  if (ln === rn) for (let i = 0; i <= ln; i++) pairs.push([l.v1 + i, r.v1 + i]);
  else if (ln === 0) for (let i = 0; i <= rn; i++) pairs.push([l.v1, r.v1 + i]);
  else if (rn === 0) for (let i = 0; i <= ln; i++) pairs.push([l.v1 + i, r.v1]);
  else continue;
  for (const [sv, tv] of pairs) {
    if (sv === 0) continue;
    const k = `${l.book} ${l.c}:${sv}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push([r.c, tv]);
  }
}
// ---- Sirach and Tobit: align against the Greek (Brenton's Septuagint, public domain) --------------
// The Latin Sirach has extra verses and the Latin Tobit is a different recension, and vul.vrs has no
// rules for them. We align each Douay chapter with the same Greek chapter by shared words (a monotonic
// alignment, like a diff) and give each Douay verse the Greek verse number it matches. Douay-only
// verses stay with the verse before them.
const BRENTON_URL = "https://ebible.org/Scriptures/eng-Brenton_usfm.zip";
let bzip = process.argv[3];
if (!bzip) { bzip = "/tmp/eng-Brenton_usfm.zip"; if (!fs.existsSync(bzip)) { console.log("Downloading", BRENTON_URL); execFileSync("curl", ["-sSL", "-o", bzip, BRENTON_URL]); } }
const greek = {};
for (const f of execFileSync("unzip", ["-Z1", bzip], { encoding: "utf8" }).split("\n").filter((f) => /-(SIR|TOB)eng/.test(f))) {
  const src = execFileSync("unzip", ["-p", bzip, f], { encoding: "utf8", maxBuffer: 64 << 20 });
  const code = f.includes("SIR") ? "SIR" : "TOB"; let ch = 0, cur = null; const vs = [];
  for (const raw of src.split("\n")) {
    const m = raw.replace(/\r$/, "").match(/^\\(\w+)\s?(.*)$/);
    if (!m) { if (cur) cur[2] += " " + raw; continue; }
    if (m[1] === "c") ch = parseInt(m[2], 10);
    else if (m[1] === "v") {
      const mm = m[2].match(/^(\d+)([a-z]?)\s*(.*)$/);
      let v = +mm[1];
      if (mm[2]) { if (code === "SIR" && ch === 1 && mm[2] === "h") v = 1; else { cur = null; continue; } }
      else if (code === "SIR" && ch === 1 && v === 1) { cur = null; continue; } // the translator's prologue
      cur = [ch, v, mm[3]]; vs.push(cur);
    } else if (cur && m[2].trim() && m[1] !== "d") cur[2] += " " + m[2];
  }
  greek[code] = vs.map(([c, v, t]) => [c, v, clean(t)]);
}
const STOP = new Set("that this with thou thee thine thy shall hath have they them their there which from unto upon into when what will were your yours also unto him his her hers our ours and the for not but all are was who whom whose said saith things thing even then than more very being because before after over under shalt wilt doth dost hast art".split(" "));
const stem = (w) => w.replace(/(eth|est|ing|ed|es|s)$/, "");
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)).map(stem));
function align(code) {
  const out = new Map();
  const g = greek[code]; if (!g) return out;
  const chapters = [...new Set(native[code].map(([c]) => c))];
  for (const c of chapters) {
    // Greek manuscripts displace Sirach 30:25-36:16; modern Catholic Bibles follow the Latin/Hebrew
    // order there, which is the Douay's, so those chapters keep the Douay numbers.
    if (code === "SIR" && c >= 30 && c <= 36) continue;
    const A = native[code].filter((r) => r[0] === c), G = g.filter((r) => r[0] === c);
    if (!G.length) continue;
    const WA = A.map((r) => words(r[2])), WG = G.map((r) => words(r[2]));
    const sim = (i, j) => { let n = 0; for (const w of WA[i]) if (WG[j].has(w)) n++; return n ? n / Math.sqrt(WA[i].size * WG[j].size) : 0; };
    const n = A.length, m = G.length;
    const S = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), P = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++) P[i][0] = 1; for (let j = 1; j <= m; j++) P[0][j] = 2;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const d = S[i - 1][j - 1] + sim(i - 1, j - 1), u = S[i - 1][j], l = S[i][j - 1];
      if (d >= u && d >= l) { S[i][j] = d; P[i][j] = 0; } else if (u >= l) { S[i][j] = u; P[i][j] = 1; } else { S[i][j] = l; P[i][j] = 2; }
    }
    const match = new Array(n).fill(null);
    for (let i = n, j = m; i > 0 && j > 0;) { const p = P[i][j]; if (p === 0) { if (sim(i - 1, j - 1) > 0) match[i - 1] = G[j - 1][1]; i--; j--; } else if (p === 1) i--; else j--; }
    let prev = 1;
    for (let i = 0; i < n; i++) { const t = match[i] ?? prev; out.set(`${code} ${c}:${A[i][1]}`, [[c, Math.max(t, prev)]]); prev = Math.max(t, prev); }
  }
  return out;
}
for (const code of ["SIR", "TOB"]) for (const [k, v] of align(code)) map.set(k, v);
// Bel and the Dragon: the Douay prints its first verse (King Astyages) as Susanna 13:65, so modern 14:1 is
// Douay 13:65 and modern 14:n+1 is Douay 14:n. The Douay's extra closing verse (14:42) joins modern 14:42.
map.set("DAN 13:65", [[14, 1]]);
for (let v = 1; v <= 41; v++) map.set(`DAN 14:${v}`, [[14, v + 1]]);
map.set("DAN 14:42", [[14, 42]]);

// engDRA numbers Psalm 115 as 1-10 and Psalm 147 as 1-9; the Paratext Vulgate numbers them 10-19 and 12-20.
const toVrs = (code, c, v) => code === "PSA" && c === 115 ? [c, v + 9] : code === "PSA" && c === 147 ? [c, v + 11] : [c, v];

const out = { books: [], verses: [] };
let total = 0; let gapsClosed = 0; let endsClosed = 0;
// Modern (Hebrew/Greek) chapter lengths, from the Paratext "Original" versification (MIT, data/bible/source/org.vrs).
const ORG = new Map();
for (const line of fs.readFileSync(path.join(ROOT, "data/bible/source/org.vrs"), "utf8").split("\n")) {
  const m = line.match(/^([1-4A-Z]{3}) ((?:\d+:\d+\s*)+)$/);
  if (m) for (const cv of m[2].trim().split(/\s+/)) { const [c, v] = cv.split(":").map(Number); ORG.set(`${m[1]} ${c}`, v); }
}
for (const [code, verses] of Object.entries(native)) {
  const rows = new Map(); // "c:v" -> { c, v, vEnd, text[], native[] }
  for (const [c0, v0, text] of verses) {
    const [c, v] = toVrs(code, c0, v0);
    let targets = map.get(`${code} ${c}:${v}`) ?? [[c, v]];
    const nz = targets.filter(([, tv]) => tv > 0); if (nz.length) targets = nz;
    targets = targets.map(([tc, tv]) => [tc, Math.max(1, tv)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [tc, tv] = targets[0];
    const last = targets[targets.length - 1];
    const vEnd = last[0] === tc ? last[1] : tv;
    const k = `${tc}:${tv}`;
    const row = rows.get(k) ?? { c: tc, v: tv, vEnd: tv, text: [], native: [] };
    row.text.push(text); row.native.push(`${c0}:${v0}`); row.vEnd = Math.max(row.vEnd, vEnd);
    rows.set(k, row);
  }
  // Merge rows swallowed by an earlier row's range (one Douay verse covering two modern verses).
  const sorted = [...rows.values()].sort((a, b) => a.c - b.c || a.v - b.v);
  const merged = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && prev.c === r.c && r.v <= prev.vEnd) { prev.text.push(...r.text); prev.native.push(...r.native); prev.vEnd = Math.max(prev.vEnd, r.vEnd); }
    else merged.push(r);
  }
  // Close gaps: when modern verse numbers jump (8, 9, 10 missing after 7), the text of the missing verses is
  // inside the previous row (the Douay joins them), so that row covers the gap. Range lookups then find it.
  for (let i = 0; i + 1 < merged.length; i++) {
    const a = merged[i], b = merged[i + 1];
    if (a.c === b.c && b.v > a.vEnd + 1) { gapsClosed++; a.vEnd = b.v - 1; }
  }
  // Close trailing gaps the same way: when modern Bibles have one or two more verses at the end of a
  // chapter than the last row (e.g. 3 John 15 is inside the Douay's verse 14), the last row covers them.
  const SKIP_END = new Set(["EST", "DAN", "TOB", "SIR", "JDT", "BAR", "1MA", "2MA", "WIS"]);
  if (!SKIP_END.has(code)) {
    const last = new Map(); for (const r of merged) last.set(r.c, r);
    for (const [c, r] of last) {
      const want = ORG.get(`${code} ${c}`);
      if (want && want > r.vEnd && want - r.vEnd <= 2) { endsClosed++; r.vEnd = want; }
    }
  }
  const chapters = {};
  for (const r of merged) {
    const nat = r.native.join(",");
    const same = r.native.length === 1 && nat === `${r.c}:${r.v}`;
    out.verses.push([code, r.c, r.v, r.vEnd === r.v ? 0 : r.vEnd, r.text.join(" "), same ? "" : nat]);
    chapters[r.c] = Math.max(chapters[r.c] ?? 0, r.vEnd);
    total++;
  }
  out.books.push({ code, chapters: Object.keys(chapters).length, verseCounts: Object.entries(chapters).sort((a, b) => a[0] - b[0]).map(([, n]) => n) });
}
console.log(`closed ${gapsClosed} numbering gaps and ${endsClosed} chapter ends`);
out.meta = {
  code: "dra", name: "Douay-Rheims Bible (Challoner revision, 1899 American edition)", shortName: "Douay-Rheims",
  language: "en", license: "Public domain", source: "eBible.org engDRA USFM", sourceUrl: "https://ebible.org/details.php?id=engDRA",
  versification: "modern", builtAt: new Date().toISOString().slice(0, 10), books: out.books.length, verses: total,
};
fs.mkdirSync(path.join(ROOT, "data/bible"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data/bible/dra.json.gz"), zlib.gzipSync(JSON.stringify(out), { level: 9 }));
console.log(`Wrote data/bible/dra.json.gz: ${out.books.length} books, ${total} verse rows`);
