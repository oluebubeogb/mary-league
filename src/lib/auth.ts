import { cookies, headers } from "next/headers";
import { cache } from "react";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { hash, verify } from "@node-rs/argon2";
import { db, schema } from "@/db";
import { and, eq, gt, inArray } from "drizzle-orm";
import type { Actor } from "./permissions";
import type { User } from "@/db/schema";
import { parseUsernameList } from "./identity";

export const COOKIE = "mlg_session";
const DAYS = 30;

/**
 * Super-admins are listed by username in SUPER_ADMIN_USERNAME (comma-separated; SUPER_ADMIN_USERNAMES
 * also works). They sign up like everyone else and are promoted when they register or sign in.
 */
export const superAdminUsernames = () => parseUsernameList(process.env.SUPER_ADMIN_USERNAME, process.env.SUPER_ADMIN_USERNAMES);
export const isListedSuperAdmin = (username: string) => superAdminUsernames().includes(username.trim().toLowerCase());

/**
 * Live env check (SUPER_ADMIN_USERNAME / SUPER_ADMIN_USERNAMES), not the DB isSuperAdmin flag.
 * A username that was promoted earlier but has since been taken off the list is not an env super-admin.
 */
export function isEnvSuperAdmin(who: string | { username: string } | { user: { username: string } } | null | undefined): boolean {
  if (!who) return false;
  const name = typeof who === "string" ? who : "user" in who ? who.user.username : who.username;
  return isListedSuperAdmin(name);
}

/** Promote a user to super-admin (verified, national admin) when her username is in the env list. */
export async function promoteIfListed(u: User): Promise<User> {
  if (!isListedSuperAdmin(u.username)) return u;
  const [root] = await db.select({ id: schema.units.id }).from(schema.units).where(eq(schema.units.level, "national")).limit(1);
  if (root) await db.insert(schema.unitAdmins).values({ unitId: root.id, userId: u.id }).onConflictDoNothing();
  if (u.isSuperAdmin && u.status === "verified") return u;
  const [updated] = await db.update(schema.users).set({ isSuperAdmin: true, status: "verified" }).where(eq(schema.users.id, u.id)).returning();
  await db.insert(schema.auditLog).values({ actorId: u.id, unitId: root?.id ?? null, action: "super-admin.bootstrap", targetType: "user", targetId: u.id });
  return updated ?? u;
}

export function hashPassword(pw: string) { return hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 }); }
export function verifyPassword(h: string | null, pw: string) { return h ? verify(h, pw).catch(() => false) : Promise.resolve(false); }

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** Start a session. Pass a response (route handlers) to set the cookie on it directly. */
export async function createSession(userId: string, res?: { cookies: { set: (name: string, value: string, opts: object) => unknown } }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  await db.insert(schema.sessions).values({ id: sha(token), userId, expiresAt });
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", expires: expiresAt, secure: await secureCookies() };
  if (res) { res.cookies.set(COOKIE, token, opts); return; }
  const jar = await cookies();
  jar.set(COOKIE, token, opts);
}

/**
 * Mark cookies Secure only when this request really arrived over HTTPS. Deciding from APP_URL
 * alone broke sign-in on plain-HTTP hosts (browsers drop Secure cookies there, so the session
 * vanished on the next click). COOKIE_SECURE=true|false overrides the detection.
 */
export async function secureCookies(): Promise<boolean> {
  const forced = (process.env.COOKIE_SECURE ?? "").toLowerCase();
  if (forced === "true" || forced === "1") return true;
  if (forced === "false" || forced === "0") return false;
  const h = await headers();
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  if (proto) return proto === "https";
  const origin = h.get("origin") ?? h.get("referer") ?? "";
  if (origin) return origin.startsWith("https://");
  return false;
}

/** Secret for short-lived signed cookies (Google sign-in state). */
function authSecret() {
  return process.env.AUTH_SECRET || sha(`mlg:${process.env.DATABASE_URL ?? ""}:${process.env.POSTGRES_PASSWORD ?? ""}`);
}
export function signValue(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", authSecret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}
export function unsignValue<T>(token: string | undefined | null): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", authSecret()).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const v = JSON.parse(Buffer.from(body, "base64url").toString()) as T & { exp?: number };
    if (v.exp && v.exp < Date.now()) return null;
    return v;
  } catch { return null; }
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha(t)));
  jar.delete(COOKIE);
}

export interface Viewer extends Actor {
  user: User;
  adminUnitIds: string[];
  carerUnitIds: string[];
}

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (!t) return null;
  const [row] = await db.select({ user: schema.users }).from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha(t)), gt(schema.sessions.expiresAt, new Date())));
  if (!row) return null;
  const u = row.user;
  if (u.status === "suspended") return null;
  return buildActor(u);
});

export async function buildActor(u: User): Promise<Viewer> {
  const admins = await db.select({ unitId: schema.unitAdmins.unitId, path: schema.units.path }).from(schema.unitAdmins)
    .innerJoin(schema.units, eq(schema.units.id, schema.unitAdmins.unitId)).where(eq(schema.unitAdmins.userId, u.id));
  const carers = await db.select({ unitId: schema.carers.unitId }).from(schema.carers).where(eq(schema.carers.linkedUserId, u.id));
  return {
    id: u.id, isSuperAdmin: u.isSuperAdmin, status: u.status, user: u,
    adminPaths: admins.map((a) => a.path), adminUnitIds: admins.map((a) => a.unitId),
    carerUnitIds: carers.map((c) => c.unitId),
  };
}

export async function getUsersByIds(ids: string[]) {
  if (!ids.length) return [];
  return db.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username, avatarImage: schema.users.avatarImage })
    .from(schema.users).where(inArray(schema.users.id, ids));
}
