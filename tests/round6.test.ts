import { describe, expect, it, afterEach } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { activityEmail, digestEmail, passwordChangedEmail, resetLinkEmail, testEmail, welcomeEmail, type Footer } from "@/lib/mail/templates";
import { isSeedEmail, readUnsubscribeToken, unsubscribeToken, DEFAULT_PREFS, PREF_KEYS } from "@/lib/mail";
import { emailResetMinutes, sha256 } from "@/lib/password-reset";
import { POSTS, PHOTO_TEXT } from "@/seed/demo-data";

const APP = "https://mary.example.ng";
const foot = (unsub = true): Footer => ({ reason: "Because.", prefsUrl: `${APP}/account#email`, unsubscribeUrl: unsub ? `${APP}/unsubscribe?t=x` : null });
const imgSrcs = (html: string) => [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);

describe("email templates", () => {
  const all = [
    welcomeEmail(APP, { name: "Ada", username: "ada", pending: true, footer: foot(false) }),
    resetLinkEmail(APP, { name: "Ada", url: `${APP}/reset-password?token=abc`, minutes: 45, footer: foot(false) }),
    passwordChangedEmail(APP, { name: "Ada", when: new Date("2026-11-28T12:00:00Z"), method: "phone", footer: foot(false) }),
    activityEmail(APP, { name: "Ada", item: { kind: "event", unitName: "Umuahia Diocese", title: "Rally <Day>", summary: "Come", url: `${APP}/umuahia/events/1`, startsAt: new Date("2026-12-08T09:00:00Z"), venue: "Cathedral" }, footer: foot() }),
    digestEmail(APP, { name: "Ada", items: [{ kind: "news", unitName: "National", title: "Hello", summary: "", url: `${APP}/news/1` }], footer: foot() }),
    testEmail(APP, { to: "a@b.c", when: new Date(), transport: "SMTP x", footer: foot(false) }),
  ];
  it("renders html + text with only absolute image URLs", () => {
    for (const m of all) {
      expect(m.subject.length).toBeGreaterThan(5);
      expect(m.text.length).toBeGreaterThan(40);
      expect(m.html).toContain("<!doctype html>");
      expect(m.html).toContain("Mary League Girls Association of Nigeria");
      for (const src of imgSrcs(m.html)) expect(src.startsWith(`${APP}/`)).toBe(true);
      expect(m.html).toContain("prefers-color-scheme: dark");
      expect(m.html).toContain("max-width:620px");
    }
  });
  it("welcome uses the Mary hero; activity escapes HTML and shows WAT time", () => {
    expect(all[0].html).toContain(`${APP}/email/mary-hero-1200.jpg`);
    expect(all[3].html).toContain("Rally &lt;Day&gt;");
    expect(all[3].html).toContain("10:00");
    expect(all[3].subject).toBe("New event: Rally <Day>");
  });
  it("activity mail has an unsubscribe link; security mail does not", () => {
    expect(all[3].html).toContain("Unsubscribe");
    expect(all[1].html).not.toContain(">Unsubscribe<");
    expect(all[1].text).toContain(`${APP}/reset-password?token=abc`);
  });
});

describe("seed and tokens", () => {
  const prev = process.env.ALLOW_SEED_EMAILS;
  afterEach(() => { process.env.ALLOW_SEED_EMAILS = prev; });
  it("never emails seed accounts unless allowed", () => {
    delete process.env.ALLOW_SEED_EMAILS;
    expect(isSeedEmail("natadmin-seed@beuden.com.ng")).toBe(true);
    expect(isSeedEmail("NatAdmin-Seed@Beuden.com.ng")).toBe(true);
    expect(isSeedEmail("ada@beuden.com.ng")).toBe(false);
    process.env.ALLOW_SEED_EMAILS = "1";
    expect(isSeedEmail("natadmin-seed@beuden.com.ng")).toBe(false);
  });
  it("unsubscribe tokens round-trip and reject tampering", () => {
    const t = unsubscribeToken("00000000-0000-0000-0000-000000000001", "news");
    expect(readUnsubscribeToken(t)).toMatchObject({ u: "00000000-0000-0000-0000-000000000001", k: "news" });
    expect(readUnsubscribeToken(t.slice(0, -2) + "xx")).toBeNull();
    expect(readUnsubscribeToken("garbage")).toBeNull();
  });
  it("defaults: news/events instant, albums digest; reset window clamped to 30-60", () => {
    expect(DEFAULT_PREFS.news).toBe("instant"); expect(DEFAULT_PREFS.events).toBe("instant"); expect(DEFAULT_PREFS.albums).toBe("digest");
    expect(PREF_KEYS).toHaveLength(7); // round 7 added group announcements
    const prev = process.env.PASSWORD_RESET_MINUTES;
    process.env.PASSWORD_RESET_MINUTES = "500"; expect(emailResetMinutes()).toBe(60);
    process.env.PASSWORD_RESET_MINUTES = "5"; expect(emailResetMinutes()).toBe(30);
    process.env.PASSWORD_RESET_MINUTES = prev;
    expect(sha256("a")).toHaveLength(64);
  });
});

describe("assets", () => {
  it("email images exist", () => {
    for (const f of ["logo-160.png", "mary-hero-1200.jpg", "icon-news.png", "icon-event.png", "icon-album.png", "icon-key.png", "icon-shield.png", "icon-reminder.png", "icon-rosary.png", "icon-clock.png", "icon-pin.png"])
      expect(existsSync(path.join(process.cwd(), "public", "email", f)), f).toBe(true);
  });
  it("the Rosary Relay post uses the association's photo, credited", () => {
    const p = POSTS.find((x) => x.title.startsWith("The Rosary Relay"));
    expect(p?.cover).toBe("rosary-relay");
    expect(PHOTO_TEXT["rosary-relay"]).toBeTruthy();
    expect(existsSync(path.join(process.cwd(), "public", "seed", "rosary-relay.webp"))).toBe(true);
    expect(readFileSync(path.join(process.cwd(), "public", "seed", "CREDITS.md"), "utf8")).toMatch(/rosary-relay\.webp.*Used with permission/);
  });
});
