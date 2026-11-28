import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { validateUsername } from "@/lib/permissions";
import { isListedSuperAdmin } from "@/lib/auth";
import { cleanRich } from "@/lib/markdown";
import { seedDates } from "@/lib/seed-demo";
import { ALBUMS, CARERS, COMMENTS, EVENTS, PAGES, PHOTO_TEXT, POSTS, PRAYERS, SEED_PASSWORD, SEED_USERS, UNIT_SPECS, seedEmail } from "@/seed/demo-data";

const seedDir = path.join(process.cwd(), "public", "seed");
const WAT = (d: Date) => new Date(d.getTime() + 3_600_000);

describe("demo seed accounts", () => {
  it("uses valid, unique usernames and the username-seed email pattern", () => {
    const names = SEED_USERS.map((u) => u.username);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) {
      expect(validateUsername(n)).toBeNull();
      expect(n.length).toBeGreaterThanOrEqual(4);
      expect(seedEmail(n)).toBe(`${n}-seed@beuden.com.ng`);
    }
  });
  it("includes the three required unit admins and the agreed password", () => {
    for (const n of ["natadmin", "owerriadmin", "umuahiaadmin"]) expect(SEED_USERS.find((u) => u.username === n)?.role).toBe("admin");
    expect(SEED_PASSWORD).toBe("P@ssw0rd");
    expect(SEED_USERS.filter((u) => u.role === "member").length).toBeGreaterThanOrEqual(5);
  });
  it("never uses a super-admin username (checked against a sample env list)", () => {
    const prev = process.env.SUPER_ADMIN_USERNAME;
    process.env.SUPER_ADMIN_USERNAME = "oluebube, Chiamaka";
    try { for (const u of SEED_USERS) expect(isListedSuperAdmin(u.username)).toBe(false); } finally { process.env.SUPER_ADMIN_USERNAME = prev; }
  });
  it("gives every admin and member a unit that exists in the plan", () => {
    for (const u of SEED_USERS) expect(UNIT_SPECS[u.unit]).toBeTruthy();
  });
});

describe("demo seed content", () => {
  const unitKeys = new Set(Object.keys(UNIT_SPECS));
  const users = new Set(SEED_USERS.map((u) => u.username));
  it("refers only to known units, authors, events and posts", () => {
    for (const p of POSTS) { expect(unitKeys.has(p.unit)).toBe(true); expect(users.has(p.author)).toBe(true); }
    for (const e of EVENTS) { expect(unitKeys.has(e.unit)).toBe(true); expect(users.has(e.author)).toBe(true); }
    for (const a of ALBUMS) { expect(users.has(a.author)).toBe(true); if (a.event) expect(EVENTS.some((e) => e.id === a.event)).toBe(true); }
    for (const c of COMMENTS) { expect(POSTS.some((p) => p.id === c.post)).toBe(true); expect(users.has(c.author)).toBe(true); }
    for (const p of PRAYERS) expect(users.has(p.author)).toBe(true);
    for (const k of CARERS) expect(unitKeys.has(k.unit)).toBe(true);
  });
  it("has unique ids", () => {
    for (const list of [POSTS, EVENTS, ALBUMS, COMMENTS, PRAYERS, CARERS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
  it("covers national, Owerri province and Umuahia diocese with posts, events, albums and prayers", () => {
    for (const k of ["national", "owerri", "umuahia"] as const) {
      expect(POSTS.some((p) => p.unit === k)).toBe(true);
      expect(EVENTS.some((e) => e.unit === k)).toBe(true);
      expect(ALBUMS.some((a) => a.unit === k)).toBe(true);
      expect(PAGES[k]?.about.body.length).toBeGreaterThan(200);
    }
    expect(PRAYERS.some((p) => p.scope === "national")).toBe(true);
    expect(PRAYERS.some((p) => p.scope === "diocese")).toBe(true);
  });
  it("has both past and upcoming events", () => {
    expect(EVENTS.some((e) => e.inDays < 0)).toBe(true);
    expect(EVENTS.filter((e) => e.inDays > 0).length).toBeGreaterThan(8);
  });
  it("keeps all images on disk, with alt text, and in the credits file", () => {
    const used = new Set([...Object.values(UNIT_SPECS).flatMap((u) => [u.avatar, u.cover ?? ""]), ...POSTS.map((p) => p.cover ?? ""), ...ALBUMS.flatMap((a) => a.photos)].filter(Boolean));
    const credits = readFileSync(path.join(seedDir, "CREDITS.md"), "utf8");
    for (const slug of used) {
      expect(existsSync(path.join(seedDir, `${slug}.webp`)), slug).toBe(true);
      expect(credits.includes(`\`${slug}.webp\``), `credits for ${slug}`).toBe(true);
    }
    for (const a of ALBUMS) for (const s of a.photos) { expect(PHOTO_TEXT[s]?.alt.length, s).toBeGreaterThan(10); }
    expect(credits).toMatch(/CC BY-SA 4\.0/);
  });
  it("survives HTML cleaning without losing its text", () => {
    for (const p of POSTS) expect(cleanRich(p.body).length).toBeGreaterThan(p.body.length * 0.8);
  });
});

describe("seed dates are relative to now (Lagos time)", () => {
  it("puts upcoming events in the future and past events in the past", () => {
    for (const e of EVENTS) {
      const d = seedDates.lagosDate(e.inDays, e.hour, e.weekday);
      if (e.inDays > 0) expect(d.getTime()).toBeGreaterThan(Date.now());
      else expect(d.getTime()).toBeLessThan(Date.now());
    }
  });
  it("lands on the requested weekday and hour in Lagos", () => {
    for (const [dow, name] of [[6, "sat"], [0, "sun"]] as const) {
      for (const days of [5, 20, 48, -14, -35]) {
        const d = seedDates.lagosDate(days, 9, name);
        expect(WAT(d).getUTCDay()).toBe(dow);
        expect(WAT(d).getUTCHours()).toBe(9);
        expect(Math.abs((d.getTime() - Date.now()) / 86_400_000 - days)).toBeLessThan(7);
      }
    }
  });
});
