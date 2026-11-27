import { describe, expect, it } from "vitest";
import { resolveApprover, type ChainNode } from "@/lib/approval";

const day = 86_400_000;
const t0 = new Date("2026-11-01T09:00:00Z");
const at = (days: number) => new Date(t0.getTime() + days * day);
const chain = (counts: [string, number][]): ChainNode[] =>
  counts.map(([level, adminCount], i) => ({ unitId: `u${i}`, level: level as ChainNode["level"], adminCount }));
// parish -> deanery -> diocese -> province -> national
const full = chain([["parish", 1], ["deanery", 1], ["diocese", 2], ["province", 1], ["national", 1]]);

describe("resolveApprover", () => {
  it("goes to the parish admins first", () => expect(resolveApprover(full, t0, at(1))).toMatchObject({ unitId: "u0", reason: "own-unit", steps: 0 }));
  it("still with the parish just before 7 days", () => expect(resolveApprover(full, t0, at(6.9)).unitId).toBe("u0"));
  it("moves up one level after 7 days without action", () => expect(resolveApprover(full, t0, at(7))).toMatchObject({ unitId: "u1", reason: "timeout", steps: 1 }));
  it("moves up again after 14 days", () => expect(resolveApprover(full, t0, at(15)).unitId).toBe("u2"));
  it("stops at the top", () => expect(resolveApprover(full, t0, at(400)).unitId).toBe("u4"));
  it("skips levels with no admin straight away", () => {
    const c = chain([["station", 0], ["parish", 0], ["deanery", 0], ["diocese", 1], ["province", 1], ["national", 1]]);
    expect(resolveApprover(c, t0, at(0))).toMatchObject({ unitId: "u3", level: "diocese", reason: "no-admin" });
    expect(resolveApprover(c, t0, at(8))).toMatchObject({ unitId: "u4", level: "province", reason: "timeout" });
  });
  it("falls back to national when nobody is staffed", () => {
    const c = chain([["parish", 0], ["deanery", 0], ["diocese", 0], ["province", 0], ["national", 0]]);
    expect(resolveApprover(c, t0, at(0))).toMatchObject({ unitId: "u4", reason: "nobody" });
  });
  it("supports a custom escalation window", () => expect(resolveApprover(full, t0, at(3), 2).unitId).toBe("u1"));
  it("throws on an empty chain", () => expect(() => resolveApprover([], t0)).toThrow());
});
