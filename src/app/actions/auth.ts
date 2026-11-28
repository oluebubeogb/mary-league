"use server";
import { sendWelcome, sendPasswordChanged } from "@/lib/mail/notices";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { createSession, destroySession, hashPassword, verifyPassword, isListedSuperAdmin, promoteIfListed, unsignValue } from "@/lib/auth";
import { validateUsername } from "@/lib/permissions";
import { classifyIdentifier, normalizeEmail, normalizePhone } from "@/lib/identity";
import { GOOGLE_PENDING_COOKIE, safeNext, type PendingGoogle } from "@/lib/google";
import { saveAvatar, saveAvatarBuffer } from "@/lib/uploads";
import { deleteObject } from "@/lib/storage";
import { attempt, fail, str, bool, requireViewer, type ActionState } from "@/lib/guard";
import { rateLimit } from "@/lib/ratelimit";
import { createMembership } from "@/lib/memberships";

async function ip() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

/** Validate optional contact details and make sure nobody else already uses them. */
async function checkContacts(emailRaw: string, phoneRaw: string, exceptUserId?: string) {
  const email = emailRaw ? normalizeEmail(emailRaw) : null;
  if (emailRaw && !email) fail("That email doesn't look right.");
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) fail("That phone number doesn't look right. Try 0803 123 4567 or +234 803 123 4567.");
  if (email) {
    const [t] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (t && t.id !== exceptUserId) fail("That email is already used by another account. Try signing in instead.");
  }
  if (phone) {
    const [t] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.phone, phone));
    if (t && t.id !== exceptUserId) fail("That phone number is already used by another account. Try signing in instead.");
  }
  return { email, phone };
}

function checkName(displayName: string) {
  if (!displayName) fail("Please tell us your first name.");
  if (/\d{6,}|@/.test(displayName)) fail("Please use just your first name.");
}

function checkBirthYear(birthYear: number) {
  const now = new Date().getFullYear();
  if (!Number.isInteger(birthYear) || birthYear < now - 110 || birthYear > now - 3) fail("Please enter the year you were born, e.g. 2010.");
}

async function checkUsernameFree(username: string) {
  const uerr = validateUsername(username); if (uerr) fail(uerr);
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username));
  if (taken) fail("That username is taken. Try another.");
}

/** Shared by password and Google sign-ups. Listed super-admins are promoted straight away. */
async function createAccount(values: typeof schema.users.$inferInsert, fd: FormData) {
  const listed = isListedSuperAdmin(values.username);
  let [user] = await db.insert(schema.users).values({ ...values, status: listed ? "verified" : "pending", isSuperAdmin: listed }).returning();
  user = await promoteIfListed(user);
  await createMembership(user.id, str(fd, "unitId"), str(fd, "dioceseId"), str(fd, "parishName").slice(0, 120), true);
  await createSession(user.id);
  await sendWelcome(user);
  return user;
}

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    if (!(await rateLimit(`signup:${await ip()}`, 10, 3600))) fail("Too many sign-ups from this network. Please try again later.");
    const displayName = str(fd, "displayName").slice(0, 40);
    const username = str(fd, "username").toLowerCase().replace(/^@/, "");
    const password = String(fd.get("password") ?? "");
    const birthYear = Number(str(fd, "birthYear"));
    checkName(displayName);
    await checkUsernameFree(username);
    checkBirthYear(birthYear);
    if (password.length < 8) fail("Password must be at least 8 characters.");
    const { email, phone } = await checkContacts(str(fd, "email"), str(fd, "phone"));
    const user = await createAccount({ username, displayName, birthYear, email, phone, passwordHash: await hashPassword(password) }, fd);
    redirect(user.isSuperAdmin ? "/admin" : "/account?welcome=1");
  });
}

