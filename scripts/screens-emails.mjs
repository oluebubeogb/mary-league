// Screenshots every rendered email (desktop 900px, mobile 390px, plus dark mode for two of them).
// Usage: node scripts/screens-emails.mjs <htmlDir> <outDir>
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const [dir = "/workspace/deliverables/screens-round6/emails/html", out = "/workspace/deliverables/screens-round6/emails"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".html")).sort();
for (const [label, opts] of [["desktop", { viewport: { width: 900, height: 900 } }], ["mobile", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true }]]) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage();
  for (const f of files) {
    await page.goto("file://" + path.join(dir, f)); await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, `${f.replace(".html", "")}-${label}.png`), fullPage: true });
  }
  await ctx.close();
}
const dark = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, colorScheme: "dark" }); const dp = await dark.newPage();
for (const f of ["01-welcome.html", "04-news.html"]) { await dp.goto("file://" + path.join(dir, f)); await dp.waitForLoadState("networkidle").catch(() => {}); await dp.screenshot({ path: path.join(out, `${f.replace(".html", "")}-mobile-dark.png`), fullPage: true }); }
await browser.close();
console.log("done", files.length);
