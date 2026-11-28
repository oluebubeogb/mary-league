// Round-5 screenshots (needs the demo seed loaded: npm run seed:demo).
// Usage: E2E_SUPER_USER=... E2E_SUPER_PASSWORD=... node scripts/screens-round5.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "screens-round5";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const desk = { viewport: { width: 1366, height: 900 } };
const mob = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await page.addStyleTag({ content: ".reveal,.fade-up,.fade-in{opacity:1!important;transform:none!important;animation:none!important;transition:none!important}" });
  await page.waitForTimeout(900);
}
async function shot(name, path, { m = false, full = false, login, before } = {}) {
  const ctx = await browser.newContext(m ? mob : desk);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  if (login) {
    await page.goto(`${base}/login`); await page.fill("#identifier", login[0]); await page.fill("#password", login[1]);
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.click("button[type=submit]:has-text('Sign in')")]);
  }
  await page.goto(base + path, { waitUntil: "load" });
  if (before) await before(page);
  await settle(page);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log("saved", `${out}/${name}.png`);
  await ctx.close();
}
const SUPER = [process.env.E2E_SUPER_USER ?? "chiamaka", process.env.E2E_SUPER_PASSWORD ?? "lovely-pass-123"];
await shot("national-home-desktop", "/", { full: true });
await shot("national-home-mobile", "/", { m: true });
await shot("umuahia-diocese-home-desktop", "/umuahia-diocese", { full: true });
await shot("umuahia-diocese-home-mobile", "/umuahia-diocese", { m: true });
await shot("owerri-province-home-desktop", "/owerri-province", { full: true });
await shot("umuahia-gallery-desktop", "/umuahia-diocese/gallery", { full: true });
await shot("national-gallery-desktop", "/gallery", { full: true });
await shot("umuahia-gallery-mobile", "/umuahia-diocese/gallery", { m: true });
await shot("album-page-desktop", "/umuahia-diocese/gallery", { full: true, before: async (p) => { await Promise.all([p.waitForURL(/\/gallery\/[0-9a-f-]{36}/), p.click("main a:has-text('Girls')")]); } });
await shot("seed-controls-loaded", "/admin/seed", { login: SUPER, full: true });
await shot("seed-remove-confirm", "/admin/seed", { login: SUPER, before: async (p) => { await p.click("[data-testid=seed-remove-open]"); } });
await shot("umuahia-events-list", "/umuahia-diocese/events?view=list", { full: true });
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exitCode = 1; }
