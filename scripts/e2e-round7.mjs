// Round 7 e2e: groups and group chat.
// Unit groups (automatic membership), custom groups (create, add, request/approve/decline), chat (rich text,
// attachments with type checks, link previews with SSRF protection, replies, reactions, pins, announcements
// with email by preference, unread counts, polling), permissions for outsiders and media.
// Needs: the app on BASE + the worker (SMTP_HOST=127.0.0.1 SMTP_PORT=1025) + `node scripts/smtp-catcher.mjs`.
// Usage: DATABASE_URL=... REDIS_URL=... MEDIA_DIR=... node scripts/e2e-round7.mjs [baseUrl]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import dns from "node:dns/promises";

const BASE = process.argv[2] ?? "http://localhost:3100";
const CATCHER = process.env.CATCHER ?? "http://localhost:1080";
const DEMO_PW = "demo-password-123"; // fixture users copy ada.mlg's password hash
const MEDIA = process.env.MEDIA_DIR ?? path.join(process.cwd(), "media-data");
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
const stamp = Date.now().toString(36).slice(-5);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mails = async () => (await fetch(`${CATCHER}/messages`)).json();
async function waitFor(fn, ms = 20000, every = 400) { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(every); } return null; }
async function clearLimits() { const ks = await redis.keys("rl:*"); if (ks.length) await redis.del(...ks); }

// ---------- fixtures ----------
await clearLimits(); await fetch(`${CATCHER}/messages`, { method: "DELETE" });
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
const [um] = await sql`select id, path, depth from units where slug = 'umuahia-diocese'`;
const [elsewhere] = await sql`select id from units where level = 'parish' and path not like ${um.path + "%"} limit 1`;
const parishName = `E2E Chat Parish ${stamp}`;
const [parish] = await sql`with n as (select gen_random_uuid() id)
  insert into units (id, level, name, slug, parent_id, path, depth) select n.id, 'parish', ${parishName}, ${"e2e7-" + stamp}, ${um.id}, ${um.path} || n.id || '/', ${um.depth + 1} from n returning id, path`;
async function user(u, unitId) {
  const [r] = await sql`insert into users (username, display_name, birth_year, email, status, password_hash)
    values (${u + stamp}, ${u[0].toUpperCase() + u.slice(1) + " Test"}, 2007, ${u + stamp + "@example.com"}, 'verified', ${ada.password_hash}) returning id, username, email`;
  if (unitId) await sql`insert into memberships (user_id, unit_id, status, is_primary) values (${r.id}, ${unitId}, 'approved', true)`;
  return r;
}
const admin = await user("gadmin", null);
await sql`insert into unit_admins (unit_id, user_id) values (${parish.id}, ${admin.id})`;
const m1 = await user("chioma", parish.id), m2 = await user("nkiru", parish.id), out = await user("outsider", elsewhere.id);
await sql`insert into email_prefs (user_id, group_announcements) values (${m2.id}, 'off')`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "e2e7-"));
const pdf = (() => { const c = "BT /F1 18 Tf 1 0 0 1 60 760 Tm (Choir rota) Tj ET"; const o = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${c.length} >>\nstream\n${c}\nendstream`]; let s = "%PDF-1.4\n"; const off = []; o.forEach((x, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${x}\nendobj\n`; }); const x = s.length; s += `xref\n0 6\n0000000000 65535 f \n${off.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`; return s; })();
fs.writeFileSync(path.join(tmp, "rota.pdf"), pdf, "latin1");
fs.writeFileSync(path.join(tmp, "members.csv"), "name,voice\nChioma,soprano\nNkiru,alto\n");
fs.writeFileSync(path.join(tmp, "fake.docx"), "this is not a word file");
const photo = path.join(process.cwd(), "public", "seed", "statue-bvm.webp");

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const desktop = { viewport: { width: 1280, height: 860 } };
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function session(u, opts = desktop) {
  const c = await browser.newContext(opts); const p = await c.newPage();
  p.on("pageerror", (e) => console.log(`  [pageerror ${u.username}]`, e.message));
  await p.goto(`${BASE}/login`); await p.fill("#identifier", u.username); await p.fill("#password", DEMO_PW);
  await Promise.all([p.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 15000 }), p.click("button[type=submit]:has-text('Sign in')")]);
  return { c, p };
}
const msgs = (p) => p.locator("[data-testid=chat-message]");
async function send(p, text, files = []) {
  await p.locator("[data-testid=chat-input]").click();
  await p.keyboard.type(text);
  if (files.length) await p.setInputFiles("[data-testid=chat-file]", files);
  const before = await msgs(p).count();
  await p.click("[data-testid=chat-send]");
  await p.waitForFunction((n) => document.querySelectorAll("[data-testid=chat-message]").length > n, before, { timeout: 15000 });
}
let unitGroup, choir;

