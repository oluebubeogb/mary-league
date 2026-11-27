"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { createSession, destroySession, hashPassword, verifyPassword, superAdminUsername } from "@/lib/auth";
import { validateUsername } from "@/lib/permissions";
import { attempt, fail, str, requireViewer, type ActionState } from "@/lib/guard";
import { rateLimit } from "@/lib/ratelimit";
import { getRoot } from "@/lib/units";
import { createMembership } from "@/lib/memberships";
import { audit } from "@/lib/audit";

async function ip() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    if (!(await rateLimit(`signup:${await ip()}`, 10, 3600))) fail("Too many sign-ups from this network. Please try again later.");
    const displayName = str(fd, "displayName").slice(0, 40);
    const username = str(fd, "username").toLowerCase();
    const password = String(fd.get("password") ?? "");
    const birthYear = Number(str(fd, "birthYear"));
    const unitId = str(fd, "unitId");
    const dioceseId = str(fd, "dioceseId");
    const parishName = str(fd, "parishName").slice(0, 120);
    if (!displayName) fail("Please tell us your first name.");
    if (/\d{6,}|@/.test(displayName)) fail("Please use just your first name.");
    const uerr = validateUsername(username); if (uerr) fail(uerr);
    const now = new Date().getFullYear();
    if (!Number.isInteger(birthYear) || birthYear < now - 110 || birthYear > now - 3) fail("Please enter the year you were born, e.g. 2010.");
    if (password.length < 8) fail("Password must be at least 8 characters.");
    const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username));
    if (taken) fail("That username is taken. Try another.");
    const isSuper = username === superAdminUsername();
    const [user] = await db.insert(schema.users).values({
      username, displayName, birthYear, passwordHash: await hashPassword(password),
      status: isSuper ? "verified" : "pending", isSuperAdmin: isSuper,
    }).returning();
    if (isSuper) {
      const root = await getRoot();
      await db.insert(schema.unitAdmins).values({ unitId: root.id, userId: user.id }).onConflictDoNothing();
      await audit(user.id, "super-admin.bootstrap", { unitId: root.id });
    }
    await createMembership(user.id, unitId, dioceseId, parishName, true);
    await createSession(user.id);
    redirect(isSuper ? "/admin" : "/account?welcome=1");
  });
}

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const username = str(fd, "username").toLowerCase();
    const password = String(fd.get("password") ?? "");
    if (!(await rateLimit(`login:${await ip()}`, 20, 900)) || !(await rateLimit(`login-u:${username}`, 8, 900))) fail("Too many attempts. Wait 15 minutes and try again.");
    const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username));
    if (!u || !(await verifyPassword(u.passwordHash, password))) fail("Username or password is not right.");
    if (u!.status === "suspended") fail("This account is suspended. Contact your parish admin.");
    await createSession(u!.id);
    const next = str(fd, "next");
    redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function updateProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const displayName = str(fd, "displayName").slice(0, 40);
    const email = str(fd, "email").slice(0, 120) || null;
    if (!displayName) fail("Name is required.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("That email doesn't look right.");
    await db.update(schema.users).set({ displayName, email }).where(eq(schema.users.id, v.id));
    refresh();
    return { ok: true, message: "Saved." };
  });
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const cur = String(fd.get("current") ?? ""); const next = String(fd.get("next") ?? "");
    if (!(await verifyPassword(v.user.passwordHash, cur))) fail("Current password is not right.");
    if (next.length < 8) fail("New password must be at least 8 characters.");
    await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, v.id));
    return { ok: true, message: "Password changed." };
  });
}

export async function joinUnitAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const existing = await db.select().from(schema.memberships).where(eq(schema.memberships.userId, v.id));
    const m = await createMembership(v.id, str(fd, "unitId"), str(fd, "dioceseId"), str(fd, "parishName"), existing.length === 0);
    if (!m) fail("Choose your parish, or your diocese and type your parish name.");
    refresh();
    return { ok: true, message: "Request sent. Your parish admin will approve it." };
  });
}

export async function setPrimaryAction(fd: FormData) {
  const v = await requireViewer();
  const id = str(fd, "membershipId");
  await db.update(schema.memberships).set({ isPrimary: false }).where(eq(schema.memberships.userId, v.id));
  await db.update(schema.memberships).set({ isPrimary: true }).where(and(eq(schema.memberships.id, id), eq(schema.memberships.userId, v.id)));
  refresh();
}

export async function leaveMembershipAction(fd: FormData) {
  const v = await requireViewer();
  await db.delete(schema.memberships).where(and(eq(schema.memberships.id, str(fd, "membershipId")), eq(schema.memberships.userId, v.id)));
  refresh();
}
