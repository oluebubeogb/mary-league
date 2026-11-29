import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Info, BookOpen } from "lucide-react";
import { lagosToday, prettyDate, shiftDate, CALENDARS, calendarId } from "@/lib/liturgy/calendar";
import { readingsFor, type ResolvedText } from "@/lib/liturgy/readings";
import { litColor } from "@/lib/liturgy/colors";
import { refUrl } from "@/lib/bible/reference";
import { Passage } from "./Passage";

function TextBlock({ t, psalm }: { t: ResolvedText; psalm: boolean }) {
  if (t.licensedHtml) return <div className="bible-text" dangerouslySetInnerHTML={{ __html: t.licensedHtml }} />;
  if (!t.ref || !t.parts.some((p) => p.verses.length)) return <p className="muted">The text of {t.citation} could not be found in this Bible.</p>;
  return <Passage parts={t.parts} partial={t.partial} psalm={psalm} />;
}

function citeLink(t: ResolvedText) {
  const s = t.ref?.segments[0];
  return s ? refUrl(s.book, s.c1, s.v2 >= 999 ? undefined : s.v1, s.v2 >= 999 || s.c2 !== s.c1 ? undefined : s.v2) : null;
}

/** One day of Mass readings with the full Bible text inline. */
export async function ReadingsView({ date }: { date: string }) {
  const r = await readingsFor(date);
  const d = r.day;
  const c = litColor(d.color);
  const today = lagosToday();
  return (
    <div className="container-page max-w-3xl py-8">
      <nav className="flex flex-wrap items-center gap-2" aria-label="Choose a day">
        <Link href={`/readings/${shiftDate(date, -1)}`} className="btn-soft btn-sm" rel="prev" data-testid="prev-day"><ChevronLeft className="h-4 w-4" aria-hidden="true" />Previous day</Link>
        {date !== today && <Link href="/readings" className="btn-ghost btn-sm">Today</Link>}
        <Link href={`/readings/${shiftDate(date, 1)}`} className="btn-soft btn-sm" rel="next" data-testid="next-day">Next day<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
        <form action="/readings" className="ml-auto flex items-center gap-1.5">
          <label htmlFor="rdate" className="sr-only">Go to date</label>
          <input id="rdate" type="date" name="date" defaultValue={date} className="input h-9! w-auto! py-1! text-sm" />
          <button className="btn-ghost btn-sm">Go</button>
        </form>
      </nav>

      <header className="mt-5">
        <div className="lit-band" style={{ background: c.hex }} aria-hidden="true" />
        <p className="mt-3 flex items-center gap-2 text-sm font-bold text-marian"><CalendarDays className="h-4 w-4" aria-hidden="true" />{prettyDate(date)}{date === today ? " · Today" : ""}</p>
        <h1 className="section-title mt-1" data-testid="day-title">{d.title}</h1>
        <p className="mt-1 text-navy/75">
          <span className="lit-swatch" style={{ background: c.hex }} aria-hidden="true" /> {c.name} · {d.rank === "sunday" || d.rank === "weekday" ? d.seasonName : `${d.rankName} · ${d.seasonName}`}
          {" · "}Sunday cycle {d.sundayCycle} · Weekday cycle {d.weekdayCycle}
        </p>
        {d.optional.length > 0 && <p className="mt-1 text-sm text-navy/75">Optional memorial{d.optional.length > 1 ? "s" : ""}: {d.optional.map((o) => o.title).join("; ")}</p>}
        {d.notes.map((n) => <p key={n} className="mt-1 text-sm text-navy/75">{n}</p>)}
      </header>

      {r.readings.length === 0 ? (
        <div className="card mt-6 p-5" data-testid="no-readings">
          <p className="font-semibold">The readings for this day are not in our lectionary data yet.</p>
          <p className="muted mt-1 text-sm">Exact readings are included for {/* years */}2026 and 2027; other years are filled in where the readings repeat. You can compare with the USCCB below.</p>
        </div>
      ) : (
        <div className="mt-2">
          {r.readings.map((x, i) => {
            const link = citeLink(x.main);
            return (
              <section key={i} className="reading" aria-labelledby={`r${i}`} data-testid="reading">
                <p className="reading-label" id={`r${i}`}>{x.label}</p>
                <h2 className="reading-cite">
                  {link ? <Link href={link} className="no-underline hover:underline">{x.main.label}</Link> : x.main.label}
                </h2>
                {x.main.label.replace(/\s/g, "") !== x.citation.replace(/[\s.]/g, "") && <p className="muted text-xs">Lectionary: {x.citation}</p>}
                <div className="mt-2"><TextBlock t={x.main} psalm={x.slot === "psalm"} /></div>
                {x.alts.map((a, j) => (
                  <details key={j} className="mt-2">
                    <summary>Or: {a.label}{a.label.length < x.main.label.length ? " (shorter form)" : ""}</summary>
                    <div className="mt-2"><TextBlock t={a} psalm={x.slot === "psalm"} /></div>
                  </details>
                ))}
              </section>
            );
          })}
        </div>
      )}

      {r.notes.length > 0 && (
        <aside className="card mt-8 space-y-1.5 p-4 text-sm text-navy/80" aria-label="Notes">
          {r.notes.map((n) => <p key={n} className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-marian" aria-hidden="true" />{n}</p>)}
        </aside>
      )}

      <footer className="muted mt-8 space-y-1 border-t border-sky/40 pt-4 text-sm">
        <p><BookOpen className="mr-1 inline h-4 w-4" aria-hidden="true" />Text: {r.translation?.name ?? "Douay-Rheims Bible"} ({r.translation?.license ?? "public domain"}), with modern verse numbers. Psalm responses are not included.</p>
        {r.attribution && <p>{r.attribution} Calendar: {CALENDARS[calendarId()].name}. <Link href="/credits">Credits</Link></p>}
        <p><a href={r.compareUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs" data-testid="usccb-link">Compare with USCCB <ExternalLink className="h-3 w-3" aria-hidden="true" /></a></p>
      </footer>
    </div>
  );
}
