// Round 6 e2e: email (SMTP via the local catcher) and forgot password.
// Needs: the app on BASE and the worker, both started with SMTP_HOST=localhost SMTP_PORT=1025 (and ALBUM_EMAIL_DELAY_SEC small),
// plus `node scripts/smtp-catcher.mjs` running (HTTP on :1080).
// Usage: DATABASE_URL=... REDIS_URL=... node scripts/e2e-round6.mjs [baseUrl]
import { chromium } from "playwright";
import postgres from "postgres";
import Redis from "ioredis";
import { Queue } from "bullmq";

const BASE = process.argv[2] ?? "http://localhost:3100";
const CATCHER = process.env.CATCHER ?? "http://localhost:1080";
const SUPER = process.env.E2E_SUPER_USER ?? "chiamaka";
const PW = process.env.E2E_SUPER_PASSWORD ?? "lovely-pass-123";
const DEMO_PW = "demo-password-123"; // fixture users copy ada.mlg's password hash
const sql = postgres(process.env.DATABASE_URL, { max: 2 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380", { maxRetriesPerRequest: null });
const queue = new Queue("mlg", { connection: redis });
const stamp = Date.now().toString(36).slice(-5);
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const mails = async () => (await fetch(`${CATCHER}/messages`)).json();
const clearMails = () => fetch(`${CATCHER}/messages`, { method: "DELETE" });
const to = (list, addr) => list.filter((m) => m.to.includes(addr));
async function waitMail(pred, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const l = await mails(); const m = l.find(pred); if (m) return m; await sleep(400); }
  return null;
}
async function clearLimits() { const ks = await redis.keys("rl:*"); if (ks.length) await redis.del(...ks); }

// ---------- fixtures ----------
await clearLimits(); await clearMails();
// Reset limits are per network too (all runs come from the same address): start from a clean hour.
await sql`delete from auth_attempts where created_at > now() - interval '2 hours'`;
const [ada] = await sql`select password_hash from users where username = 'ada.mlg'`;
const [um] = await sql`select id, path from units where slug = 'umuahia-diocese'`;
const [outside] = await sql`select id from units where level = 'parish' and path not like ${um.path + "%"} limit 1`;
const [parish] = await sql`with n as (select gen_random_uuid() id)
  insert into units (id, level, name, slug, parent_id, path, depth) select n.id, 'parish', ${"E2E Parish " + stamp}, ${"e2e6-" + stamp}, ${um.id}, ${um.path} || n.id || '/', 3 from n returning id`;
async function user(u, { email, phone = null, birthYear = 2006, unitId = parish.id, password = true, status = "verified" }) {
  const [r] = await sql`insert into users (username, display_name, birth_year, email, phone, status, password_hash)
    values (${u + stamp}, ${u[0].toUpperCase() + u.slice(1)}, ${birthYear}, ${email}, ${phone}, ${status}, ${password ? ada.password_hash : null}) returning id, username`;
  if (unitId) await sql`insert into memberships (user_id, unit_id, status, is_primary) values (${r.id}, ${unitId}, 'approved', true)`;
  return { ...r, email, phone };
}
const tail = String(Date.now()).slice(-7);
const m1 = await user("chioma", { email: `chioma${stamp}@example.com`, phone: `+234803${tail}`, birthYear: 2006 });
const m2 = await user("bisi", { email: `bisi${stamp}@example.com`, phone: `+234805${tail}`, unitId: outside.id });
const m3 = await user("ifeoma", { email: `ifeoma${stamp}@example.com` });
const m4 = await user("seedy", { email: `seedy${stamp}-seed@beuden.com.ng` });
const m5 = await user("kemi", { email: `kemi${stamp}@example.com` });
const g1 = await user("gloria", { email: null, phone: `+234807${tail}`, birthYear: 2001, password: false }); // Google-only, no email
const admin = await user("umadmin", { email: `umadmin${stamp}@example.com`, unitId: um.id });
await sql`insert into unit_admins (unit_id, user_id) values (${um.id}, ${admin.id})`;
await sql`insert into email_prefs (user_id, news) values (${m3.id}, 'off')`;
await sql`insert into email_prefs (user_id, news) values (${m5.id}, 'digest')`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
async function login(page, id, pw = DEMO_PW) {
  await page.goto(`${BASE}/login`); await page.fill("#identifier", id); await page.fill("#password", pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), page.click("button[type=submit]:has-text('Sign in')")]);
  return !new URL(page.url()).pathname.startsWith("/login");
}

