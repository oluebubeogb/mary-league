import { describe, expect, it } from "vitest";
import { canAppointAdmin, canContribute, canCreateChild, canManageUnit, canRemoveAdmin, childLevel, isMinor, requiresAdmin, slugify, validateSlug, validateUsername, type Actor, type UnitRef } from "@/lib/permissions";

const nat: UnitRef = { id: "n", level: "national", path: "/n/", parentId: null };
const prov: UnitRef = { id: "p", level: "province", path: "/n/p/", parentId: "n" };
const dio: UnitRef = { id: "d", level: "diocese", path: "/n/p/d/", parentId: "p" };
const dean: UnitRef = { id: "e", level: "deanery", path: "/n/p/d/e/", parentId: "d" };
const par: UnitRef = { id: "r", level: "parish", path: "/n/p/d/e/r/", parentId: "e" };
const sta: UnitRef = { id: "s", level: "station", path: "/n/p/d/e/r/s/", parentId: "r" };
const otherDio: UnitRef = { id: "x", level: "diocese", path: "/n/p/x/", parentId: "p" };

const actor = (adminPaths: string[], extra: Partial<Actor> = {}): Actor => ({ id: "u", isSuperAdmin: false, status: "verified", adminPaths, ...extra });
const superA = actor([], { isSuperAdmin: true });

describe("hierarchy", () => {
  it("goes national > province > diocese > deanery > parish > station", () => {
    expect(childLevel("national")).toBe("province");
    expect(childLevel("diocese")).toBe("deanery");
    expect(childLevel("parish")).toBe("station");
    expect(childLevel("station")).toBeNull();
  });
  it("requires an admin for deanery, parish and station only", () => {
    expect(["deanery", "parish", "station"].every((l) => requiresAdmin(l as never))).toBe(true);
    expect(["national", "province", "diocese"].some((l) => requiresAdmin(l as never))).toBe(false);
  });
});

describe("canManageUnit", () => {
  it("lets an admin manage her unit and everything below", () => {
    const a = actor([dio.path]);
    expect(canManageUnit(a, dio)).toBe(true);
    expect(canManageUnit(a, sta)).toBe(true);
    expect(canManageUnit(a, prov)).toBe(false);
    expect(canManageUnit(a, otherDio)).toBe(false);
  });
  it("blocks anonymous and suspended users", () => {
    expect(canManageUnit(null, par)).toBe(false);
    expect(canManageUnit(actor([dio.path], { status: "suspended" }), par)).toBe(false);
    expect(canManageUnit(actor([], { isSuperAdmin: true, status: "suspended" }), par)).toBe(false);
  });
  it("lets the super-admin manage anything", () => expect(canManageUnit(superA, sta)).toBe(true));
});

describe("canAppointAdmin (each level appoints the one below)", () => {
  it("super-admin appoints anywhere, including national", () => {
    expect(canAppointAdmin(superA, nat, 0)).toBe(true);
    expect(canAppointAdmin(superA, prov, 0)).toBe(true);
  });
  it("only the super-admin appoints national admins", () => expect(canAppointAdmin(actor([nat.path]), nat, 0)).toBe(false));
  it("national admin appoints province admins", () => expect(canAppointAdmin(actor([nat.path]), prov, 1)).toBe(true));
  it("province admin appoints diocese admins but not other province's", () => {
    expect(canAppointAdmin(actor([prov.path]), dio, 1)).toBe(true);
    expect(canAppointAdmin(actor(["/n/q/"]), dio, 1)).toBe(false);
  });
  it("a unit's own admin cannot appoint co-admins at her own level", () => expect(canAppointAdmin(actor([dio.path]), dio, 1)).toBe(false));
  it("a grandparent admin cannot skip a staffed level", () => expect(canAppointAdmin(actor([prov.path]), dean, 2)).toBe(false));
  it("a grandparent admin fills the gap when the parent has no admin", () => expect(canAppointAdmin(actor([prov.path]), dean, 0)).toBe(true));
  it("unverified pending users cannot appoint even with a stale admin path", () => {
    expect(canAppointAdmin(actor([dio.path], { status: "suspended" }), dean, 1)).toBe(false);
  });
});

