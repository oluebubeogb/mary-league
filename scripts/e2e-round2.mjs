// Round 2–4 smoke test: header unit filter (icon-only trigger, search, drill-down, scope), unit-aware nav,
// rosary per unit (record/upload → review → plays only for that unit and below), language/dialect duplicates,
// rich text editor (markdown paste, undo/redo), higher-admin permissions, swipe without hint text,
// and env-super-admin-only AI usage + backups.
// Usage: node scripts/e2e-round2.mjs [baseUrl]   (needs seed + demo data, the worker running, and a
// super-admin "chiamaka" with password lovely-pass-123 as created by e2e-auth.mjs)
import { chromium } from "playwright";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = process.env.SHOTS ?? "/tmp/mlg-shots-r2";
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now().toString(36).slice(-4);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const desk = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
const phone = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const shot = async (page, name, full = false) => { await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); };
const PARISH = "/aba-diocese/aba-central-deanery/st-michael-parish";

async function login(page, id, pw) {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", id); await page.fill("#password", pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), page.click("button[type=submit]:has-text('Sign in')")]);
}

async function ensureTestAdmins() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL needed to create the national / stale-super test accounts");
  const { default: postgres } = await import("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
  if (!ada?.password_hash) { await sql.end(); throw new Error("ada.mlg is missing; seed the demo data first"); }
  const hash = ada.password_hash;
  const [root] = await sql`select id from units where level = 'national' limit 1`;
  await sql`
    insert into users (username, display_name, birth_year, status, password_hash, is_super_admin)
    values ('amina.nat', 'Amina', 1988, 'verified', ${hash}, false)
    on conflict (username) do update set password_hash = excluded.password_hash, is_super_admin = false, status = 'verified'`;
  const [nat] = await sql`select id from users where username = 'amina.nat'`;
  await sql`insert into unit_admins (unit_id, user_id) values (${root.id}, ${nat.id}) on conflict do nothing`;
  await sql`
    insert into users (username, display_name, birth_year, status, password_hash, is_super_admin)
    values ('ex.super', 'Ex Super', 1985, 'verified', ${hash}, true)
    on conflict (username) do update set password_hash = excluded.password_hash, is_super_admin = true, status = 'verified'`;
  await sql.end();
}

async function openMore(page) {
  const panel = page.locator("[data-testid=more-panel]");
  if (await panel.isVisible().catch(() => false)) return;
  await page.locator("[data-testid=more-btn]").locator("visible=true").click();
  await page.waitForSelector("[data-testid=more-panel]");
}
async function closeMore(page) {
  if (await page.locator("[data-testid=more-panel]").isVisible().catch(() => false)) {
    await page.keyboard.press("Escape");
    await page.locator("[data-testid=more-panel]").waitFor({ state: "hidden" }).catch(() => {});
  }
}
async function navHref(page, label) {
  const direct = page.locator(`nav[aria-label=Main] a.nav-link:has-text("${label}")`);
  if (await direct.count()) return direct.first().getAttribute("href");
  await openMore(page);
  const href = await page.locator(`[data-testid=more-panel] a:has-text("${label}")`).getAttribute("href");
  await closeMore(page);
  return href;
}
const api = async (page, path) => (await page.request.get(BASE + path)).json();

