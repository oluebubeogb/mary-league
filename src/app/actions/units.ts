"use server";
import { refresh } from "next/cache";
import { cleanRich } from "@/lib/markdown";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { and, eq, count } from "drizzle-orm";
import { attempt, fail, str, bool, requireManage, requireViewer, type ActionState } from "@/lib/guard";
import { canAppointAdmin, canCreateChild, canRemoveAdmin, requiresAdmin, slugify, validateSlug, type Level } from "@/lib/permissions";
import { getUnit, unitUrl, getChain, urlFromChain } from "@/lib/units";
import { saveAvatar, saveImage } from "@/lib/uploads";
import { audit } from "@/lib/audit";
import { notifyUsers } from "@/lib/notify";
import type { Visibility } from "@/db/schema";

async function adminCount(unitId: string | null) {
  if (!unitId) return 0;
  const [r] = await db.select({ n: count() }).from(schema.unitAdmins).where(eq(schema.unitAdmins.unitId, unitId));
  return Number(r?.n ?? 0);
}

async function findUser(username: string) {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username.toLowerCase().replace(/^@/, "")));
  return u ?? null;
}

async function topLevelSlugTaken(slug: string, exceptId?: string) {
  const rows = await db.select({ id: schema.units.id, level: schema.units.level }).from(schema.units).where(eq(schema.units.slug, slug));
  return rows.some((r) => (r.level === "province" || r.level === "diocese") && r.id !== exceptId);
}

export async function saveUnitDetailsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const name = str(fd, "name") || unit.name;
    const slug = str(fd, "slug") || unit.slug;
    if (slug !== unit.slug) {
      if (unit.level === "national") fail("The national unit has no slug.");
      const e = validateSlug(slug); if (e) fail(e);
      if (unit.level === "province" || unit.level === "diocese") { if (await topLevelSlugTaken(slug, unit.id)) fail("Another province or diocese already uses that address."); }
      else {
        const [dup] = await db.select().from(schema.units).where(and(eq(schema.units.parentId, unit.parentId!), eq(schema.units.slug, slug)));
        if (dup) fail("A sibling unit already uses that address.");
      }
      // Keep the old address working.
      const oldUrl = await unitUrl(unit);
      await db.insert(schema.slugRedirects).values({ fromPath: oldUrl, unitId: unit.id }).onConflictDoUpdate({ target: schema.slugRedirects.fromPath, set: { unitId: unit.id } });
    }
    const cover = await saveImage(fd.get("cover") as File | null, `units/${unit.id}`);
    const avatar = await saveAvatar(fd.get("avatar") as File | null, `units/${unit.id}`);
    const before = { name: unit.name, slug: unit.slug, patron: unit.patron, tagline: unit.tagline, cathedral: unit.cathedral, coverImage: unit.coverImage, avatarImage: unit.avatarImage };
    // Only touch fields the form actually sent (the home-page edit panel sends fewer fields than Manage).
    const opt = (k: string, cur: string | null) => (fd.has(k) ? str(fd, k) || null : cur);
    const after = {
      name, slug, patron: opt("patron", unit.patron), tagline: opt("tagline", unit.tagline), cathedral: opt("cathedral", unit.cathedral),
      coverImage: bool(fd, "removeCover") ? null : cover ?? unit.coverImage,
      avatarImage: bool(fd, "removeAvatar") ? null : avatar ?? unit.avatarImage,
    };
    await db.update(schema.units).set(after).where(eq(schema.units.id, unit.id));
    await audit(viewer.id, "unit.update", { unitId: unit.id, targetType: "unit", targetId: unit.id, before, after });
    if (slug !== unit.slug) {
      const fresh = (await getUnit(unit.id))!;
      const chain = await getChain(fresh);
      // getChain is request-cached; rebuild with the fresh row.
      chain[chain.length - 1] = { ...fresh, slug };
      redirect(urlFromChain(chain) + "/manage");
    }
    refresh();
    return { ok: true, message: "Saved." };
  });
}

