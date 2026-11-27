import { describe, expect, it } from "vitest";
import { checkText, flagsFor, initialStatus } from "@/lib/moderation";

const clean = checkText("Please pray for my exams next week.");

describe("checkText", () => {
  it("passes ordinary prayer requests", () => expect(clean).toEqual({ blocked: [], wellbeing: [], contact: false }));
  it("spots Nigerian phone numbers and emails", () => {
    expect(checkText("call me 08031234567").contact).toBe(true);
    expect(checkText("+2348031234567").contact).toBe(true);
    expect(checkText("mail ada@example.com").contact).toBe(true);
  });
  it("flags wellbeing words for a caring follow-up", () => expect(checkText("I want to hurt myself").wellbeing.length).toBeGreaterThan(0));
});

describe("initialStatus (strict moderation)", () => {
  it("holds everything from under-18s", () => expect(initialStatus({ isMinor: true, check: clean, aiAvailable: true, strict: false })).toBe("held"));
  it("holds contact details and wellbeing", () => {
    expect(initialStatus({ isMinor: false, check: checkText("08031234567"), aiAvailable: true, strict: false })).toBe("held");
    expect(initialStatus({ isMinor: false, check: checkText("I want to hurt myself"), aiAvailable: true, strict: false })).toBe("held");
  });
  it("waits for the AI check when AI is on", () => expect(initialStatus({ isMinor: false, check: clean, aiAvailable: true, strict: true })).toBe("checking"));
  it("without AI: visible, or held in strict mode", () => {
    expect(initialStatus({ isMinor: false, check: clean, aiAvailable: false, strict: false })).toBe("visible");
    expect(initialStatus({ isMinor: false, check: clean, aiAvailable: false, strict: true })).toBe("held");
  });
  it("lists flags", () => expect(flagsFor(checkText("email ada@x.com"), true)).toEqual(["under-18", "contact-details"]));
});