// ---------- 1. Header filter: search, drill-down, back, scope ----------
{
  const c = await desk(); const page = await c.newPage();
  await page.goto(`${BASE}/`);
  check("no in-page 'levels below' toggles (home)", !(await page.locator("main").innerText()).includes("levels below"));
  check("filter trigger has a sliders icon and no label", await page.locator(".filter-btn").innerText().then((t) => !t.trim()) && await page.locator(".filter-btn svg").count() >= 1);
  check("filter has an accessible name", /filter by place/i.test(await page.getAttribute(".filter-btn", "aria-label") ?? ""));
  await page.click(".filter-btn");
  await page.waitForSelector(".filter-panel[data-open=true] .filter-row");
  await page.fill(".filter-panel input[type=search]", "aba");
  await page.waitForSelector(".filter-panel .filter-row:has-text('Diocese of Aba')", { timeout: 8000 });
  const first = await page.locator(".filter-panel .filter-li .filter-row").first().innerText();
  check("autosuggest ranks 'Diocese of Aba' high", first.includes("Aba"), JSON.stringify(first.split("\n")[0]));
  await shot(page, "01-filter-search");
  await Promise.all([page.waitForURL(`${BASE}/aba-diocese`), page.click(".filter-panel .filter-row:has-text('Diocese of Aba')")]);
  check("picking a unit opens it", page.url().endsWith("/aba-diocese"));
  check("filter trigger is icon-only (no unit name)", !((await page.locator(".filter-btn").innerText()).trim()));
  await page.waitForFunction(() => document.querySelector(".filter-btn")?.getAttribute("aria-label")?.includes("Aba"));
  check("filter button names the unit for assistive tech", (await page.getAttribute(".filter-btn", "aria-label") ?? "").includes("Aba"));
  check("non-default unit shows a subtle dot", await page.locator(".filter-btn .filter-dot").count() === 1);
  check("line 2 has More, not Gallery as a tab", await page.locator("nav[aria-label=Main] [data-testid=more-btn]").isVisible() && await page.locator("nav[aria-label=Main] a.nav-link:has-text('Gallery')").count() === 0);
  check("nav Gallery follows the unit", (await navHref(page, "Gallery")) === "/aba-diocese/gallery", await navHref(page, "Gallery"));
  check("nav Rosary follows the unit", (await navHref(page, "Rosary")) === "/aba-diocese/rosary");
  await Promise.all([page.waitForURL(`${BASE}/aba-diocese/events`), page.click("nav[aria-label=Main] a:has-text('Events')")]);
  check("clicking Events keeps Aba context", page.url().endsWith("/aba-diocese/events"));
  check("no in-page 'levels below' toggles (events)", !(await page.locator("main").innerText()).includes("levels below"));
  // Drill down: Aba → deanery → parish, then back up.
  await page.click(".filter-btn");
  await page.waitForSelector(".filter-panel[data-open=true] .filter-row");
  await page.click(".filter-panel .drill-btn[aria-label*='Diocese of Aba']");
  await page.waitForSelector(".filter-panel .filter-row:has-text('Aba Central Deanery')");
  check("drill-down loads deaneries", true);
  await page.click(".filter-panel .drill-btn[aria-label*='Aba Central Deanery']");
  await page.waitForSelector(".filter-panel .filter-row:has-text(\"St Michael\")");
  await shot(page, "02-filter-drilldown");
  await page.click(".filter-panel button[aria-label='Back up one level']");
  await page.waitForSelector(".filter-panel .filter-row:has-text('Aba Central Deanery')");
  check("back chevron steps up", true);
  await page.click(".filter-panel .drill-btn[aria-label*='Aba Central Deanery']");
  await Promise.all([page.waitForURL(`${BASE}${PARISH}/events`), page.click(".filter-panel .filter-row:has-text(\"St Michael\")")]);
  check("picking keeps the section (events → parish events)", page.url().endsWith(`${PARISH}/events`));
  // Scope in the footer: default include below; switch to only this level.
  await page.click(".filter-btn");
  check("scope defaults to 'Include levels below'", (await page.getAttribute(".scope-opt:has-text('Include levels below')", "aria-checked")) === "true");
  await page.click(".scope-opt:has-text('Only this level')");
  await page.waitForURL(/scope=this/);
  const cookies = await c.cookies();
  check("scope saved in URL and cookie", cookies.some((k) => k.name === "mlg_scope" && k.value === "this"));
  check("unit saved in cookie", cookies.some((k) => k.name === "mlg_unit" && decodeURIComponent(k.value) === PARISH));
  // The panel stays open after a scope change, so both choices can be made in one go.
  check("panel stays open after scope change", await page.locator(".filter-panel[data-open=true]").count() === 1);
  await page.click(".scope-opt:has-text('Include levels below')");
  await page.waitForURL((u) => !u.search.includes("scope=this"));
  // Remembered unit drives non-unit pages.
  await page.goto(`${BASE}/interests`);
  check("on /interests nav still points at the parish", (await navHref(page, "Gallery")) === `${PARISH}/gallery`);
  await page.goto(`${BASE}/rosary`);
  check("/rosary follows the remembered unit", await page.getByText("Voices of St Michael").first().isVisible());
  await c.close();
}