export async function createChildUnitAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const viewer = await requireViewer();
    const parent = await getUnit(str(fd, "parentId"));
    if (!parent) fail("Parent not found.");
    const can = canCreateChild(viewer, parent!);
    if (!can.ok) fail(can.reason!);
    const level = can.level as Level;
    const name = str(fd, "name");
    if (name.length < 3) fail("Give the unit a name.");
    const slug = str(fd, "slug") || slugify(name);
    const e = validateSlug(slug); if (e) fail(e);
    if (level === "province" || level === "diocese") { if (await topLevelSlugTaken(slug)) fail("That address is already used by a province or diocese."); }
    const [dup] = await db.select().from(schema.units).where(and(eq(schema.units.parentId, parent!.id), eq(schema.units.slug, slug)));
    if (dup) fail("A unit with that address already exists here.");
    const adminName = str(fd, "adminUsername");
    let admin = null;
    if (adminName) { admin = await findUser(adminName); if (!admin) fail(`No account called "${adminName}". Ask her to sign up first.`); }
    if (requiresAdmin(level) && !admin) fail(`A ${level} can't exist without an admin. Enter the username of the girl or adult who will run it.`);
    if (admin && admin.status === "suspended") fail("That account is suspended.");
    const id = crypto.randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(schema.units).values({
        id, level, name, slug, parentId: parent!.id, path: `${parent!.path}${id}/`, depth: parent!.depth + 1,
        patron: str(fd, "patron") || null, createdBy: viewer.id,
      });
      // Every unit gets its own group (members follow unit membership automatically).
      await tx.insert(schema.groups).values({ unitId: id, kind: "unit", name, description: `Everyone in ${name} and the units below it.`, createdBy: viewer.id }).onConflictDoNothing();
      if (admin) {
        await tx.insert(schema.unitAdmins).values({ unitId: id, userId: admin.id, appointedBy: viewer.id });
        if (admin.status === "pending") await tx.update(schema.users).set({ status: "verified" }).where(eq(schema.users.id, admin.id));
      }
    });
    await audit(viewer.id, "unit.create", { unitId: id, targetType: "unit", targetId: id, after: { name, slug, level, admin: admin?.username } });
    if (admin) await notifyUsers([admin.id], { kind: "admin", title: `You are now an admin of ${name}`, link: "/admin" });
    refresh();
    return { ok: true, message: `${name} created.` };
  });
}

export async function appointAdminAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const viewer = await requireViewer();
    const unit = await getUnit(str(fd, "unitId"));
    if (!unit) fail("Unit not found.");
    if (!canAppointAdmin(viewer, unit!, await adminCount(unit!.parentId))) fail("Admins are appointed by the level directly above.");
    const user = await findUser(str(fd, "username"));
    if (!user) fail("No account with that username. Ask her to sign up first.");
    if (user!.status === "suspended") fail("That account is suspended.");
    await db.insert(schema.unitAdmins).values({ unitId: unit!.id, userId: user!.id, appointedBy: viewer.id }).onConflictDoNothing();
    // Being appointed by an admin vouches for her.
    if (user!.status === "pending") await db.update(schema.users).set({ status: "verified" }).where(eq(schema.users.id, user!.id));
    await audit(viewer.id, "admin.appoint", { unitId: unit!.id, targetType: "user", targetId: user!.id, after: { username: user!.username } });
    await notifyUsers([user!.id], { kind: "admin", title: `You are now an admin of ${unit!.name}`, link: "/admin" });
    refresh();
    return { ok: true, message: `${user!.displayName} (@${user!.username}) is now an admin of ${unit!.name}.` };
  });
}

