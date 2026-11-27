import { describe, expect, it } from "vitest";
import { ALL_KEYS, buildSequence, mysteriesForDay, MYSTERY_SETS } from "@/lib/rosary";
import { seedRows } from "@/seed/rosary-texts";

describe("rosary", () => {
  it("uses the traditional weekday mysteries", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(mysteriesForDay)).toEqual(["glorious", "joyful", "sorrowful", "glorious", "luminous", "sorrowful", "joyful"]);
  });
  it("builds a full five-decade rosary", () => {
    for (const set of MYSTERY_SETS) {
      const s = buildSequence(set);
      expect(s.filter((x) => x.key === "hail_mary")).toHaveLength(53);
      expect(s.filter((x) => x.kind === "mystery")).toHaveLength(5);
      expect(s.filter((x) => x.key === "our_father")).toHaveLength(6);
      expect(s[0].key).toBe("sign_of_cross");
      expect(s.at(-1)!.key).toBe("sign_of_cross");
      expect(s).toHaveLength(80);
    }
  });
  it("seeds a text for every prayer and mystery in all four languages, non-English as drafts", () => {
    const rows = seedRows();
    for (const lang of ["en", "ig", "yo", "ha"]) {
      const keys = new Set(rows.filter((r) => r.language === lang).map((r) => r.prayerKey));
      for (const k of ALL_KEYS) expect(keys.has(k), `${lang}:${k}`).toBe(true);
    }
    expect(rows.filter((r) => r.language !== "en").every((r) => r.isDraft)).toBe(true);
    expect(rows.filter((r) => r.language === "en").every((r) => !r.isDraft)).toBe(true);
  });
});
