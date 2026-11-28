// Smoke test for sign-up/sign-in (username, email, phone), env super-admins, the avatar menu,
// /admin as a normal member and picture uploads. Usage: node scripts/e2e-auth.mjs [baseUrl]
// Needs a fresh-ish DB with the seed + demo data, and SUPER_ADMIN_USERNAME containing "chiamaka".
import { chromium } from "playwright";
import fs from "node:fs";
const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = process.env.SHOTS ?? "/tmp/mlg-shots";
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now().toString(36).slice(-4);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
const shot = async (page, name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false }); };
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==", "base64");
const imgFile = "/tmp/mlg-avatar.png"; fs.writeFileSync(imgFile, tiny);

async function chatSignup(page, { name, username, contact, year = "2004", password = "lovely-pass-123" }) {
  await page.goto(`${BASE}/signup`);
  const say = async (v) => { await page.fill("#chat-in", v); await page.keyboard.press("Enter"); await page.waitForTimeout(250); };
  await say(name); await say(username);
  if (contact) await say(contact); else await page.click("button:has-text('Skip')");
  await page.waitForTimeout(200); await say(year);
  await page.waitForSelector("#sd"); await page.click("button:has-text(\"I'm not sure yet\")");
  await say(password);
}
async function login(page, id, pw = "lovely-pass-123") {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", id); await page.fill("#password", pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), page.click("button[type=submit]:has-text('Sign in')")]);
}
async function logout(page) {
  await page.click("button[aria-haspopup=menu]"); await page.click("[role=menu] button:has-text('Sign out')");
  await page.waitForURL(`${BASE}/`); await page.waitForTimeout(300);
}

// 1. Normal member signs up with an email.
const member = `ngozi${stamp}`;
{
  const c = await ctx(); const page = await c.newPage();
  await page.goto(`${BASE}/signup`); await page.fill("#chat-in", "Ngozi"); await page.keyboard.press("Enter");
  await page.fill("#chat-in", "abc"); await page.keyboard.press("Enter");
  check("username under 4 chars rejected", await page.getByText("at least 4 characters").first().isVisible());
  await chatSignup(page, { name: "Ngozi", username: member, contact: `${member}@example.com` });
  await page.waitForURL(/\/account/, { timeout: 15000 }).catch(() => {});
  check("member signup lands on account", page.url().includes("/account"), page.url());
  await shot(page, "10-account-welcome");
  // Avatar circle opens a menu and does NOT sign out.
  await page.goto(`${BASE}/`);
  await page.click("button[aria-haspopup=menu]");
  const menuVisible = await page.locator("[role=menu][data-open=true]").isVisible();
  check("avatar opens menu", menuVisible);
  await shot(page, "11-avatar-menu");
  await page.click("[role=menu] a:has-text('My profile')"); await page.waitForURL(/\/account/);
  check("still signed in after avatar + profile", (await page.locator("h1").first().innerText()).includes("Hello"));
  // /admin as a normal member: friendly card, no crash.
  const r = await page.goto(`${BASE}/admin`);
  check("/admin as member: no crash", r.status() < 500 && (await page.getByText("Admins only").isVisible()), `status ${r.status()}`);
  await shot(page, "12-admin-denied");
  for (const p of ["/admin/users", "/admin/approvals", "/admin/settings"]) { const x = await page.goto(BASE + p); check(`${p} as member: no crash`, x.status() < 500 && await page.getByText("Admins only").isVisible()); }
  // Profile picture + phone.
  await page.goto(`${BASE}/account#profile`);
  await page.setInputFiles("input[name=avatar]", imgFile);
  await page.fill("#ph", "0803 555 " + String(1000 + Math.floor(Math.random() * 8999)));
  await page.locator("form:has(input[name=avatar]) button[type=submit]").click();
  await page.getByText("Saved.").waitFor({ timeout: 10000 }).catch(() => {});
  await page.reload();
  check("profile picture shows in header", await page.locator("header img.avatar").count() > 0);
  const phone = await page.inputValue("#ph");
  check("phone normalised", phone.startsWith("+234"), phone);
  await shot(page, "13-account-profile");
  await logout(page);
  check("sign out from menu works", await page.locator("a:has-text('Sign in')").first().isVisible());
  // Sign in three ways.
  await login(page, member.toUpperCase()); check("login by username (case-insensitive)", await page.locator("button[aria-haspopup=menu]").isVisible()); await logout(page);
  await login(page, `${member}@EXAMPLE.com`); check("login by email", await page.locator("button[aria-haspopup=menu]").isVisible()); await logout(page);
  await login(page, phone.replace("+234", "0")); check("login by phone (local format)", await page.locator("button[aria-haspopup=menu]").isVisible()); await logout(page);
  await login(page, member, "wrong-password-1"); check("bad password rejected", await page.getByText("not right").isVisible());
  await c.close();
}
// 2. Duplicate email rejected.
{
  const c = await ctx(); const page = await c.newPage();
  await chatSignup(page, { name: "Ada", username: `ada${stamp}`, contact: `${member}@example.com` });
  await page.waitForTimeout(1500);
  check("duplicate email rejected", await page.getByText("already used").first().isVisible());
  await c.close();
}
// 3. Listed super-admin signs up normally (env list is case-insensitive).
{
  const c = await ctx(); const page = await c.newPage();
  await chatSignup(page, { name: "Chiamaka", username: "chiamaka" });
  await page.waitForURL(/\/admin/, { timeout: 15000 }).catch(() => {});
  if (!page.url().includes("/admin")) { await login(page, "chiamaka"); await page.goto(`${BASE}/admin`); }
  check("env super-admin gets admin dashboard", (await page.locator("h1").first().innerText()).includes("Admin dashboard"), page.url());
  check("super-admin sees Users tab", await page.locator("nav[aria-label=Admin] a:has-text('Users')").isVisible());
  await shot(page, "20-admin-dashboard");
  // Unit picture upload on a parish.
  await page.goto(`${BASE}/aba-diocese/aba-central-deanery/manage`);
  await page.locator("form:has(input[name=avatar]) input[name=avatar]").first().setInputFiles(imgFile);
  await page.locator("form:has(input[name=avatar]) button[type=submit]").first().click();
  await page.getByText("Saved.").first().waitFor({ timeout: 10000 }).catch(() => {});
  await page.goto(`${BASE}/aba-diocese`);
  check("unit picture shows in diocese list", await page.locator("ul[data-filter-list] img.avatar").count() > 0);
  await page.goto(`${BASE}/`); check("units without a picture show church emblems", await page.locator("ul[data-filter-list] span.avatar svg").count() > 0);
  await shot(page, "21-diocese-units");
  await c.close();
}
// 4. Anonymous pages.
{
  const c = await ctx(); const page = await c.newPage();
  await page.goto(BASE); await shot(page, "01-home");
  check("footer has no painting credit", !(await page.content()).includes("Sassoferrato"));
  check("new name in footer", (await page.locator("footer").innerText()).includes("Mary League Girls Association of Nigeria"));
  await page.goto(`${BASE}/admin`); await page.waitForURL(/\/login/, { timeout: 8000 }).catch(() => {});
  check("/admin signed out redirects to login", page.url().includes("/login"), page.url());
  await shot(page, "02-login");
  await page.goto(`${BASE}/signup`); await shot(page, "03-signup");
  await c.close();
}
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
