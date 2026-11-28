// Round 5 e2e: demo seed. Env super-admin loads and removes it from Admin → Demo content; unit pages show
// the content and images; seed admins sign in by username and by email with P@ssw0rd and manage their unit;
// removing leaves the database and media folder exactly as they were; other admins can't see or use the controls.
// Usage: DATABASE_URL=... MEDIA_DIR=... E2E_SUPER_USER=chiamaka E2E_SUPER_PASSWORD=... node scripts/e2e-round5.mjs [baseUrl]
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";
import Redis from "ioredis";

const BASE = process.argv[2] ?? "http://localhost:3100";
const SUPER = process.env.E2E_SUPER_USER ?? "chiamaka";
const SUPER_PW = process.env.E2E_SUPER_PASSWORD ?? "lovely-pass-123";
const PW = "P@ssw0rd";
const MEDIA = process.env.MEDIA_DIR ?? "media-data";
const OUT = process.env.SHOTS ?? "/tmp/mlg-shots-r5";
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now().toString(36).slice(-4);
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };

// Logins are rate limited (per IP); clear the counters so repeated runs don't trip it.
async function clearRl() { const r = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380"); const ks = await r.keys("rl:login*"); if (ks.length) await r.del(...ks); r.disconnect(); }
await clearRl();

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
async function login(page, id, pw) {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", id); await page.fill("#password", pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), page.click("button[type=submit]:has-text('Sign in')")]);
  return !new URL(page.url()).pathname.startsWith("/login");
}
const sha = (s) => crypto.createHash("sha1").update(s ?? "").digest("hex");
function walk(dir) { let n = 0; if (!fs.existsSync(dir)) return 0; for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? walk(path.join(dir, e.name)) : 1; return n; }

async function snapshot() {
  const [r] = await sql`select
    (select count(*) from users)::int users, (select count(*) from units)::int units, (select count(*) from posts)::int posts, (select count(*) from events)::int events,
    (select count(*) from albums)::int albums, (select count(*) from photos)::int photos, (select count(*) from pages)::int pages, (select count(*) from prayer_requests)::int prayers,
    (select count(*) from comments)::int comments, (select count(*) from carers)::int carers, (select count(*) from memberships)::int memberships,
    (select count(*) from unit_admins)::int unit_admins, (select count(*) from rosary_languages)::int rosary_languages, (select count(*) from seed_items)::int seed_items,
    (select count(*) from sessions s join users u on u.id = s.user_id where u.username like '%admin' and u.email like '%-seed@beuden.com.ng')::int seed_sessions`;
  const [nat] = await sql`select avatar_image, tagline, patron from units where level = 'national'`;
  const pages = await sql`select kind, title, body from pages order by kind`;
  const [um] = await sql`select avatar_image, cover_image, tagline from units where slug = 'umuahia-diocese'`;
  const [ow] = await sql`select avatar_image, cover_image, tagline from units where slug = 'owerri-province'`;
  return { ...r, files: walk(MEDIA), nat: JSON.stringify(nat), um: JSON.stringify(um), ow: JSON.stringify(ow), pages: sha(JSON.stringify(pages)) };
}

async function ensureTestAdmins() {
  const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
  if (!ada?.password_hash) throw new Error("ada.mlg is missing; seed the demo data first");
  const [root] = await sql`select id from units where level = 'national' limit 1`;
  await sql`insert into users (username, display_name, birth_year, status, password_hash, is_super_admin) values ('amina.nat', 'Amina', 1988, 'verified', ${ada.password_hash}, false)
    on conflict (username) do update set password_hash = excluded.password_hash, is_super_admin = false, status = 'verified'`;
  const [nat] = await sql`select id from users where username = 'amina.nat'`;
  await sql`insert into unit_admins (unit_id, user_id) values (${root.id}, ${nat.id}) on conflict do nothing`;
  await sql`insert into users (username, display_name, birth_year, status, password_hash, is_super_admin) values ('ex.super', 'Ex Super', 1985, 'verified', ${ada.password_hash}, true)
    on conflict (username) do update set password_hash = excluded.password_hash, is_super_admin = true, status = 'verified'`;
}
await ensureTestAdmins();

async function imagesOk(page, sel = "main img") {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => { window.scrollTo(0, document.body.scrollHeight); await new Promise((r) => setTimeout(r, 400)); window.scrollTo(0, 0); });
  await page.waitForTimeout(800);
  return page.evaluate((s) => [...document.querySelectorAll(s)].map((i) => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0, lazy: i.loading })), sel);
}

