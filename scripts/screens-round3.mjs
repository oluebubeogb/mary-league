// Screenshots of the round-3 key pages. Usage: node scripts/screens-round3.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "screens-round3";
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
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log("saved", `${out}/${name}.png`);
  await ctx.close();
}
await shot("header-desktop", "/");
await shot("header-mobile", "/", { mobile: true });
await shot("header-filter-open-desktop", "/", { before: async (p) => { await p.click(".filter-btn"); } });
await shot("header-filter-sheet-mobile", "/", { mobile: true, before: async (p) => { await p.click(".filter-btn"); } });
await shot("interests-desktop", "/interests", { full: true });
await shot("interests-mobile", "/interests", { mobile: true, full: true });
await shot("interest-faith", "/interests/faith");
await shot("interest-tech", "/interests/tech");
await shot("rosary-mobile", "/rosary", { mobile: true });
await browser.close();
if (errors.length) { console.log("page errors:\n" + errors.join("\n")); process.exitCode = 1; }
