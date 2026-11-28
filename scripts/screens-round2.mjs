// Screenshots of the round-2 key pages. Usage: node scripts/screens-round2.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "screens-round2";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function shot(name, path, { mobile = false, full = false, before } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  await page.goto(base + path, { waitUntil: "networkidle" });
  if (before) await before(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log("saved", `${out}/${name}.png`);
  await ctx.close();
}
const parish = "/aba-diocese/aba-central-deanery/st-michael-parish";
await shot("rosary-desktop", "/rosary");
await shot("rosary-desktop-parish-step", `${parish}/rosary`, { before: async (p) => { for (let i = 0; i < 9; i++) await p.click("button:has-text('Next')"); } });
await shot("rosary-mobile", "/rosary", { mobile: true });
await shot("rosary-mobile-parish-step", `${parish}/rosary`, { mobile: true, before: async (p) => { await p.selectOption("#r-lang", "ig"); for (let i = 0; i < 9; i++) await p.click("button:has-text('Next')"); } });
await shot("header-filter-open-desktop", "/", { before: async (p) => { await p.click(".filter-btn"); } });
await shot("header-filter-search-desktop", "/aba-diocese/events", { before: async (p) => { await p.click(".filter-btn"); await p.fill(".unit-filter input[type=search], [role=dialog] input", "aba"); await p.waitForTimeout(800); } });
await shot("header-filter-sheet-mobile", "/", { mobile: true, before: async (p) => { await p.click(".filter-btn"); } });
await shot("interests-desktop", "/interests", { full: true });
await shot("interests-mobile", "/interests", { mobile: true, full: true });
await shot("unit-home-parish-nav", parish);
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exitCode = 1; }
