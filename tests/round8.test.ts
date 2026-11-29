import fs from "node:fs";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { db, schema, sql } from "@/db";
import { and, eq, inArray } from "drizzle-orm";
import { BOOKS, DEUTEROCANONICAL, findBook, vulgatePsalm, BOOK_BY_CODE } from "@/lib/bible/books";
import { parseReference, splitAlternatives } from "@/lib/bible/reference";
import { segmentVerses } from "@/lib/bible/server";
import { liturgicalDay, easter, adventStart, shiftDate, CALENDARS } from "@/lib/liturgy/calendar";
import { readingsFor, usccbUrl } from "@/lib/liturgy/readings";
import { search, suggest, typesFor } from "@/lib/search";
import { refreshSearchTerms } from "@/seed/content";
import { RESERVED_SLUGS } from "@/lib/permissions";
import { splitUnitPath } from "@/lib/nav";
import type { Viewer } from "@/lib/auth";

const text = async (ref: string) => {
  const r = parseReference(ref);
  if (!r) throw new Error(`unparsed ${ref}`);
  const rows = (await Promise.all(r.segments.map((s) => segmentVerses("dra", s)))).flat();
  return rows.map((x) => x.text).join(" ");
};

describe("the 73-book Catholic canon", () => {
  it("has 73 books: 46 Old Testament, 27 New Testament", () => {
    expect(BOOKS).toHaveLength(73);
    expect(BOOKS.filter((b) => b.testament === "OT")).toHaveLength(46);
    expect(BOOKS.filter((b) => b.testament === "NT")).toHaveLength(27);
    expect(new Set(BOOKS.map((b) => b.code)).size).toBe(73);
    expect(new Set(BOOKS.map((b) => b.slug)).size).toBe(73);
  });
  it("includes the seven deuterocanonical books and the Greek parts of Esther and Daniel", () => {
    expect(DEUTEROCANONICAL.sort()).toEqual(["1MA", "2MA", "BAR", "JDT", "SIR", "TOB", "WIS"].sort());
    expect(BOOK_BY_CODE.get("EST")!.deutero).toBe("parts");
    expect(BOOK_BY_CODE.get("DAN")!.deutero).toBe("parts");
  });
  it("uses modern names, with Douay names as aliases (modern names win on clashes)", () => {
    const cases: [string, string][] = [
      ["Tobias", "TOB"], ["Josue", "JOS"], ["1 Paralipomenon", "1CH"], ["3 Kings", "1KI"], ["1 Kings", "1KI"], ["1 Samuel", "1SA"], ["1 Kingdoms", "1SA"],
      ["Apocalypse", "REV"], ["Ecclesiasticus", "SIR"], ["Canticle of Canticles", "SNG"], ["Abdias", "OBA"], ["Osee", "HOS"], ["Sophonias", "ZEP"],
      ["1 Esdras", "EZR"], ["2 Esdras", "NEH"], ["Isaias", "ISA"], ["Malachias", "MAL"], ["1 Machabees", "1MA"], ["I Kings", "1KI"], ["jn", "JHN"],
    ];
    for (const [n, code] of cases) expect(findBook(n)?.code, n).toBe(code);
    expect(vulgatePsalm(23)).toBe("22");
    expect(vulgatePsalm(51)).toBe("50");
    expect(vulgatePsalm(116)).toBe("114–115");
  });
});