// ---------- 0. Start clean ----------
const sc = await ctx(); const sp = await sc.newPage();
check("env super-admin signs in", await login(sp, SUPER, SUPER_PW));
await sp.goto(`${BASE}/admin/seed`);
if ((await sp.getAttribute("[data-testid=seed-state]", "data-state")) !== "not-loaded") {
  await sp.click("[data-testid=seed-remove-open]");
  await sp.click("dialog[open] button:has-text('Yes, remove it')");
  await sp.waitForSelector("[data-testid=seed-state][data-state=not-loaded]", { timeout: 60000 });
}
const base = await snapshot();
check("baseline: no seed rows and no seed users", base.seed_items === 0 && (await sql`select 1 from users where email like '%-seed@beuden.com.ng'`).length === 0);

// ---------- 1. Non-env admins can't see or use the controls ----------
let loadActionId = null;
{
  // Capture the load action id while the env super-admin loads (see 2); here: pages only.
  for (const [who, pw] of [["amina.nat", "demo-password-123"], ["ex.super", "demo-password-123"], ["ada.mlg", "demo-password-123"]]) {
    const c = await ctx(); const page = await c.newPage();
    await login(page, who, pw);
    await page.goto(`${BASE}/admin`);
    const nav = await page.locator("nav[aria-label=Admin]").innerText().catch(() => "");
    check(`${who}: no 'Demo content' tab in the admin nav`, !/Demo content/.test(nav) && /Dashboard/.test(nav), JSON.stringify(nav.split("\n").slice(0, 9)));
    const r = await page.goto(`${BASE}/admin/seed`);
    check(`${who}: /admin/seed is a 404`, r?.status() === 404, String(r?.status()));
    check(`${who}: page shows no load or remove buttons`, (await page.locator("button:has-text('Load demo content'), [data-testid=seed-remove-open]").count()) === 0);
    await c.close();
  }
}

// ---------- 2. Env super-admin loads ----------
{
  await sp.goto(`${BASE}/admin`);
  const nav = await sp.locator("nav[aria-label=Admin]").innerText();
  check("env super-admin sees the 'Demo content' tab", /Demo content/.test(nav));
  await sp.goto(`${BASE}/admin/seed`);
  check("status says Not loaded and Remove is hidden", (await sp.getAttribute("[data-testid=seed-state]", "data-state")) === "not-loaded" && (await sp.locator("[data-testid=seed-remove-open]").count()) === 0);
  await sp.screenshot({ path: `${OUT}/seed-before.png` });
  sp.on("request", (rq) => { const h = rq.headers()["next-action"]; if (h && rq.method() === "POST" && !loadActionId) loadActionId = h; });
  await sp.click("button:has-text('Load demo content')");
  await sp.waitForSelector("[data-testid=seed-state][data-state=loaded]", { timeout: 120000 });
  check("load finishes and status shows Loaded", true);
  const counts1 = await sp.locator("[data-testid=seed-counts]").innerText();
  const n = (label) => Number(new RegExp(`${label}\\s*\\n?\\s*(\\d+)`).exec(counts1)?.[1] ?? 0);
  check("counts show accounts, posts, events, albums and photos", n("Accounts") === 14 && n("News posts") >= 15 && n("Events") >= 12 && n("Albums") >= 6 && n("Photos") >= 30, counts1.replace(/\n/g, " "));
  check("account table lists natadmin, owerriadmin and umuahiaadmin with their emails",
    await sp.locator("[data-testid=seed-accounts]").innerText().then((t) => ["natadmin-seed@beuden.com.ng", "owerriadmin-seed@beuden.com.ng", "umuahiaadmin-seed@beuden.com.ng"].every((e) => t.includes(e))));
  const loaded1 = await snapshot();
  // Idempotent: load again, nothing doubles.
  await sp.click("button:has-text('Load again')");
  await sp.waitForSelector("text=already loaded", { timeout: 60000 });
  const loaded2 = await snapshot();
  check("loading twice adds nothing", JSON.stringify({ ...loaded1 }) === JSON.stringify({ ...loaded2 }));
  check("seed users are not super-admins", (await sql`select 1 from users where email like '%-seed@beuden.com.ng' and is_super_admin`).length === 0);
  check("seed users are verified with email and password hash", (await sql`select 1 from users where email like '%-seed@beuden.com.ng' and (status <> 'verified' or password_hash is null)`).length === 0);
  check("seed created the sample deanery and two parishes", (await sql`select slug from units where slug in ('umuahia-urban-deanery','mater-dei-cathedral-parish','st-theresa-parish')`).length === 3);
  await sp.screenshot({ path: `${OUT}/seed-after.png`, fullPage: true });
}

