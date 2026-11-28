/**
 * Password reset. Two ways in:
 *  - email: a single-use link (random 32-byte token; only its SHA-256 is stored) that expires in
 *    PASSWORD_RESET_MINUTES (default 45);
 *  - phone: the account's phone number plus year of birth. A match gives a 10-minute token kept in an
 *    httpOnly cookie. Attempts are logged in auth_attempts and limited (5 failures per phone per hour,
 *    10 per network per hour), then locked.
 */
import { createHash, randomBytes } from "crypto";
import { db, schema } from "@/db";
import { and, count, eq, gt, isNull } from "drizzle-orm";

export const RESET_COOKIE = "mlg_reset";
export const emailResetMinutes = () => Math.min(60, Math.max(30, Number(process.env.PASSWORD_RESET_MINUTES ?? 45)));
export const PHONE_RESET_MINUTES = 10;
export const LIMITS = {
  emailPerIp: 10, emailPerAddress: 3, // per hour; extra requests get the same neutral answer but no email
  phoneFailsPerPhone: 5, phoneFailsPerIp: 10, // per hour, then locked
  submitPerIp: 30,
};
const HOUR = 3600_000;
export const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

type Kind = "reset-email" | "reset-phone" | "reset-submit";
export async function logAttempt(kind: Kind, subject: string, ip: string, userId: string | null, ok: boolean) {
  await db.insert(schema.authAttempts).values({ kind, subject, ip, userId, ok });
}
export async function countAttempts(kind: Kind, by: "subject" | "ip", value: string, opts: { failedOnly?: boolean; withinMs?: number } = {}) {
  const since = new Date(Date.now() - (opts.withinMs ?? HOUR));
  const col = by === "subject" ? schema.authAttempts.subject : schema.authAttempts.ip;
  const [r] = await db.select({ n: count() }).from(schema.authAttempts).where(and(
    eq(schema.authAttempts.kind, kind), eq(col, value), gt(schema.authAttempts.createdAt, since),
    ...(opts.failedOnly ? [eq(schema.authAttempts.ok, false)] : []),
  ));
  return Number(r?.n ?? 0);
}

/** New token for the user; any earlier unused tokens stop working. Returns the raw token (never stored). */
export async function createResetToken(userId: string, method: "email" | "phone", ip: string) {
  const raw = randomBytes(32).toString("base64url");
  const minutes = method === "email" ? emailResetMinutes() : PHONE_RESET_MINUTES;
  await db.update(schema.passwordResets).set({ usedAt: new Date() }).where(and(eq(schema.passwordResets.userId, userId), isNull(schema.passwordResets.usedAt)));
  await db.insert(schema.passwordResets).values({ userId, tokenHash: sha256(raw), method, expiresAt: new Date(Date.now() + minutes * 60_000), ip });
  return { raw, minutes };
}

/** Look up a token without using it (for showing the form). */
export async function peekToken(raw: string | null | undefined) {
  if (!raw || raw.length < 20 || raw.length > 100) return null;
  const [row] = await db.select().from(schema.passwordResets).where(eq(schema.passwordResets.tokenHash, sha256(raw)));
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return null;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, row.userId));
  if (!user || user.status === "suspended") return null;
  return { reset: row, user };
}

/**
 * Use the token: set the new password and sign the user out everywhere. Atomic, so a token can't be
 * used twice even by two requests at once. Returns the user, or null if the token is no longer valid.
 */
export async function consumeToken(raw: string, passwordHash: string) {
  const found = await peekToken(raw);
  if (!found) return null;
  return db.transaction(async (tx) => {
    const [claimed] = await tx.update(schema.passwordResets).set({ usedAt: new Date() })
      .where(and(eq(schema.passwordResets.id, found.reset.id), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())))
      .returning();
    if (!claimed) return null;
    await tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, claimed.userId));
    await tx.delete(schema.sessions).where(eq(schema.sessions.userId, claimed.userId));
    return { user: found.user, method: claimed.method as "email" | "phone" };
  });
}
