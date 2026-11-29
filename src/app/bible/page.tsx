import Link from "next/link";
import { BookOpen, Bookmark, CalendarDays, Search, ArrowRight } from "lucide-react";
import { BOOKS, type BookDef } from "@/lib/bible/books";
import { defaultTranslation } from "@/lib/bible/server";
import { liturgicalDay, lagosToday, prettyDate } from "@/lib/liturgy/calendar";
import { readingsFor } from "@/lib/liturgy/readings";
import { litColor } from "@/lib/liturgy/colors";
import { getViewer } from "@/lib/auth";

export const metadata = { title: "Bible" };
export const dynamic = "force-dynamic";

const SECTIONS: { title: string; testament: "OT" | "NT"; sections: BookDef["section"][] }[] = [
  { title: "Old Testament", testament: "OT", sections: ["Pentateuch", "Historical", "Wisdom", "Prophets"] },
  { title: "New Testament", testament: "NT", sections: ["Gospels", "Acts", "Letters", "Revelation"] },
];
const SECTION_NAME: Record<string, string> = { Pentateuch: "The Pentateuch", Historical: "Historical books", Wisdom: "Wisdom books", Prophets: "Prophets", Gospels: "Gospels", Acts: "Acts of the Apostles", Letters: "Letters", Revelation: "Revelation" };

export default async function BiblePage() {
  const today = lagosToday();
  const [tr, viewer, r] = await Promise.all([defaultTranslation(), getViewer(), readingsFor(today)]);
  const day = r.day ?? liturgicalDay(today);
  const c = litColor(day.color);
  return (
    <div className="container-page py-8">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-marian"><BookOpen className="h-4 w-4" aria-hidden="true" />Holy Scripture</p>
      <h1 className="section-title mt-2">The Bible</h1>
      <p className="mt-1 max-w-2xl text-navy/75">All 73 books of the Catholic Bible in the {tr?.name ?? "Douay-Rheims Bible"}, with modern book names and verse numbers. Douay names (Tobias, Josue, 1 Paralipomenon…) work too.</p>

      <div className="mt-6 grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <Link href="/readings" className="card card-lift block overflow-hidden no-underline" data-testid="today-card">
          <div className="lit-band" style={{ background: c.hex }} aria-hidden="true" />
          <div className="p-5">
            <p className="flex items-center gap-2 text-sm font-bold text-marian"><CalendarDays className="h-4 w-4" aria-hidden="true" />Today’s Mass readings · {prettyDate(today)}</p>
            <h2 className="mt-1 text-xl font-semibold text-navy">{day.title}</h2>
            <p className="muted text-sm"><span className="lit-swatch" style={{ background: c.hex }} aria-hidden="true" /> {c.name} · {day.seasonName}</p>
            {r.readings.length > 0 && (
              <ul className="mt-3 space-y-0.5 text-[0.95rem] text-navy/85">
                {r.readings.filter((x) => x.slot !== "vigil").slice(0, 4).map((x) => <li key={x.label + x.citation}><span className="muted">{x.label}:</span> {x.main.label}</li>)}
              </ul>
            )}
            <span className="link-arrow mt-3 inline-flex items-center gap-1 font-semibold text-marian">Read them in full <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
          </div>
        </Link>
        <div className="card p-5">
          <form action="/search" className="flex gap-2" role="search">
            <input type="hidden" name="type" value="bible" />
            <label className="sr-only" htmlFor="bq">Search the Bible</label>
            <input id="bq" name="q" className="input" placeholder="Search the Bible, or type John 3:16" />
            <button className="btn-primary" aria-label="Search"><Search className="h-4 w-4" aria-hidden="true" /></button>
          </form>
          <p className="muted mt-2 text-sm">Search words (“merciful”), a phrase in quotes, or go straight to a passage.</p>
          {viewer && <Link href="/bible/bookmarks" className="btn-soft btn-sm mt-4"><Bookmark className="h-4 w-4" aria-hidden="true" />My bookmarks</Link>}
        </div>
      </div>

      {SECTIONS.map((t) => (
        <section key={t.title} className="mt-10" aria-labelledby={`h-${t.testament}`}>
          <h2 id={`h-${t.testament}`} className="text-2xl font-semibold">{t.title} <span className="muted text-base font-normal">({BOOKS.filter((b) => b.testament === t.testament).length} books)</span></h2>
          {t.sections.map((s) => {
            const books = BOOKS.filter((b) => b.testament === t.testament && b.section === s);
            return (
              <div key={s} className="mt-4">
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-navy/60">{SECTION_NAME[s]}</h3>
                <ul className="book-grid" data-testid="book-grid">
                  {books.map((b) => (
                    <li key={b.code}>
                      <Link href={`/bible/${b.slug}`} className="book-tile">
                        <span className="font-semibold">{b.name}</span>
                        {b.douay !== b.name && <small>Douay: {b.douay}</small>}
                        {b.deutero && <small className="text-marian!">{b.deutero === "book" ? "Deuterocanonical" : "With Greek additions"}</small>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ))}
      {tr && <p className="muted mt-10 text-sm">Text: {tr.name}. {tr.license}. Source: <a href={tr.sourceUrl ?? undefined} rel="noopener" target="_blank">{tr.source}</a>. Verse numbers follow modern Catholic Bibles; hover a verse to see its Douay number. See <Link href="/credits">credits</Link>.</p>}
    </div>
  );
}
