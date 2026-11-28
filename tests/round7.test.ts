import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { db, schema } from "@/db";
import { eq, inArray } from "drizzle-orm";
import { isPrivateIp, checkUrl, parseMeta, safeGet } from "@/lib/link-preview";
import { detectKind, safeName, prettySize } from "@/lib/chat-files";
import { cleanChat, firstLink } from "@/lib/markdown";
import { simplePdf } from "@/lib/simple-pdf";
import { DEFAULT_PREFS, PREF_KEYS, PREF_LABELS } from "@/lib/mail";
import { activityEmail } from "@/lib/mail/templates";
import { PREF_FOR } from "@/lib/mail/activity";
import { GROUPS, CHATS, SEED_USERS } from "@/seed/demo-data";
import { RESERVED_SLUGS } from "@/lib/permissions";
import { splitUnitPath } from "@/lib/nav";

describe("link previews: SSRF guard", () => {
  it("refuses private, loopback, link-local, CGNAT, multicast and ULA addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "ff02::1"]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "102.89.33.10", "172.32.0.1", "2001:4860:4860::8888"]) expect(isPrivateIp(ip), ip).toBe(false);
    expect(isPrivateIp("not-an-ip")).toBe(true);
  });
  it("only allows http(s) on default ports without credentials", () => {
    expect(checkUrl("https://www.vatican.va/content/en.html")).not.toBeNull();
    expect(checkUrl("http://example.com:80/")).not.toBeNull();
    for (const u of ["ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "http://example.com:8080/", "https://user:pw@example.com/", "http://localhost/", "http://foo.localhost/", "http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "http://printer.local/", "gopher://x"]) {
      expect(checkUrl(u), u).toBeNull();
    }
  });
  it("never connects to an internal host, even by name", async () => {
    expect(await safeGet("http://localhost:3100/", "text/html", 1000)).toBeNull();
    expect(await safeGet("http://127.0.0.1/", "text/html", 1000)).toBeNull();
    expect(await safeGet("http://10.0.0.1/", "text/html", 1000)).toBeNull();
  });
  it("parses Open Graph tags and falls back to <title>", () => {
    const m = parseMeta(`<html><head><title>Fallback</title><meta property="og:title" content="Rosary &amp; Relay"><meta name="description" content="A walk with Mary"><meta property="og:image" content="/img/a.jpg"></head></html>`, "https://example.ng/news/1");
    expect(m).toMatchObject({ title: "Rosary & Relay", description: "A walk with Mary", image: "https://example.ng/img/a.jpg", siteName: "example.ng" });
    expect(parseMeta("<title>Only title</title>", "https://www.x.org/").title).toBe("Only title");
  });
});

