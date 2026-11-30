// Round 8 e2e: Bible (73 books, reader, aliases, selection, copy/share, bookmarks), daily Mass readings
// (calendar, full Douay-Rheims text, notes, USCCB compare link), site search (typo tolerance, references,
// permissions), Bible and Groups on header line 1, the crucifix Rosary icon (nav, phone tab), and the chat edit button + client file-size limit.
// Needs: the app on BASE (+ worker). Start the app with CHAT_MAX_FILE_MB set to check the client limit follows it.
// Usage: DATABASE_URL=... REDIS_URL=... [CHAT_MAX_FILE_MB=..] node scripts/e2e-round8.mjs [baseUrl]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3100";
const DEMO_PW = "demo-password-123";
const MAX_MB = Number(process.env.CHAT_MAX_FILE_MB || 15);
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
const stamp = Date.now().toString(36).slice(-5);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };
async function clearLimits() { const ks = await redis.keys("rl:*"); if (ks.length) await redis.del(...ks); }

// ---------- fixtures ----------
await clearLimits();
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
const [nat] = await sql`select id from units where level = 'national'`;
const [parishUnit] = await sql`select id from units where level = 'parish' limit 1`;
async function user(u) {
  const [r] = await sql`insert into users (username, display_name, birth_year, email, status, password_hash)
    values (${u + stamp}, ${u[0].toUpperCase() + u.slice(1) + " Test"}, 2006, ${u + stamp + "@example.com"}, 'verified', ${ada.password_hash}) returning id, username`;
  await sql`insert into memberships (user_id, unit_id, status, is_primary) values (${r.id}, ${parishUnit.id}, 'approved', true)`;
  return r;
}
const reader = await user("lector"), friend = await user("cantor"), outsider = await user("visitor");
const [grp] = await sql`insert into groups (unit_id, kind, name, description, created_by) values (${nat.id}, 'custom', ${"Psalm Choir " + stamp}, 'We sing the psalms', ${reader.id}) returning id`;
await sql`insert into group_members (group_id, user_id, role, status) values (${grp.id}, ${reader.id}, 'admin', 'active'), (${grp.id}, ${friend.id}, 'member', 'active')`;
const secret = `glockenquartz${stamp}`;
await sql`insert into group_messages (group_id, author_id, body) values (${grp.id}, ${friend.id}, ${`<p>Bring the ${secret} songbook</p>`})`;
const [john316] = await sql`select text from bible_verses where translation = 'dra' and book = 'JHN' and chapter = 3 and verse = 16`;
const [isa6316] = await sql`select text from bible_verses where translation = 'dra' and book = 'ISA' and chapter = 63 and verse = 16`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const desktop = { viewport: { width: 1280, height: 860 } };
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function anon(opts = desktop) { const c = await browser.newContext(opts); const p = await c.newPage(); p.on("pageerror", (e) => console.log("  [pageerror]", e.message)); return { c, p }; }
async function session(u, opts = desktop) {
  const c = await browser.newContext({ ...opts, permissions: ["clipboard-read", "clipboard-write"] }); const p = await c.newPage();
  p.on("pageerror", (e) => console.log(`  [pageerror ${u.username}]`, e.message));
  await p.goto(`${BASE}/login`); await p.fill("#identifier", u.username); await p.fill("#password", DEMO_PW);
  await Promise.all([p.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 15000 }), p.click("button[type=submit]:has-text('Sign in')")]);
  return { c, p };
}

