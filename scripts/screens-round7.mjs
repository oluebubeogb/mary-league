// Round 7 screenshots: groups list and discover, chat (desktop + phone), attachments, pins, announcements,
// message menu, lightbox, group info with a join request, new group, join screen, email preference and the
// group announcement email. Needs the demo seed loaded (npm run seed:demo), the app, worker and SMTP catcher.
// Usage: DATABASE_URL=... REDIS_URL=... node scripts/screens-round7.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = process.argv[3] ?? "/workspace/deliverables/screens-round7";
const CATCHER = process.env.CATCHER ?? "http://localhost:1080";
fs.mkdirSync(OUT, { recursive: true });
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
for (const k of await redis.keys("rl:*")) await redis.del(k);
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const G = Object.fromEntries((await sql`select g.id, g.name, g.kind, u.slug from groups g join units u on u.id = g.unit_id`).map((g) => [g.kind === "unit" ? g.slug : g.name, g.id]));
if (!G["Umuahia Youth Camp 2026"]) { console.error("Load the demo seed first: npm run seed:demo"); process.exit(1); }
const STILL = ".reveal,.fade-up,.fade-in{opacity:1!important;transform:none!important;animation:none!important} .chat-actions{transition:none!important}";

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const sizes = { desktop: { viewport: { width: 1280, height: 860 } }, mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
async function shot(p, name, full = false) { await p.addStyleTag({ content: STILL }); await sleep(500); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); console.log("  ", name); }
async function login(c, id, pw = "P@ssw0rd") {
  const p = await c.newPage();
  await p.goto(`${BASE}/login`); await p.fill("#identifier", id); await p.fill("#password", pw);
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }), p.click("button[type=submit]:has-text('Sign in')")]);
  return p;
}
const chat = async (p, id) => { await p.goto(`${BASE}/groups/${id}`); await p.waitForSelector("[data-testid=chat-room]"); await p.mouse.move(5, 5); await sleep(700); };