try {
  // ---------- 1. Welcome email on sign-up ----------
  {
    const c = await ctx(); const page = await c.newPage();
    const email = `welcome${stamp}@example.com`;
    await page.goto(`${BASE}/signup`);
    const say = async (v) => { await page.fill("#chat-in", v); await page.keyboard.press("Enter"); await page.waitForTimeout(250); };
    await say("Adaeze"); await say(`adaeze${stamp}`); await say(email); await page.waitForTimeout(200); await say("2005");
    await page.waitForSelector("#sd"); await page.click("button:has-text(\"I'm not sure yet\")");
    await say(PW);
    await page.waitForURL((u) => u.pathname.startsWith("/account"), { timeout: 20000 }).catch(() => {});
    const m = await waitMail((x) => x.to.includes(email));
    check("welcome email arrives for a new account with email", m && /Welcome to the Mary League, Adaeze/.test(m.subject), m?.subject);
    check("welcome email has the Mary hero, logo and a text part", m && m.html.includes("/email/mary-hero-1200.jpg") && m.html.includes("/email/logo-160.png") && m.text.includes(`@adaeze${stamp}`));
    check("welcome email uses absolute APP_URL images", m && [...m.html.matchAll(/<img[^>]+src="([^"]+)"/g)].every((x) => x[1].startsWith("http://localhost:3100/")));
    check("welcome email comes from MAIL_FROM", m && /no-reply@mary\.beuden\.com\.ng/.test(m.from ?? ""), m?.from);
    await c.close();
  }

  // ---------- 2. Forgot password by email, end to end ----------
  {
    const other = await ctx(); const op = await other.newPage();
    check("member signs in on another device first", await login(op, m1.username));
    const c = await ctx(); const page = await c.newPage();
    await page.goto(`${BASE}/login`);
    await page.click("a:has-text('Forgot password?')");
    await page.waitForURL(/\/forgot-password/);
    check("login page links to /forgot-password", page.url().includes("/forgot-password"));
    // Unknown address: same neutral answer, no email.
    await page.fill("#email", `nobody${stamp}@example.com`); await page.click("button:has-text('Send reset link')");
    await page.waitForSelector("[data-testid=email-sent]");
    const neutral1 = await page.textContent("[data-testid=email-sent] [role=status]");
    await page.reload(); await page.fill("#email", m1.email); await page.click("button:has-text('Send reset link')");
    await page.waitForSelector("[data-testid=email-sent]");
    const neutral2 = await page.textContent("[data-testid=email-sent] [role=status]");
    check("neutral message is identical for known and unknown emails", neutral1 && neutral1 === neutral2, neutral1?.slice(0, 50));
    const m = await waitMail((x) => x.to.includes(m1.email) && /Reset your/.test(x.subject));
    check("reset email arrives", !!m);
    await sleep(1000);
    check("no email for an unknown address", (await mails()).every((x) => !x.to.includes(`nobody${stamp}@example.com`)));
    const link = m?.text.match(/http:\/\/localhost:3100\/reset-password\?token=[\w-]+/)?.[0];
    check("reset email contains a reset link", !!link);
    const [row] = await sql`select token_hash, expires_at, used_at from password_resets where user_id = ${m1.id} order by created_at desc limit 1`;
    const mins = (new Date(row.expires_at) - Date.now()) / 60000;
    check("token stored hashed (not the raw token) with 30-60 min expiry", row && !link.includes(row.token_hash) && row.token_hash.length === 64 && mins > 29 && mins <= 60, `${mins.toFixed(1)} min`);
    await page.goto(link);
    check("password fields require 8+ characters in the browser", await page.getAttribute("#password", "minlength") === "8");
    await page.$$eval("#password, #confirm", (els) => els.forEach((e) => e.removeAttribute("minlength")));
    await page.fill("#password", "short"); await page.fill("#confirm", "short"); await page.click("button:has-text('Save new password')");
    await page.waitForSelector("form [role=alert]"); check("same password rules (8+ chars)", /at least 8/.test(await page.textContent("form [role=alert]")));
    await page.fill("#password", "brand-new-pass-1"); await page.fill("#confirm", "brand-new-pass-1");
    await Promise.all([page.waitForURL(/\/account\?reset=1/, { timeout: 15000 }).catch(() => {}), page.click("button:has-text('Save new password')")]);
    check("reset signs her in and lands on /account?reset=1", page.url().includes("/account?reset=1"));
    check("account page confirms the new password", (await page.textContent("main")).includes("Your new password is set"));
    await op.goto(`${BASE}/account`); await op.waitForURL(/\/login/, { timeout: 10000 }).catch(() => {});
    check("other sessions are signed out", op.url().includes("/login"));
    const changed = await waitMail((x) => x.to.includes(m1.email) && /password was changed/.test(x.subject));
    check("password-changed notice is emailed", changed && /reset link/.test(changed.text));
    const p2 = await (await ctx()).newPage(); await p2.goto(link);
    check("the link works only once", await p2.locator("[data-testid=reset-invalid]").count() === 1);
    check("signs in with the new password", await login(p2, m1.email, "brand-new-pass-1"));
    const [log] = await sql`select count(*)::int n from audit_log where actor_id = ${m1.id} and action = 'password.reset.email'`;
    check("reset is written to the audit log", log.n === 1);
    await other.close(); await c.close();
  }

  // ---------- 3. Forgot password by phone + year of birth ----------
  {
    const c = await ctx(); const page = await c.newPage();
    await page.goto(`${BASE}/forgot-password`);
    await page.click("[role=tab]:has-text('Phone')");
    await page.fill("#phone", "12"); await page.click("button:has-text('Continue')");
    check("invalid phone number is caught before the year step", await page.locator("#phone-err").count() === 1);
    await page.fill("#phone", "0" + m1.phone.slice(4)); await page.click("button:has-text('Continue')");
    await page.waitForSelector("#birthYear");
    await page.fill("#birthYear", "1999"); await page.click("button:has-text('Verify and continue')");
    await page.waitForSelector("form [role=alert]");
    const err = await page.textContent("form [role=alert]");
    check("wrong year: neutral error with tries left", /don’t match|don't match/.test(err) && /4 tries left/.test(err), err);
    await page.fill("#birthYear", "2006");
    await Promise.all([page.waitForURL(/\/reset-password/, { timeout: 15000 }).catch(() => {}), page.click("button:has-text('Verify and continue')")]);
    check("phone + correct year opens the new-password form", page.url().includes("/reset-password") && await page.locator("#password").count() === 1);
    const cookies = await c.cookies(); const ck = cookies.find((x) => x.name === "mlg_reset");
    check("phone reset token is an httpOnly cookie that expires in about 10 minutes", ck && ck.httpOnly && (ck.expires * 1000 - Date.now()) / 60000 <= 10.1);
    await page.fill("#password", "phone-pass-123"); await page.fill("#confirm", "phone-pass-123");
    await Promise.all([page.waitForURL(/\/account\?reset=1/, { timeout: 15000 }).catch(() => {}), page.click("button:has-text('Save new password')")]);
    check("phone reset sets the password and signs her in", page.url().includes("/account?reset=1"));
    const n = await waitMail((x) => x.to.includes(m1.email) && /password was changed/.test(x.subject) && /phone number and year of birth/.test(x.text));
    check("phone reset sends the password-changed notice (account has email)", !!n);
    const atts = await sql`select ok from auth_attempts where kind = 'reset-phone' and subject = ${m1.phone}`;
    check("every phone attempt is logged", atts.length === 2 && atts.filter((a) => a.ok).length === 1);
    await c.close();
    // Google-only account (no password, no email) adds a password by phone.
    const g = await ctx(); const gp = await g.newPage();
    await gp.goto(`${BASE}/forgot-password?via=phone`);
    await gp.fill("#phone", g1.phone); await gp.click("button:has-text('Continue')");
    await gp.fill("#birthYear", "2001");
    await Promise.all([gp.waitForURL(/\/reset-password/, { timeout: 15000 }).catch(() => {}), gp.click("button:has-text('Verify and continue')")]);
    check("Google-only account sees the 'as well as Google' hint", (await gp.textContent("main")).includes("as well as Google"));
    await gp.fill("#password", "google-adds-pw1"); await gp.fill("#confirm", "google-adds-pw1");
    await Promise.all([gp.waitForURL(/\/account/, { timeout: 15000 }).catch(() => {}), gp.click("button:has-text('Save new password')")]);
    const g2 = await (await ctx()).newPage();
    check("Google-only account can now sign in with a password", await login(g2, g1.phone, "google-adds-pw1"));
    await g.close();
  }

  // ---------- 4. Phone lockout ----------
  {
    const c = await ctx(); const page = await c.newPage();
    await page.goto(`${BASE}/forgot-password?via=phone`);
    await page.fill("#phone", m2.phone); await page.click("button:has-text('Continue')");
    let last = "";
    for (let i = 0; i < 5; i++) {
      await page.fill("#birthYear", String(1990 + i)); await page.click("button:has-text('Verify and continue')");
      await page.waitForFunction((prev) => { const e = document.querySelector("form [role=alert]"); return e && e.textContent !== prev; }, last, { timeout: 10000 }).catch(() => {});
      last = await page.textContent("form [role=alert]");
    }
    check("5th wrong try announces the pause", /paused/.test(last), last);
    await page.fill("#birthYear", "2006"); await page.click("button:has-text('Verify and continue')");
    await page.waitForFunction((prev) => { const e = document.querySelector("form [role=alert]"); return e && e.textContent !== prev; }, last, { timeout: 10000 }).catch(() => {});
    const locked = await page.textContent("form [role=alert]");
    check("even the right year is refused while locked", /Too many tries/.test(locked) && page.url().includes("/forgot-password"), locked);
    const [cnt] = await sql`select count(*)::int n from auth_attempts where kind = 'reset-phone' and subject = ${m2.phone}`;
    check("locked attempts are logged too", cnt.n === 6, `${cnt.n}`);
    await c.close();
  }

  // ---------- 5. Activity emails reach the right members ----------
  await clearMails();
  const ac = await ctx(); const ap = await ac.newPage();
  check("diocese admin signs in", await login(ap, admin.username));
  const newsTitle = `Umuahia youth rally ${stamp}`;
  {
    await ap.goto(`${BASE}/umuahia-diocese/news/new`);
    await ap.fill("#p-title", newsTitle);
    await ap.locator("[data-testid=rte-body] .ProseMirror").click(); await ap.keyboard.type("All girls are invited to the rally at the cathedral.");
    await Promise.all([ap.waitForURL(/\/news\/[0-9a-f-]{36}$/, { timeout: 20000 }).catch(() => {}), ap.click("button[type=submit]:has-text('Publish')")]);
    const m = await waitMail((x) => x.to.includes(m1.email) && x.subject.includes(newsTitle));
    check("member of a parish below the diocese gets the news email", !!m);
    await sleep(2500);
    const l = await mails();
    check("member outside the diocese gets nothing", to(l, m2.email).length === 0);
    check("member with news set to Off gets nothing", to(l, m3.email).length === 0);
    check("seed account gets nothing", to(l, m4.email).length === 0 && l.every((x) => !x.to.some((t) => t.endsWith("-seed@beuden.com.ng"))));
    check("digest member gets no instant email", to(l, m5.email).length === 0);
    check("the author is not emailed about her own post", to(l, admin.email).length === 0);
    const [dg] = await sql`select count(*)::int n from activity_digest where user_id = ${m5.id} and sent_at is null`;
    check("digest member's item is waiting for the digest", dg.n === 1);
    const [skip] = await sql`select count(*)::int n from email_outbox where "to" = ${m4.email}`;
    check("seed address never even reaches the outbox as sendable", skip.n === 0);
    check("activity email has List-Unsubscribe one-click headers", m && /\/api\/unsubscribe\?t=/.test(m.headers["list-unsubscribe"] ?? "") && /One-Click/.test(m.headers["list-unsubscribe-post"] ?? ""));
    check("activity email shows the unit and links to the post", m && m.html.includes("Diocese of Umuahia") && /\/umuahia-diocese\/news\/[0-9a-f-]{36}/.test(m.html));
    globalThis.__news = m;
  }
  {
    await ap.goto(`${BASE}/umuahia-diocese/events/new`);
    await ap.fill("#e-title", `Marian procession ${stamp}`);
    const d = new Date(Date.now() + 5 * 86400_000 + 3600_000); const local = d.toISOString().slice(0, 10) + "T16:00";
    await ap.fill("#e-start", local); await ap.fill("#e-venue", "Mater Dei Cathedral, Umuahia");
    await Promise.all([ap.waitForURL(/\/events\/[0-9a-f-]{36}$/, { timeout: 20000 }).catch(() => {}), ap.click("button[type=submit]:has-text('Create event')")]);
    const m = await waitMail((x) => x.to.includes(m1.email) && x.subject === `New event: Marian procession ${stamp}`);
    check("new event email arrives with time and venue", m && m.text.includes("16:00") && m.text.includes("Mater Dei Cathedral"));
    // Reminder: an event ~24h away created a while ago.
    const [ev] = await sql`insert into events (unit_id, title, starts_at, created_at, venue) values (${um.id}, ${"Rosary night " + stamp}, now() + interval '24 hours', now() - interval '3 days', 'St Finbarr''s') returning id`;
    await queue.add("email.reminders", {});
    const r = await waitMail((x) => x.to.includes(m1.email) && x.subject === `Tomorrow: Rosary night ${stamp}`);
    check("event reminder goes out the day before", !!r);
    await queue.add("email.reminders", {}); await sleep(2500);
    check("reminder is sent only once", to(await mails(), m1.email).filter((x) => x.subject === `Tomorrow: Rosary night ${stamp}`).length === 1);
    globalThis.__ev = ev.id;
  }
  {
    await queue.add("email.digest", {});
    const d = await waitMail((x) => x.to.includes(m5.email) && /digest/.test(x.subject));
    check("daily digest collects the waiting items", d && d.html.includes(newsTitle));
  }

  // ---------- 6. Unsubscribe ----------
  {
    const m = globalThis.__news;
    const pageUrl = m.html.match(/http:\/\/localhost:3100\/unsubscribe\?t=[^"]+/)?.[0]?.replace(/&amp;/g, "&");
    check("activity email has an unsubscribe link", !!pageUrl);
    const hdr = m.headers["list-unsubscribe"].match(/<([^>]+)>/)[1];
    const getRes = await fetch(hdr, { redirect: "manual" });
    const [p0] = await sql`select news, events from email_prefs where user_id = ${m1.id}`;
    check("GET on the unsubscribe URL changes nothing", getRes.status >= 300 && getRes.status < 400 && (!p0 || p0.news === "instant"));
    const c = await ctx(); const page = await c.newPage();
    await page.goto(pageUrl);
    await page.click("button:has-text('Stop news emails')");
    await page.waitForSelector("[data-testid=unsub-done]");
    const [p1] = await sql`select news, events, all_off from email_prefs where user_id = ${m1.id}`;
    check("unsubscribe page turns news emails off (others unchanged)", p1?.news === "off" && p1.events === "instant" && !p1.all_off);
    // One-click POST (RFC 8058) with an events token from the event email.
    const ev = (await mails()).find((x) => x.to.includes(m1.email) && x.subject.startsWith("New event:"));
    const evUrl = ev.headers["list-unsubscribe"].match(/<([^>]+)>/)[1];
    const post = await fetch(evUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" });
    const [p2] = await sql`select events from email_prefs where user_id = ${m1.id}`;
    check("one-click POST unsubscribes from events", post.status === 200 && p2.events === "off");
    const bad = await fetch(`${BASE}/api/unsubscribe?t=forged.token`, { method: "POST" });
    check("forged tokens are rejected", bad.status === 400);
    await clearMails();
    await ap.goto(`${BASE}/umuahia-diocese/news/new`);
    await ap.fill("#p-title", `Second post ${stamp}`);
    await ap.locator("[data-testid=rte-body] .ProseMirror").click(); await ap.keyboard.type("Another update.");
    await Promise.all([ap.waitForURL(/\/news\/[0-9a-f-]{36}$/, { timeout: 20000 }).catch(() => {}), ap.click("button[type=submit]:has-text('Publish')")]);
    const any = await waitMail((x) => x.subject.includes(`Second post ${stamp}`), 8000);
    await sleep(1500);
    check("after unsubscribing she no longer gets news emails", to(await mails(), m1.email).length === 0, any ? `(others got it: ${any.to})` : "");
    // Preferences UI.
    check("member signs in", await login(page, m1.email, "phone-pass-123"));
    await page.goto(`${BASE}/account#email`);
    await page.check("input[name=albums][value=off]"); await page.check("input[name=news][value=digest]");
    await page.click("button:has-text('Save email preferences')");
    await page.waitForSelector("#email [role=status]");
    const [p3] = await sql`select news, albums from email_prefs where user_id = ${m1.id}`;
    check("account email preferences save", p3.news === "digest" && p3.albums === "off");
    await c.close();
  }

  // ---------- 7. Seed safety ----------
  {
    await clearMails();
    const [seedEvent] = await sql`insert into events (unit_id, title, starts_at, created_at) values (${um.id}, ${"Seed vigil " + stamp}, now() + interval '23 hours', now() - interval '2 days') returning id`;
    await sql`insert into seed_items (key, kind, ref) values (${"e2e6:event:" + stamp}, 'row', ${seedEvent.id})`;
    await queue.add("email.reminders", {}); await sleep(3500);
    check("content created by the seed loader never triggers emails", (await mails()).every((x) => !x.subject.includes(`Seed vigil ${stamp}`)));
    await sql`delete from seed_items where key = ${"e2e6:event:" + stamp}`; await sql`delete from events where id = ${seedEvent.id}`;
    const [seedOutbox] = await sql`select count(*)::int n from email_outbox where "to" like '%-seed@beuden.com.ng' and status <> 'skipped'`;
    check("no seed address was ever sent to", seedOutbox.n === 0);
  }

  // ---------- 8. Admin test email ----------
  {
    const c = await ctx(); const page = await c.newPage();
    check("env super-admin signs in", await login(page, SUPER, PW));
    await page.goto(`${BASE}/admin/settings#email`);
    await page.fill("#test-to", `test${stamp}@example.com`); await page.click("button:has-text('Send test email')");
    const m = await waitMail((x) => x.to.includes(`test${stamp}@example.com`));
    check("test email from admin settings arrives", m && /test email/i.test(m.subject));
    check("settings list the outbox", (await page.textContent("#email")).includes("test"));
    await c.close();
    const c2 = await ctx(); const p2 = await c2.newPage();
    await login(p2, admin.username); await p2.goto(`${BASE}/admin/settings`);
    check("non-super admins don't get the email card", await p2.locator("#test-to").count() === 0);
    await c2.close();
  }
  await ac.close();
} finally {
  // ---------- cleanup ----------
  const ids = [m1, m2, m3, m4, m5, g1, admin].map((u) => u.id);
  await sql`delete from posts where unit_id = ${um.id} and title like ${"%" + stamp}`;
  await sql`delete from events where unit_id = ${um.id} and title like ${"%" + stamp}`;
  await sql`delete from users where id = any(${ids}) or username = ${"adaeze" + stamp}`;
  await sql`delete from units where id = ${parish.id}`;
  await browser.close(); await queue.close(); redis.disconnect(); await sql.end();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) { console.log("Failed:", failed.map((f) => f.name).join("; ")); process.exitCode = 1; }
}