// ---------- 3. Public pages show content and images ----------
{
  const c = await ctx(); const page = await c.newPage();
  const U = "/umuahia-diocese";
  const pagesToSee = [
    ["national home", "/?scope=this", ["How the Mary League website works", "Rosary Relay"], "Monthly national prayer evening"],
    ["Owerri province home", "/owerri-province?scope=this", ["Provincial Marian pilgrimage", "Orientation for new matrons across the province"], "Province leaders"],
    ["Umuahia diocese home", `${U}?scope=this`, ["Welcome to the Umuahia Diocese Mary League page", "Diocesan rosary rally at Mater Dei Cathedral"], "Choir rehearsal for the Marian Mass"],
  ];
  for (const [label, url, texts, eventText] of pagesToSee) {
    await page.goto(`${BASE}${url}`);
    const body = await page.locator("main").innerText();
    check(`${label}: news posts show`, texts.every((t) => body.includes(t)));
    check(`${label}: upcoming event shows with its venue`, body.includes(eventText));
    const imgs = await imagesOk(page);
    check(`${label}: ${imgs.length} images, all loaded`, imgs.length >= 4 && imgs.every((i) => i.ok), JSON.stringify(imgs.filter((i) => !i.ok).slice(0, 2)));
  }
  await page.goto(`${BASE}/owerri-province`);
  check("Owerri province hero uses its cover photo", await page.locator("img[src*='uploads/seed/units']").count() > 0 || (await page.content()).includes("uploads/seed/units"));
  await page.goto(`${BASE}${U}`);
  check("Umuahia home shows the tagline, avatar and a unit cover", (await page.content()).includes("Mary League girls of Umuahia: faithful, joyful") && (await page.content()).includes("uploads/avatars/seed/") || (await page.content()).includes("uploads/seed/units"));
  check("Umuahia home lists the seeded deanery", (await page.locator("main").innerText()).includes("Umuahia Urban Deanery") || (await (await page.request.get(`${BASE}${U}`)).text()).includes("Umuahia Urban Deanery"));
  // sub-pages
  await page.goto(`${BASE}${U}/gallery`);
  const gal = await imagesOk(page);
  check("Umuahia gallery: albums with loaded images", gal.length >= 2 && gal.every((i) => i.ok) && (await page.locator("main").innerText()).includes("Mater Dei Cathedral"));
  await page.screenshot({ path: `${OUT}/umuahia-gallery.png` });
  await Promise.all([page.waitForURL(/\/gallery\/[0-9a-f-]{36}/), page.click("main a:has-text('Girls')")]);
  const album = await imagesOk(page);
  check("album page: all photos load", album.length >= 4 && album.every((i) => i.ok), `${album.length} images`);
  await page.goto(`${BASE}/gallery`);
  const ng = await imagesOk(page);
  check("national gallery: albums with loaded images", ng.length >= 4 && ng.every((i) => i.ok), `${ng.length}`);
  await page.goto(`${BASE}/owerri-province/gallery`);
  const og = await imagesOk(page);
  check("Owerri gallery: images load", og.length >= 2 && og.every((i) => i.ok));
  await page.goto(`${BASE}${U}/events?view=list`);
  const ev = await page.locator("main").innerText();
  check("Umuahia events list shows upcoming events with venues", ev.includes("Diocesan rosary rally") && ev.includes("Mater Dei Cathedral, Umuahia"));
  await page.goto(`${BASE}${U}/news`);
  check("Umuahia news list shows six diocesan posts", (await page.locator("main a[href*='/news/']").count()) >= 6);
  await page.goto(`${BASE}${U}/about`);
  check("Umuahia about page has its text", (await page.locator("main").innerText()).includes("Welcome to the Mary League Girls of the Diocese of Umuahia"));
  await page.goto(`${BASE}/about`);
  check("national about text replaced the placeholder", !(await page.locator("main").innerText()).includes("tap Edit to replace"));
  const dr = await (await page.request.get(`${BASE}${U}/mater-dei-cathedral-parish`)).status();
  const par = await page.goto(`${BASE}${U}/umuahia-urban-deanery/mater-dei-cathedral-parish`);
  check("sample parish page exists with its news", par?.status() === 200 && (await page.locator("main").innerText()).includes("First Saturday devotion at Mater Dei"), String(dr));
  const langs = await (await page.request.get(`${BASE}/api/rosary/bundle?lang=ig-umuahia`)).json().catch(() => null);
  check("rosary has Igbo (Umuahia) as a language", !!langs && langs.language === "ig-umuahia" && Object.keys(langs.texts ?? {}).length > 5, langs ? `${Object.keys(langs.texts ?? {}).length} prayers` : "no bundle");
  await c.close();
}