let fixture;
try {
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts);
    const p = await login(c, "adaeze.k");
    await p.goto(`${BASE}/groups`); await shot(p, `01-groups-mine-${size}`);
    await p.goto(`${BASE}/groups?tab=discover`); await shot(p, `02-groups-discover-${size}`);
    await p.goto(`${BASE}/groups?tab=discover&q=choir`); await shot(p, `03-groups-search-${size}`);
    await chat(p, G["umuahia-diocese"]); await shot(p, `04-chat-diocese-${size}`);
    await chat(p, G["owerri-province"]); await p.evaluate(() => { const el = document.querySelector(".chat-list"); el.scrollTop = 0; }); await sleep(300); await shot(p, `05-chat-announcement-photo-${size}`);
    await chat(p, G["Owerri Province Choir"]); await shot(p, `06-chat-choir-${size}`);
    // Menu on a message
    const target = p.locator("[data-testid=chat-message]").filter({ hasText: "keyboard" });
    await target.locator("[data-testid=msg-menu]").click(); await shot(p, `07-message-menu-${size}`);
    await p.keyboard.press("Escape");
    // Reply + formatting + files in the composer
    await p.locator("[data-testid=chat-message]").filter({ hasText: "Ave Maria" }).first().locator("[data-testid=msg-menu]").click();
    await p.click(".chat-menu button:has-text('Reply')");
    await p.locator("[data-testid=chat-input]").click(); await p.keyboard.type("Yes please! I can lead the ");
    await p.keyboard.press("Control+b"); await p.keyboard.type("alto line"); await p.keyboard.press("Control+b");
    await p.click("button[aria-label=Formatting]");
    await p.setInputFiles("[data-testid=chat-file]", ["public/seed/sister-conducting-choir.webp", "public/seed/CREDITS.md"].slice(0, 1));
    await shot(p, `08-composer-reply-format-attach-${size}`);
    // Lightbox
    await p.goto(`${BASE}/groups/${G["Owerri Province Choir"]}`); await p.waitForSelector(".chat-image"); await p.locator(".chat-image").first().click(); await shot(p, `09-image-lightbox-${size}`);
    await c.close();
  }
  // Camp: PDF, CSV (execs), info with request, admin announcement composer
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts);
    const p = await login(c, "umuahiaadmin");
    await chat(p, G["umuahia-diocese"]); await p.locator("[data-testid=chat-message]").filter({ hasText: "registration is open" }).first().scrollIntoViewIfNeeded(); await sleep(300); await shot(p, `10-chat-pdf-preview-${size}`);
    await chat(p, G["National Executives"]); await shot(p, `11-chat-csv-execs-${size}`);
    await chat(p, G["Umuahia Youth Camp 2026"]);
    await p.click("[data-testid=announce-toggle]"); await p.locator("[data-testid=chat-input]").click(); await p.keyboard.type("Buses leave the cathedral at 7 am sharp on Monday. Wear your uniform!");
    await shot(p, `12-admin-announcement-composer-${size}`);
    await p.goto(`${BASE}/groups/${G["Umuahia Youth Camp 2026"]}/info`); await shot(p, `13-group-info-request-${size}`, size === "desktop");
    await p.goto(`${BASE}/groups/new?unit=`); await shot(p, `14-new-group-${size}`);
    await c.close();
  }
  for (const [size, opts] of Object.entries(sizes)) {
    const c = await browser.newContext(opts);
    const p = await login(c, "kamsi.e");
    await p.goto(`${BASE}/groups/${G["Umuahia Youth Camp 2026"]}`); await shot(p, `15-join-screen-pending-${size}`);
    await p.goto(`${BASE}/groups/${G["National Executives"]}`); await shot(p, `16-join-screen-ask-${size}`);
    await p.goto(`${BASE}/account`); await p.locator("#email").scrollIntoViewIfNeeded(); await sleep(300); await shot(p, `17-email-prefs-group-announcements-${size}`);
    await c.close();
  }
  // A real announcement email (to a temporary member; seed accounts never get email).
  await fetch(`${CATCHER}/messages`, { method: "DELETE" });
  const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
  const [th] = await sql`select id from units where slug = 'st-theresa-parish'`;
  [fixture] = await sql`insert into users (username, display_name, birth_year, email, status, password_hash) values (${"amaka" + Date.now().toString(36).slice(-4)}, 'Amaka Obi', 2009, 'amaka.obi@example.com', 'verified', ${ada.password_hash}) returning id`;
  await sql`insert into memberships (user_id, unit_id, status, is_primary) values (${fixture.id}, ${th.id}, 'approved', true)`;
  {
    const c = await browser.newContext(sizes.desktop);
    const p = await login(c, "owerriadmin");
    await chat(p, G["owerri-province"]);
    await p.click("[data-testid=announce-toggle]"); await p.locator("[data-testid=chat-input]").click();
    await p.keyboard.type("Provincial rally: Saturday 14 February, Umuahia. Each parish brings its banner and 10 girls. Choir rehearsal at 9 am.");
    await p.click("[data-testid=chat-send]"); await sleep(1500);
    await shot(p, `18-announcement-posted-desktop`);
    await c.close();
  }
  let mail = null;
  for (let i = 0; i < 40 && !mail; i++) { mail = (await (await fetch(`${CATCHER}/messages`)).json()).find((m) => m.to.includes("amaka.obi@example.com")); if (!mail) await sleep(500); }
  if (mail) {
    for (const [size, vw] of [["desktop", 900], ["mobile", 390]]) {
      const c = await browser.newContext({ viewport: { width: vw, height: 900 }, deviceScaleFactor: size === "mobile" ? 2 : 1 });
      const p = await c.newPage(); await p.setContent(mail.html, { waitUntil: "networkidle" }); await shot(p, `19-announcement-email-${size}`, true); await c.close();
    }
    console.log("   email subject:", mail.subject);
  } else console.log("   (no announcement email caught)");
} finally {
  if (fixture) {
    await sql`delete from group_messages where body like '%Provincial rally: Saturday 14 February%'`;
    await sql`delete from users where id = ${fixture.id}`;
  }
  await browser.close(); redis.disconnect(); await sql.end();
}
