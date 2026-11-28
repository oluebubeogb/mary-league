/**
 * Server-side link previews with SSRF protection:
 *  - http/https only, default ports only, no credentials in the URL;
 *  - the host is resolved once and every address must be public (no loopback, private, link-local,
 *    CGNAT, multicast, ULA, IPv4-mapped private…); the socket connects to that vetted address;
 *  - redirects are followed by hand (max 3) and each hop is checked again;
 *  - 5 s timeout, 512 KB cap, HTML only. The og:image is fetched the same way and re-encoded.
 */
import dns from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import crypto from "node:crypto";

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (mapped) return isPrivateIp(mapped[1]);
    if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(s)) return true; // mapped, hex form: refuse
    if (s === "::" || s === "::1") return true;
    const first = parseInt(s.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (s.startsWith("64:ff9b:") || s.startsWith("2001:db8") || s.startsWith("100::")) return true;
    return false;
  }
  return true;
}

export function checkUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && !((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443"))) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (net.isIP(host) && isPrivateIp(host)) return null;
  return u;
}

async function resolvePublic(host: string): Promise<{ address: string; family: number } | null> {
  const h = host.replace(/^\[|\]$/g, "");
  if (net.isIP(h)) return isPrivateIp(h) ? null : { address: h, family: net.isIPv6(h) ? 6 : 4 };
  let addrs: { address: string; family: number }[];
  try { addrs = await dns.lookup(h, { all: true, verbatim: true }); } catch { return null; }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return null;
  return addrs[0];
}

type Got = { status: number; headers: http.IncomingHttpHeaders; body: Buffer };

function getOnce(u: URL, addr: { address: string; family: number }, accept: string, maxBytes: number): Promise<Got> {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request({
      protocol: u.protocol, hostname: u.hostname.replace(/^\[|\]$/g, ""), port: u.port || (u.protocol === "https:" ? 443 : 80), path: u.pathname + u.search, method: "GET",
      headers: { "User-Agent": "MaryLeagueLinkPreview/1.0 (+https://mary.beuden.com.ng)", Accept: accept, "Accept-Language": "en" },
      // Pin the connection to the address we vetted (defeats DNS rebinding).
      lookup: (_h, _o, cb) => (cb as (e: Error | null, a: string, f: number) => void)(null, addr.address, addr.family),
      timeout: 5000,
    }, (res) => {
      const chunks: Buffer[] = []; let n = 0;
      res.on("data", (c: Buffer) => { n += c.length; if (n > maxBytes) { chunks.push(c.subarray(0, Math.max(0, maxBytes - (n - c.length)))); res.destroy(); return; } chunks.push(c); });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on("close", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

/** Safe GET: vetted address, manual redirects (max 3), size cap. Returns null when anything is off. */
export async function safeGet(raw: string, accept: string, maxBytes: number): Promise<(Got & { url: string }) | null> {
  let url = raw;
  for (let hop = 0; hop <= 3; hop++) {
    const u = checkUrl(url);
    if (!u) return null;
    const addr = await resolvePublic(u.hostname);
    if (!addr) return null;
    let got: Got;
    try { got = await Promise.race([getOnce(u, addr, accept, maxBytes), new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), 6000))]); } catch { return null; }
    if (got.status >= 300 && got.status < 400 && got.headers.location) { url = new URL(got.headers.location, u).toString(); continue; }
    return { ...got, url: u.toString() };
  }
  return null;
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/\s+/g, " ").trim();

export function parseMeta(html: string, base: string) {
  const head = html.slice(0, 300_000);
  const metas: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const val = /content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (key && val != null && !(key in metas)) metas[key] = decode(val);
  }
  const title = metas["og:title"] || metas["twitter:title"] || decode(/<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1] ?? "");
  const description = metas["og:description"] || metas["twitter:description"] || metas["description"] || undefined;
  let image = metas["og:image"] || metas["og:image:url"] || metas["twitter:image"] || undefined;
  if (image) { try { image = new URL(image, base).toString(); } catch { image = undefined; } }
  const siteName = metas["og:site_name"] || new URL(base).hostname.replace(/^www\./, "");
  return { title: title.slice(0, 200), description: description?.slice(0, 300), image, siteName: siteName.slice(0, 80) };
}

/** Fetch and cache a preview. Image (if any) is stored as a small WebP under previews/. */
export async function fetchPreview(url: string): Promise<{ url: string; title: string; description?: string; image?: string; siteName?: string } | null> {
  const page = await safeGet(url, "text/html,application/xhtml+xml", 512 * 1024);
  if (!page || page.status !== 200 || !String(page.headers["content-type"] ?? "").includes("html")) return null;
  const meta = parseMeta(page.body.toString("utf8"), page.url);
  if (!meta.title) return null;
  let image: string | undefined;
  if (meta.image) {
    const img = await safeGet(meta.image, "image/*", 3 * 1024 * 1024);
    if (img && img.status === 200 && String(img.headers["content-type"] ?? "").startsWith("image/")) {
      try {
        const sharp = (await import("sharp")).default;
        const buf = await sharp(img.body, { limitInputPixels: 40_000_000 }).rotate().resize(640, 360, { fit: "cover", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
        const key = `previews/${crypto.createHash("sha1").update(meta.image).digest("hex")}.webp`;
        const { putObject } = await import("@/lib/storage");
        await putObject(key, buf, "image/webp");
        image = key;
      } catch { /* no image */ }
    }
  }
  return { url, title: meta.title, description: meta.description, image, siteName: meta.siteName };
}
