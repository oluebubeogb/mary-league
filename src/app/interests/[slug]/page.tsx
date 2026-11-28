import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { desc, eq } from "drizzle-orm";
import { getRoot } from "@/lib/units";
import { getViewer } from "@/lib/auth";
import { canManageUnit } from "@/lib/permissions";
import { renderMarkdown, excerpt } from "@/lib/markdown";
import { newsForUnit, eventsForUnit, carersFor, urlsForUnits, sectionUrl } from "@/lib/content";
import { fmtDate } from "@/lib/format";
import { EditPanel } from "@/components/Edit";
import { ActionForm } from "@/components/ActionForm";
import { MarkdownField, ImageField } from "@/components/fields";
import { saveInterestAction, addResourceAction, deleteResourceAction } from "@/app/actions/admin";
import { CarersCard } from "@/components/unit/Carers";
import { AlignLeft as LiAlignLeft, Tag as LiTag } from "lucide-react";
import { interestImage } from "@/lib/interest-image";
import { InterestPhoto } from "@/components/InterestPhoto";

export default async function InterestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [it] = await db.select().from(schema.interests).where(eq(schema.interests.slug, slug));
  if (!it || !it.enabled) notFound();
  const root = await getRoot();
  const v = await getViewer();
  const canEdit = canManageUnit(v, root);
  const [posts, events, resources] = await Promise.all([
    newsForUnit(root, { includeBelow: true, interestId: it.id, limit: 12 }),
    eventsForUnit(root, { includeBelow: true, interestId: it.id, from: new Date(), limit: 10 }),
    db.select().from(schema.interestResources).where(eq(schema.interestResources.interestId, it.id)).orderBy(desc(schema.interestResources.createdAt)),
  ]);
  const carers = it.slug === "wellbeing" ? await carersFor(root.id) : [];
  const urls = await urlsForUnits([...posts.map((p) => p.unit), ...events.map((e) => e.unit)]);
  return (
    <div>
      <section className="relative overflow-hidden bg-powder/50">
        <InterestPhoto it={it} alt="" sizes="100vw" className="hero-img absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/70 to-white/10" aria-hidden="true" />
        <div className="container-page relative py-12 sm:py-16">
          <Link href="/interests" className="fade-up text-sm font-semibold">← Interests</Link>
          <h1 className="fade-up mt-2 text-4xl font-semibold sm:text-5xl" style={{ animationDelay: "60ms" }}>{it.name}</h1>
          <p className="fade-up mt-2 max-w-2xl text-lg text-navy/80" style={{ animationDelay: "120ms" }}>{it.summary}</p>
        </div>
      </section>
      <div className="container-page grid gap-10 py-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-8">
          <div className="prose-mlg" dangerouslySetInnerHTML={{ __html: renderMarkdown(it.body) }} />
          {canEdit && (
            <EditPanel label={`Edit the ${it.name} page`}>
              <ActionForm action={saveInterestAction}>
                <input type="hidden" name="id" value={it.id} />
                <div><label className="label icon-label" htmlFor="i-name"><span className="icon-chip" aria-hidden="true"><LiTag /></span>Name</label><input id="i-name" name="name" defaultValue={it.name} className="input" /></div>
                <div><label className="label icon-label" htmlFor="i-sum"><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Summary</label><input id="i-sum" name="summary" defaultValue={it.summary} className="input" /></div>
                <MarkdownField name="body" defaultValue={it.body} rows={12} />
                <ImageField name="cover" label="Picture (shown on the interest card and at the top of this page)" current={interestImage(it)} />
                {it.coverImage && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="removeCover" /> Remove the uploaded picture (use the default image again)</label>}
              </ActionForm>
            </EditPanel>
          )}
          <section>
            <h2 className="section-title">Latest</h2>
            {posts.length ? <ul className="mt-3 space-y-3">{posts.map(({ post, unit }) => <li key={post.id}><Link href={`${sectionUrl(urls[unit.id], "news")}/${post.id}`} className="font-semibold">{post.title}</Link><p className="text-sm muted">{unit.shortName ?? unit.name} · {fmtDate(post.publishedAt)} · {excerpt(post.body, 100)}</p></li>)}</ul>
              : <p className="mt-2 muted">No posts yet. Admins can tag news with “{it.name}” at any level.</p>}
          </section>
          {events.length > 0 && <section><h2 className="section-title">Events</h2><ul className="mt-3 space-y-2">{events.map(({ event, unit }) => <li key={event.id}><Link href={`${sectionUrl(urls[unit.id], "events")}/${event.id}`} className="font-semibold">{event.title}</Link> <span className="text-sm muted">{fmtDate(event.startsAt)} · {unit.shortName ?? unit.name}</span></li>)}</ul></section>}
        </div>
        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="font-serif text-xl font-semibold">Resources</h2>
            {resources.length ? <ul className="mt-2 space-y-3">{resources.map((r) => <li key={r.id}>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold">{r.title} ↗</a> : <span className="font-semibold">{r.title}</span>}{r.description && <p className="text-sm muted">{r.description}</p>}
              {canEdit && <form action={deleteResourceAction}><input type="hidden" name="id" value={r.id} /><button className="text-xs text-red-700">Remove</button></form>}</li>)}</ul> : <p className="mt-2 text-sm muted">None yet.</p>}
            {canEdit && (
              <EditPanel label="Add resource" className="mt-3">
                <ActionForm action={addResourceAction} resetOnSuccess submit="Add" className="space-y-2">
                  <input type="hidden" name="interestId" value={it.id} /><input type="hidden" name="unitId" value={root.id} />
                  <input name="title" required placeholder="Title" className="input" aria-label="Title" />
                  <input name="url" placeholder="https://…" className="input" aria-label="Link" />
                  <input name="description" placeholder="Short description" className="input" aria-label="Description" />
                </ActionForm>
              </EditPanel>
            )}
          </section>
          {it.slug === "wellbeing" && (carers.length ? <CarersCard carers={carers} signedIn={!!v} admin={canEdit} /> : <section className="card p-5"><h2 className="font-serif text-xl">Need someone to talk to?</h2><p className="mt-1 text-sm">Your parish and diocese pages list your chaplain and matron.</p></section>)}
        </aside>
      </div>
    </div>
  );
}
