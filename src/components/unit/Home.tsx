import Link from "next/link";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { getChildren, childUrl, adminCounts } from "@/lib/units";
import { newsForUnit, eventsForUnit, albumsForUnit, carersFor, sectionUrl, urlsForUnits } from "@/lib/content";
import { LEVEL_LABEL, childLevel } from "@/lib/permissions";
import { renderMarkdown, excerpt } from "@/lib/markdown";
import { mediaUrl } from "@/lib/storage";
import { fmtDate, fmtTime, lagosParts } from "@/lib/format";
import { CarersCard } from "./Carers";
import { Empty } from "./Shell";
import { EditPanel } from "@/components/Edit";
import { ActionForm } from "@/components/ActionForm";
import { ImageField, MarkdownField } from "@/components/fields";
import { saveUnitDetailsAction, savePageAction } from "@/app/actions/units";
import { ChildFilter } from "./ChildFilter";

export async function UnitHome({ ctx }: { ctx: Ctx }) {
  const { unit, url, canManage, viewer } = ctx;
  const [children, news, events, albums, carers, [about]] = await Promise.all([
    getChildren(unit.id),
    newsForUnit(unit, { limit: 4 }),
    eventsForUnit(unit, { from: new Date(), limit: 5 }),
    albumsForUnit(unit, { includeBelow: true, limit: 4 }),
    carersFor(unit.id),
    db.select().from(schema.pages).where(and(eq(schema.pages.unitId, unit.id), eq(schema.pages.kind, "about"))),
  ]);
  const counts = await adminCounts(children.map((c) => c.id));
  const cl = childLevel(unit.level);
  const newsUrls = await urlsForUnits(news.map((n) => n.unit));
  const albumUrls = await urlsForUnits(albums.map((a) => a.unit));
  return (
    <div className="container-page grid gap-10 py-8 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-10">
        {canManage && (
          <EditPanel label="Edit this page's heading and cover photo">
            <ActionForm action={saveUnitDetailsAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="unitId" value={unit.id} />
              <div className="sm:col-span-2"><label className="label" htmlFor="tagline">Tagline</label><input id="tagline" name="tagline" defaultValue={unit.tagline ?? ""} className="input" placeholder="A short welcome line" /></div>
              <div><label className="label" htmlFor="patron">Patron saint</label><input id="patron" name="patron" defaultValue={unit.patron ?? ""} className="input" /></div>
              <div><ImageField name="cover" label="Cover photo" current={mediaUrl(unit.coverImage)} removeName="removeCover" /></div>
            </ActionForm>
          </EditPanel>
        )}

        {about && (
          <section aria-labelledby="about-h">
            <h2 id="about-h" className="section-title">Welcome</h2>
            <p className="mt-2 text-lg">{excerpt(about.body, 320)}</p>
            <Link href={sectionUrl(url, "about")} className="mt-2 inline-block font-semibold">Read more about us →</Link>
          </section>
        )}

        {cl && (
          <section aria-labelledby="children-h">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 id="children-h" className="section-title">{LEVEL_LABEL[cl]}{cl === "diocese" ? "s and archdioceses" : cl === "parish" ? "es" : "s"}</h2>
              {canManage && <Link href={sectionUrl(url, "manage") + "#add-child"} className="btn-soft btn-sm">+ Add {LEVEL_LABEL[cl].toLowerCase()}</Link>}
            </div>
            {children.length ? (
              <ChildFilter count={children.length}>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-filter-list>
                  {children.map((c) => (
                    <li key={c.id} data-name={c.name.toLowerCase()}>
                      <Link href={childUrl(url, c)} className="card flex h-full items-center gap-3 p-4 no-underline hover:border-marian">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-powder font-serif text-lg font-bold text-navy">{(c.shortName ?? c.name).replace(/^(Archdiocese|Diocese) of /, "").charAt(0)}</span>
                        <span className="min-w-0">
                          <span className="block font-semibold text-navy">{c.name}</span>
                          <span className="block text-xs muted">{c.patron ?? LEVEL_LABEL[c.level]}{counts[c.id] ? "" : " · no admin yet"}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </ChildFilter>
            ) : (
              <div className="mt-4"><Empty>No {LEVEL_LABEL[cl].toLowerCase()}es listed yet.{canManage ? " Add the first one, with her admin." : " Your admins will add them soon."}</Empty></div>
            )}
          </section>
        )}

        <section aria-labelledby="news-h">
          <div className="flex items-end justify-between"><h2 id="news-h" className="section-title">News and announcements</h2><Link href={sectionUrl(url, "news")} className="text-sm font-semibold">All news →</Link></div>
          {news.length ? (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {news.map(({ post, unit: pu }) => (
                <li key={post.id}>
                  <Link href={`${sectionUrl(newsUrls[pu.id], "news")}/${post.id}`} className="card block h-full overflow-hidden no-underline hover:border-marian">
                    {post.coverImage && <img src={mediaUrl(post.coverImage)!} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
                    <div className="p-4">
                      <div className="flex flex-wrap gap-1.5">{post.kind === "announcement" && <span className="chip-gold">Announcement</span>}{pu.id !== unit.id && <span className="chip">From {pu.shortName ?? pu.name}</span>}</div>
                      <h3 className="mt-2 text-lg font-semibold text-navy">{post.title}</h3>
                      <p className="mt-1 text-sm muted">{fmtDate(post.publishedAt)} · {excerpt(post.body, 110)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="mt-4"><Empty>No news yet.</Empty></div>}
        </section>

        {albums.length > 0 && (
          <section aria-labelledby="gal-h">
            <div className="flex items-end justify-between"><h2 id="gal-h" className="section-title">Gallery</h2><Link href={sectionUrl(url, "gallery")} className="text-sm font-semibold">All albums →</Link></div>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {albums.map(({ album, unit: au, cover, count }) => (
                <li key={album.id}>
                  <Link href={`${sectionUrl(albumUrls[au.id], "gallery")}/${album.id}`} className="group block no-underline">
                    <div className="aspect-square overflow-hidden rounded-2xl bg-powder" style={cover?.blurDataUrl ? { backgroundImage: `url(${cover.blurDataUrl})`, backgroundSize: "cover" } : undefined}>
                      {cover && <img src={`/media/${cover.key}-sm.webp`} alt={cover.altText} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />}
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-navy">{album.title}</p><p className="text-xs muted">{count} photos</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-6">
        <section aria-labelledby="ev-h" className="card p-5">
          <div className="flex items-end justify-between"><h2 id="ev-h" className="font-serif text-xl font-semibold">Upcoming</h2><Link href={sectionUrl(url, "events")} className="text-sm font-semibold">Calendar →</Link></div>
          {events.length ? (
            <ul className="mt-3 space-y-3">
              {events.map(({ event }) => { const p = lagosParts(event.startsAt); return (
                <li key={event.id} className="flex gap-3">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-center leading-tight ${event.isFeast ? "bg-gold/20" : "bg-powder"}`}>
                    <span className="text-[10px] font-bold uppercase">{fmtDate(event.startsAt, { month: "short", day: undefined, year: undefined })}</span>
                    <span className="font-serif text-lg font-bold">{p.day}</span>
                  </span>
                  <Link href={`${sectionUrl(url, "events")}/${event.id}`} className="min-w-0 no-underline">
                    <span className="block font-semibold text-navy">{event.title}</span>
                    <span className="block text-xs muted">{event.allDay ? "All day" : `${fmtTime(event.startsAt)} WAT`}{event.venue ? ` · ${event.venue}` : ""}</span>
                  </Link>
                </li>
              ); })}
            </ul>
          ) : <p className="mt-2 text-sm muted">Nothing planned yet.</p>}
        </section>
        <CarersCard carers={carers} signedIn={!!viewer} admin={canManage} />
        <section className="card overflow-hidden">
          <div className="bg-marian p-5 text-white">
            <h2 className="font-serif text-xl font-semibold text-white">Pray the rosary</h2>
            <p className="text-sm text-white/85">In English, Igbo, Yoruba and Hausa. Works offline.</p>
            <Link href="/rosary" className="btn mt-3 bg-white text-marian hover:bg-powder">Start praying</Link>
          </div>
        </section>
      </aside>
    </div>
  );
}

export async function PageView({ ctx, kind }: { ctx: Ctx; kind: "about" | "history" | "patron" | "privacy" }) {
  const { unit, url, canManage } = ctx;
  const [page] = await db.select().from(schema.pages).where(and(eq(schema.pages.unitId, unit.id), eq(schema.pages.kind, kind), eq(schema.pages.locale, "en")));
  const defaults: Record<string, string> = { about: `About ${unit.name}`, history: "Our history", patron: unit.patron ? `Our patron: ${unit.patron}` : "Our patron saint", privacy: "Privacy and safeguarding" };
  const tabs = kind === "privacy" ? [] : (["about", "history", "patron"] as const);
  return (
    <div className="container-page max-w-3xl py-8">
      {tabs.length > 0 && (
        <nav aria-label="About pages" className="mb-6 flex gap-2">
          {tabs.map((k) => <Link key={k} href={sectionUrl(url, k)} aria-current={k === kind ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-bold no-underline ${k === kind ? "bg-powder text-navy" : "text-navy/70 hover:bg-mist"}`}>{k === "about" ? "About" : k === "history" ? "History" : "Patron saint"}</Link>)}
        </nav>
      )}
      <h1 className="text-3xl font-semibold sm:text-4xl">{page?.title ?? defaults[kind]}</h1>
      {page?.image && <img src={mediaUrl(page.image)!} alt="" className="mt-6 w-full rounded-2xl" />}
      {page?.body ? <div className="prose-mlg mt-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body) }} /> : <div className="mt-4"><Empty>This page hasn&apos;t been written yet.</Empty></div>}
      {page && <p className="mt-6 text-xs muted">Last updated {fmtDate(page.updatedAt)}</p>}
      {canManage && (
        <EditPanel label="Edit this page" className="mt-8" open={!page}>
          <ActionForm action={savePageAction}>
            <input type="hidden" name="unitId" value={unit.id} /><input type="hidden" name="kind" value={kind} />
            <div><label className="label" htmlFor="pg-title">Title</label><input id="pg-title" name="title" defaultValue={page?.title ?? defaults[kind]} className="input" /></div>
            <MarkdownField name="body" defaultValue={page?.body ?? ""} rows={14} />
            <ImageField name="image" label="Picture (optional)" current={mediaUrl(page?.image)} removeName="removeImage" />
          </ActionForm>
        </EditPanel>
      )}
    </div>
  );
}