try {
  // ---------- 1. Unit group: automatic ----------
  const A = await session(m1);
  await A.p.goto(`${BASE}/groups`);
  const row = A.p.locator(`a.group-row-link[aria-label^="${parishName}"]`);
  check("unit group appears automatically in My groups", await row.count() === 1);
  [unitGroup] = await sql`select id from groups where unit_id = ${parish.id} and kind = 'unit'`;
  check("exactly one unit group exists for the new unit", !!unitGroup);
  check("ancestor unit groups (diocese) are listed too", await A.p.locator('a.group-row-link[aria-label^="Diocese of Umuahia"]').count() === 1);
  check("Groups entry in the nav is active on /groups", await A.p.locator('.nav-row a[href="/groups"].nav-link-on, .nav-row a[href="/groups"][aria-current=page]').count() >= 1);

  // ---------- 2. Chat: send rich text + files ----------
  await A.p.goto(`${BASE}/groups/${unitGroup.id}`);
  await A.p.waitForSelector("[data-testid=chat-room]");
  check("member can open the unit group chat", (await A.p.textContent("[data-testid=chat-title]"))?.includes(parishName));
  check("members cannot post announcements (no toggle)", await A.p.locator("[data-testid=announce-toggle]").count() === 0);
  await A.p.locator("[data-testid=chat-input]").click();
  await A.p.keyboard.press("Control+b"); await A.p.keyboard.type("Hello sisters"); await A.p.keyboard.press("Control+b"); await A.p.keyboard.type(" from Chioma");
  await A.p.click("[data-testid=chat-send]");
  await A.p.waitForSelector("[data-testid=chat-message] .chat-text strong:has-text('Hello sisters')", { timeout: 15000 });
  check("rich text (bold) is sent and shown", true);
  await send(A.p, "Choir photos and the rota", [photo, path.join(tmp, "rota.pdf"), path.join(tmp, "members.csv")]);
  const last = msgs(A.p).last();
  check("image attachment shows a thumbnail", await last.locator(".chat-image img").count() === 1);
  check("PDF and CSV show as file cards with sizes", (await last.locator("[data-testid=chat-file-card]").count()) === 2 && /KB|B/.test(await last.locator("[data-testid=chat-file-card]").first().innerText()));
  const pdfThumb = await waitFor(async () => (await sql`select thumb_key from group_attachments where group_id = ${unitGroup.id} and kind = 'pdf'`)[0]?.thumb_key);
  check("PDF gets a first-page preview image", !!pdfThumb);
  const [img] = await sql`select key, mime from group_attachments where group_id = ${unitGroup.id} and kind = 'image'`;
  check("images are re-encoded to WebP", img?.mime === "image/webp" && img.key.startsWith(`groups/${unitGroup.id}/`));
  const imgRes = await A.p.request.get(`${BASE}/media/${img.key}`);
  check("members can load the image", imgRes.status() === 200 && imgRes.headers()["cache-control"]?.includes("private"));
  const [csvA] = await sql`select key from group_attachments where group_id = ${unitGroup.id} and kind = 'csv'`;
  const csvRes = await A.p.request.get(`${BASE}/media/${csvA.key}?dl=1`);
  check("non-image files download as attachments", csvRes.status() === 200 && /attachment/.test(csvRes.headers()["content-disposition"] ?? ""));

  // Server-side checks the browser can't bypass.
  const fakeRes = await A.p.request.post(`${BASE}/api/groups/${unitGroup.id}/messages`, { multipart: { body: "<p>x</p>", files: { name: "fake.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: fs.readFileSync(path.join(tmp, "fake.docx")) } }, headers: { origin: BASE } });
  check("a fake .docx is refused by the server (magic bytes)", fakeRes.status() === 415);
  const htmlRes = await A.p.request.post(`${BASE}/api/groups/${unitGroup.id}/messages`, { multipart: { body: "", files: { name: "page.html", mimeType: "text/html", buffer: Buffer.from("<script>alert(1)</script>") } }, headers: { origin: BASE } });
  check("HTML files are refused", htmlRes.status() === 415);
  const annRes = await A.p.request.post(`${BASE}/api/groups/${unitGroup.id}/messages`, { multipart: { body: "<p>I am not an admin</p>", kind: "announcement" }, headers: { origin: BASE } });
  check("API refuses announcements from non-admins", annRes.status() === 403);
  const xss = await A.p.request.post(`${BASE}/api/groups/${unitGroup.id}/messages`, { multipart: { body: `<p>safe<img src=x onerror="window.__x=1"><script>window.__x=1</script></p>` }, headers: { origin: BASE } });
  const xssBody = (await xss.json()).message?.html ?? "";
  check("message HTML is sanitised", xss.status() === 201 && !/onerror|<script|<img/.test(xssBody));
  const csrf = await A.p.request.post(`${BASE}/api/groups/${unitGroup.id}/messages`, { multipart: { body: "<p>csrf</p>" }, headers: { origin: "https://evil.example" } });
  check("cross-site POST is refused", csrf.status() === 403);

  // ---------- 3. Link previews + SSRF ----------
  await send(A.p, "Internal http://127.0.0.1:3100/admin should never preview");
  await send(A.p, "Holy See https://www.vatican.va/content/vatican/en.html");
  // Some sandboxes resolve every name to a fake 198.18.x.x proxy address; the SSRF guard (rightly) refuses those.
  const resolved = await dns.lookup("www.vatican.va").then((r) => r.address).catch(() => "");
  const fakeDns = !resolved || /^(198\.1[89]\.|10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(resolved);
  const okPrev = fakeDns ? null : await waitFor(async () => (await sql`select link_preview from group_messages where group_id = ${unitGroup.id} and body like '%vatican.va%' and link_preview is not null`)[0], 20000);
  if (fakeDns) {
    const refused = await waitFor(async () => (await sql`select ok from link_previews where url like 'https://www.vatican.va%'`)[0], 15000);
    check("external link preview: skipped on this network (DNS gives a non-public address, which the guard refuses)", refused && refused.ok === false, `(${resolved || "no DNS"})`);
  } else check("external link gets a server-side preview", !!okPrev, okPrev ? `(${okPrev.link_preview.title})` : "");
  await sleep(1500);
  const [bad] = await sql`select link_preview from group_messages where group_id = ${unitGroup.id} and body like '%127.0.0.1%'`;
  const [cache] = await sql`select ok from link_previews where url like 'http://127.0.0.1%'`;
  check("internal address is never fetched (SSRF)", bad && bad.link_preview === null && (!cache || cache.ok === false));
  if (okPrev) check("preview card appears in the chat (polling picks it up)", !!(await A.p.waitForSelector("[data-testid=link-preview]", { timeout: 12000 }).catch(() => null)));

  // ---------- 4. Second member: polling, reactions, replies ----------
  const B = await session(m2);
  await B.p.goto(`${BASE}/groups`);
  check("unread badge shows for the other member", Number(await B.p.locator(`a.group-row-link[aria-label^="${parishName}"]`).getAttribute("aria-label").then((s) => /, (\d+) unread/.exec(s ?? "")?.[1] ?? 0)) >= 4);
  await B.p.goto(`${BASE}/groups/${unitGroup.id}`); await B.p.waitForSelector("[data-testid=chat-room]");
  const [{ n: unreadAfter }] = await sql`select count(*)::int n from group_messages m join group_reads r on r.group_id = m.group_id and r.user_id = ${m2.id} where m.group_id = ${unitGroup.id} and m.created_at > r.last_read_at`;
  check("opening the chat marks it read", unreadAfter === 0);
  await send(A.p, "Live message for Nkiru");
  check("new messages arrive without reloading (polling)", !!(await B.p.waitForSelector("[data-testid=chat-message]:has-text('Live message for Nkiru')", { timeout: 12000 }).catch(() => null)));
  const target = B.p.locator("[data-testid=chat-message]:has-text('Live message for Nkiru')");
  await target.locator("[data-testid=msg-menu]").click();
  await B.p.click(".chat-menu button[aria-label='React 🙏']");
  check("reaction shows for the reactor", !!(await target.locator(".chat-react.mine:has-text('🙏')").waitFor({ timeout: 8000 }).then(() => true).catch(() => false)));
  check("reaction reaches the author by polling", !!(await A.p.locator("[data-testid=chat-message]:has-text('Live message for Nkiru') .chat-react:has-text('1')").waitFor({ timeout: 12000 }).then(() => true).catch(() => false)));
  await target.locator("[data-testid=msg-menu]").click();
  await B.p.click(".chat-menu button:has-text('Reply')");
  check("reply bar shows the quoted message", (await B.p.textContent(".chat-reply-bar"))?.includes("Live message for Nkiru"));
  await send(B.p, "Got it, thanks!");
  check("reply shows a quote of the original", await msgs(B.p).last().locator(".chat-quote:has-text('Live message for Nkiru')").count() === 1);
  // Delete own message
  await send(B.p, "Oops wrong group");
  const oops = msgs(B.p).last();
  B.p.once("dialog", (d) => d.accept());
  await oops.locator("[data-testid=msg-menu]").click(); await B.p.click(".chat-menu button:has-text('Delete')");
  check("author can delete her message", !!(await B.p.locator("[data-testid=chat-message]:has-text('This message was deleted.')").waitFor({ timeout: 8000 }).then(() => true).catch(() => false)));
  const pinRes = await B.p.request.patch(`${BASE}/api/groups/${unitGroup.id}/messages/${(await sql`select id from group_messages where group_id = ${unitGroup.id} limit 1`)[0].id}`, { data: { action: "pin" }, headers: { origin: BASE } });
  check("members cannot pin", pinRes.status() === 403);

  // ---------- 5. Admin: announcement + pins ----------
  await fetch(`${CATCHER}/messages`, { method: "DELETE" });
  const C = await session(admin);
  await C.p.goto(`${BASE}/groups/${unitGroup.id}`); await C.p.waitForSelector("[data-testid=chat-room]");
  await C.p.click("[data-testid=announce-toggle]");
  check("announcement mode highlights the composer", await C.p.locator(".chat-composer.is-announce").count() === 1);
  await send(C.p, `Rehearsal moved to 3 pm ${stamp}`);
  check("announcement is highlighted in the chat", await msgs(C.p).last().locator(".chat-announce-head").count() === 1);
  const annMail = await waitFor(async () => (await mails()).find((m) => m.to.includes(m1.email) && m.subject.includes(stamp)), 25000);
  check("announcement emailed to a member (instant)", !!annMail, annMail ? `(${annMail.subject})` : "");
  check("announcement email has a group-announcements unsubscribe", !!annMail && /unsubscribe/i.test(annMail.text ?? annMail.html ?? ""));
  await sleep(1500);
  const all = await mails();
  check("member who turned group announcements off gets no email", !all.some((m) => m.to.includes(m2.email)));
  check("outsiders get no email", !all.some((m) => m.to.includes(out.email)));
  check("the author gets no email", !all.some((m) => m.to.includes(admin.email)));
  const [note] = await sql`select title from notifications where user_id = ${m2.id} and kind = 'group' order by created_at desc limit 1`;
  check("in-app notification for every member (even with email off)", note?.title?.includes(stamp));
  // Pins: 3 allowed, 4th refused.
  const toPin = await msgs(C.p).all();
  let pinned = 0;
  for (const mm of toPin.slice(0, 4)) {
    if (await mm.locator(".chat-bubble .italic").count()) continue;
    await mm.locator("[data-testid=msg-menu]").click();
    const btn = C.p.locator(".chat-menu [data-testid=pin-msg]");
    if (!(await btn.count())) { await C.p.keyboard.press("Escape"); continue; }
    await btn.click(); pinned++; await sleep(500);
    if (pinned === 4) break;
  }
  check("4th pin is refused with a clear message", !!(await C.p.locator(".chat-toast:has-text('Up to 3')").waitFor({ timeout: 6000 }).then(() => true).catch(() => false)));
  const [{ n: pinCount }] = await sql`select count(*)::int n from group_messages where group_id = ${unitGroup.id} and pinned_at is not null`;
  check("exactly 3 messages pinned", pinCount === 3);
  check("pinned bar shows for members", !!(await B.p.locator("[data-testid=pinned-bar]:has-text('of 3')").waitFor({ timeout: 12000 }).then(() => true).catch(() => false)));

  // ---------- 6. Outsider ----------
  const D = await session(out);
  await D.p.goto(`${BASE}/groups/${unitGroup.id}`);
  check("outsider sees a join screen, not the messages", await D.p.locator("[data-testid=chat-room]").count() === 0 && (await D.p.content()).includes("Only members can read"));
  check("outsider API read is refused", (await D.p.request.get(`${BASE}/api/groups/${unitGroup.id}/messages`)).status() === 403);
  check("outsider cannot load group files", (await D.p.request.get(`${BASE}/media/${img.key}`)).status() === 404);
  const anon = await (await browser.newContext()).request.get(`${BASE}/media/${img.key}`);
  check("anonymous visitors cannot load group files", anon.status() === 404);

  // ---------- 7. Custom group: create, add, request, approve, decline ----------
  await C.p.goto(`${BASE}/groups/new?unit=${parish.id}`);
  await C.p.fill("#name", `Choir ${stamp}`); await C.p.fill("#description", "Sopranos and altos of the parish");
  await Promise.all([C.p.waitForURL(/\/info\?created=1/, { timeout: 15000 }), C.p.click("button:has-text('Create group')")]);
  [choir] = await sql`select id from groups where name = ${"Choir " + stamp}`;
  check("admin creates a custom group and becomes its admin", !!choir && (await sql`select role from group_members where group_id = ${choir.id} and user_id = ${admin.id}`)[0]?.role === "admin");
  await C.p.fill("#username", m1.username); await C.p.click("form:has(#username) button[type=submit]");
  await C.p.waitForSelector("text=added", { timeout: 10000 });
  check("admin adds a member by username", (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${m1.id}`)[0]?.status === "active");
  const nonAdminCreate = await A.p.goto(`${BASE}/groups/new`);
  check("members can't open the create page", A.p.url().endsWith("/groups") || nonAdminCreate?.status() !== 200);

  await D.p.goto(`${BASE}/groups?tab=discover&q=${encodeURIComponent("Choir " + stamp)}`);
  check("verified members can discover other units' groups", await D.p.locator(`a.group-row-link[aria-label^="Choir ${stamp}"]`).count() === 1);
  await D.p.click("[data-testid=join-group]");
  await D.p.waitForSelector("text=Requested", { timeout: 10000 });
  check("join request is pending", (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${out.id}`)[0]?.status === "pending");
  const reqNote = await waitFor(async () => (await sql`select 1 from notifications where user_id = ${admin.id} and title like ${"%asked to join%"}`)[0], 5000);
  check("group admins are notified of the request", !!reqNote);
  // Search tolerates a typo (pg_trgm).
  await D.p.goto(`${BASE}/groups?tab=discover&q=${encodeURIComponent("Choir " + stamp.slice(0, -1))}`);
  check("group search tolerates partial names", await D.p.locator(`a.group-row-link[aria-label^="Choir ${stamp}"]`).count() === 1);

  await B.p.goto(`${BASE}/groups/${choir.id}/info`);
  await B.p.fill("#note", "I sing alto"); await B.p.click("button:has-text('Ask to join')");
  await B.p.waitForSelector("text=Request waiting", { timeout: 10000 });

  await C.p.goto(`${BASE}/groups/${choir.id}/info`);
  const outRow = C.p.locator("[data-testid=requests] li", { hasText: out.username });
  await outRow.locator("[data-testid=approve-request]").click();
  await waitFor(async () => (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${out.id}`)[0]?.status === "active", 8000);
  check("admin approves a request", (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${out.id}`)[0]?.status === "active");
  check("requester is notified of approval", !!(await sql`select 1 from notifications where user_id = ${out.id} and title like 'Welcome to%'`)[0]);
  await C.p.reload();
  check("request note is shown to admins", (await C.p.locator("[data-testid=requests]").innerText()).includes("I sing alto"));
  await C.p.locator("[data-testid=requests] li", { hasText: m2.username }).locator("[data-testid=decline-request]").click();
  await waitFor(async () => (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${m2.id}`)[0]?.status === "declined", 8000);
  check("admin declines a request and she is notified", (await sql`select status from group_members where group_id = ${choir.id} and user_id = ${m2.id}`)[0]?.status === "declined"
    && !!(await sql`select 1 from notifications where user_id = ${m2.id} and title like '%was declined'`)[0]);
  await D.p.goto(`${BASE}/groups/${choir.id}`);
  check("approved member can open the custom group chat", !!(await D.p.waitForSelector("[data-testid=chat-room]", { timeout: 10000 }).catch(() => null)));
  await B.p.goto(`${BASE}/groups/${choir.id}`);
  check("declined member still can't read it", await B.p.locator("[data-testid=chat-room]").count() === 0);

  // ---------- 8. Mobile layout ----------
  const M = await session(m1, mobile);
  await M.p.goto(`${BASE}/groups/${unitGroup.id}`); await M.p.waitForSelector("[data-testid=chat-room]"); await sleep(600);
  const fit = await M.p.evaluate(() => ({ w: document.documentElement.scrollWidth, vw: window.innerWidth, composer: document.querySelector(".chat-composer").getBoundingClientRect().bottom, nav: document.querySelector("nav[aria-label=Quick]")?.getBoundingClientRect().top ?? innerHeight }));
  check("mobile chat has no horizontal overflow", fit.w <= fit.vw, `(${fit.w}/${fit.vw})`);
  check("mobile composer sits above the tab bar", fit.composer <= fit.nav + 1, `(${Math.round(fit.composer)} <= ${Math.round(fit.nav)})`);
  await M.p.goto(`${BASE}/groups`); await sleep(400);
  check("mobile group list has no horizontal overflow", await M.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await M.c.close();
  await A.c.close(); await B.c.close(); await C.c.close(); await D.c.close();
} catch (e) {
  console.error(e); check("no unexpected errors", false, e.message);
} finally {
  // ---------- cleanup ----------
  const ids = [admin, m1, m2, out].map((u) => u.id);
  // Local storage keeps a ".type" file beside each object; remove both, then the group folders.
  for (const g of await sql`select id from groups where unit_id = ${parish.id}`) fs.rmSync(path.join(MEDIA, "groups", g.id), { recursive: true, force: true });
  await sql`delete from users where id = any(${ids})`;
  await sql`delete from units where id = ${parish.id}`; // its groups, messages, members, reads go with it
  await sql`delete from link_previews where url like 'http://127.0.0.1%' or url like 'https://www.vatican.va%'`;
  fs.rmSync(tmp, { recursive: true, force: true });
  await browser.close(); redis.disconnect(); await sql.end();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) { console.log("Failed:", failed.map((f) => f.name).join("; ")); process.exitCode = 1; }
}