// ---------- 1b. Plain members never see Manage (line 2, More, or the avatar menu) ----------
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "ngozi", "demo-password-123");
  await page.goto(`${BASE}${PARISH}`);
  check("plain member: Manage is not on line 2", await page.locator("[data-testid=nav-manage]").count() === 0);
  await openMore(page);
  check("plain member: desktop More has no Manage", await page.locator("[data-testid=more-manage]").count() === 0);
  check("plain member: desktop More has no Manage divider", await page.locator("[data-testid=more-manage-divider]").count() === 0);
  await closeMore(page);
  await page.locator("button[aria-haspopup=menu][aria-label^='Open your menu']").click();
  await page.waitForSelector("[role=menu][data-open=true]");
  check("plain member: avatar menu has no Manage", await page.locator("[data-testid=menu-manage]").count() === 0);
  await c.close();
}

// ---------- 1c. Phone tab bar: line 2 hidden; More sheet has leftover items; Manage only for admins ----------
{
  const c = await phone(); const page = await c.newPage();
  await login(page, "ngozi", "demo-password-123");
  await page.goto(`${BASE}${PARISH}`);
  check("line 2 is hidden on a phone", await page.locator("nav[aria-label=Main]").isHidden());
  check("phone tab bar is Home, Rosary, Prayers, Events, More", await page.evaluate(() => {
    const labels = [...document.querySelectorAll("nav[aria-label=Quick] a, nav[aria-label=Quick] button")].map((e) => e.textContent.trim());
    return labels.join() === "Home,Rosary,Prayers,Events,More";
  }));
  check("phone tab labels are always visible", await page.evaluate(() => {
    const labels = [...document.querySelectorAll("nav[aria-label=Quick] a, nav[aria-label=Quick] button")];
    return labels.length === 5 && labels.every((e) => {
      const r = e.getBoundingClientRect();
      return e.textContent.trim().length > 0 && r.width > 0 && getComputedStyle(e).opacity !== "0";
    });
  }));
  await openMore(page);
  check("plain member: phone More has News and Gallery, not Prayers", await page.locator("[data-testid=more-news]").isVisible() && await page.locator("[data-testid=more-gallery]").isVisible() && await page.locator("[data-testid=more-prayers]").count() === 0);
  check("plain member: phone More has no Manage", await page.locator("[data-testid=more-manage]").count() === 0);
  check("plain member: phone More has no Manage divider", await page.locator("[data-testid=more-manage-divider]").count() === 0);
  const newsHref = await page.locator("[data-testid=more-news]").getAttribute("href");
  check("phone More News follows the unit", newsHref === `${PARISH}/news`, newsHref);
  await closeMore(page);
  await c.close();
}
{
  const c = await phone(); const page = await c.newPage();
  await login(page, "ada.mlg", "demo-password-123");
  await page.goto(`${BASE}${PARISH}`);
  await openMore(page);
  check("unit admin: phone More shows Manage after a divider", await page.locator("[data-testid=more-manage]").isVisible() && await page.locator("[data-testid=more-manage-divider]").count() === 1);
  await c.close();
}