describe("canRemoveAdmin", () => {
  it("never leaves a deanery, parish or station without an admin", () => {
    const r = canRemoveAdmin(actor([dio.path]), dean, 1, 1);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/must always have an admin/);
    expect(canRemoveAdmin(actor([dio.path]), dean, 1, 2).ok).toBe(true);
  });
  it("allows removing the only diocese admin", () => expect(canRemoveAdmin(actor([prov.path]), dio, 1, 1).ok).toBe(true));
});

describe("canCreateChild", () => {
  it("only the super-admin adds provinces and dioceses", () => {
    expect(canCreateChild(actor([nat.path]), nat).ok).toBe(false);
    expect(canCreateChild(actor([prov.path]), prov).ok).toBe(false);
    expect(canCreateChild(superA, prov)).toEqual({ ok: true, level: "diocese" });
  });
  it("diocese admins add deaneries; parish admins add stations", () => {
    expect(canCreateChild(actor([dio.path]), dio)).toEqual({ ok: true, level: "deanery" });
    expect(canCreateChild(actor([par.path]), par)).toEqual({ ok: true, level: "station" });
  });
  it("stations have nothing below", () => expect(canCreateChild(superA, sta).ok).toBe(false));
  it("outsiders can't add units", () => expect(canCreateChild(actor([otherDio.path]), dio).ok).toBe(false));
});

describe("contributing and age", () => {
  it("only verified members contribute", () => {
    expect(canContribute(null)).toBe(false);
    expect(canContribute({ status: "pending" })).toBe(false);
    expect(canContribute({ status: "suspended" })).toBe(false);
    expect(canContribute({ status: "verified" })).toBe(true);
  });
  it("treats anyone who could still be 17, or unknown, as a minor", () => {
    const now = new Date("2026-11-27");
    expect(isMinor(2010, now)).toBe(true);
    expect(isMinor(2008, now)).toBe(true); // could still be 17
    expect(isMinor(2007, now)).toBe(false);
    expect(isMinor(null, now)).toBe(true);
  });
});

describe("slugs and usernames", () => {
  it("slugifies names", () => {
    expect(slugify("St. Michael's Parish, Aba")).toBe("st-michaels-parish-aba");
    expect(slugify("Ọ̀yọ́ Diocese")).toBe("oyo-diocese");
  });
  it("rejects reserved and malformed slugs", () => {
    expect(validateSlug("admin")).toMatch(/reserved/);
    expect(validateSlug("Aba Diocese")).not.toBeNull();
    expect(validateSlug("aba-diocese")).toBeNull();
  });
  it("blocks phone numbers and emails in usernames", () => {
    expect(validateUsername("ada08031234567")).not.toBeNull();
    expect(validateUsername("ada.gmail")).not.toBeNull();
    expect(validateUsername("ada.mlg")).toBeNull();
  });
});

import { classifyIdentifier, normalizePhone, normalizeEmail, parseUsernameList, suggestUsername } from "@/lib/identity";

describe("usernames and identifiers", () => {
  it("requires at least 4 characters", () => {
    expect(validateUsername("ada")).not.toBeNull();
    expect(validateUsername("adaa")).toBeNull();
    expect(validateUsername(".adaa")).not.toBeNull();
  });
  it("normalises phones and emails", () => {
    expect(normalizePhone("0803 123 4567")).toBe("+2348031234567");
    expect(normalizePhone("+234 803 123 4567")).toBe("+2348031234567");
    expect(normalizePhone("2348031234567")).toBe("+2348031234567");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("12")).toBeNull();
    expect(normalizeEmail(" Ada@Example.COM ")).toBe("ada@example.com");
    expect(normalizeEmail("nope")).toBeNull();
  });
  it("classifies sign-in identifiers", () => {
    expect(classifyIdentifier("Ada@x.com")).toEqual({ kind: "email", value: "ada@x.com" });
    expect(classifyIdentifier("08031234567")).toEqual({ kind: "phone", value: "+2348031234567" });
    expect(classifyIdentifier("@Ada.MLG")).toEqual({ kind: "username", value: "ada.mlg" });
  });
  it("parses the super-admin list", () => {
    expect(parseUsernameList(" Oluebube, ada.mlg ,,", "Chi")).toEqual(["oluebube", "ada.mlg", "chi"]);
    expect(parseUsernameList(undefined)).toEqual([]);
  });
  it("suggests valid usernames", () => {
    expect(validateUsername(suggestUsername("ada.okafor@gmail.com"))).toBeNull();
    expect(validateUsername(suggestUsername("Jo"))).toBeNull();
  });
});
