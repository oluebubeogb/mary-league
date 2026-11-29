import Link from "next/link";
import { ExternalLink, Info, BookOpen } from "lucide-react";
import { lagosToday, prettyDate, CALENDARS, calendarId } from "@/lib/liturgy/calendar";
import { readingsFor, type PsalmResponse, type ResolvedReading, type ResolvedText } from "@/lib/liturgy/readings";
import { litColor } from "@/lib/liturgy/colors";
import { refUrl } from "@/lib/bible/reference";
import { incipit, WORD_OF_THE_LORD, THANKS_BE_TO_GOD, LORD_BE_WITH_YOU, AND_WITH_YOUR_SPIRIT, GLORY_TO_YOU, GOSPEL_OF_THE_LORD, PRAISE_TO_YOU, ALLELUIA_R, LENTEN_ACCLAMATION } from "@/lib/liturgy/incipit";
import { proseParagraphs, psalmStanzas, asRefrain } from "@/lib/liturgy/prose";
import { ReadingsNav } from "./ReadingsNav";

function citeLink(t: ResolvedText) {
  const s = t.ref?.segments[0];
  return s ? refUrl(s.book, s.c1, s.v2 >= 999 ? undefined : s.v1, s.v2 >= 999 || s.c2 !== s.c1 ? undefined : s.v2) : null;
}

function R({ children }: { children: React.ReactNode }) {
  return <p className="reading-r" data-testid="psalm-r">R. {children}</p>;
}

