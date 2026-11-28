// Recording flow: a verified member uploads a recording, the worker normalises it, a national admin approves it,
// and the rosary bundle then serves it (with HTTP Range support).
import { execSync } from "node:child_process";
import fs from "node:fs";
import { chromium } from "playwright";
try { const r = process.env.REDIS_URL ? `-u ${process.env.REDIS_URL}` : ""; execSync(`redis-cli ${r} --scan --pattern 'rl:*' | xargs -r redis-cli ${r} del`, { stdio: "ignore" }); } catch {}
const BASE = process.argv[2] ?? "http://localhost:3000";
const file = process.argv[3] ?? "/tmp/hm.webm";
const b = await chromium.launch({ channel: "chrome" });
async function login(u, p) {
  const c = await b.newContext(); const page = await c.newPage();
  await page.goto(`${BASE}/login`); await page.fill("#identifier", u); await page.fill("#password", p);
  await Promise.all([page.waitForURL((x) => !x.pathname.startsWith("/login")), page.click("button:has-text('Sign in')")]);
  return { c, page };
}
const m = await login("ada.mlg", "demo-password-123");
const r = await m.page.request.post(`${BASE}/api/rosary/audio`, { multipart: { language: "ig", prayerKey: "hail_mary", consent: "1", file: { name: "hm.webm", mimeType: "audio/webm", buffer: fs.readFileSync(file) } } });
console.log("upload", r.status(), await r.text());
const a = await login(process.env.E2E_SUPER_USER ?? "oluebube", process.env.E2E_SUPER_PASSWORD ?? "change-me-now-123");
let ok = false;
for (let i = 0; i < 20 && !ok; i++) {
  await a.page.goto(`${BASE}/admin/rosary?lang=ig`);
  const btn = a.page.locator("button[value=approve]:not([disabled])").first();
  if (await btn.count()) { await btn.click(); await a.page.waitForTimeout(1500); ok = true; } else await a.page.waitForTimeout(1500);
}
console.log("approved", ok);
await a.page.screenshot({ path: "/workspace/maryleague-shots/20-admin-rosary.png", fullPage: true });
const bundle = await (await a.page.request.get(`${BASE}/api/rosary/bundle?lang=ig`)).json();
const au = bundle.audio?.hail_mary;
console.log("bundle audio", JSON.stringify(au));
if (au) {
  const rr = await a.page.request.get(`${BASE}${au.m4a}`, { headers: { Range: "bytes=0-99" } });
  console.log("range", rr.status(), rr.headers()["content-range"], rr.headers()["content-type"]);
}
const p = await (await b.newContext()).newPage();
await p.goto(`${BASE}/rosary`); await p.selectOption("select >> nth=0", "ig"); await p.waitForTimeout(500);
for (let i = 0; i < 3; i++) await p.click("button:has-text('Next')");
await p.waitForTimeout(500);
await p.screenshot({ path: "/workspace/maryleague-shots/21-rosary-igbo-audio.png", fullPage: false });
await b.close();
process.exit(au ? 0 : 1);
