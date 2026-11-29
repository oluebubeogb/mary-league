import { describe, expect, it } from "vitest";
import { incipit } from "@/lib/liturgy/incipit";
import { asRefrain, proseParagraphs, psalmStanzas } from "@/lib/liturgy/prose";
import { responseFor, normCitation } from "@/lib/liturgy/responses";
import { parseReference } from "@/lib/bible/reference";
import { readingsFor } from "@/lib/liturgy/readings";
import type { Verse } from "@/lib/bible/server";

const v = (chapter: number, verse: number, text: string): Verse => ({ book: "ISA", chapter, verse, verseEnd: null, text, native: null });

describe("lectionary incipits and prose", () => {
  it("uses the traditional incipit for prophets, Paul and the gospels", () => {
    expect(incipit("ISA")).toBe("A reading from the Book of the Prophet Isaiah.");
    expect(incipit("1CO")).toBe("A reading from the first Letter of Saint Paul to the Corinthians.");
    expect(incipit("MRK", "gospel")).toBe("A reading from the holy Gospel according to Mark.");
    expect(incipit("ACT")).toBe("A reading from the Acts of the Apostles.");
  });

  it("joins verses into paragraphs without verse numbers", () => {
    const parts = [{ verses: [v(63, 16, "For thou art our father."), v(63, 17, "Why hast thou made us to err?")] }, { verses: [v(64, 2, "When thou shalt do wonderful things.")] }];
    const paras = proseParagraphs(parts);
    expect(paras.some((p) => /For thou art our father/.test(p) && /Why hast thou made us to err/.test(p))).toBe(true);
    expect(paras.join(" ")).not.toMatch(/\b16\b.*For thou/);
    expect(psalmStanzas(parts)).toEqual([["For thou art our father.", "Why hast thou made us to err?"], ["When thou shalt do wonderful things."]]);
  });

  it("picks a customary refrain verse for well-known Sunday psalms", () => {
    expect(responseFor("Ps 80:2-3, 15-16, 18-19")).toEqual({ citation: "Ps 80:8", derived: false });
    expect(responseFor("Ps 23:1-3a, 3b-4, 5, 6")).toEqual({ citation: "Ps 23:1", derived: false });
    expect(responseFor("Isa 12:2-3, 4, 5-6.")).toEqual({ citation: "Isa 12:2", derived: false });
    expect(normCitation("Ps 67:2-3, 5, 6, 8.")).toBe("ps 67:2-3,5,6,8");
  });

  it("shortens a long verse for a refrain", () => {
    expect(asRefrain("Short.")).toBe("Short.");
    expect(asRefrain("A long first sentence ends here. And then it goes on for a while with many more words that would make a heavy refrain if we kept them all hanging on the response line at Mass.")).toBe("A long first sentence ends here.");
  });
});

describe("readings for a Sunday", () => {
  it("returns psalm response and an alleluia for the First Sunday of Advent 2026", async () => {
    const r = await readingsFor("2026-11-29");
    expect(r.readings.filter((x) => x.slot === "first" || x.slot === "psalm" || x.slot === "second" || x.slot === "gospel")).toHaveLength(4);
    const psalm = r.readings.find((x) => x.slot === "psalm");
    expect(psalm?.response?.text).toBeTruthy();
    expect(r.noAlleluia).toBe(false);
    const acc = r.readings.find((x) => x.slot === "alleluia");
    expect(acc?.main.parts[0]?.verses.length).toBeGreaterThan(0);
  });

  it("uses the Lenten acclamation on a weekday of Lent", async () => {
    const r = await readingsFor("2026-02-26");
    expect(r.noAlleluia).toBe(true);
    expect(r.readings.some((x) => x.slot === "alleluia")).toBe(true);
  });

  it("parses the Advent acclamation citation", () => {
    expect(parseReference("Psalm 85:8")?.label).toMatch(/Psalm 85:8/);
  });
});