function Prose({ t }: { t: ResolvedText }) {
  if (t.licensedHtml) return <div className="reading-prose" dangerouslySetInnerHTML={{ __html: t.licensedHtml }} />;
  if (!t.ref || !t.parts.some((p) => p.verses.length)) return <p className="muted">The text of {t.citation} could not be found in this Bible.</p>;
  return (
    <div className="reading-prose" data-testid="reading-prose">
      {proseParagraphs(t.parts).map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

function Psalm({ t, response }: { t: ResolvedText; response?: PsalmResponse }) {
  if (t.licensedHtml) return <div className="reading-prose" dangerouslySetInnerHTML={{ __html: t.licensedHtml }} />;
  const stanzas = psalmStanzas(t.parts);
  const refrain = response?.text;
  if (!stanzas.length) return <p className="muted">The text of {t.citation} could not be found in this Bible.</p>;
  return (
    <div className="reading-prose" data-testid="psalm">
      {refrain && <R>{refrain}</R>}
      {stanzas.map((lines, i) => (
        <div key={i} className="psalm-stanza">
          {lines.map((ln, j) => <p key={j} className="psalm-line">{ln}</p>)}
          {refrain && <R>{refrain}</R>}
        </div>
      ))}
    </div>
  );
}

function GospelOpen({ bookName }: { bookName: string }) {
  return (
    <div className="reading-dialogue">
      <p>{LORD_BE_WITH_YOU}</p>
      <R>{AND_WITH_YOUR_SPIRIT}</R>
      <p className="reading-incipit">{incipit(bookName, "gospel")}</p>
      <R>{GLORY_TO_YOU}</R>
    </div>
  );
}

function Acclamation({ t, noAlleluia }: { t: ResolvedText; noAlleluia: boolean }) {
  const verse = t.parts.flatMap((p) => p.verses).map((v) => v.text.trim()).join(" ");
  const line = verse ? asRefrain(verse) : "";
  const refrain = noAlleluia ? LENTEN_ACCLAMATION : ALLELUIA_R;
  return (
    <section className="reading acclamation" aria-labelledby="acclamation-label" data-testid="acclamation">
      <p className="reading-label" id="acclamation-label">Gospel Acclamation</p>
      {(t.ref?.label || t.citation) && <p className="muted text-sm">{t.ref?.label || t.citation}</p>}
      <div className="reading-prose">
        <R>{refrain}</R>
        {line && <p className="psalm-line">{line}</p>}
        <R>{refrain}</R>
      </div>
    </section>
  );
}

function ReadingSection({ x, i, noAlleluia }: { x: ResolvedReading; i: number; noAlleluia: boolean }) {
  if (x.slot === "alleluia") return <Acclamation t={x.main} noAlleluia={noAlleluia} />;
  const link = citeLink(x.main);
  const gospel = x.slot === "gospel";
  const psalm = x.slot === "psalm";
  return (
    <section className="reading" aria-labelledby={`r${i}`} data-testid="reading">
      <p className="reading-label" id={`r${i}`}>{x.label}</p>
      <h2 className="reading-cite">
        {link ? <Link href={link} className="no-underline hover:underline">{x.main.label}</Link> : x.main.label}
      </h2>
      {x.main.label.replace(/\s/g, "") !== x.citation.replace(/[\s.]/g, "") && <p className="muted text-xs">Lectionary: {x.citation}</p>}
      {psalm ? (
        <div className="mt-2"><Psalm t={x.main} response={x.response} /></div>
      ) : (
        <div className="mt-2">
          {gospel
            ? <GospelOpen bookName={x.main.ref?.book.code ?? x.main.ref?.book.name ?? ""} />
            : <p className="reading-incipit">{incipit(x.main.ref?.book, x.slot)}</p>}
          <Prose t={x.main} />
          <div className="reading-close">
            {gospel ? (
              <>
                <p>{GOSPEL_OF_THE_LORD}</p>
                <R>{PRAISE_TO_YOU}</R>
              </>
            ) : (
              <>
                <p>{WORD_OF_THE_LORD}</p>
                <R>{THANKS_BE_TO_GOD}</R>
              </>
            )}
          </div>
        </div>
      )}
      {x.alts.map((a, j) => (
        <details key={j} className="mt-2">
          <summary>Or: {a.label}{a.label.length < x.main.label.length ? " (shorter form)" : ""}</summary>
          <div className="mt-2">{psalm ? <Psalm t={a} response={x.response} /> : <Prose t={a} />}</div>
        </details>
      ))}
    </section>
  );
}

/** One day of Mass readings, set out as in a missalette, with the Douay-Rheims text. */
export async function ReadingsView({ date }: { date: string }) {
  const r = await readingsFor(date);
  const d = r.day;
  const c = litColor(d.color);
  const today = lagosToday();
  return (
    <div className="container-page max-w-3xl py-8">
      <ReadingsNav date={date} today={today} />

      <header className="mt-5">
        <div className="lit-band" style={{ background: c.hex }} aria-hidden="true" />
        <p className="mt-3 text-sm font-bold text-marian">{prettyDate(date)}{date === today ? " · Today" : ""}</p>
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
          <p className="muted mt-1 text-sm">Exact readings are included for 2026 and 2027; other years are filled in where the readings repeat. You can compare with the USCCB below.</p>
        </div>
      ) : (
        <div className="mt-2">
          {r.readings.map((x, i) => <ReadingSection key={i} x={x} i={i} noAlleluia={r.noAlleluia} />)}
        </div>
      )}

      {r.notes.length > 0 && (
        <aside className="card mt-8 space-y-1.5 p-4 text-sm text-navy/80" aria-label="Notes">
          {r.notes.map((n) => <p key={n} className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-marian" aria-hidden="true" />{n}</p>)}
        </aside>
      )}

      <footer className="muted mt-8 space-y-1 border-t border-sky/40 pt-4 text-sm">
        <p><BookOpen className="mr-1 inline h-4 w-4" aria-hidden="true" />Text: {r.translation?.name ?? "Douay-Rheims Bible"} ({r.translation?.license ?? "public domain"}). Psalm responses and Gospel acclamations use the Douay-Rheims of the customary verses, not the wording of a licensed lectionary.</p>
        {r.attribution && <p>{r.attribution} Calendar: {CALENDARS[calendarId()].name}. <Link href="/credits">Credits</Link></p>}
        <p><a href={r.compareUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-xs" data-testid="usccb-link">Compare with USCCB <ExternalLink className="h-3 w-3" aria-hidden="true" /></a></p>
      </footer>
    </div>
  );
}