describe("chat attachments", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
  it("sniffs the real type from the bytes", () => {
    expect(detectKind("photo.png", png)).toEqual({ kind: "image" });
    expect(detectKind("renamed.pdf", png)).toEqual({ kind: "image" }); // re-encoded as an image anyway
    expect(detectKind("programme.pdf", simplePdf("Camp", ["Day 1"]))).toEqual({ kind: "pdf" });
    expect(detectKind("list.csv", Buffer.from("name,unit\nAda,Umuahia\n"))).toEqual({ kind: "csv" });
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("....word/document.xml....")]);
    expect(detectKind("minutes.docx", zip)).toEqual({ kind: "docx" });
    expect(detectKind("budget.xlsx", Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("..xl/workbook.xml..")]))).toEqual({ kind: "xlsx" });
  });
  it("refuses fakes and other types", () => {
    expect("error" in detectKind("evil.pdf", Buffer.from("<script>alert(1)</script>"))).toBe(true);
    expect("error" in detectKind("macro.docx", Buffer.from("not a zip"))).toBe(true);
    expect("error" in detectKind("page.html", Buffer.from("<html></html>"))).toBe(true);
    expect("error" in detectKind("app.exe", Buffer.from("MZ\x90\x00"))).toBe(true);
    expect("error" in detectKind("bin.csv", Buffer.from([0x41, 0x00, 0x42]))).toBe(true);
    expect("error" in detectKind("empty.png", Buffer.alloc(0))).toBe(true);
    expect("error" in detectKind("huge.pdf", Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(16 * 1024 * 1024)]))).toBe(true);
  });
  it("cleans file names and sizes", () => {
    expect(safeName('../../etc/"passwd"<x>.csv')).not.toMatch(/[/"<>]/);
    expect(safeName("")).toBe("file");
    expect(prettySize(512)).toBe("512 B");
    expect(prettySize(2048)).toBe("2 KB");
    expect(prettySize(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });
});

describe("chat text", () => {
  it("keeps simple formatting and strips everything risky", () => {
    const h = cleanChat(`<h1>Big</h1><p><strong>Hi</strong> <img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a> <a href="https://vatican.va">v</a></p><script>alert(1)</script><table><tr><td>t</td></tr></table>`);
    expect(h).toContain("<strong>Hi</strong>");
    expect(h).not.toMatch(/<img|<script|<h1|<table|javascript:|onerror/);
    expect(h).toContain('href="https://vatican.va"');
    expect(cleanChat("<p></p>")).toBe("");
    expect(cleanChat("<p>a</p><p></p>")).toBe("<p>a</p>");
  });
  it("finds the first link for a preview", () => {
    expect(firstLink('<p>see <a href="https://a.org/x?y=1&amp;z=2">this</a></p>')).toBe("https://a.org/x?y=1&z=2");
    expect(firstLink("<p>plain https://b.ng/page, ok</p>")).toBe("https://b.ng/page");
    expect(firstLink("<p>nothing</p>")).toBeNull();
  });
});

describe("group announcements email", () => {
  it("has its own preference, on by default", () => {
    expect(PREF_KEYS).toContain("groupAnnouncements");
    expect(DEFAULT_PREFS.groupAnnouncements).toBe("instant");
    expect(PREF_LABELS.groupAnnouncements.label).toMatch(/Group/);
    expect(PREF_FOR.group).toBe("groupAnnouncements");
  });
  it("renders a highlighted announcement email", () => {
    const m = activityEmail("https://mary.example.ng", { name: "Ada", item: { kind: "group", unitName: "Owerri Province Choir", title: "Rehearsal moved", summary: "Now at 3 pm", url: "https://mary.example.ng/groups/1", authorName: "Chinyere Okafor" }, footer: { reason: "r", prefsUrl: "p", unsubscribeUrl: "u" } });
    expect(m.subject).toBe("📣 Owerri Province Choir: Rehearsal moved");
    expect(m.html).toContain("Chinyere Okafor");
    expect(m.text).toContain("Open the group");
  });
});

describe("routes and seed data", () => {
  it("reserves group and future Bible paths", () => {
    for (const s of ["groups", "bible", "readings"]) expect(RESERVED_SLUGS.has(s)).toBe(true);
    expect(splitUnitPath("/groups")).toBeNull();
    expect(splitUnitPath("/groups/abc/info")).toBeNull();
  });
  it("seed chat only uses seed users, valid replies, and at most 3 pins per group", () => {
    const users = new Set(SEED_USERS.map((u) => u.username));
    for (const g of GROUPS) for (const u of [...g.admins, ...g.members, ...(g.pending ?? []).map((p) => p.username)]) expect(users.has(u), u).toBe(true);
    const ids = new Set<string>();
    for (const m of CHATS) {
      expect(users.has(m.by), m.by).toBe(true);
      if (m.replyTo) expect(ids.has(m.replyTo), `${m.id} replies to an earlier message`).toBe(true);
      ids.add(m.id);
    }
    const pins: Record<string, number> = {};
    for (const m of CHATS.filter((x) => x.pin)) pins[m.group] = (pins[m.group] ?? 0) + 1;
    for (const n of Object.values(pins)) expect(n).toBeLessThanOrEqual(3);
  });
});

// ---------- Permissions against the database (temporary units and people, removed afterwards) ----------
describe("group permissions (database)", () => {
  const stamp = Date.now().toString(36);
  const made = { units: [] as string[], users: [] as string[], groups: [] as string[] };
  let prov: typeof schema.units.$inferSelect, parish: typeof schema.units.$inferSelect, other: typeof schema.units.$inferSelect;
  const u: Record<string, typeof schema.users.$inferSelect> = {};
  let lib: typeof import("@/lib/groups");
  let auth: typeof import("@/lib/auth");
  let chat: typeof import("@/lib/chat");

  beforeAll(async () => {
    lib = await import("@/lib/groups"); auth = await import("@/lib/auth"); chat = await import("@/lib/chat");
    const [root] = await db.select().from(schema.units).where(eq(schema.units.level, "national"));
    const mk = async (parent: typeof root, level: "province" | "parish", name: string) => {
      const id = crypto.randomUUID();
      const [x] = await db.insert(schema.units).values({ id, level, name, slug: `t7-${name.toLowerCase().replace(/\W+/g, "-")}-${stamp}`, parentId: parent.id, path: `${parent.path}${id}/`, depth: parent.depth + 1 }).returning();
      made.units.unshift(x.id); return x;
    };
    prov = await mk(root, "province", "Test Province"); parish = await mk(prov, "parish", "Test Parish"); other = await mk(root, "province", "Other Province");
    for (const name of ["admin", "member", "outsider", "lower"]) {
      const [x] = await db.insert(schema.users).values({ username: `t7${name}${stamp}`, displayName: `T7 ${name}`, birthYear: 2008, status: "verified", passwordHash: "x" }).returning();
      u[name] = x; made.users.push(x.id);
    }
    await db.insert(schema.unitAdmins).values({ unitId: prov.id, userId: u.admin.id });
    await db.insert(schema.unitAdmins).values({ unitId: parish.id, userId: u.lower.id });
    await db.insert(schema.memberships).values({ userId: u.member.id, unitId: parish.id, status: "approved", isPrimary: true });
    await db.insert(schema.memberships).values({ userId: u.outsider.id, unitId: other.id, status: "approved", isPrimary: true });
  });
  afterAll(async () => {
    if (made.users.length) await db.delete(schema.users).where(inArray(schema.users.id, made.users));
    for (const id of made.units) await db.delete(schema.units).where(eq(schema.units.id, id));
  });

  it("gives every unit exactly one unit group (backfill / lazy ensure)", async () => {
    await lib.ensureUnitGroups(); await lib.ensureUnitGroups();
    const rows = await db.select().from(schema.groups).where(inArray(schema.groups.unitId, [prov.id, parish.id, other.id]));
    expect(rows.filter((r) => r.kind === "unit")).toHaveLength(3);
  });

  it("unit group membership follows unit membership, including units below", async () => {
    const g = (await lib.getGroup((await lib.unitGroupFor(prov.id))!.id))!;
    const v = async (k: string) => auth.buildActor((await db.select().from(schema.users).where(eq(schema.users.id, u[k].id)))[0]);
    expect((await lib.accessFor(await v("member"), g)).canRead).toBe(true);   // member of the parish below
    expect((await lib.accessFor(await v("lower"), g)).canRead).toBe(true);    // admin of the parish below
    expect((await lib.accessFor(await v("lower"), g)).isAdmin).toBe(false);   // ...but not an admin of the province group
    expect((await lib.accessFor(await v("admin"), g)).isAdmin).toBe(true);
    expect((await lib.accessFor(await v("outsider"), g)).canRead).toBe(false);
    expect(await lib.memberIds(g)).toEqual(expect.arrayContaining([u.member.id, u.lower.id, u.admin.id]));
    // Leaving the unit removes her automatically.
    await db.update(schema.memberships).set({ status: "rejected" }).where(eq(schema.memberships.userId, u.member.id));
    expect((await lib.accessFor(await v("member"), g)).canRead).toBe(false);
    await db.update(schema.memberships).set({ status: "approved" }).where(eq(schema.memberships.userId, u.member.id));
  });

  it("custom groups: only members read; group admins and unit admins above manage; requests stay pending", async () => {
    const [cg] = await db.insert(schema.groups).values({ unitId: parish.id, kind: "custom", name: "Test Choir", createdBy: u.lower.id }).returning();
    made.groups.push(cg.id);
    await db.insert(schema.groupMembers).values([{ groupId: cg.id, userId: u.member.id, role: "member" }, { groupId: cg.id, userId: u.outsider.id, role: "member", status: "pending" }]);
    const g = (await lib.getGroup(cg.id))!;
    const v = async (k: string) => auth.buildActor((await db.select().from(schema.users).where(eq(schema.users.id, u[k].id)))[0]);
    const member = await lib.accessFor(await v("member"), g);
    expect(member).toMatchObject({ canRead: true, isAdmin: false, status: "member" });
    expect(await lib.accessFor(await v("outsider"), g)).toMatchObject({ canRead: false, status: "pending" });
    expect((await lib.accessFor(await v("admin"), g)).isAdmin).toBe(true);  // province admin above the parish
    expect((await lib.accessFor(await v("lower"), g)).isAdmin).toBe(true);  // parish admin
    await db.update(schema.groupMembers).set({ role: "admin" }).where(eq(schema.groupMembers.userId, u.member.id));
    expect((await lib.accessFor(await v("member"), g)).isAdmin).toBe(true);
    expect(await lib.memberIds(g)).toEqual([u.member.id]);
    expect((await lib.memberCounts([g]))[g.id]).toBe(1);
    expect((await lib.searchGroups("Test Choir")).some((x) => x.id === g.id)).toBe(true);
    expect((await lib.searchGroups("Test Chior")).some((x) => x.id === g.id)).toBe(true); // trigram fuzzy match
  });

  it("allows at most 3 pinned messages and counts unread", async () => {
    const gid = made.groups[0];
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await chat.createMessage({ groupId: gid, authorId: u.lower.id, kind: "message", body: `<p>m${i}</p>`, files: [] })).id);
    for (let i = 0; i < 3; i++) expect((await chat.setPinned(gid, ids[i], u.lower.id, true)).ok).toBe(true);
    const fourth = await chat.setPinned(gid, ids[3], u.lower.id, true);
    expect(fourth.ok).toBe(false);
    expect(fourth.error).toMatch(/3/);
    expect(await chat.loadPinned(gid, u.member.id)).toHaveLength(3);
    expect((await lib.unreadCounts(u.member.id, [gid]))[gid]).toBe(4);
    expect((await lib.unreadCounts(u.lower.id, [gid]))[gid] ?? 0).toBe(0); // her own messages
    await lib.markRead(u.member.id, gid);
    expect((await lib.unreadCounts(u.member.id, [gid]))[gid] ?? 0).toBe(0);
    expect(await chat.toggleReaction(ids[0], u.member.id, "🙏")).toBe(true);
    expect(await chat.toggleReaction(ids[0], u.member.id, "💀")).toBe(false);
    const page = await chat.loadPage(gid, u.member.id);
    expect(page.messages.find((m) => m.id === ids[0])?.reactions[0]).toMatchObject({ emoji: "🙏", count: 1, mine: true });
  });
});
