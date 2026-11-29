import type { Verse } from "@/lib/bible/server";

/** Read-only Bible text (used by the daily readings). Verse numbers are modern; the Douay number is in the tooltip. */
export function Passage({ parts, partial = [], psalm = false }: { parts: { verses: Verse[] }[]; partial?: string[]; psalm?: boolean }) {
  const part = new Set(partial);
  // Show "chapter:" before a verse number when a passage crosses into a new chapter.
  const all = parts.flatMap((p) => p.verses);
  const crosses = new Set(all.filter((v, i) => i > 0 && all[i - 1].chapter !== v.chapter).map((v) => `${v.chapter}:${v.verse}`));
  return (
    <div className="bible-text">
      {parts.map((p, i) => (
        <p key={i}>
          {i > 0 && <span className="muted" aria-label="verses omitted"> … </span>}
          {p.verses.map((v) => {
            const showChapter = crosses.has(`${v.chapter}:${v.verse}`);
            const num = `${showChapter ? `${v.chapter}:` : ""}${v.verse}${v.verseEnd ? `–${v.verseEnd}` : ""}`;
            const isPartial = part.has(`${v.chapter}:${v.verse}`) || (v.verseEnd ? part.has(`${v.chapter}:${v.verseEnd}`) : false);
            return (
              <span key={`${v.chapter}:${v.verse}`} className={`verse ${isPartial ? "verse-partial" : ""}`} title={v.native ? `Douay-Rheims ${v.native.replace(/,/g, ", ")}` : undefined}>
                <sup className="verse-num">{num}</sup>{v.text}{psalm ? <br /> : " "}
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}
