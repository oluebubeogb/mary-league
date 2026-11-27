import { cookies } from "next/headers";
import { cache } from "react";
import { createHash, randomBytes } from "crypto";
import { hash, verify } from "@node-rs/argon2";
import { db, schema } from "@/db";
import { and, eq, gt, inArray } from "drizzle-orm";
import type { Actor } from "./permissions";
import type { User } from "@/db/schema";

export const COOKIE = "mlg_session";
const DAYS = 30;

export const superAdminUsername = () => (process.env.SUPER_ADMIN_USERNAME ?? "oluebube").toLowerCase();

export function hashPassword(pw: string) { return hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 }); }
export function verifyPassword(h: string, pw: string) { return verify(h, pw).catch(() => false); }

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  await db.insert(schema.sessions).values({ id: sha(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt,
    secure: (process.env.APP_URL ?? "").startsWith("https://") && process.env.NODE_ENV === "production",
  });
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
  return db.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username })
    .from(schema.users).where(inArray(schema.users.id, ids));
}
