"use server";
import { queueActivity, albumDelaySec } from "@/lib/mail/activity";
import { refresh } from "next/cache";
import { cleanRich } from "@/lib/markdown";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { attempt, fail, str, bool, requireManage, requireViewer, type ActionState } from "@/lib/guard";
import { canManageUnit } from "@/lib/permissions";
import { getUnit, unitUrl } from "@/lib/units";
import { saveImage } from "@/lib/uploads";
import { audit } from "@/lib/audit";
import { deleteObject } from "@/lib/storage";
import { VARIANTS } from "@/worker/jobs";

/** Lagos time is UTC+1 all year; datetime-local values are read as Lagos time. */
function parseLocal(v: string): Date | null {
  if (!v) return null;
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : `${v.length === 10 ? v + "T00:00" : v}:00+01:00`);
  return isNaN(d.getTime()) ? null : d;
}

export async function savePostAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const id = str(fd, "id");
    const title = str(fd, "title");
    if (!title) fail("Add a title.");
    const cover = await saveImage(fd.get("cover") as File | null, `posts/${unit.id}`);
    const values = {
      title, body: cleanRich(String(fd.get("body") ?? ""), 60_000), kind: str(fd, "kind") === "announcement" ? "announcement" : "news",
      cascadeDown: bool(fd, "cascadeDown"), interestId: str(fd, "interestId") || null, status: bool(fd, "draft") ? "draft" : "published", updatedAt: new Date(),
    };
    let postId = id;
    if (id) {
      const [cur] = await db.select().from(schema.posts).where(and(eq(schema.posts.id, id), eq(schema.posts.unitId, unit.id)));
      if (!cur) fail("Not found.");
      await db.update(schema.posts).set({ ...values, coverImage: bool(fd, "removeCover") ? null : cover ?? cur!.coverImage }).where(eq(schema.posts.id, id));
      await audit(viewer.id, "post.update", { unitId: unit.id, targetType: "post", targetId: id, before: { title: cur!.title, body: cur!.body }, after: values });
      if (cur!.status === "draft" && values.status === "published") await queueActivity(values.kind as "news" | "announcement", id);
    } else {
      const [p] = await db.insert(schema.posts).values({ ...values, unitId: unit.id, authorId: viewer.id, coverImage: cover }).returning();
      postId = p.id;
      await audit(viewer.id, "post.create", { unitId: unit.id, targetType: "post", targetId: p.id, after: values });
      if (values.status === "published") await queueActivity(values.kind as "news" | "announcement", p.id);
    }
    const base = await unitUrl(unit);
    redirect(`${base === "/" ? "" : base}/news/${postId}`);
  });
}

export async function deletePostAction(fd: FormData) {
  const { viewer, unit } = await requireManage(str(fd, "unitId"));
  await db.delete(schema.posts).where(and(eq(schema.posts.id, str(fd, "id")), eq(schema.posts.unitId, unit.id)));
  await audit(viewer.id, "post.delete", { unitId: unit.id, targetType: "post", targetId: str(fd, "id") });
  const base = await unitUrl(unit);
  redirect(`${base === "/" ? "" : base}/news`);
}

export async function saveEventAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const id = str(fd, "id");
    const title = str(fd, "title");
    const startsAt = parseLocal(str(fd, "startsAt"));
    const endsAt = parseLocal(str(fd, "endsAt"));
    if (!title || !startsAt) fail("Add a title and a start date.");
    if (endsAt && endsAt < startsAt!) fail("The end is before the start.");
    const values = {
      title, description: cleanRich(String(fd.get("description") ?? ""), 30_000), venue: str(fd, "venue") || null,
      startsAt: startsAt!, endsAt, allDay: bool(fd, "allDay"), isFeast: bool(fd, "isFeast"), cascadeDown: bool(fd, "cascadeDown"),
      interestId: str(fd, "interestId") || null,
    };
    let eventId = id;
    if (id) {
      const [cur] = await db.select().from(schema.events).where(and(eq(schema.events.id, id), eq(schema.events.unitId, unit.id)));
      if (!cur) fail("Not found.");
      await db.update(schema.events).set(values).where(eq(schema.events.id, id));
      await audit(viewer.id, "event.update", { unitId: unit.id, targetType: "event", targetId: id, before: cur, after: values });
    } else {
      const [e] = await db.insert(schema.events).values({ ...values, unitId: unit.id, createdBy: viewer.id }).returning();
      eventId = e.id;
      await audit(viewer.id, "event.create", { unitId: unit.id, targetType: "event", targetId: e.id, after: values });
      if (values.startsAt.getTime() > Date.now()) await queueActivity("event", e.id);
    }
    const base = await unitUrl(unit);
    redirect(`${base === "/" ? "" : base}/events/${eventId}`);
  });
}