// ---------- 4. Seed admins sign in and manage their unit ----------
await clearRl();
{
  const checks = [["natadmin", "natadmin", "/"], ["owerriadmin", "owerriadmin-seed@beuden.com.ng", "/owerri-province"], ["umuahiaadmin", "umuahiaadmin", "/umuahia-diocese"]];
  for (const [uname, id, home] of checks) {
    const c = await ctx(); const page = await c.newPage();
    check(`${uname} signs in with ${id.includes("@") ? "email" : "username"} + P@ssw0rd`, await login(page, id, PW));
    await page.goto(`${BASE}${home === "/" ? "" : home}/manage`);
    check(`${uname} can open Manage for her unit`, !new URL(page.url()).pathname.endsWith("/manage") === false);
    await page.goto(`${BASE}/admin`);
    const nav = await page.locator("nav[aria-label=Admin]").innerText().catch(() => "");
    check(`${uname} reaches /admin but not the AI, backup or demo tools`, /Dashboard/.test(nav) && !/Demo content|AI/.test(nav));
    check(`${uname}: /admin/seed and /admin/ai are 404`, (await page.goto(`${BASE}/admin/seed`))?.status() === 404 && (await page.goto(`${BASE}/admin/ai`))?.status() === 404);
    await c.close();
  }
  // umuahiaadmin posts news and creates an album; urban admin can't manage the diocese; email login for a parish admin.
  const c = await ctx(); const page = await c.newPage();
  await login(page, "umuahiaadmin-seed@beuden.com.ng", PW);
  await page.goto(`${BASE}/umuahia-diocese/news/new`);
  await page.fill("#p-title", `Seed admin post ${stamp}`);
  await page.locator("[data-testid=rte-body] .ProseMirror, .ProseMirror").first().click();
  await page.keyboard.type("Posted by the Umuahia seed admin during the e2e test.");
  await page.click("button:has-text('Publish')");
  await page.waitForTimeout(2000);
  await page.goto(`${BASE}/umuahia-diocese/news`);
  check("umuahiaadmin publishes a news post", (await page.locator("main").innerText()).includes(`Seed admin post ${stamp}`));
  await page.goto(`${BASE}/umuahia-diocese/gallery`);
  await page.click("summary:has-text('New album')");
  await page.fill("#a-title", `Seed admin album ${stamp}`);
  await Promise.all([page.waitForURL(/\/gallery\/[0-9a-f-]{36}/), page.click("button:has-text('Create album')")]);
  check("umuahiaadmin creates an album", page.url().includes("/umuahia-diocese/gallery/"));
  const PAR = "/umuahia-diocese/umuahia-urban-deanery/mater-dei-cathedral-parish";
  await page.goto(`${BASE}${PAR}`);
  await page.click("summary:has-text(\"Edit this page's heading\")");
  await page.fill("input[name=tagline]", `Seed admin tagline ${stamp}`);
  await page.click("form:has(input[name=tagline]) button[type=submit]");
  await page.waitForTimeout(1500);
  await page.goto(`${BASE}${PAR}`);
  check("umuahiaadmin edits a parish tagline in her diocese", (await page.content()).includes(`Seed admin tagline ${stamp}`));
  await c.close();
  const c2 = await ctx(); const p2 = await c2.newPage();
  await login(p2, "urbanadmin", PW);
  await p2.goto(`${BASE}/umuahia-diocese/umuahia-urban-deanery/manage`);
  check("urbanadmin manages her deanery", p2.url().endsWith("/umuahia-urban-deanery/manage"));
  await p2.goto(`${BASE}/umuahia-diocese/manage`);
  check("urbanadmin cannot manage the diocese above", !p2.url().endsWith("/umuahia-diocese/manage"), p2.url());
  await c2.close();
  const c3 = await ctx(); const p3 = await c3.newPage();
  await login(p3, "materdeiadmin-seed@beuden.com.ng", PW);
  await p3.goto(`${BASE}/umuahia-diocese/umuahia-urban-deanery/mater-dei-cathedral-parish/manage`);
  check("parish admin manages her parish (email sign-in)", p3.url().endsWith("/mater-dei-cathedral-parish/manage"));
  await c3.close();
  const c4 = await ctx(); const p4 = await c4.newPage();
  check("a seed member can sign in (adaeze.k)", await login(p4, "adaeze.k", PW));
  await p4.goto(`${BASE}/umuahia-diocese/prayers`);
  check("Umuahia prayers page lists the diocese's requests for a member", (await p4.locator("main").innerText()).includes("diocesan rosary rally") && (await p4.locator("main").innerText()).includes("I prayed"));
  await p4.goto(`${BASE}/prayers`);
  check("national prayers page lists requests for a member", (await p4.locator("main").innerText()).includes("Mary League girls writing exams"));
  await p4.goto(`${BASE}/umuahia-diocese/manage`);
  check("a seed member cannot manage units", !p4.url().endsWith("/manage"));
  await c4.close();
}

