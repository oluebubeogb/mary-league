import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { spGet } from "./ctx";
import { albumsForUnit, sectionUrl, urlsForUnits } from "@/lib/content";
import { Empty } from "./Shell";
import { Comments } from "./Comments";
import { Lightbox } from "./Lightbox";
import { Uploader } from "./Uploader";
import { ActionForm } from "@/components/ActionForm";
import { EditPanel } from "@/components/Edit";
import { saveAlbumAction, deleteAlbumAction, updatePhotoAction, reviewPhotoAction } from "@/app/actions/content";
import { canContribute } from "@/lib/permissions";
import { AlignLeft as LiAlignLeft, Heading as LiHeading } from "lucide-react";

export async function GalleryList({ ctx }: { ctx: Ctx }) {
  const { unit, url, canManage, sp } = ctx;
  const below = spGet(sp, "below") !== "0";
  const albums = await albumsForUnit(unit, { includeBelow: below, limit: 120 });
  const urls = await urlsForUnits(albums.map((a) => a.unit));
  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="section-title">Gallery</h1>
        <Link href={`${sectionUrl(url, "gallery")}?below=${below ? "0" : "1"}`} className="btn-soft btn-sm">{below ? "Only this level" : "Include levels below"}</Link>
      </div>
      {canManage && (
        <EditPanel label="New album" className="mt-4">
          <ActionForm action={saveAlbumAction} submit="Create album" className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="unitId" value={unit.id} />
            <div><label className="label icon-label" htmlFor="a-title"><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id="a-title" name="title" required className="input" /></div>
            <div><label className="label icon-label" htmlFor="a-desc"><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Description</label><input id="a-desc" name="description" className="input" /></div>
          </ActionForm>
        </EditPanel>
      )}
      {albums.length ? (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {albums.map(({ album, unit: au, cover, count }) => (
            <li key={album.id}>
              <Link href={`${sectionUrl(urls[au.id], "gallery")}/${album.id}`} className="group block no-underline">
                <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-powder" style={cover?.blurDataUrl ? { backgroundImage: `url(${cover.blurDataUrl})`, backgroundSize: "cover" } : undefined}>
                  {cover ? <img src={`/media/${cover.key}-sm.webp`} alt={cover.altText} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" /> : <div className="grid h-full place-items-center text-sm muted">No photos yet</div>}
                </div>
                <p className="mt-2 font-semibold text-navy">{album.title}</p>
                <p className="text-xs muted">{count} photos{au.id !== unit.id ? ` · ${au.shortName ?? au.name}` : ""}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : <div className="mt-6"><Empty>No albums yet.</Empty></div>}
    </div>
  );
}

export async function AlbumView({ ctx, id }: { ctx: Ctx; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [album] = await db.select().from(schema.albums).where(and(eq(schema.albums.id, id), eq(schema.albums.unitId, ctx.unit.id)));
  if (!album) notFound();
  const statuses = ctx.canManage ? (["published", "pending", "processing"] as const) : (["published"] as const);
  const photos = await db.select().from(schema.photos).where(and(eq(schema.photos.albumId, id), inArray(schema.photos.status, [...statuses]))).orderBy(asc(schema.photos.sortOrder), asc(schema.photos.createdAt));
  const published = photos.filter((p) => p.status === "published");
  const pending = photos.filter((p) => p.status !== "published");
  return (
    <div className="container-page py-8">
      <Link href={sectionUrl(ctx.url, "gallery")} className="text-sm font-semibold">← All albums</Link>
      <h1 className="mt-2 section-title">{album.title}</h1>
      {album.description && <p className="mt-1 muted">{album.description}</p>}
      <p className="mt-1 text-sm muted">{published.length} photos · Tap a photo for fullscreen. Swipe, pinch to zoom, or press play for a slideshow.</p>
      <div className="mt-6">
        {published.length ? (
          <Lightbox galleryId={`g-${album.id.slice(0, 8)}`} photos={published.map((p) => ({ id: p.id, key: p.key, w: p.width ?? 1600, h: p.height ?? 1200, alt: p.altText, caption: p.caption, blur: p.blurDataUrl }))} />
        ) : <Empty>No photos yet.</Empty>}
      </div>

      {(ctx.canManage || canContribute(ctx.viewer?.user ?? null)) && (
        <EditPanel label={ctx.canManage ? "Add photos" : "Suggest photos for this album"} className="mt-8">
          <Uploader albumId={album.id} isAdmin={ctx.canManage} />
          {!ctx.canManage && <p className="mt-2 text-xs muted">Admins check every photo before it appears.</p>}
        </EditPanel>
      )}

      {ctx.canManage && (
        <>
          {pending.length > 0 && (
            <section className="mt-8">
              <h2 className="font-serif text-xl">Waiting for review ({pending.length})</h2>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {pending.map((p) => (
                  <li key={p.id} className="card overflow-hidden">
                    {p.status === "processing" ? <div className="grid aspect-square place-items-center bg-mist text-sm muted">Processing…</div> : <img src={`/media/${p.key}-sm.webp`} alt={p.altText} className="aspect-square w-full object-cover" />}
                    <form action={reviewPhotoAction} className="flex gap-1 p-2">
                      <input type="hidden" name="photoId" value={p.id} />
                      <button name="decision" value="approve" className="btn-primary btn-sm flex-1" disabled={p.status === "processing"}>Publish</button>
                      <button name="decision" value="reject" className="btn-danger btn-sm">✕</button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <EditPanel label="Edit photo descriptions (alt text and captions)" className="mt-6">
            <ul className="space-y-4">
              {published.map((p) => (
                <li key={p.id} className="flex gap-3">
                  <img src={`/media/${p.key}-sm.webp`} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                  <ActionForm action={updatePhotoAction} className="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_auto]" submitClass="btn-soft btn-sm self-end">
                    <input type="hidden" name="photoId" value={p.id} />
                    <div><label className="label text-xs" htmlFor={`alt-${p.id}`}>Alt text {p.altTextIsAi && <span className="chip ml-1">AI draft</span>}</label><input id={`alt-${p.id}`} name="altText" defaultValue={p.altText} className="input py-1.5 text-sm" /></div>
                    <div><label className="label text-xs" htmlFor={`cap-${p.id}`}>Caption</label><input id={`cap-${p.id}`} name="caption" defaultValue={p.caption} className="input py-1.5 text-sm" /></div>
                    <label className="flex items-center gap-1 self-end pb-2 text-xs"><input type="checkbox" name="makeCover" /> Cover</label>
                  </ActionForm>
                  <form action={reviewPhotoAction}><input type="hidden" name="photoId" value={p.id} /><button name="decision" value="delete" className="btn-danger btn-sm" aria-label="Delete photo">Delete</button></form>
                </li>
              ))}
            </ul>
          </EditPanel>
          <EditPanel label="Album settings" className="mt-4">
            <ActionForm action={saveAlbumAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="unitId" value={ctx.unit.id} /><input type="hidden" name="id" value={album.id} />
              <div><label className="label icon-label" htmlFor="as-title"><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id="as-title" name="title" defaultValue={album.title} className="input" /></div>
              <div><label className="label icon-label" htmlFor="as-desc"><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Description</label><input id="as-desc" name="description" defaultValue={album.description} className="input" /></div>
            </ActionForm>
            <form action={deleteAlbumAction} className="mt-4"><input type="hidden" name="unitId" value={ctx.unit.id} /><input type="hidden" name="id" value={album.id} /><button className="btn-danger btn-sm">Delete album and all its photos</button></form>
          </EditPanel>
        </>
      )}
      <Comments targetType="album" targetId={album.id} viewer={ctx.viewer} />
    </div>
  );
}