try {
  // ---------- 1. Navigation ----------
  {
    const { c, p } = await anon();
    await p.goto(`${BASE}/`);
    const bible = p.locator("[data-testid=header-bible]");
    const groups = p.locator("[data-testid=header-groups]");
    check("header: Bible, Groups and Search on line 1", (await bible.count()) === 1 && (await groups.count()) === 1 && (await p.locator("[data-testid=header-search]").getAttribute("href")) === "/search");
    check("header: order is Bible, Groups, Search", await p.evaluate(() => {
      const ids = [...document.querySelectorAll("[data-testid=header-bible],[data-testid=header-groups],[data-testid=header-search]")].map((e) => e.getAttribute("data-testid"));
      return ids.join() === "header-bible,header-groups,header-search";
    }));
    check("line 2 no longer has Bible or Groups", (await p.locator("nav[aria-label=Main] a[href='/bible'], nav[aria-label=Main] a[href='/groups']").count()) === 0);
    await bible.click(); await p.waitForURL(/\/bible$/);
    check("header: Bible marked current on /bible", (await p.locator("[data-testid=header-bible]").getAttribute("aria-current")) === "page");
    await p.goto(`${BASE}/readings`);
    check("header: Bible marked current on /readings", (await p.locator("[data-testid=header-bible]").getAttribute("aria-current")) === "page");
    await p.goto(`${BASE}/groups`);
    check("header: Groups sends visitors to sign in", p.url().includes("/login") && p.url().includes("next=/groups"));
    await c.close();
    const m = await anon(mobile);
    await m.p.goto(`${BASE}/`);
    await m.p.waitForTimeout(400);
    check("line 2 is hidden on a phone", await m.p.locator("nav[aria-label=Main]").isHidden());
    check("header tools visible on a phone", await m.p.locator("[data-testid=header-bible]").isVisible() && await m.p.locator("[data-testid=header-groups]").isVisible() && await m.p.locator("[data-testid=header-search]").isVisible());
    await m.p.goto(`${BASE}/rosary`);
    await m.p.waitForTimeout(400);
    const rosary = m.p.locator("nav[aria-label=Quick] a[aria-label=Rosary]");
    check("phone tab bar: Rosary tab is current, with crucifix", (await rosary.getAttribute("aria-current")) === "page" && await rosary.isVisible() && await rosary.locator("svg").count() >= 1);
    check("phone tab bar: Rosary tab is current", (await m.p.locator("nav[aria-label=Quick] a[aria-current=page] .tab-label").innerText()).includes("Rosary"));
    await m.c.close();
  }

  // ---------- 2. Bible landing + reader ----------
  {
    const { c, p } = await anon({ ...desktop, permissions: ["clipboard-read", "clipboard-write"] });
    await p.goto(`${BASE}/bible`);
    check("bible: 73 books listed", (await p.locator("[data-testid=book-grid] li").count()) === 73);
    check("bible: Douay names shown as aliases", (await p.getByText("Douay: Tobias").count()) === 1 && (await p.getByText("Douay: 3 Kings").count()) === 1);
    check("bible: 7 deuterocanonical books + Esther and Daniel with Greek additions", (await p.getByText("Deuterocanonical", { exact: true }).count()) === 7 && (await p.getByText("With Greek additions").count()) === 2);
    check("bible: today's readings card", (await p.locator("[data-testid=today-card]").count()) === 1);
    await p.goto(`${BASE}/bible/john/3?v=16`);
    check("reader: chapter title", (await p.locator("[data-testid=chapter-title]").innerText()) === "John 3");
    check("reader: ?v= highlights the verse", (await p.locator("#v16").getAttribute("class")).includes("verse-hl") && (await p.locator("#v16").innerText()).includes(john316.text.slice(0, 30)));
    await p.locator("#v16 [data-testid=verse-num]").click();
    await p.locator("#v17 [data-testid=verse-num]").click();
    check("reader: tap two verses selects a range", (await p.locator("[data-testid=reader-bar] strong").innerText()) === "John 3:16–17");
    check("reader: signed out sees 'Sign in to bookmark'", (await p.getByText("Sign in to bookmark").count()) === 1);
    await p.getByRole("button", { name: "Copy" }).click();
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    check("reader: copy puts text, reference and link on the clipboard", clip.includes(john316.text.slice(0, 30)) && clip.includes("John 3:16–17") && clip.includes("/bible/john/3?v=16-17"));
    await p.evaluate(() => { delete Navigator.prototype.share; });
    await p.getByRole("button", { name: "Share" }).click();
    const clip2 = await p.evaluate(() => navigator.clipboard.readText());
    check("reader: share falls back to copying the link", clip2.endsWith("/bible/john/3?v=16-17"));
    await p.getByTestId("next-chapter").click(); await p.waitForURL(/\/bible\/john\/4$/);
    check("reader: next chapter", true);
    await p.goto(`${BASE}/bible/tobias/3?v=16`);
    check("reader: Douay book names redirect (Tobias → Tobit)", p.url().endsWith("/bible/tobit/3?v=16"));
    await p.goto(`${BASE}/bible/apocalypse`);
    check("reader: Apocalypse → Revelation", p.url().endsWith("/bible/revelation") && (await p.locator(".chapter-grid a").count()) === 22);
    await p.goto(`${BASE}/bible/psalms/23`);
    check("reader: Psalm 23 in modern numbering with the Douay number", (await p.locator("#v1").innerText()).includes("The Lord ruleth me") && (await p.getByText("Douay/Vulgate Psalm 22").count()) === 1);
    await p.goto(`${BASE}/bible/daniel/14`);
    check("reader: Daniel 14 (Bel and the Dragon) present", (await p.locator("#v3").innerText()).includes("Bel"));
    await p.goto(`${BASE}/bible/esther/16`);
    check("reader: Esther 16 (Greek additions) present", (await p.locator("[data-testid=chapter-text] .verse").count()) === 24);
    const r404 = await p.goto(`${BASE}/bible/john/99`);
    check("reader: unknown chapter is 404", r404.status() === 404);
    await c.close();
  }

  // ---------- 3. Bookmarks ----------
  {
    const { c, p } = await session(reader);
    await p.goto(`${BASE}/bible/romans/8`);
    await p.locator("#v28 [data-testid=verse-num]").click();
    await p.getByTestId("bookmark-btn").click();
    await p.getByText("Bookmarked", { exact: true }).first().waitFor({ timeout: 8000 });
    const [bm] = await sql`select * from bible_bookmarks where user_id = ${reader.id}`;
    check("bookmarks: saved", bm && bm.book === "ROM" && bm.chapter === 8 && bm.verse_start === 28 && bm.verse_end === 28);
    await p.goto(`${BASE}/bible/bookmarks`);
    check("bookmarks: listed with text", (await p.locator("[data-testid=bookmark-list] li").count()) === 1 && (await p.locator("[data-testid=bookmark-list]").innerText()).includes("Romans 8:28"));
    await p.getByRole("button", { name: /Remove bookmark Romans 8:28/ }).click();
    await p.waitForFunction(() => !document.querySelector("[data-testid=bookmark-list]"), null, { timeout: 8000 });
    check("bookmarks: removed", (await sql`select 1 from bible_bookmarks where user_id = ${reader.id}`).length === 0);
    // A bookmark is hers alone.
    const [other] = await sql`insert into bible_bookmarks (user_id, book, chapter, verse_start, verse_end) values (${friend.id}, 'JHN', 1, 1, 5) returning id`;
    await p.goto(`${BASE}/bible/bookmarks`);
    check("bookmarks: others' bookmarks not shown", (await p.getByText("John 1:1–5").count()) === 0);
    await sql`delete from bible_bookmarks where id = ${other.id}`;
    await c.close();
  }

  // ---------- 4. Daily readings ----------
  {
    const { c, p } = await anon();
    await p.goto(`${BASE}/readings/2026-11-29`);
    check("readings: First Sunday of Advent", (await p.locator("[data-testid=day-title]").innerText()) === "First Sunday of Advent");
    const readings = p.locator("[data-testid=reading]");
    check("readings: first reading, psalm, second reading and gospel", (await readings.count()) === 4);
    check("readings: exact range for the first reading", (await readings.nth(0).locator(".reading-cite").innerText()) === "Isaiah 63:16–17, 19; 64:2–7");
    const first = await readings.nth(0).innerText();
    check("readings: missalette incipit, flowing prose, no verse numbers, and conclusion",
      first.includes("A reading from the Book of the Prophet Isaiah") && first.includes(isa6316.text.slice(0, 30)) && first.includes("The word of the Lord.") && first.includes("Thanks be to God.") && (await readings.nth(0).locator(".verse-num, .verse").count()) === 0);
    check("readings: psalm response repeated around stanzas", (await p.getByTestId("psalm-r").count()) >= 4 && (await p.getByTestId("psalm").locator(".psalm-line").count()) >= 4);
    check("readings: Gospel acclamation with Alleluia", (await p.getByTestId("acclamation").innerText()).includes("Alleluia, alleluia.") && (await p.getByTestId("acclamation").innerText()).includes("The Gospel of the Lord.") === false);
    check("readings: gospel dialogue and conclusion", (await readings.nth(3).innerText()).includes("A reading from the holy Gospel according to Mark") && (await readings.nth(3).innerText()).includes("The Gospel of the Lord.") && (await readings.nth(3).innerText()).includes("Praise to you, Lord Jesus Christ."));
    check("readings: cycles shown", (await p.getByText(/Sunday cycle B · Weekday cycle I/).count()) === 1);
    const us = p.getByTestId("usccb-link");
    check("readings: small USCCB compare link", (await us.getAttribute("href")) === "https://bible.usccb.org/bible/readings/112926.cfm" && (await us.getAttribute("target")) === "_blank");
    await p.getByTestId("next-day").click(); await p.waitForURL(/2026-11-30$/);
    check("readings: next day (St Andrew)", (await p.locator("[data-testid=day-title]").innerText()).includes("Andrew"));
    await p.getByTestId("readings-date").click();
    await p.getByTestId("calendar-pop").waitFor();
    await p.getByTestId("cal-day-2026-11-28").click(); await p.waitForURL(/2026-11-28$/);
    check("readings: calendar pick navigates", (await p.locator("[data-testid=day-title]").innerText()).length > 0);
    await p.goto(`${BASE}/readings/2026-04-04`);
    check("readings: Easter Vigil readings (7 + epistle + gospel)", (await readings.count()) >= 15);
    await p.goto(`${BASE}/readings/2026-02-26`);
    check("readings: Esther C:12 shown from the Douay's Greek additions, with a note", (await p.getByText("Lectionary: Esther C:12, 14-16, 23-25").count()) === 1 && (await p.getByText(/Greek additions are printed/).count()) === 1);
    check("readings: Lenten acclamation without Alleluia", (await p.getByTestId("acclamation").innerText()).includes("King of endless glory") && !(await p.getByTestId("acclamation").innerText()).includes("Alleluia"));
    await p.goto(`${BASE}/readings/2027-06-05`);
    check("readings: Tobit approximation note", (await p.getByText(/Tobit: the Douay-Rheims follows the longer Latin/).count()) === 1);
    await p.goto(`${BASE}/readings/2027-01-20`);
    check("readings: Nigerian memorial of Bl. Tansi, weekday readings with a note", (await p.locator("[data-testid=day-title]").innerText()).includes("Tansi") && (await readings.count()) >= 3 && (await p.getByText(/readings of the weekday are shown/).count()) === 1);
    await p.goto(`${BASE}/readings/2028-02-06`);
    check("readings: a day without data says so and offers the compare link", (await p.getByTestId("no-readings").count()) === 1 && (await p.getByTestId("usccb-link").count()) === 1);
    const bad = await p.goto(`${BASE}/readings/2026-02-30`);
    check("readings: invalid date is 404", bad.status() === 404);
    await p.goto(`${BASE}/readings?date=2026-12-25`); await p.waitForURL(/2026-12-25$/);
    check("readings: Christmas", (await p.locator("[data-testid=day-title]").innerText()).includes("Nativity"));
    await c.close();
  }

  // ---------- 5. Search ----------
  {
    const { c, p } = await anon();
    await p.goto(`${BASE}/search`);
    await p.fill("[data-testid=search-input]", "mercyful"); await p.click("[data-testid=search-submit]");
    await p.waitForURL(/q=mercyful/);
    check("search: typo corrected automatically", (await p.getByTestId("autocorrected").innerText()).includes("merciful") && (await p.locator("[data-testid=results-bible] [data-testid=search-hit]").count()) > 0);
    await p.goto(`${BASE}/search?q=Owery`);
    check("search: places by similar spelling", (await p.locator("[data-testid=results-places]").innerText()).includes("Owerri"));
    await p.goto(`${BASE}/search?q=mary+leage`);
    check("search: 'Did you mean' when the corrected words find more", (await p.getByTestId("did-you-mean").innerText()).includes("mary league"));
    await p.goto(`${BASE}/search?q=advent+songbook`);
    check("search: no useless suggestion when the correction finds nothing", (await p.getByTestId("did-you-mean").count()) === 0 && (await p.getByTestId("autocorrected").count()) === 0);
    await p.goto(`${BASE}/search?q=John+3:16`);
    await p.getByTestId("reference-hit").click(); await p.waitForURL(/\/bible\/john\/3\?v=16/);
    check("search: a reference goes to the passage", (await p.locator("#v16").getAttribute("class")).includes("verse-hl"));
    await p.goto(`${BASE}/search?q=${secret}`);
    check("search: visitors never see group messages", (await p.getByTestId("results-messages").count()) === 0 && (await p.getByTestId("no-results").count()) === 1);
    await p.goto(`${BASE}/search?q=shepherd&type=bible`);
    check("search: type filter", (await p.locator("[data-testid=search-hit]").count()) === 20 && (await p.locator("a.tab-pill-on").innerText()) === "Bible");
    const ai = await p.request.post(`${BASE}/api/search/answer`, { data: { q: "rosary" } });
    check("search: AI answer API needs sign-in", ai.status() === 401);
    await c.close();
    const R = await session(reader);
    await R.p.goto(`${BASE}/search?q=${secret}`);
    check("search: group members find their messages", (await R.p.locator("[data-testid=results-messages] a").first().getAttribute("href")).startsWith(`/groups/${grp.id}?m=`));
    check("search: no AI button when AI is not configured", (await R.p.getByTestId("ai-ask").count()) === (process.env.REPLICATE_API_TOKEN ? 1 : 0));
    await R.c.close();
    const O = await session(outsider);
    await O.p.goto(`${BASE}/search?q=${secret}`);
    check("search: non-members don't", (await O.p.getByTestId("results-messages").count()) === 0);
    await O.p.goto(`${BASE}/search?q=Psalm+Choir+${stamp}`);
    check("search: signed-in members can find group names", (await O.p.locator("[data-testid=results-groups]").innerText()).includes(`Psalm Choir ${stamp}`));
    await O.c.close();
  }

  // ---------- 6. Chat: edit message, file-size limit from CHAT_MAX_FILE_MB ----------
  {
    const R = await session(reader);
    await R.p.goto(`${BASE}/groups`);
    check("header: Groups marked current when signed in", (await R.p.locator("[data-testid=header-groups]").getAttribute("aria-current")) === "page");
    await R.p.goto(`${BASE}/groups/${grp.id}`);
    await R.p.locator("[data-testid=chat-input]").click();
    await R.p.keyboard.type(`Practice at 5pm ${stamp}`);
    await R.p.click("[data-testid=chat-send]");
    const mine = R.p.locator("[data-testid=chat-message].mine").last();
    await mine.waitFor();
    await mine.hover(); await mine.locator("[data-testid=msg-menu]").click();
    await R.p.getByTestId("edit-msg").click();
    check("chat edit: edit bar with the text in the editor", (await R.p.getByTestId("edit-bar").count()) === 1 && (await R.p.locator("[data-testid=chat-input]").innerText()).includes(`Practice at 5pm ${stamp}`));
    await R.p.locator("[data-testid=chat-input]").click();
    await R.p.keyboard.press("Escape");
    await R.p.getByTestId("edit-bar").waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
    check("chat edit: Esc cancels", (await R.p.getByTestId("edit-bar").count()) === 0 && (await R.p.locator("[data-testid=chat-input]").innerText()).trim() === "");
    await mine.hover(); await mine.locator("[data-testid=msg-menu]").click();
    await R.p.getByTestId("edit-msg").click();
    await R.p.locator("[data-testid=chat-input]").click();
    await R.p.keyboard.press("Control+A"); await R.p.keyboard.type(`Practice at 6pm ${stamp}`);
    await R.p.click("[data-testid=chat-send]");
    await R.p.waitForFunction((s) => [...document.querySelectorAll("[data-testid=chat-message].mine")].some((e) => e.textContent.includes(`Practice at 6pm ${s}`) && e.textContent.includes("edited")), stamp, { timeout: 10000 });
    const [row] = await sql`select body, edited_at from group_messages where group_id = ${grp.id} and author_id = ${reader.id} order by created_at desc limit 1`;
    check("chat edit: saved and marked edited", row.body.includes("6pm") && !!row.edited_at);
    const theirs = R.p.locator("[data-testid=chat-message]:not(.mine)").first();
    await theirs.hover(); await theirs.locator("[data-testid=msg-menu]").click();
    check("chat edit: no Edit on other people's messages", (await R.p.getByTestId("edit-msg").count()) === 0);
    await R.p.keyboard.press("Escape");
    // Client-side size check uses the server's CHAT_MAX_FILE_MB.
    check(`chat files: attach button states the ${MAX_MB} MB limit`, (await R.p.getByRole("button", { name: "Attach files" }).getAttribute("title")).includes(`up to ${MAX_MB} MB`));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "e2e8-"));
    const big = path.join(tmp, "big.pdf");
    fs.writeFileSync(big, Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(Math.ceil((MAX_MB + 0.5) * 1024 * 1024))]));
    const okFile = path.join(tmp, "ok.csv"); fs.writeFileSync(okFile, "a,b\n1,2\n");
    await R.p.setInputFiles("[data-testid=chat-file]", [big]);
    check("chat files: a file over the limit is refused in the browser", (await R.p.locator("p[role=alert]").innerText()).includes(`larger than ${MAX_MB} MB`) && (await R.p.locator(".chat-pending-item").count()) === 0);
    await R.p.setInputFiles("[data-testid=chat-file]", [okFile]);
    check("chat files: a small file is accepted", (await R.p.locator(".chat-pending-item").count()) === 1);
    // Edited message API refuses other people's messages.
    const [fmsg] = await sql`select id from group_messages where group_id = ${grp.id} and author_id = ${friend.id} limit 1`;
    const res = await R.p.request.patch(`${BASE}/api/groups/${grp.id}/messages/${fmsg.id}`, { data: { action: "edit", body: "<p>hacked</p>" }, headers: { origin: BASE } });
    check("chat edit: API refuses editing someone else's message", res.status() === 403);
    await R.c.close();
  }
} catch (e) {
  console.error(e); check("no unexpected errors", false, String(e?.message ?? e).slice(0, 300));
} finally {
  await browser.close();
  await sql`delete from groups where id = ${grp.id}`;
  await sql`delete from users where id in ${sql([reader.id, friend.id, outsider.id])}`;
  await clearLimits();
  await sql.end(); redis.disconnect();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
