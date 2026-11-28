// End-to-end walkthrough + screenshots. Usage: node scripts/e2e.mjs [baseUrl]
import { execSync } from "node:child_process";
try { const r = process.env.REDIS_URL ? `-u ${process.env.REDIS_URL}` : ""; execSync(`redis-cli ${r} --scan --pattern 'rl:*' | xargs -r redis-cli ${r} del`, { stdio: "ignore" }); } catch {}
import { chromium, devices } from "playwright";
const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = process.env.SHOTS ?? "/workspace/maryleague-shots";
const SUPER = { u: process.env.E2E_SUPER_USER ?? "oluebube", p: process.env.E2E_SUPER_PASSWORD ?? "change-me-now-123" };
const stamp = Date.now().toString(36).slice(-4);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };

const browser = await chromium.launch({ channel: "chrome", headless: true });
async function ctx(mobile = false) { return browser.newContext(mobile ? { ...devices["Pixel 7"] } : { viewport: { width: 1280, height: 900 } }); }
async function shot(page, name, full = true) { await page.waitForLoadState("networkidle").catch(() => {}); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); }
async function login(page, u, p) {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", u); await page.fill("#password", p);
  await Promise.all([page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 }), page.click("button:has-text('Sign in')")]);
}
async function formWith(page, selector) { return page.locator("form", { has: page.locator(selector) }).first(); }

// 1. Anonymous browsing
{
  const c = await ctx(); const page = await c.newPage();
  await page.goto(BASE); check("home loads", await page.locator("h1").first().isVisible()); await shot(page, "01-home");
  await page.goto(`${BASE}/owerri-province`); check("province page", (await page.locator("h1").innerText()).includes("Owerri")); await shot(page, "02-province-owerri");
  await page.goto(`${BASE}/aba-diocese`); check("diocese page", (await page.locator("h1").innerText()).includes("Aba")); await shot(page, "03-diocese-aba");
  await page.goto(`${BASE}/aba-diocese/aba-central-deanery/st-michael-parish`); check("parish drill-down", (await page.locator("h1").innerText()).includes("Michael")); await shot(page, "04-parish");
  const r = await page.goto(`${BASE}/aba-diocese/aba-central-deanery/st-michael-parish/st-jude-station`); check("station drill-down", r.ok() && (await page.locator("h1").innerText()).includes("Jude"));
  await page.goto(`${BASE}/aba-diocese/events`); await shot(page, "05-events");
  await page.goto(`${BASE}/aba-diocese/gallery`); await shot(page, "06-gallery");
  await page.goto(`${BASE}/rosary`); await page.waitForTimeout(800); await shot(page, "07-rosary");
  check("anon sees no comment box", (await page.goto(`${BASE}/aba-diocese/prayers`)) && !(await page.locator("textarea").count()));
  await c.close();
}

// 2. Sign-up chat (adult, into St Michael's)
const newUser = `amaka${stamp}`;
{
  const c = await ctx(); const page = await c.newPage();
  await page.goto(`${BASE}/signup`);
  const say = async (t) => { await page.fill("#chat-in", t); await page.press("#chat-in", "Enter"); await page.waitForTimeout(200); };
  await say("Amaka"); await say(newUser); await page.click("button:has-text('Skip')"); await page.waitForTimeout(200); await say("2004");
  await page.selectOption("#sd", { label: "Catholic Diocese of Aba" }).catch(async () => { const opts = await page.locator("#sd option").allInnerTexts(); await page.selectOption("#sd", { label: opts.find((o) => o.includes("Aba")) }); });
  await page.waitForSelector("#sp", { timeout: 5000 });
  await shot(page, "08-signup-chat", false);
  const parishOpts = await page.locator("#sp option").allInnerTexts();
  await page.selectOption("#sp", { label: parishOpts.find((o) => o.includes("Michael")) });
  await page.waitForTimeout(200);
  await page.fill("#chat-in", "a-strong-pass-9"); await page.press("#chat-in", "Enter");
  await page.waitForURL(/account/, { timeout: 15000 }).catch(() => {});
  check("signup lands on account", page.url().includes("/account"), page.url());
  await shot(page, "09-account-pending");
  await c.close();
}