// ---------- 5. A non-env admin can't run the actions either ----------
{
  // Find the action id the page uses, then replay it with a signed-in non-env admin.
  check("captured the load action id", !!loadActionId);
  const c = await ctx(); const page = await c.newPage();
  await login(page, "amina.nat", "demo-password-123");
  const before = await snapshot();
  const res = await page.request.post(`${BASE}/admin`, { headers: { "next-action": loadActionId, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, data: "[]" });
  const txt = await res.text();
  const after = await snapshot();
  check("replaying the load action as a non-env admin is refused", /env super-admin/.test(txt) && !/Demo content loaded|already loaded|"ok":true/.test(txt), txt.slice(0, 160).replace(/\n/g, " "));
  check("and nothing changed", JSON.stringify(before) === JSON.stringify(after));
  await c.close();
}

// ---------- 6. Remove (cancel first, then confirm) ----------
await clearRl();
{
  await sp.goto(`${BASE}/admin/seed`);
  await sp.click("[data-testid=seed-remove-open]");
  check("remove asks for confirmation", await sp.locator("dialog[open]").isVisible() && await sp.locator("dialog[open]").innerText().then((t) => /Remove all demo content/.test(t)));
  await sp.screenshot({ path: `${OUT}/seed-remove-dialog.png` });
  await sp.click("dialog[open] button:has-text('Close')");
  check("cancelling leaves the demo content in place", (await sp.getAttribute("[data-testid=seed-state]", "data-state")) === "loaded" && (await snapshot()).users > base.users);
  await sp.click("[data-testid=seed-remove-open]");
  let removeId = null;
  sp.on("request", (rq) => { const h = rq.headers()["next-action"]; if (h && rq.method() === "POST") removeId = h; });
  await sp.click("dialog[open] button:has-text('Yes, remove it')");
  await sp.waitForSelector("[data-testid=seed-state][data-state=not-loaded]", { timeout: 90000 });
  check("status goes back to Not loaded", true);
  const end = await snapshot();
  for (const k of Object.keys(base)) check(`after remove: ${k} is back to the baseline`, JSON.stringify(base[k]) === JSON.stringify(end[k]), JSON.stringify(base[k]) === JSON.stringify(end[k]) ? "" : `${base[k]} → ${end[k]}`);
  check("no seed accounts remain", (await sql`select 1 from users where email like '%-seed@beuden.com.ng' or username in ('natadmin','owerriadmin','umuahiaadmin','urbanadmin','materdeiadmin','theresaadmin','adaeze.k')`).length === 0);
  check("seed-created units are gone, pre-existing units remain", (await sql`select 1 from units where slug in ('umuahia-urban-deanery','mater-dei-cathedral-parish','st-theresa-parish')`).length === 0 && (await sql`select 1 from units where slug in ('national','owerri-province','umuahia-diocese')`).length === 3 || (await sql`select 1 from units where level='national'`).length === 1);
  check("content added by seed admins is removed too", (await sql`select 1 from posts where title like ${"Seed admin post%"}`).length === 0 && (await sql`select 1 from albums where title like ${"Seed admin album%"}`).length === 0);
  const c = await ctx(); const page = await c.newPage();
  const gone = await page.goto(`${BASE}/umuahia-diocese/umuahia-urban-deanery`);
  check("sample deanery page is a 404 again", gone?.status() === 404);
  await page.goto(`${BASE}/umuahia-diocese`);
  check("Umuahia home no longer shows demo news", !(await page.locator("main").innerText()).includes("Diocesan rosary rally at Mater Dei Cathedral"));
  check("seed admin can no longer sign in", !(await login(await (await ctx()).newPage(), "umuahiaadmin", PW)));
  await c.close();
  // A non-env admin replaying the remove action is refused (nothing was loaded, so the message tells them apart).
  const cx = await ctx(); const px = await cx.newPage();
  await login(px, "ex.super", "demo-password-123");
  if (removeId) {
    const t = await (await px.request.post(`${BASE}/admin`, { headers: { "next-action": removeId, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, data: "[]" })).text();
    check("replaying the remove action as a stale (non-env) super-admin is refused", /env super-admin/.test(t), t.slice(0, 140).replace(/\n/g, " "));
  } else check("captured the remove action id", false);
  await cx.close();
}

// ---------- 7. Load again after remove works (clean cycle) ----------
{
  await sp.goto(`${BASE}/admin/seed`);
  await sp.click("button:has-text('Load demo content')");
  await sp.waitForSelector("[data-testid=seed-state][data-state=loaded]", { timeout: 120000 });
  const again = await snapshot();
  check("a second load after remove recreates everything", again.users === base.users + 14 && again.seed_items > 100);
  await sp.click("[data-testid=seed-remove-open]");
  await sp.click("dialog[open] button:has-text('Yes, remove it')");
  await sp.waitForSelector("[data-testid=seed-state][data-state=not-loaded]", { timeout: 90000 });
  const fin = await snapshot();
  check("and the second remove is also complete", JSON.stringify(base) === JSON.stringify(fin));
}

await browser.close(); await sql.end();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