describe("Douay-Rheims text in the database", () => {
  it("has all 73 books with text in every chapter", async () => {
    const books = await db.select().from(schema.bibleBooks).where(eq(schema.bibleBooks.translation, "dra"));
    expect(books).toHaveLength(73);
    const rows = await sql<{ book: string; chapters: number }[]>`select book, count(distinct chapter)::int chapters from bible_verses where translation = 'dra' group by book`;
    expect(rows).toHaveLength(73);
    for (const b of books) expect(rows.find((r) => r.book === b.code)?.chapters, b.code).toBe(b.chapters);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int n from bible_verses where translation = 'dra'`;
    expect(n).toBeGreaterThan(35000);
  });
  it("includes the Greek additions to Esther (10:4–16:24) and Daniel (3:24–90, 13, 14)", async () => {
    expect(await text("Esther 10:4")).toMatch(/Mardochai said: God hath done these things/);
    expect(await text("Esther 16:24")).toMatch(/every province and city/);
    expect(await text("Esther C:12")).toMatch(/Queen Esther also/);
    expect(await text("Dan 3:24")).toMatch(/walked in the midst of the flame/);
    expect(await text("Dan 3:52")).toMatch(/Blessed art thou, O Lord the God of our fathers/);
    expect(await text("Dan 3:90")).toMatch(/religious, bless the Lord/);
    expect(await text("Dan 13:1")).toMatch(/Joakim/);
    expect(await text("Dan 14:1")).toMatch(/Astyages/);
    expect(await text("Dan 14:3")).toMatch(/idol called Bel/);
  });
  it("stores modern (NABRE) verse numbers, keeping the Douay number", async () => {
    expect(await text("Ps 23:1")).toMatch(/The Lord ruleth me/);
    expect(await text("Ps 51:3")).toMatch(/Have mercy on me, O God/);
    expect(await text("Ps 10:1")).toMatch(/Why, O Lord, hast thou retired afar off/);
    expect(await text("Ps 116:10")).toMatch(/I have believed, therefore have I spoken/);
    expect(await text("Mic 5:1")).toMatch(/BETHLEHEM/i);
    expect(await text("Mal 3:23")).toMatch(/Elias the prophet/);
    expect(await text("Joel 3:1")).toMatch(/pour out my spirit/);
    expect(await text("Jonah 2:1")).toMatch(/great fish/);
    expect(await text("Dan 6:1")).toMatch(/Darius the Mede/);
    expect(await text("Sir 51:12")).toMatch(/give thanks/);
    const [row] = await db.select().from(schema.bibleVerses).where(and(eq(schema.bibleVerses.translation, "dra"), eq(schema.bibleVerses.book, "PSA"), eq(schema.bibleVerses.chapter, 23), eq(schema.bibleVerses.verse, 1)));
    expect(row.native).toBe("22:1");
  });
  it("finds every verse of a range even where the Douay joins verses", async () => {
    // 3 John 15 is part of verse 14 in the Douay.
    expect(await text("3 John 15")).toMatch(/Peace be to thee/);
  });
});

describe("lectionary citations", () => {
  it("parses ranges, half verses, cross-chapter ranges, Esther letters and alternatives", () => {
    const p = (s: string) => parseReference(s)!.segments.map((x) => [x.book, x.c1, x.v1, x.c2, x.v2]);
    expect(p("Isa 63:16b-17, 19b; 64:2-7")).toEqual([["ISA", 63, 16, 63, 17], ["ISA", 63, 19, 63, 19], ["ISA", 64, 2, 64, 7]]);
    expect(p("Baruch 3:9-15, 32-4:4")).toEqual([["BAR", 3, 9, 3, 15], ["BAR", 3, 32, 4, 4]]);
    expect(p("Luke 22:14—23:56")).toEqual([["LUK", 22, 14, 23, 56]]);
    expect(p("3 John 5-8")).toEqual([["3JN", 1, 5, 1, 8]]);
    expect(p("Esther C:12, 14-16")).toEqual([["EST", 14, 1, 14, 1], ["EST", 14, 3, 14, 5]]);
    expect(p("Ps 34:2-3, 19 and 23")).toEqual([["PSA", 34, 2, 34, 3], ["PSA", 34, 19, 34, 19], ["PSA", 34, 23, 34, 23]]);
    expect(p("Rev 11:19A; 12:1-6A, 10AB")).toEqual([["REV", 11, 19, 11, 19], ["REV", 12, 1, 12, 6], ["REV", 12, 10, 12, 10]]);
    expect(parseReference("Isa 63:16b-17")!.segments[0].partial).toEqual(["63:16"]);
    expect(splitAlternatives("Matt 4:12-23 or 4:12-17")).toEqual(["Matt 4:12-23", "Matt 4:12-17"]);
    expect(parseReference("Song of Songs 2:8-14")!.label).toBe("Song of Songs 2:8–14");
    expect(parseReference("not a reference")).toBeNull();
  });
  it("links to the USCCB page for the same date", () => expect(usccbUrl("2026-11-29")).toBe("https://bible.usccb.org/bible/readings/112926.cfm"));
});

describe("liturgical calendar", () => {
  it("computes the movable dates", () => {
    expect(easter(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
    expect(easter(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    expect(adventStart(2026).toISOString().slice(0, 10)).toBe("2026-11-29");
    expect(liturgicalDay("2026-02-18", "nigeria").key).toBe("ASH-WED");
    expect(liturgicalDay("2026-05-24", "nigeria").key).toBe("PENTECOST");
    expect(liturgicalDay("2026-11-22", "nigeria").key).toBe("CHRIST-KING");
  });
  it("follows Nigeria: Epiphany, Ascension and Corpus Christi on Sunday", () => {
    expect(liturgicalDay("2027-01-03", "nigeria").key).toBe("EPIPHANY");
    expect(liturgicalDay("2027-01-06", "general").key).toBe("EPIPHANY");
    expect(liturgicalDay("2026-05-17", "nigeria").key).toBe("ASCENSION");
    expect(liturgicalDay("2026-05-14", "general").key).toBe("ASCENSION");
    expect(CALENDARS.nigeria.nigeria).toBe(true);
  });
  it("keeps the Nigerian memorial of Blessed Cyprian Michael Iwene Tansi (20 January)", () => {
    expect(liturgicalDay("2027-01-20", "nigeria").title).toMatch(/Tansi/);
    expect(liturgicalDay("2027-01-20", "general").title).not.toMatch(/Tansi/);
  });
  it("computes the cycles: Year B and weekday cycle I from Advent 2026", () => {
    const d = liturgicalDay("2026-11-29", "nigeria");
    expect([d.title, d.sundayCycle, d.weekdayCycle]).toEqual(["First Sunday of Advent", "B", "I"]);
    expect(liturgicalDay("2026-06-10", "nigeria").weekdayCycle).toBe("II");
  });
  it("matches the published US calendar for every day of 2026 and 2027 (apart from US-only saints)", () => {
    const US_ONLY = /Kateri|Claver|Brébeuf|Cabrini|Guadalupe|Seton|Neumann/;
    // The published data is inconsistent when the Immaculate Heart meets another obligatory memorial: by the
    // rule (both become optional) it lists 2027-06-05 as a weekday but keeps 2026-06-13 as the memorial.
    const KNOWN = new Set(["2026-06-13", "2027-06-05"]);
    const bad: string[] = [];
    let n = 0;
    for (const y of [2026, 2027]) {
      const file = JSON.parse(fs.readFileSync(`data/lectionary/source/united-states-${y}.json`, "utf8"));
      for (const x of file.days) {
        n++;
        if (US_ONLY.test(x.celebration.title.en) || KNOWN.has(x.date)) continue;
        const d = liturgicalDay(x.date, "us-test");
        const rank = d.rank === "optional-memorial" ? "weekday" : d.rank;
        if (d.title !== x.celebration.title.en || d.color !== x.celebration.color || d.season !== x.season.code || rank !== x.celebration.rank.code) bad.push(`${x.date}: ${d.title} / ${x.celebration.title.en}`);
      }
    }
    expect(n).toBe(730);
    expect(bad).toEqual([]);
  });
});

describe("daily readings", () => {
  it("every day of 2026 and 2027 has readings with Douay-Rheims text for each one", async () => {
    const empty: string[] = [];
    for (let d = "2026-01-01"; d <= "2027-12-31"; d = shiftDate(d, 1)) {
      const r = await readingsFor(d, "nigeria");
      if (r.origin === "none" || !r.readings.some((x) => x.slot === "gospel")) { empty.push(`${d} none`); continue; }
      for (const x of r.readings) for (const t of [x.main, ...x.alts]) if (!t.parts.length || t.parts.some((p) => !p.verses.length)) empty.push(`${d} ${x.citation}`);
    }
    expect(empty).toEqual([]);
  }, 120_000);
  it("shows the four readings on a Sunday, with exact ranges", async () => {
    const r = await readingsFor("2026-11-29", "nigeria");
    expect(r.readings.map((x) => x.slot)).toEqual(["first", "psalm", "second", "alleluia", "gospel"]);
    expect(r.readings[0].main.label).toBe("Isaiah 63:16–17, 19; 64:2–7");
    const v = r.readings[0].main.parts.flatMap((p) => p.verses.map((x) => `${x.chapter}:${x.verse}`));
    expect(v[0]).toBe("63:16");
    expect(v).toContain("64:7");
    expect(v).not.toContain("63:18");
  });
  it("falls back to the weekday readings on the Nigerian memorial", async () => {
    const r = await readingsFor("2027-01-20", "nigeria");
    expect(r.readings.length).toBeGreaterThan(0);
    expect(r.notes.join(" ")).toMatch(/weekday/);
  });
});

// ---------------------------------------------------------------- search permissions
const TAG = `r8${Date.now().toString(36)}`;
const viewer = (u: { id: string }, extra: Partial<Viewer> = {}): Viewer => ({ id: u.id, isSuperAdmin: false, status: "verified", adminPaths: [], adminUnitIds: [], carerUnitIds: [], user: u as never, ...extra });
const ids: { users: string[]; group?: string; post?: string; prayer?: string; nationalPath?: string } = { users: [] };

describe("search: only what the viewer may read", () => {
  beforeAll(async () => {
    const [nat] = await db.select().from(schema.units).where(eq(schema.units.level, "national"));
    ids.nationalPath = nat.path;
    const users = await db.insert(schema.users).values([
      { username: `${TAG}a`, displayName: `Zebedee ${TAG}`, status: "verified" },
      { username: `${TAG}b`, displayName: `Outsider ${TAG}`, status: "verified" },
    ]).returning();
    ids.users = users.map((u) => u.id);
    const [g] = await db.insert(schema.groups).values({ unitId: nat.id, kind: "custom", name: `Choir ${TAG}`, createdBy: users[0].id }).returning();
    ids.group = g.id;
    await db.insert(schema.groupMembers).values({ groupId: g.id, userId: users[0].id, role: "admin", status: "active" });
    await db.insert(schema.groupMessages).values({ groupId: g.id, authorId: users[0].id, body: `<p>Practice the xylophonequartz hymn ${TAG}</p>` });
    const [p] = await db.insert(schema.posts).values({ unitId: nat.id, title: `Draft about marimbaquartz ${TAG}`, body: "secret plans", status: "draft" }).returning();
    ids.post = p.id;
    const [pr] = await db.insert(schema.prayerRequests).values({ unitId: nat.id, authorId: users[0].id, body: `Please pray for my ocarinaquartz exam ${TAG}`, scopeUnitId: nat.id, status: "visible", expiresAt: new Date(Date.now() + 7 * 86400_000) }).returning();
    ids.prayer = pr.id;
    await refreshSearchTerms();
  });
  afterAll(async () => {
    if (ids.group) await db.delete(schema.groups).where(eq(schema.groups.id, ids.group));
    if (ids.post) await db.delete(schema.posts).where(eq(schema.posts.id, ids.post));
    if (ids.prayer) await db.delete(schema.prayerRequests).where(eq(schema.prayerRequests.id, ids.prayer));
    if (ids.users.length) await db.delete(schema.users).where(inArray(schema.users.id, ids.users));
    await refreshSearchTerms();
  });

  it("group messages: members only", async () => {
    const member = await search(viewer({ id: ids.users[0] }), "xylophonequartz");
    expect(member.hits.messages?.map((h) => h.url)).toEqual([expect.stringContaining(`/groups/${ids.group}?m=`)]);
    expect((await search(viewer({ id: ids.users[1] }), "xylophonequartz")).hits.messages).toBeUndefined();
    expect((await search(null, "xylophonequartz")).hits.messages).toBeUndefined();
  });
  it("drafts: only for people who run the unit", async () => {
    expect((await search(null, "marimbaquartz")).hits.news).toBeUndefined();
    expect((await search(viewer({ id: ids.users[1] }), "marimbaquartz")).hits.news).toBeUndefined();
    const admin = await search(viewer({ id: ids.users[1] }, { adminPaths: [ids.nationalPath!] }), "marimbaquartz");
    expect(admin.hits.news?.[0]).toMatchObject({ meta: "Draft" });
  });
  it("prayer requests: signed-in members (the prayer wall is private by default)", async () => {
    expect((await search(null, "ocarinaquartz")).hits.prayers).toBeUndefined();
    expect((await search(viewer({ id: ids.users[1] }), "ocarinaquartz")).hits.prayers?.length).toBe(1);
  });
  it("people: admins only", async () => {
    expect(typesFor(null)).not.toContain("people");
    expect(typesFor(viewer({ id: ids.users[1] }))).not.toContain("people");
    expect(typesFor(viewer({ id: ids.users[1] }, { isSuperAdmin: true }))).toContain("people");
    const r = await search(viewer({ id: ids.users[1] }, { isSuperAdmin: true }), `Zebedee ${TAG}`, { type: "people" });
    expect(r.hits.people?.[0].title).toBe(`Zebedee ${TAG}`);
  });
  it("spelling suggestions never come from private text", async () => {
    expect(String(await suggest("xylophonequarz"))).not.toMatch(/xylophonequartz/);
    expect(String(await suggest("ocarinaquarz"))).not.toMatch(/ocarinaquartz/);
    expect(String(await suggest("marimbaquarz"))).not.toMatch(/marimbaquartz/);
    // ...while public words are suggested.
    expect(await suggest("rosery")).toBe("rosary");
  });
  it("tolerates typos and finds Bible passages by reference", async () => {
    const r = await search(null, "mercyful");
    expect(r.used).toBe("merciful");
    expect(r.hits.bible?.length).toBeGreaterThan(0);
    expect((await search(null, "Owery")).hits.places?.[0].title).toMatch(/Owerri/);
    expect((await search(null, "John 3:16")).reference).toMatchObject({ label: "John 3:16", url: "/bible/john/3?v=16#v16" });
    expect((await search(null, "Tobias 3:16")).reference?.label).toBe("Tobit 3:16");
  });
});

describe("routes", () => {
  it("reserves the new top-level paths so no unit can take them", () => {
    for (const s of ["bible", "readings", "search", "credits"]) {
      expect(RESERVED_SLUGS.has(s), s).toBe(true);
      expect(splitUnitPath(`/${s}`), s).toBeNull();
    }
  });
});