// 3. Super-admin: dashboard, appoint, content edit, create child requires admin
{
  const c = await ctx(); const page = await c.newPage();
  await login(page, SUPER.u, SUPER.p); check("super-admin signs in", true);
  await page.goto(`${BASE}/admin`); await shot(page, "10-admin-dashboard");

  await page.goto(`${BASE}/onitsha-province/manage`);
  const ap = await formWith(page, "#ap-u"); await ap.locator("#ap-u").fill("chioma"); await ap.locator("button[type=submit]").click();
  await ap.locator("p[role=status], p[role=alert]").first().waitFor({ timeout: 10000 }).catch(() => {});
  await page.reload(); check("appoint province admin", (await page.locator("main").innerText()).includes("chioma"));
  await shot(page, "11-manage-province");

  await page.goto(`${BASE}/aba-diocese/manage`);
  const tagline = `Aba girls praying together ${stamp}`;
  const det = await formWith(page, "#u-tag"); await det.locator("#u-tag").fill(tagline); await det.locator("button[type=submit]").first().click();
  await det.locator("p[role=status]").waitFor({ timeout: 10000 }).catch(() => {});
  await page.goto(`${BASE}/aba-diocese`); check("content edit (tagline) shows", (await page.locator("main").innerText()).includes(tagline));

  await page.goto(`${BASE}/owerri-archdiocese/manage`);
  const sum = page.locator("summary", { hasText: "Add a deanery" });
  if (!(await page.locator("#nc-name").isVisible())) await sum.click();
  const nc = await formWith(page, "#nc-name");
  await nc.locator("#nc-name").fill(`Test Deanery ${stamp}`);
  await nc.locator("#nc-admin").evaluate((el) => el.removeAttribute("required"));
  await nc.locator("button[type=submit]").click();
  const alert = await nc.locator("p[role=alert]").innerText({ timeout: 10000 }).catch(() => "");
  check("deanery without admin is refused", /admin/i.test(alert), JSON.stringify(alert));
  await nc.locator("#nc-admin").fill("chioma"); await page.waitForTimeout(300); await nc.locator("button[type=submit]").click();
  await nc.locator("p[role=status]").waitFor({ timeout: 10000 }).catch(() => {});
  const resp = await page.goto(`${BASE}/owerri-archdiocese/test-deanery-${stamp}`);
  check("deanery with admin created", resp.ok());
  await page.goto(`${BASE}/aba-diocese/manage`); await shot(page, "12-manage-diocese");
  await c.close();
}

// 4. Parish admin approves the new member (ada.mlg admins Aba diocese)
{
  const c = await ctx(); const page = await c.newPage();
  await login(page, "ada.mlg", "demo-password-123");
  await page.goto(`${BASE}/admin/approvals`); await shot(page, "13-approvals");
  const row = page.locator("li, tr, div.card", { hasText: newUser }).last();
  const btn = row.locator("button:has-text('Approve')").first();
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(1200); }
  await c.close();
  const c2 = await ctx(); const p2 = await c2.newPage();
  await login(p2, newUser, "a-strong-pass-9"); await p2.goto(`${BASE}/account`);
  check("member approved", /verified|approved|member of/i.test(await p2.locator("main").innerText()));
  await p2.goto(`${BASE}/aba-diocese/prayers`); check("verified member sees prayer form", (await p2.locator("textarea").count()) > 0);
  await shot(p2, "14-prayers-member");
  await c2.close();
}

// 4b. Gallery: admin creates an album, uploads photos, worker makes variants, lightbox opens
{
  const c = await ctx(); const page = await c.newPage();
  await login(page, "ada.mlg", "demo-password-123");
  await page.goto(`${BASE}/aba-diocese/gallery`);
  await page.locator("summary", { hasText: "New album" }).click();
  const title = `Youth Day ${stamp}`;
  const f = await formWith(page, "#a-title"); await f.locator("#a-title").fill(title); await f.locator("button[type=submit]").click();
  await page.waitForURL(/gallery\/.+/, { timeout: 10000 }).catch(() => {});
  if (!/gallery\/.+/.test(page.url())) { await page.reload(); await page.locator("a", { hasText: title }).first().click(); await page.waitForURL(/gallery\/.+/); }
  await page.locator("summary", { hasText: "Add photos" }).click();
  const imgs = [process.cwd() + "/public/images/mary-og-1200.jpg", "/tmp/sample-a.jpg", "/tmp/sample-b.jpg"];
  await page.setInputFiles("input[type=file][aria-label='Choose photos']", imgs);
  await page.locator("label", { hasText: "I confirm everyone" }).locator("input").check();
  await page.locator("button", { hasText: /Upload \d photo/ }).click();
  await page.waitForSelector("text=photo(s) uploaded", { timeout: 30000 });
  let ready = false;
  for (let i = 0; i < 20 && !ready; i++) { await page.waitForTimeout(1500); await page.reload(); ready = (await page.locator("a[data-pswp-width], [data-pswp-src], a.pswp-item, figure img").count()) >= 3; }
  check("photos processed and shown", ready);
  await shot(page, "18-album");
  const first = page.locator("a[data-pswp-width], [data-pswp-src], figure a").first();
  if (await first.count()) { await first.click(); await page.waitForSelector(".pswp--open", { timeout: 8000 }).catch(() => {}); check("lightbox opens", (await page.locator(".pswp--open").count()) > 0); await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}/19-lightbox.png` }); }
  await c.close();
}

// 5. Mobile views
{
  const c = await ctx(true); const page = await c.newPage();
  await page.goto(BASE); await shot(page, "15-mobile-home", false);
  await page.goto(`${BASE}/rosary`); await page.waitForTimeout(800); await shot(page, "16-mobile-rosary", false);
  await page.goto(`${BASE}/aba-diocese`); await shot(page, "17-mobile-diocese", false);
  await c.close();
}
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
