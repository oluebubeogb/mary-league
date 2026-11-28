import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { spGet } from "./ctx";
import { eventsForUnit, sectionUrl, interestsList } from "@/lib/content";
import { renderMarkdown, excerpt } from "@/lib/markdown";
import { fmtDate, fmtDateTime, fmtTime, lagosParts, toLocalInput } from "@/lib/format";
import { Empty } from "./Shell";
import { Comments } from "./Comments";
import { ActionForm } from "@/components/ActionForm";
import { MarkdownField } from "@/components/fields";
import { saveEventAction, deleteEventAction } from "@/app/actions/content";
import type { Event } from "@/db/schema";
import { CalendarCheck as LiCalendarCheck, CalendarClock as LiCalendarClock, Heading as LiHeading, MapPin as LiMapPin, Sparkles as LiSparkles } from "lucide-react";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export async function EventsView({ ctx }: { ctx: Ctx }) {
  const { unit, url, canManage, sp } = ctx;
  const below = spGet(sp, "below") === "1";
  const view = spGet(sp, "view") === "list" ? "list" : "month";
  const now = lagosParts(new Date());
  const [y, m] = (spGet(sp, "m") ?? `${now.y}-${now.m + 1}`).split("-").map(Number);
  const year = Number.isFinite(y) ? y : now.y; const month = Number.isFinite(m) ? m - 1 : now.m;
  const from = view === "list" ? new Date() : new Date(Date.UTC(year, month, 1, -1));
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const to = view === "list" ? new Date(Date.now() + 365 * 86_400_000) : new Date(Date.UTC(year, month + 1, 1, -1));
  const rows = await eventsForUnit(unit, { from, to, includeBelow: below });
  const base = sectionUrl(url, "events");
  const q = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(); const all = { below: below ? "1" : undefined, view, m: `${year}-${month + 1}`, ...o }; for (const [k, v] of Object.entries(all)) if (v) p.set(k, v); return `${base}?${p}`; };
  const prev = month === 0 ? `${year - 1}-12` : `${year}-${month}`;
  const next = month === 11 ? `${year + 1}-1` : `${year}-${month + 2}`;

  const first = new Date(Date.UTC(year, month, 1));
  const startDow = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const byDay: Record<number, typeof rows> = {};
  for (const r of rows) {
    const s = lagosParts(r.event.startsAt); const e = lagosParts(r.event.endsAt ?? r.event.startsAt);
    for (let d = 1; d <= days; d++) {
      const t = Date.UTC(year, month, d);
      if (t >= Date.UTC(s.y, s.m, s.day) && t <= Date.UTC(e.y, e.m, e.day)) (byDay[d] ??= []).push(r);
    }
  }
  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="section-title">Events</h1>
        <div className="flex flex-wrap gap-2">
          <Link href={q({ view: view === "list" ? "month" : "list" })} className="btn-soft btn-sm">{view === "list" ? "Month view" : "List view"}</Link>
          <Link href={q({ below: below ? undefined : "1" })} className="btn-soft btn-sm">{below ? "Only this level" : "Include levels below"}</Link>
          <a href={`/api/feed/${unit.id}/calendar.ics`} className="btn-ghost btn-sm">Subscribe (iCal)</a>
          {canManage && <Link href={`${base}/new`} className="btn-primary btn-sm">+ New event</Link>}
        </div>
      </div>
      {view === "month" ? (
        <>
          <div className="mt-6 flex items-center justify-between">
            <Link href={q({ m: prev })} className="btn-ghost btn-sm" aria-label="Previous month">← Prev</Link>
            <h2 className="font-serif text-2xl">{MONTHS[month]} {year}</h2>
            <Link href={q({ m: next })} className="btn-ghost btn-sm" aria-label="Next month">Next →</Link>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase text-navy/60" aria-hidden="true">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d}>{d}</div>)}</div>
          <ol className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: startDow }).map((_, i) => <li key={`b${i}`} aria-hidden="true" />)}
            {Array.from({ length: days }).map((_, i) => {
              const d = i + 1; const list = byDay[d] ?? []; const today = year === now.y && month === now.m && d === now.day;
              return (
                <li key={d} className={`min-h-16 rounded-xl border p-1 text-left sm:min-h-24 ${today ? "border-marian bg-mist" : "border-sky/40"}`}>
                  <span className={`text-xs font-bold ${today ? "text-marian" : "text-navy/60"}`}>{d}<span className="sr-only"> {MONTHS[month]}</span></span>
                  <ul className="mt-0.5 space-y-0.5">
                    {list.slice(0, 3).map(({ event }) => (
                      <li key={event.id}><Link href={`${base}/${event.id}`} className={`block truncate rounded px-1 text-[11px] font-semibold no-underline sm:text-xs ${event.isFeast ? "bg-gold/25 text-[#5b4810]" : "bg-powder text-navy"}`}>{event.title}</Link></li>
                    ))}
                    {list.length > 3 && <li className="text-[10px] muted">+{list.length - 3} more</li>}
                  </ul>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
      <h2 className="mt-8 font-serif text-xl">{view === "list" ? "Coming up" : `In ${MONTHS[month]}`}</h2>
      {rows.length ? (
        <ul className="mt-3 divide-y divide-sky/40">
          {rows.map(({ event, unit: eu }) => (
            <li key={event.id} className="flex gap-4 py-3">
              <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl text-center leading-tight ${event.isFeast ? "bg-gold/20" : "bg-powder"}`}>
                <span className="text-[10px] font-bold uppercase">{fmtDate(event.startsAt, { month: "short", day: undefined, year: undefined })}</span>
                <span className="font-serif text-xl font-bold">{lagosParts(event.startsAt).day}</span>
              </span>
              <div className="min-w-0">
                <Link href={`${base}/${event.id}`} className="text-lg font-semibold text-navy no-underline hover:underline">{event.title}</Link>
                <p className="text-sm muted">{event.allDay ? "All day" : `${fmtTime(event.startsAt)} WAT`}{event.venue ? ` · ${event.venue}` : ""}{eu.id !== unit.id ? ` · ${eu.shortName ?? eu.name}` : ""}</p>
                {event.description && <p className="text-sm text-navy/80">{excerpt(event.description, 140)}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="mt-3"><Empty>No events {view === "list" ? "coming up" : "this month"}.</Empty></div>}
    </div>
  );
}

export async function EventForm({ ctx, event }: { ctx: Ctx; event?: Event }) {
  const interests = await interestsList();
  return (
    <div className="container-page max-w-3xl py-8">
      <h1 className="section-title">{event ? "Edit event" : `New event for ${ctx.unit.name}`}</h1>
      <ActionForm action={saveEventAction} className="mt-6 space-y-4" submit={event ? "Save changes" : "Create event"}>
        <input type="hidden" name="unitId" value={ctx.unit.id} />{event && <input type="hidden" name="id" value={event.id} />}
        <div><label className="label icon-label" htmlFor="e-title"><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id="e-title" name="title" required defaultValue={event?.title} className="input" /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label icon-label" htmlFor="e-start"><span className="icon-chip" aria-hidden="true"><LiCalendarClock /></span>Starts (Lagos time, WAT)</label><input id="e-start" type="datetime-local" name="startsAt" required defaultValue={toLocalInput(event?.startsAt)} className="input" /></div>
          <div><label className="label icon-label" htmlFor="e-end"><span className="icon-chip" aria-hidden="true"><LiCalendarCheck /></span>Ends (optional)</label><input id="e-end" type="datetime-local" name="endsAt" defaultValue={toLocalInput(event?.endsAt)} className="input" /></div>
        </div>
        <div><label className="label icon-label" htmlFor="e-venue"><span className="icon-chip" aria-hidden="true"><LiMapPin /></span>Venue</label><input id="e-venue" name="venue" defaultValue={event?.venue ?? ""} className="input" /></div>
        <MarkdownField name="description" label="Details" defaultValue={event?.description ?? ""} rows={8} />
        <div><label className="label icon-label" htmlFor="e-int"><span className="icon-chip" aria-hidden="true"><LiSparkles /></span>Interest (optional)</label><select id="e-int" name="interestId" defaultValue={event?.interestId ?? ""} className="input"><option value="">None</option>{interests.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2"><input type="checkbox" name="allDay" defaultChecked={event?.allDay} /> All day</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="isFeast" defaultChecked={event?.isFeast} /> Feast day</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="cascadeDown" defaultChecked={event?.cascadeDown} /> Show on all pages below</label>
        </div>
      </ActionForm>
    </div>
  );
}

export async function EventDetail({ ctx, id }: { ctx: Ctx; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [event] = await db.select().from(schema.events).where(eq(schema.events.id, id));
  if (!event) notFound();
  const own = event.unitId === ctx.unit.id;
  if (ctx.rest[1] === "edit" && ctx.canManage && own) return <EventForm ctx={ctx} event={event} />;
  return (
    <article className="container-page max-w-3xl py-8">
      <Link href={sectionUrl(ctx.url, "events")} className="text-sm font-semibold">← Calendar</Link>
      {event.isFeast && <p className="mt-3"><span className="chip-gold">Feast day</span></p>}
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{event.title}</h1>
      <dl className="mt-4 grid gap-2 rounded-2xl bg-mist p-4 sm:grid-cols-2">
        <div><dt className="text-xs font-bold uppercase muted">When</dt><dd>{event.allDay ? `${fmtDate(event.startsAt, { weekday: "long" })}${event.endsAt ? ` – ${fmtDate(event.endsAt)}` : ""} (all day)` : `${fmtDateTime(event.startsAt)}${event.endsAt ? ` – ${fmtTime(event.endsAt)} WAT` : ""}`}</dd></div>
        {event.venue && <div><dt className="text-xs font-bold uppercase muted">Where</dt><dd>{event.venue}</dd></div>}
      </dl>
      <a href={`/api/events/${event.id}/ics`} className="btn-soft btn-sm mt-4">Add to my calendar</a>
      <div className="prose-mlg mt-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(event.description) }} />
      {ctx.canManage && own && (
        <div className="mt-8 flex gap-2">
          <Link href={`${sectionUrl(ctx.url, "events")}/${event.id}/edit`} className="btn-soft btn-sm">Edit event</Link>
          <form action={deleteEventAction}><input type="hidden" name="unitId" value={ctx.unit.id} /><input type="hidden" name="id" value={event.id} /><button className="btn-danger btn-sm">Delete</button></form>
        </div>
      )}
      <Comments targetType="event" targetId={event.id} viewer={ctx.viewer} />
    </article>
  );
}

