// Round 6 screenshots: forgot/reset password pages, unsubscribe, email preferences, admin email card,
// the compact line-2 nav on narrow screens, and the Rosary Relay post with the association's photo.
// Usage: DATABASE_URL=... REDIS_URL=... node scripts/screens-round6.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = process.argv[3] ?? "/workspace/deliverables/screens-round6";
fs.mkdirSync(`${OUT}/nav`, { recursive: true });
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
for (const k of await redis.keys("rl:*")) await redis.del(k);
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const stamp = Date.now().toString(36).slice(-5);
const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
const phone = `+234809${String(Date.now()).slice(-7)}`;
const [demo] = await sql`insert into users (username, display_name, birth_year, email, phone, status, password_hash) values (${"ngozi" + stamp}, 'Ngozi', 2007, ${"ngozi" + stamp + "@example.com"}, ${phone}, 'verified', ${ada.password_hash}) returning id, username, email`;
const STILL = ".reveal,.fade-up,.fade-in{opacity:1!important;transform:none!important;animation:none!important}";

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const sizes = { desktop: { viewport: { width: 1280, height: 860 } }, mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
async function shot(page, name, full = false) { await page.addStyleTag({ content: STILL }); await page.waitForTimeout(450); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); }
async function login(page, id, pw) {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", id); await page.fill("#password", pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), page.click("button[type=submit]:has-text('Sign in')")]);
}

