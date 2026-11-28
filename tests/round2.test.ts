import { afterEach, describe, expect, it } from "vitest";
import { dialectTag, displayName, findDuplicateLanguage, languageChain, langKey, suggestLanguageCode, sortForMenu, type LangRow } from "@/lib/languages";
import { buildBeads, buildSequence } from "@/lib/rosary";
import { hrefForPicked, sectionHref, splitUnitPath } from "@/lib/nav";
import { cleanRich, excerpt, renderRich } from "@/lib/markdown";
import { looksLikeMarkdown } from "@/components/RichText";
import { isEnvSuperAdmin, isListedSuperAdmin } from "@/lib/auth";

const LANGS: LangRow[] = [
  { code: "en", name: "English", nativeName: "English", parentCode: null, aliases: ["english"] },
  { code: "ig", name: "Igbo", nativeName: "Asụsụ Igbo", parentCode: null, aliases: ["igbo", "ibo"] },
  { code: "yo", name: "Yoruba", nativeName: "Èdè Yorùbá", parentCode: null, aliases: [] },
  { code: "ig-umuahia", name: "Umuahia", nativeName: null, parentCode: "ig", aliases: ["umuahia"] },
];

describe("languages and dialects", () => {
  it("normalises names", () => { expect(langKey(" Yorùbá ")).toBe("yoruba"); expect(langKey("Igbo language")).toBe("igbo"); });
  it("blocks duplicates by name, ISO code, alias and accents", () => {
    expect(findDuplicateLanguage({ name: "IGBO" }, LANGS)?.code).toBe("ig");
    expect(findDuplicateLanguage({ name: "Ibo" }, LANGS)?.code).toBe("ig");
    expect(findDuplicateLanguage({ name: "Whatever", code: "ibo" }, LANGS)?.code).toBe("ig");
    expect(findDuplicateLanguage({ name: "yorùbá" }, LANGS)?.code).toBe("yo");
    expect(findDuplicateLanguage({ name: "Yor" }, LANGS)?.code).toBe("yo");
    expect(findDuplicateLanguage({ name: "Efik" }, LANGS)).toBeNull();
  });
  it("dialects show appended to their language", () => {
    expect(displayName(LANGS[3], LANGS)).toBe("Igbo (Umuahia)");
    expect(dialectTag("ig", "Abakaliki ")).toBe("ig-abakaliki");
    expect(languageChain("ig-umuahia", LANGS)).toEqual(["ig-umuahia", "ig"]);
    expect(sortForMenu(LANGS).map((l) => l.code)).toEqual(["en", "ig", "ig-umuahia", "yo"]);
  });
  it("suggests ISO codes", () => { expect(suggestLanguageCode("Efik")).toBe("efi"); expect(suggestLanguageCode("Nigerian Pidgin")).toBe("pcm"); });
});

describe("horizontal rosary", () => {
  it("maps every step to exactly one bead", () => {
    const steps = buildSequence("joyful"); const beads = buildBeads(steps);
    const all = beads.flatMap((b) => b.steps).sort((a, b) => a - b);
    expect(all).toEqual(steps.map((_, i) => i));
    expect(beads.filter((b) => b.kind === "hail_mary")).toHaveLength(53);
    expect(beads.filter((b) => b.kind === "our_father")).toHaveLength(6);
    expect(beads[0].kind).toBe("cross");
  });
});

describe("unit-aware nav", () => {
  it("splits unit paths and keeps the section", () => {
    expect(splitUnitPath("/owerri-archdiocese/gallery")).toEqual({ base: "/owerri-archdiocese", section: "gallery" });
    expect(splitUnitPath("/")).toEqual({ base: "/", section: null });
    expect(splitUnitPath("/news/123")).toEqual({ base: "/", section: "news" });
    expect(splitUnitPath("/interests")).toBeNull();
    expect(sectionHref("/", "gallery")).toBe("/gallery");
    expect(hrefForPicked("/aba-diocese/events", "/owerri-archdiocese")).toBe("/owerri-archdiocese/events");
    expect(hrefForPicked("/aba-diocese/news/abc", "/owerri-archdiocese")).toBe("/owerri-archdiocese/news");
    expect(hrefForPicked("/rosary", "/owerri-archdiocese")).toBe("/owerri-archdiocese/rosary");
    expect(hrefForPicked("/account", "/owerri-archdiocese")).toBeNull();
  });
});

describe("rich text", () => {
  it("detects pasted markdown", () => {
    expect(looksLikeMarkdown("**bold** text")).toBe(true);
    expect(looksLikeMarkdown("- one\n- two")).toBe(true);
    expect(looksLikeMarkdown("## Heading")).toBe(true);
    expect(looksLikeMarkdown("Just a sentence. 2*3 = 6")).toBe(false);
  });
  it("renders old markdown and new html the same safe way", () => {
    expect(renderRich("**hi**")).toContain("<strong>hi</strong>");
    expect(renderRich("<p><strong>hi</strong></p>")).toContain("<strong>hi</strong>");
    const dirty = cleanRich('<p onclick="x()">a<script>alert(1)</script></p><img src="javascript:alert(1)">');
    expect(dirty.startsWith("<p>a</p>")).toBe(true);
    expect(dirty).not.toMatch(/script|onclick|javascript/);
    expect(cleanRich("<p></p>")).toBe("");
    expect(cleanRich("<h1>T</h1>")).toBe("<h2>T</h2>");
    expect(excerpt("<h2>Title</h2><p>Hello <strong>there</strong> &amp; you</p>")).toBe("Title Hello there & you");
    expect(excerpt("- one\n- **two**")).toBe("one two");
  });
});

describe("live env super-admin check", () => {
  const prevUser = process.env.SUPER_ADMIN_USERNAME;
  const prevUsers = process.env.SUPER_ADMIN_USERNAMES;
  afterEach(() => {
    if (prevUser === undefined) delete process.env.SUPER_ADMIN_USERNAME; else process.env.SUPER_ADMIN_USERNAME = prevUser;
    if (prevUsers === undefined) delete process.env.SUPER_ADMIN_USERNAMES; else process.env.SUPER_ADMIN_USERNAMES = prevUsers;
  });
  it("matches the current env list, ignoring case and spaces, not a stored flag", () => {
    process.env.SUPER_ADMIN_USERNAME = " Oluebube, Chiamaka ";
    delete process.env.SUPER_ADMIN_USERNAMES;
    expect(isListedSuperAdmin("chiamaka")).toBe(true);
    expect(isEnvSuperAdmin("CHIAMAKA")).toBe(true);
    expect(isEnvSuperAdmin({ username: " Oluebube " })).toBe(true);
    expect(isEnvSuperAdmin({ user: { username: "chiamaka" } })).toBe(true);
    expect(isEnvSuperAdmin("ada.mlg")).toBe(false);
    expect(isEnvSuperAdmin({ user: { username: "ex.super" } })).toBe(false);
  });
  it("picks up SUPER_ADMIN_USERNAMES as well", () => {
    process.env.SUPER_ADMIN_USERNAME = "";
    process.env.SUPER_ADMIN_USERNAMES = "amina.nat";
    expect(isEnvSuperAdmin("amina.nat")).toBe(true);
    expect(isEnvSuperAdmin("chiamaka")).toBe(false);
  });
});