export async function removeAdminAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const viewer = await requireViewer();
    const unit = await getUnit(str(fd, "unitId"));
    if (!unit) fail("Unit not found.");
    const userId = str(fd, "userId");
    const r = canRemoveAdmin(viewer, unit!, await adminCount(unit!.parentId), await adminCount(unit!.id));
    if (!r.ok) fail(r.reason!);
    await db.delete(schema.unitAdmins).where(and(eq(schema.unitAdmins.unitId, unit!.id), eq(schema.unitAdmins.userId, userId)));
    await audit(viewer.id, "admin.remove", { unitId: unit!.id, targetType: "user", targetId: userId });
    refresh();
    return { ok: true, message: "Admin removed." };
  });
}

const vis = (v: string): Visibility => (v === "public" || v === "members" || v === "admins" ? v : "members");

export async function saveCarerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const id = str(fd, "id");
    const role = str(fd, "role") === "matron" ? "matron" : "chaplain";
    const name = str(fd, "name");
    if (!name) fail("Name is required.");
    const photo = await saveImage(fd.get("photo") as File | null, `carers/${unit.id}`, 600);
    let linkedUserId: string | null = null;
    const link = str(fd, "linkedUsername");
    if (link) { const u = await findUser(link); if (!u) fail(`No account called "${link}".`); linkedUserId = u!.id; }
    const values = {
      unitId: unit.id, role: role as "chaplain" | "matron", title: str(fd, "title") || null, name,
      phone: str(fd, "phone") || null, email: str(fd, "email") || null, note: str(fd, "note") || null,
      visibility: { phone: vis(str(fd, "visPhone")), email: vis(str(fd, "visEmail")), note: vis(str(fd, "visNote") || "public") },
      linkedUserId,
    };
    if (id) {
      const [cur] = await db.select().from(schema.carers).where(and(eq(schema.carers.id, id), eq(schema.carers.unitId, unit.id)));
      if (!cur) fail("Not found.");
      await db.update(schema.carers).set({ ...values, photo: bool(fd, "removePhoto") ? null : photo ?? cur!.photo }).where(eq(schema.carers.id, id));
      await audit(viewer.id, "carer.update", { unitId: unit.id, targetType: "carer", targetId: id, before: cur, after: values });
    } else {
      const [c] = await db.insert(schema.carers).values({ ...values, photo }).returning();
      await audit(viewer.id, "carer.create", { unitId: unit.id, targetType: "carer", targetId: c.id, after: values });
    }
    refresh();
    return { ok: true, message: "Saved." };
  });
}

export async function deleteCarerAction(fd: FormData) {
  const { viewer, unit } = await requireManage(str(fd, "unitId"));
  await db.delete(schema.carers).where(and(eq(schema.carers.id, str(fd, "id")), eq(schema.carers.unitId, unit.id)));
  await audit(viewer.id, "carer.delete", { unitId: unit.id, targetType: "carer", targetId: str(fd, "id") });
  refresh();
}

export async function savePageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer, unit } = await requireManage(str(fd, "unitId"));
    const kind = str(fd, "kind");
    if (!["about", "history", "patron", "privacy"].includes(kind)) fail("Unknown page.");
    if (kind === "privacy" && unit.level !== "national") fail("Privacy page is national only.");
    const title = str(fd, "title") || kind;
    const body = cleanRich(String(fd.get("body") ?? ""), 60_000);
    const image = await saveImage(fd.get("image") as File | null, `pages/${unit.id}`);
    const [cur] = await db.select().from(schema.pages).where(and(eq(schema.pages.unitId, unit.id), eq(schema.pages.kind, kind), eq(schema.pages.locale, "en")));
    const img = bool(fd, "removeImage") ? null : image ?? cur?.image ?? null;
    await db.insert(schema.pages).values({ unitId: unit.id, kind, title, body, image: img, updatedBy: viewer.id })
      .onConflictDoUpdate({ target: [schema.pages.unitId, schema.pages.kind, schema.pages.locale], set: { title, body, image: img, updatedBy: viewer.id, updatedAt: new Date() } });
    await audit(viewer.id, "page.save", { unitId: unit.id, targetType: "page", targetId: kind, before: cur ? { title: cur.title, body: cur.body } : null, after: { title, body } });
    refresh();
    return { ok: true, message: "Page saved." };
  });
}