export async function deleteEventAction(fd: FormData) {
  const { viewer, unit } = await requireManage(str(fd, "unitId"));
  await db.delete(schema.events).where(and(eq(schema.events.id, str(fd, "id")), eq(schema.events.unitId, unit.id)));
  await audit(viewer.id, "event.delete", { unitId: unit.id, targetType: "event", targetId: str(fd, "id") });
  const base = await unitUrl(unit);
  redirect(`${base === "/" ? "" : base}/events`);
}

export async function saveAlbumAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const id = str(fd, "id");
    const title = str(fd, "title");
    if (!title) fail("Give the album a title.");
    const values = { title, description: str(fd, "description"), eventId: str(fd, "eventId") || null };
    let albumId = id;
    if (id) {
      await db.update(schema.albums).set(values).where(and(eq(schema.albums.id, id), eq(schema.albums.unitId, unit.id)));
    } else {
      const [a] = await db.insert(schema.albums).values({ ...values, unitId: unit.id, createdBy: viewer.id }).returning();
      albumId = a.id;
    }
    await audit(viewer.id, id ? "album.update" : "album.create", { unitId: unit.id, targetType: "album", targetId: albumId, after: values });
    const base = await unitUrl(unit);
    redirect(`${base === "/" ? "" : base}/gallery/${albumId}`);
  });
}

export async function deleteAlbumAction(fd: FormData) {
  const { viewer, unit } = await requireManage(str(fd, "unitId"));
  const id = str(fd, "id");
  const ph = await db.select().from(schema.photos).where(eq(schema.photos.albumId, id));
  for (const p of ph) for (const v of Object.keys(VARIANTS)) await deleteObject(`${p.key}-${v}.webp`);
  await db.delete(schema.albums).where(and(eq(schema.albums.id, id), eq(schema.albums.unitId, unit.id)));
  await audit(viewer.id, "album.delete", { unitId: unit.id, targetType: "album", targetId: id });
  const base = await unitUrl(unit);
  redirect(`${base === "/" ? "" : base}/gallery`);
}

async function photoForAdmin(photoId: string) {
  const v = await requireViewer();
  const [p] = await db.select().from(schema.photos).where(eq(schema.photos.id, photoId));
  if (!p) fail("Photo not found.");
  const unit = await getUnit(p!.unitId);
  if (!unit || !canManageUnit(v, unit)) fail("Only admins can change photos.");
  return { v, p: p!, unit: unit! };
}

export async function updatePhotoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { v, p, unit } = await photoForAdmin(str(fd, "photoId"));
    const values = { altText: str(fd, "altText").slice(0, 300), caption: str(fd, "caption").slice(0, 500), altTextIsAi: false };
    await db.update(schema.photos).set(values).where(eq(schema.photos.id, p.id));
    if (bool(fd, "makeCover")) await db.update(schema.albums).set({ coverPhotoId: p.id }).where(eq(schema.albums.id, p.albumId));
    await audit(v.id, "photo.update", { unitId: unit.id, targetType: "photo", targetId: p.id, after: values });
    refresh();
    return { ok: true, message: "Saved." };
  });
}

export async function reviewPhotoAction(fd: FormData) {
  const { v, p, unit } = await photoForAdmin(str(fd, "photoId"));
  const decision = str(fd, "decision");
  if (decision === "delete" || decision === "reject") {
    for (const k of Object.keys(VARIANTS)) await deleteObject(`${p.key}-${k}.webp`);
    await db.delete(schema.photos).where(eq(schema.photos.id, p.id));
  } else {
    await db.update(schema.photos).set({ status: "published", reviewedBy: v.id }).where(eq(schema.photos.id, p.id));
    await queueActivity("album", p.albumId, { delaySec: albumDelaySec() });
  }
  await audit(v.id, `photo.${decision}`, { unitId: unit.id, targetType: "photo", targetId: p.id });
  refresh();
}