/** Sign in with a username, email address or phone number plus password. */
export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const raw = str(fd, "identifier") || str(fd, "username");
    const password = String(fd.get("password") ?? "");
    if (!raw) fail("Type your username, email or phone number.");
    const id = classifyIdentifier(raw);
    if (!(await rateLimit(`login:${await ip()}`, 20, 900)) || !(await rateLimit(`login-u:${id.value}`, 8, 900))) fail("Too many attempts. Wait 15 minutes and try again.");
    const col = id.kind === "email" ? schema.users.email : id.kind === "phone" ? schema.users.phone : schema.users.username;
    const [found] = await db.select().from(schema.users).where(eq(col, id.value));
    if (found && !found.passwordHash && found.googleId) fail("This account signs in with Google. Tap “Continue with Google”.");
    if (!found || !(await verifyPassword(found.passwordHash, password))) fail("Those sign-in details are not right. Check them and try again.");
    let u = found!;
    if (u.status === "suspended") fail("This account is suspended. Contact your parish admin.");
    u = await promoteIfListed(u);
    await createSession(u.id);
    redirect(safeNext(str(fd, "next"), "/"));
  });
}

/** Last step of "Continue with Google" for a new member: choose a username (and the usual details). */
export async function completeGoogleSignupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const jar = await cookies();
    const g = unsignValue<PendingGoogle>(jar.get(GOOGLE_PENDING_COOKIE)?.value);
    if (!g) fail("Your Google sign-in expired. Please tap “Continue with Google” again.");
    const p = g!;
    if (!(await rateLimit(`signup:${await ip()}`, 10, 3600))) fail("Too many sign-ups from this network. Please try again later.");
    const [already] = await db.select().from(schema.users).where(eq(schema.users.googleId, p.sub));
    if (already) { jar.delete(GOOGLE_PENDING_COOKIE); await createSession(already.id); redirect("/account"); }
    const displayName = str(fd, "displayName").slice(0, 40);
    const username = str(fd, "username").toLowerCase().replace(/^@/, "");
    const birthYear = Number(str(fd, "birthYear"));
    checkName(displayName);
    await checkUsernameFree(username);
    checkBirthYear(birthYear);
    const { email, phone } = await checkContacts(p.email && p.emailVerified ? p.email : "", str(fd, "phone"));
    let avatarImage: string | null = null;
    if (p.picture) {
      try {
        const r = await fetch(p.picture.replace(/=s\d+-c$/, "=s400-c"));
        if (r.ok) avatarImage = await saveAvatarBuffer(Buffer.from(await r.arrayBuffer()), "users");
      } catch { /* a missing picture is fine */ }
    }
    const user = await createAccount({ username, displayName, birthYear, email, phone, googleId: p.sub, passwordHash: null, avatarImage }, fd);
    jar.delete(GOOGLE_PENDING_COOKIE);
    redirect(user.isSuperAdmin ? "/admin" : safeNext(p.next, "/account?welcome=1"));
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
    if (!displayName) fail("Name is required.");
    const { email, phone } = await checkContacts(str(fd, "email"), str(fd, "phone"), v.id);
    const avatar = await saveAvatar(fd.get("avatar") as File | null, "users");
    const avatarImage = bool(fd, "removeAvatar") ? null : avatar ?? v.user.avatarImage;
    await db.update(schema.users).set({ displayName, email, phone, avatarImage }).where(eq(schema.users.id, v.id));
    if (v.user.avatarImage && v.user.avatarImage !== avatarImage) await deleteObject(v.user.avatarImage).catch(() => {});
    refresh();
    return { ok: true, message: "Saved. Looking lovely! 💙" };
  });
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const cur = String(fd.get("current") ?? ""); const next = String(fd.get("next") ?? "");
    // Google-only accounts may add a password without a current one.
    if (v.user.passwordHash && !(await verifyPassword(v.user.passwordHash, cur))) fail("Current password is not right.");
    if (next.length < 8) fail("New password must be at least 8 characters.");
    await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, v.id));
    await sendPasswordChanged(v.user, "account");
    refresh();
    return { ok: true, message: v.user.passwordHash ? "Password changed." : "Password added. You can now sign in with it too." };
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