// ---------- 2. Higher admin (Ada, diocese) acts on a parish that has its own admin (Chioma) ----------
let albumTitle = `Parish picnic ${stamp}`;
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "ada.mlg", "demo-password-123");
  await page.goto(`${BASE}${PARISH}`);
  check("Manage is a line-2 item for a unit admin", await page.locator("nav[aria-label=Main] [data-testid=nav-manage]").isVisible());
  await openMore(page);
  check("desktop More has Gallery and Prayers, not Manage", await page.locator("[data-testid=more-gallery]").isVisible() && await page.locator("[data-testid=more-prayers]").isVisible() && await page.locator("[data-testid=more-manage]").count() === 0);
  check("desktop More has no Manage divider", await page.locator("[data-testid=more-manage-divider]").count() === 0);
  await closeMore(page);
  await page.locator("button[aria-haspopup=menu][aria-label^='Open your menu']").click();
  await page.waitForSelector("[role=menu][data-open=true]");
  check("Manage shows in the avatar menu for higher admin", await page.locator("[data-testid=menu-manage]").isVisible());
  await page.keyboard.press("Escape");
  // Unit settings
  await page.click("summary:has-text(\"Edit this page's heading\")");
  await page.fill("input[name=tagline]", `Edited by the diocese ${stamp}`);
  await page.click("form:has(input[name=tagline]) button[type=submit]");
  await page.waitForTimeout(1500); await page.reload();
  check("diocese admin edits parish settings", await page.getByText(`Edited by the diocese ${stamp}`).first().isVisible());
  // Gallery album in the parish
  await page.goto(`${BASE}${PARISH}/gallery`);
  await page.click("summary:has-text('New album')");
  await page.fill("#a-title", albumTitle);
  await Promise.all([page.waitForURL(/\/gallery\/[0-9a-f-]{36}/), page.click("button:has-text('Create album')")]);
  check("diocese admin creates a parish album", page.url().includes(`${PARISH}/gallery/`));
  // Event in the parish, with a rich text description pasted as Markdown.
  await page.goto(`${BASE}${PARISH}/events/new`);
  await page.fill("#e-title", `Rosary walk ${stamp}`);
  await page.fill("#e-start", "2027-01-10T16:00");
  const ed = page.locator("[data-testid=rte-description] .ProseMirror");
  await ed.click();
  await page.evaluate(() => {
    const el = document.querySelector("[data-testid=rte-description] .ProseMirror");
    const dt = new DataTransfer();
    dt.setData("text/plain", "## Programme\n\n**Bring** your *rosary* and water.\n\n- Opening prayer\n- Joyful mysteries\n\n1. Walk\n2. Benediction\n\n[Map](https://example.com/map)");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(400);
  const html = await ed.innerHTML();
  check("markdown paste → bold", /<strong>Bring<\/strong>/.test(html));
  check("markdown paste → italics", /<em>rosary<\/em>/.test(html));
  check("markdown paste → bullets", /<ul>/.test(html) && /<ol>/.test(html));
  check("markdown paste → heading", /<h2>Programme<\/h2>/.test(html));
  check("markdown paste → link", /href="https:\/\/example.com\/map"/.test(html));
  check("no raw asterisks after paste", !(await ed.innerText()).includes("**"));
  await shot(page, "03-rich-text-paste");
  await page.click("[data-testid=rte-description] button[aria-label^='Undo']");
  await page.waitForTimeout(200);
  check("undo removes the paste", !(await ed.innerHTML()).includes("<strong>Bring"));
  await page.click("[data-testid=rte-description] button[aria-label^='Redo']");
  await page.waitForTimeout(200);
  check("redo brings it back", (await ed.innerHTML()).includes("<strong>Bring"));
  await Promise.all([page.waitForURL(/\/events\/[0-9a-f-]{36}$/), page.click("form:has(#e-title) button[type=submit]")]);
  const body = await page.locator("main .prose-mlg").first().innerHTML();
  check("saved event renders formatting", body.includes("<strong>Bring</strong>") && body.includes("<li>"));
  check("diocese admin creates a parish event", page.url().includes(`${PARISH}/events/`));
  await c.close();
}

// Scope changes what the diocese gallery shows (parish album is a level below).
{
  const c = await desk(); const page = await c.newPage();
  await page.goto(`${BASE}/aba-diocese/gallery`);
  check("include levels below: parish album visible on diocese gallery", await page.getByText(albumTitle).first().isVisible());
  await page.goto(`${BASE}/aba-diocese/gallery?scope=this`);
  check("only this level: parish album hidden", !(await page.getByText(albumTitle).count()));
  await c.close();
}

// Parish admin cannot manage the diocese above her.
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "chioma", "demo-password-123");
  await page.goto(`${BASE}/aba-diocese/manage`);
  check("parish admin can't manage the diocese", !page.url().endsWith("/manage"));
  await c.close();
}

