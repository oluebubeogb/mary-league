/* Mary League Girls service worker: offline rosary, recently viewed pages, offline fallback. */
const VERSION = "mlg-v2";
const SHELL = "mlg-shell-" + VERSION;
const PAGES = "mlg-pages";
const ROSARY = "mlg-rosary";
const AUDIO = "mlg-audio";
const IMAGES = "mlg-images";
const PRECACHE = ["/offline", "/rosary", "/manifest.webmanifest", "/icons/icon-192.png", "/images/virgin-in-prayer-960.webp",
  "/api/rosary/bundle?lang=en", "/api/rosary/bundle?lang=ig", "/api/rosary/bundle?lang=yo", "/api/rosary/bundle?lang=ha"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    await Promise.all(PRECACHE.map((u) => shell.add(u).catch(() => {})));
    const r = await caches.open(ROSARY);
    for (const l of ["en", "ig", "yo", "ha"]) { const res = await shell.match(`/api/rosary/bundle?lang=${l}`); if (res) await r.put(`/api/rosary/bundle?lang=${l}`, res.clone()); }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("mlg-shell-") && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName); const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }

async function networkFirst(req, cacheName, ms) {
  const c = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res.ok && res.type === "basic") { c.put(req, res.clone()); trim(cacheName, 60); }
    return res;
  } catch {
    const hit = (await c.match(req, { ignoreVary: true })) || (await (await caches.open(SHELL)).match(req));
    if (hit) return hit;
    if (req.mode === "navigate") return (await caches.match("/offline")) || new Response("Offline", { status: 503 });
    throw new Error("offline");
  }
}

async function staleWhileRevalidate(req, cacheName, max) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res.ok) { c.put(req, res.clone()); trim(cacheName, max); } return res; }).catch(() => hit);
  return hit || net;
}

async function audioCacheFirst(req) {
  const c = await caches.open(AUDIO);
  const url = new URL(req.url); url.search = "";
  const hit = await c.match(url.pathname);
  if (!hit) return fetch(req);
  const range = req.headers.get("range");
  if (!range) return hit;
  const buf = await hit.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const start = m && m[1] ? Number(m[1]) : 0; const end = m && m[2] ? Number(m[2]) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { "Content-Type": hit.headers.get("Content-Type") || "audio/mp4", "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`, "Content-Length": String(end - start + 1) } });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (p.startsWith("/admin") || p.startsWith("/login") || p.startsWith("/signup") || p.startsWith("/api/") && !p.startsWith("/api/rosary/bundle")) return;
  if (p.startsWith("/api/rosary/bundle")) { e.respondWith(networkFirst(req, ROSARY, 4000)); return; }
  if (p.startsWith("/media/audio/")) { e.respondWith(audioCacheFirst(req)); return; }
  if (p.startsWith("/_next/static/") || p.startsWith("/icons/")) { e.respondWith(caches.open(SHELL).then(async (c) => (await c.match(req)) || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))); return; }
  if (p.startsWith("/media/") && p.endsWith("-lg.webp")) return; // full-size photos: network only
  if (p.startsWith("/media/") || p.startsWith("/images/")) { e.respondWith(staleWhileRevalidate(req, IMAGES, 200)); return; }
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html") || req.headers.get("rsc")) {
    e.respondWith(networkFirst(req, PAGES, 3000));
  }
});
