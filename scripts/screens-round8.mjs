// Round 8 screenshots: Bible home, book, reader with a selection, bookmarks, daily readings (Sunday, notes,
// no data), search (autocorrect, reference, members' messages), compact nav, chat edit + file limit, credits,
// and the admin search-model setting. Uses its own temporary fixture (removed at the end).
// Usage: DATABASE_URL=... REDIS_URL=... [E2E_SUPER_USER=.. E2E_SUPER_PASSWORD=..] node scripts/screens-round8.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = process.argv[3] ?? "/workspace/deliverables/screens-round8";
fs.mkdirSync(OUT, { recursive: true });
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
for (const k of await redis.keys("rl:*")) await redis.del(k);
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STILL = ".reveal,.fade-up,.fade-in{opacity:1!important;transform:none!important;animation:none!important} .chat-actions{transition:none!important}";
const stamp = Date.now().toString(36).slice(-4);

const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
const [nat] = await sql`select id from units where level = 'national'`;
const [parishUnit] = await sql`select id from units where level = 'parish' limit 1`;
async function user(u, name) {
  const [r] = await sql`insert into users (username, display_name, birth_year, email, status, password_hash)
    values (${u + stamp}, ${name}, 2006, ${u + stamp + "@example.com"}, 'verified', ${ada.password_hash}) returning id, username`;
  await sql`insert into memberships (user_id, unit_id, status, is_primary) values (${r.id}, ${parishUnit.id}, 'approved', true)`;
  return r;
}
const me = await user("chinenye", "Chinenye Okafor"), her = await user("ifeoma", "Ifeoma Eze");
const [grp] = await sql`insert into groups (unit_id, kind, name, description, created_by) values (${nat.id}, 'custom', 'Psalm Choir', 'We sing the responsorial psalm on Sundays', ${me.id}) returning id`;
await sql`insert into group_members (group_id, user_id, role, status) values (${grp.id}, ${me.id}, 'admin', 'active'), (${grp.id}, ${her.id}, 'member', 'active')`;
await sql`insert into group_messages (group_id, author_id, body, created_at) values
  (${grp.id}, ${her.id}, '<p>Who has the psalm for the First Sunday of Advent? I can bring the Advent songbook.</p>', now() - interval '20 minutes'),
  (${grp.id}, ${me.id}, '<p>Practice is at 5pm in the parish hall</p>', now() - interval '10 minutes')`;
await sql`insert into bible_bookmarks (user_id, book, chapter, verse_start, verse_end, note) values
  (${me.id}, 'JHN', 3, 16, 17, 'For the youth retreat'), (${me.id}, 'PSA', 23, 1, 4, ''), (${me.id}, 'LUK', 1, 46, 55, 'The Magnificat')`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const TZ = { timezoneId: "Africa/Lagos", locale: "en-GB" };
const sizes = { desktop: { ...TZ, viewport: { width: 1280, height: 860 } }, mobile: { ...TZ, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
async function shot(p, name, full = false) { await p.addStyleTag({ content: STILL }); await sleep(500); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); console.log("  ", name); }
async function login(c, id, pw = "demo-password-123") {
  const p = await c.newPage();
  await p.goto(`${BASE}/login`); await p.fill("#identifier", id); await p.fill("#password", pw);
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }), p.click("button[type=submit]:has-text('Sign in')")]);
  return p;
}

try {
  for (const [size, opts] of Object.entries(sizes)) {
    await sql`update group_messages set body = '<p>Practice is at 5pm in the parish hall</p>', edited_at = null where group_id = ${grp.id} and author_id = ${me.id}`;
    const c = await browser.newContext({ ...opts, permissions: ["clipboard-read", "clipboard-write"] });
    const p = await login(c, me.username);
    await p.goto(`${BASE}/bible`); await shot(p, `01-bible-home-${size}`, size === "desktop");
    await p.goto(`${BASE}/bible/tobit`); await shot(p, `02-book-tobit-${size}`);
    await p.goto(`${BASE}/bible/john/3?v=16`);
    await p.locator("#v16 [data-testid=verse-num]").click(); await p.locator("#v17 [data-testid=verse-num]").click();
    await p.locator("#v14").scrollIntoViewIfNeeded(); await shot(p, `03-reader-selection-${size}`);
    await p.goto(`${BASE}/bible/bookmarks`); await shot(p, `04-bookmarks-${size}`);
    await p.goto(`${BASE}/readings/2026-11-29`); await shot(p, `05-readings-advent-sunday-${size}`);
    if (size === "desktop") await shot(p, `05b-readings-advent-sunday-full-desktop`, true);
    await p.goto(`${BASE}/readings/2026-02-26`); await p.locator(".reading-notes, [data-testid=reading]").first().scrollIntoViewIfNeeded(); await shot(p, `06-readings-esther-notes-${size}`);
    await p.goto(`${BASE}/search?q=mercyful`); await shot(p, `08-search-autocorrect-${size}`);
    await p.goto(`${BASE}/search?q=John+3:16`); await shot(p, `09-search-reference-${size}`);
    await p.goto(`${BASE}/search?q=advent+songbook`); await shot(p, `10-search-members-messages-${size}`);
    await p.goto(`${BASE}/groups/${grp.id}`); await p.waitForSelector("[data-testid=chat-room]");
    const mine = p.locator("[data-testid=chat-message].mine").last();
    await mine.hover(); await mine.locator("[data-testid=msg-menu]").click(); await sleep(300);
    await shot(p, `12a-chat-menu-edit-${size}`);
    await p.getByTestId("edit-msg").click(); await p.locator("[data-testid=chat-input]").click();
    await p.keyboard.press("Control+End"); await p.keyboard.type(" (6pm this week!)");
    await shot(p, `12b-chat-editing-${size}`);
    await p.getByTestId("chat-send").click(); await p.waitForSelector("text=6pm this week"); await sleep(400);
    await shot(p, `12c-chat-edited-${size}`);
    if (size === "desktop") {
      const big = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "s8-")), "parish-bulletin.pdf");
      const mb = Number(process.env.CHAT_MAX_FILE_MB || 15);
      fs.writeFileSync(big, Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(Math.ceil((mb + 1) * 1024 * 1024))]));
      await p.setInputFiles("[data-testid=chat-file]", [big]); await shot(p, `13-chat-file-too-big-desktop`);
    }
    await c.close();
    const a = await browser.newContext(opts); const ap = await a.newPage();
    await ap.goto(`${BASE}/readings/2028-02-06`); await shot(ap, `07-readings-no-data-${size}`);
    await ap.goto(`${BASE}/credits`); await shot(ap, `14-credits-${size}`, size === "desktop");
    if (size === "mobile") { await ap.goto(`${BASE}/readings`); await shot(ap, `11-nav-compact-readings-today-mobile`); }
    await a.close();
  }
  if (process.env.E2E_SUPER_USER) {
    const c = await browser.newContext(sizes.desktop);
    const p = await login(c, process.env.E2E_SUPER_USER, process.env.E2E_SUPER_PASSWORD);
    await p.goto(`${BASE}/admin/settings`); const f = p.locator("input[name=modelSearch]"); await f.scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollBy(0, -200)); await shot(p, `15-admin-search-model-desktop`);
    await c.close();
  }
} finally {
  await browser.close();
  await sql`delete from groups where id = ${grp.id}`;
  await sql`delete from users where id in ${sql([me.id, her.id])}`;
  for (const k of await redis.keys("rl:*")) await redis.del(k);
  await sql.end(); redis.disconnect();
}