// ---------- 3. Rosary audio per unit ----------
const wav = "/tmp/mlg-prayer.wav";
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=330:duration=2.5", "-ar", "22050", wav]);
const units = {};
{
  const c = await desk(); const page = await c.newPage();
  for (const [k, p] of [["parish", PARISH], ["deanery", "/aba-diocese/aba-central-deanery"], ["owerri", "/owerri-archdiocese"]]) units[k] = (await api(page, `/api/nav?path=${encodeURIComponent(p)}`)).unit;
  await login(page, "ngozi", "demo-password-123");
  await page.goto(`${BASE}/rosary/record?unit=${units.parish.id}&lang=ig`);
  check("record page targets the parish", (await page.locator("#ru").inputValue()) === units.parish.id);
  await page.selectOption("#rk", "our_father");
  await page.setInputFiles("[data-testid=audio-file]", wav);
  await page.check("input[type=checkbox]:near(:text('I agree'))");
  await page.click("button:has-text('Send recording')");
  await page.waitForSelector("text=sent to the admins of St Michael", { timeout: 15000 });
  check("member uploads Igbo audio for her parish", true);
  await shot(page, "04-record-for-parish");
  // Not allowed for a unit she doesn't belong to.
  const deny = await page.evaluate(async (owerriId) => {
    const fd = new FormData(); fd.append("language", "ig"); fd.append("prayerKey", "our_father"); fd.append("unitId", owerriId); fd.append("consent", "1");
    fd.append("file", new Blob([new Uint8Array(4000)], { type: "audio/webm" }), "x.webm");
    return (await fetch("/api/rosary/audio", { method: "POST", body: fd })).status;
  }, units.owerri.id);
  check("member can't record for another diocese", deny === 403, `status ${deny}`);
  await c.close();
}
{
  // Diocese admin (above the parish admin) reviews it.
  const c = await desk(); const page = await c.newPage();
  await login(page, "ada.mlg", "demo-password-123");
  let ok = false;
  for (let t = 0; t < 30 && !ok; t++) {
    await page.goto(`${BASE}/admin/rosary`);
    const row = page.locator("li:has-text('St Michael'):has(button:has-text('Approve'):not([disabled]))").first();
    if (await row.count()) { await row.locator("button:has-text('Approve')").click(); await page.waitForTimeout(1200); ok = true; }
    else await page.waitForTimeout(1000);
  }
  check("diocese admin approves the parish recording", ok);
  await c.close();
}
{
  const c = await desk(); const page = await c.newPage();
  const b1 = await api(page, `/api/rosary/bundle?lang=ig&unit=${units.parish.id}`);
  check("parish bundle plays the parish voice", b1.audio?.our_father?.unitName?.includes("St Michael"), JSON.stringify(b1.audio?.our_father ?? null));
  const b2 = await api(page, `/api/rosary/bundle?lang=ig&unit=${units.owerri.id}`);
  check("another diocese doesn't get it", !b2.audio?.our_father?.unitName?.includes("St Michael"));
  const b3 = await api(page, `/api/rosary/bundle?lang=ig&unit=${units.deanery.id}`);
  check("the deanery above doesn't get it either", !b3.audio?.our_father?.unitName?.includes("St Michael"));
  // In the player: choose Igbo and go to the Our Father.
  await page.goto(`${BASE}${PARISH}/rosary`);
  check("language chip pulses before a choice", await page.locator(".pick-chip-attn #r-lang").count() === 1);
  await page.selectOption("#r-lang", "ig");
  check("pulse stops once chosen", await page.locator(".pick-chip-attn #r-lang").count() === 0);
  await page.click(".bead-strip [aria-label='Our Father']");
  await page.waitForTimeout(700);
  const playTitle = await page.locator("button[aria-label='Play audio']").count();
  check("parish rosary shows a play button for the parish recording", playTitle === 1);
  await c.close();
}