try {
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts); const p = await c.newPage();
    await p.goto(`${BASE}/login`); await shot(p, `01-login-forgot-link-${size}`);
    await p.goto(`${BASE}/forgot-password`); await shot(p, `02-forgot-email-${size}`);
    await p.fill("#email", `someone${stamp}@example.com`); await p.click("button:has-text('Send reset link')"); await p.waitForSelector("[data-testid=email-sent]"); await shot(p, `03-forgot-email-sent-${size}`);
    await p.goto(`${BASE}/forgot-password`); await p.click("[role=tab]:has-text('Phone')"); await p.fill("#phone", "0" + phone.slice(4)); await shot(p, `04-forgot-phone-step1-${size}`);
    await p.click("button:has-text('Continue')"); await p.waitForSelector("#birthYear"); await p.fill("#birthYear", "2007"); await shot(p, `05-forgot-phone-step2-${size}`);
    if (size === "desktop") {
      await p.fill("#birthYear", "1999"); await p.click("button:has-text('Verify and continue')"); await p.waitForSelector("form [role=alert]"); await shot(p, `06-forgot-phone-wrong-year-${size}`);
      // Lockout (a number with no account, so nobody is affected).
      await p.goto(`${BASE}/forgot-password?via=phone`); await p.fill("#phone", "08000000001"); await p.click("button:has-text('Continue')");
      for (let i = 0; i < 6; i++) { await p.fill("#birthYear", String(1990 + i)); await p.click("button:has-text('Verify and continue')"); await p.waitForTimeout(700); }
      await shot(p, `07-forgot-phone-locked-${size}`);
      await sql`delete from auth_attempts where subject = '+2348000000001'`;
      await p.goto(`${BASE}/forgot-password?via=phone`); await p.fill("#phone", phone); await p.click("button:has-text('Continue')"); await p.fill("#birthYear", "2007");
    } else { /* continue from step 2 */ }
    await Promise.all([p.waitForURL(/reset-password/, { timeout: 15000 }), p.click("button:has-text('Verify and continue')")]);
    await shot(p, `08-reset-password-form-${size}`);
    await p.goto(`${BASE}/reset-password?token=expired-or-used-token-xxxxxxxx`); await shot(p, `09-reset-link-expired-${size}`);
    await c.close();
  }
  // Signed-in pages
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts); const p = await c.newPage();
    await p.goto(`${BASE}/forgot-password?via=phone`); await p.fill("#phone", phone); await p.click("button:has-text('Continue')"); await p.fill("#birthYear", "2007");
    await Promise.all([p.waitForURL(/reset-password/), p.click("button:has-text('Verify and continue')")]);
    await p.fill("#password", "screens-pass-1"); await p.fill("#confirm", "screens-pass-1");
    await Promise.all([p.waitForURL(/account\?reset=1/), p.click("button:has-text('Save new password')")]);
    await shot(p, `10-account-after-reset-${size}`);
    await p.locator("#email").scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await p.locator("#email").screenshot({ path: `${OUT}/11-account-email-preferences-${size}.png` });
    const { createHmac } = await import("node:crypto"); void createHmac;
    await c.close();
  }
  // Unsubscribe pages (token minted by the app: take it from the latest activity email in the outbox, or render via the API).
  const [row] = await sql`select html from email_outbox where html like '%/unsubscribe?t=%' order by created_at desc limit 1`;
  const unsub = row?.html.match(/http:\/\/localhost:3100\/unsubscribe\?t=[^"]+/)?.[0]?.replace(/&amp;/g, "&");
  if (unsub) {
    const c = await browser.newContext(sizes.mobile); const p = await c.newPage();
    await p.goto(unsub); await shot(p, "12-unsubscribe-choice-mobile");
    await c.close();
  }
  // Admin email card
  {
    const c = await browser.newContext(sizes.desktop); const p = await c.newPage();
    await login(p, "chiamaka", process.env.E2E_SUPER_PASSWORD ?? "lovely-pass-123");
    await p.goto(`${BASE}/admin/settings`); await p.locator("#email").scrollIntoViewIfNeeded();
    await p.locator("#email").screenshot({ path: `${OUT}/13-admin-settings-email-card-desktop.png` });
    await c.close();
  }
  // Rosary Relay post with the association's photo
  {
    const [post] = await sql`select id from posts where title like 'The Rosary Relay%'`;
    if (post) for (const [size, opts] of Object.entries(sizes)) {
      const c = await browser.newContext(opts); const p = await c.newPage();
      await p.goto(`${BASE}/news/${post.id}`); await p.waitForLoadState("networkidle").catch(() => {}); await shot(p, `14-rosary-relay-post-${size}`);
      await p.goto(`${BASE}/?scope=this`); await p.waitForLoadState("networkidle").catch(() => {});
      const card = p.locator("a:has-text('The Rosary Relay')").first();
      if (await card.count()) { await card.scrollIntoViewIfNeeded(); await p.addStyleTag({ content: STILL }); await p.waitForTimeout(500); await card.screenshot({ path: `${OUT}/15-rosary-relay-card-${size}.png` }); }
      await c.close();
    }
  }
  // ---------- Narrow-screen nav ----------
  const navShot = async (p, name) => { await p.addStyleTag({ content: STILL }); await p.waitForTimeout(600); const box = await p.locator("header").boundingBox(); await p.screenshot({ path: `${OUT}/nav/${name}.png`, clip: { x: 0, y: 0, width: box.width, height: Math.min(box.height + 46, 400) } }); };
  const navStats = (p) => p.evaluate(() => { const n = document.querySelector(".site-nav"); const row = n.querySelector(".nav-row"); const on = n.querySelector(".nav-link-on .nav-label"); return { compact: n.dataset.compact, overflow: row.scrollWidth - row.clientWidth, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, activeLabelWidth: on ? on.getBoundingClientRect().width : null }; });
  const report = [];
  for (const w of [320, 360, 390, 430]) {
    const c = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p = await c.newPage();
    for (const [sec, label] of [["", "home"], ["/news", "news"], ["/gallery", "gallery"]]) {
      await p.goto(`${BASE}/umuahia-diocese${sec}`); await p.waitForSelector(".site-nav[data-compact]");
      await navShot(p, `${w}-${label}-active`);
      report.push({ width: w, page: label, ...(await navStats(p)) });
    }
    if (w === 390) {
      // Long-press on Events shows its label instead of navigating.
      const ev = p.locator(".site-nav .nav-link[data-tip=Events]");
      await ev.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true });
      await p.waitForTimeout(650); await navShot(p, `${w}-long-press-events-tooltip`);
      await ev.dispatchEvent("pointerup", { pointerType: "touch" });
      report.push({ width: w, check: "long-press tip shown", ok: await p.locator(".site-nav .nav-link.tip-on").count() === 1, stayedOnPage: p.url().endsWith("/gallery") });
    }
    await c.close();
  }
  { // Mouse hover tooltip on a narrow desktop window
    const c = await browser.newContext({ viewport: { width: 400, height: 760 } }); const p = await c.newPage();
    await p.goto(`${BASE}/umuahia-diocese/events`); await p.waitForSelector(".site-nav[data-compact='1']");
    await p.hover(".site-nav .nav-link[data-tip=Prayers]"); await navShot(p, "400-hover-prayers-tooltip");
    await p.keyboard.press("Tab"); await c.close();
  }
  { // Admin: Manage is an icon too, and shows its label when active
    const c = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p = await c.newPage();
    await login(p, "umuahiaadmin", "P@ssw0rd");
    await p.goto(`${BASE}/umuahia-diocese`); await p.waitForSelector(".site-nav[data-compact]"); await navShot(p, "390-admin-home-active-manage-icon");
    report.push({ width: 390, page: "admin home", ...(await navStats(p)) });
    await p.goto(`${BASE}/umuahia-diocese/manage`); await p.waitForSelector(".site-nav[data-compact]"); await navShot(p, "390-admin-manage-active");
    report.push({ width: 390, page: "admin manage", ...(await navStats(p)) });
    await c.close();
  }
  for (const w of [768, 1280]) { // Wide: full labels as before
    const c = await browser.newContext({ viewport: { width: w, height: 760 } }); const p = await c.newPage();
    await p.goto(`${BASE}/umuahia-diocese/news`); await p.waitForSelector(".site-nav[data-compact]"); await navShot(p, `${w}-news${w >= 1024 ? "-full-labels" : ""}`);
    report.push({ width: w, page: "news", ...(await navStats(p)) }); await c.close();
  }
  fs.writeFileSync(`${OUT}/nav/nav-report.json`, JSON.stringify(report, null, 2));
  console.table(report);
} finally {
  await sql`delete from users where id = ${demo.id}`;
  await browser.close(); redis.disconnect(); await sql.end();
}
