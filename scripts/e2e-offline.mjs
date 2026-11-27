// PWA check: installs the service worker, then goes offline and reloads pages.
import { chromium } from "playwright";
const BASE = process.argv[2] ?? "http://localhost:3000";
const b = await chromium.launch({ channel: "chrome" });
const c = await b.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true });
const p = await c.newPage();
await p.goto(BASE);
await p.evaluate(async () => { await navigator.serviceWorker.ready; });
await p.waitForTimeout(2500);
for (const u of ["/", "/aba-diocese", "/rosary"]) { await p.goto(BASE + u, { waitUntil: "networkidle" }); }
const manifest = await (await p.request.get(`${BASE}/manifest.webmanifest`)).json();
console.log("manifest", manifest.name, manifest.display, manifest.icons.length, "icons");
await c.setOffline(true);
const res = [];
for (const u of ["/rosary", "/aba-diocese", "/owerri-province/news"]) {
  await p.goto(BASE + u).catch((e) => res.push(`${u} ERROR ${e.message.split("\n")[0]}`));
  const h1 = await p.locator("h1").first().innerText().catch(() => "");
  res.push(`${u} -> ${h1}`);
  if (u === "/rosary") { await p.click("button:has-text('Next')").catch(() => {}); await p.screenshot({ path: "/workspace/maryleague-shots/22-offline-rosary.png" }); }
  if (u.includes("news")) await p.screenshot({ path: "/workspace/maryleague-shots/23-offline-fallback.png", fullPage: true });
}
console.log(res.join("\n"));
await b.close();