// ---------- 4. Languages and dialects ----------
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "chiamaka", "lovely-pass-123");
  await page.goto(`${BASE}/admin/rosary`);
  await page.fill("#ln", "Ibo");
  await page.click("button:has-text('Add language')");
  await page.waitForSelector("text=Igbo is already here", { timeout: 8000 });
  check("duplicate language blocked (Ibo = Igbo)", true);
  const dial = `Umuahia${stamp}`;
  await page.fill("#dd", dial);
  check("dialect tag preview", (await page.locator(".dup-ask code").innerText()).startsWith("ig-umuahia"));
  await shot(page, "05-language-duplicate");
  await page.click("button:has-text('Yes, add as a dialect of Igbo')");
  await page.waitForSelector(`text=Igbo (${dial}) added`, { timeout: 8000 });
  check("dialect added under Igbo", true);
  await page.reload();
  check("dialect listed as 'Igbo (…)'", await page.locator(`li.chip:has-text("Igbo (${dial})")`).count() === 1);
  // Same name again is refused.
  await page.selectOption("#dp", "ig"); await page.fill("#dn", dial); await page.click("button:has-text('Add dialect')");
  await page.waitForSelector("text=is already here", { timeout: 8000 });
  check("same dialect can't be added twice", true);
  await page.fill("#ln", "Yorùbá"); await page.click("button:has-text('Add language')");
  await page.waitForSelector("text=Yoruba is already here", { timeout: 8000 });
  check("accented name still matches Yoruba", true);
  await page.goto(`${BASE}/rosary`);
  const opts = await page.locator("#r-lang option").allInnerTexts();
  check("rosary language menu shows the dialect", opts.some((o) => o.includes(`Igbo (${dial})`)));
  await c.close();
}

// ---------- 5. Prayer card swipe (no hint text) + buttons + mobile filter sheet ----------
{
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await c.newPage();
  await page.goto(`${BASE}/rosary`);
  await page.evaluate(() => localStorage.removeItem("mlg-rosary")); await page.reload();
  const label = () => page.locator(".rosary-card p.uppercase").first().innerText();
  const before = await label();
  check("no swipe hint on the prayer card", await page.getByText("Swipe for the next prayer").count() === 0);
  const box = await page.locator(".rosary-card").boundingBox();
  // Touch-style swipe via pointer events (pointerType touch).
  await page.evaluate(({ x, y, w }) => {
    const el = document.querySelector(".rosary-card");
    const ev = (type, cx) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: cx, clientY: y, bubbles: true, isPrimary: true, button: 0 }));
    ev("pointerdown", x + w - 30); for (let i = 1; i <= 8; i++) ev("pointermove", x + w - 30 - i * 30); ev("pointerup", x + w - 270);
  }, { x: box.x, y: box.y + 80, w: box.width });
  await page.waitForTimeout(500);
  const after = await label();
  check("swipe left → next prayer", before !== after, `${before} → ${after}`);
  await page.evaluate(({ x, y }) => {
    const el = document.querySelector(".rosary-card");
    const ev = (type, cx) => el.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: "touch", clientX: cx, clientY: y, bubbles: true, isPrimary: true, button: 0 }));
    ev("pointerdown", x + 30); for (let i = 1; i <= 8; i++) ev("pointermove", x + 30 + i * 30); ev("pointerup", x + 270);
  }, { x: box.x, y: box.y + 80 });
  await page.waitForTimeout(500);
  check("swipe right → back", (await label()) === before);
  await page.click("button:has-text('Next')");
  check("Next button still advances", (await label()) !== before);
  await page.click("button:has-text('Back')");
  check("Back button still returns", (await label()) === before);
  await shot(page, "06-rosary-mobile");
  check("mobile filter trigger is still icon-only", !((await page.locator(".filter-btn").innerText()).trim()));
  await page.click(".filter-btn"); await page.waitForSelector(".filter-panel[data-open=true] .filter-row");
  await shot(page, "07-filter-mobile-sheet");
  await c.close();
}


// ---------- 6. Backup + AI usage: live env super-admin only ----------
{
  await ensureTestAdmins();
  const c = await desk(); const page = await c.newPage();
  await login(page, "chiamaka", "lovely-pass-123");
  await page.goto(`${BASE}/admin`);
  check("env super sees AI in the admin nav", await page.locator("nav[aria-label=Admin] a[href='/admin/ai']").count() === 1);
  const aiOk = await page.request.get(`${BASE}/admin/ai`);
  check("env super can open /admin/ai", aiOk.status() === 200 && (await aiOk.text()).includes("AI usage"), String(aiOk.status()));
  await page.goto(`${BASE}/admin/ai`);
  check("env super sees the AI usage heading", await page.getByRole("heading", { name: "AI usage" }).count() === 1);
  await page.goto(`${BASE}/admin/settings`);
  check("env super sees Backups on settings", await page.getByRole("heading", { name: "Backups" }).count() === 1);
  await c.close();
}
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "amina.nat", "demo-password-123");
  await page.goto(`${BASE}/admin`);
  check("national admin is in the admin area", page.url().includes("/admin") && await page.locator("nav[aria-label=Admin]").count() === 1);
  check("national admin has no AI nav item", await page.locator("nav[aria-label=Admin] a[href='/admin/ai']").count() === 0);
  check("national admin dashboard has no backup form", await page.getByText("Record backup").count() === 0);
  const ai = await page.request.get(`${BASE}/admin/ai`);
  check("national admin /admin/ai is 404", ai.status() === 404, String(ai.status()));
  check("national admin /admin/ai body is not the usage page", !(await ai.text()).includes("AI usage") || ai.status() === 404);
  await c.close();
}
{
  const c = await desk(); const page = await c.newPage();
  await login(page, "ex.super", "demo-password-123");
  await page.goto(`${BASE}/admin`);
  check("stale DB super still reaches the dashboard", await page.locator("nav[aria-label=Admin]").count() === 1);
  check("stale DB super has no AI nav item", await page.locator("nav[aria-label=Admin] a[href='/admin/ai']").count() === 0);
  const ai = await page.request.get(`${BASE}/admin/ai`);
  check("stale DB super /admin/ai is 404", ai.status() === 404, String(ai.status()));
  await page.goto(`${BASE}/admin/settings`);
  check("stale DB super can open settings", page.url().includes("/admin/settings"));
  check("stale DB super does not see Backups", await page.getByRole("heading", { name: "Backups" }).count() === 0);
  await c.close();
}

await browser.close();
// Tidy: drop the test dialect so reruns don't pile up menu entries (needs DATABASE_URL; skipped otherwise).
if (process.env.DATABASE_URL) {
  try {
    const { default: postgres } = await import("postgres");
    const sql = postgres(process.env.DATABASE_URL, { max: 1 });
    await sql`delete from rosary_languages where code like 'ig-umuahia%' and created_at > now() - interval '1 hour'`;
    await sql.end();
  } catch (e) { console.log("cleanup skipped:", e.message); }
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log("Failed:", failed.map((f) => f.name).join("; ")); process.exit(1); }
