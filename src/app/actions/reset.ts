"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { createSession, hashPassword, secureCookies } from "@/lib/auth";
import { normalizeEmail, normalizePhone } from "@/lib/identity";
import { attempt, fail, str, type ActionState } from "@/lib/guard";
import { audit } from "@/lib/audit";
import { appUrl } from "@/lib/mail";
import { sendPasswordChanged, sendResetLink } from "@/lib/mail/notices";
import { LIMITS, PHONE_RESET_MINUTES, RESET_COOKIE, consumeToken, countAttempts, createResetToken, logAttempt } from "@/lib/password-reset";

async function ip() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
}

const EMAIL_SENT_MESSAGE = "If an account uses that email, we've sent it a link to reset the password. Check your inbox (and spam). The link works once and expires soon.";

/** Email option: always the same answer, whether or not the address has an account. */
export async function requestEmailResetAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const email = normalizeEmail(str(fd, "email"));
    if (!email) fail("Enter the email address on your account.");
    const addr = await ip();
    const tooMany = (await countAttempts("reset-email", "ip", addr)) >= LIMITS.emailPerIp || (await countAttempts("reset-email", "subject", email!)) >= LIMITS.emailPerAddress;
    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email!));
    const eligible = !!user && user.status !== "suspended" && !tooMany;
    await logAttempt("reset-email", email!, addr, user?.id ?? null, eligible);
    if (eligible) {
      const { raw, minutes } = await createResetToken(user.id, "email", addr);
      await sendResetLink(user, `${appUrl()}/reset-password?token=${raw}`, minutes);
    }
    return { ok: true, message: EMAIL_SENT_MESSAGE };
  });
}

/** Phone option: phone number + year of birth. Neutral errors, logged attempts, lockout after 5 misses an hour. */
export async function phoneResetAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const phone = normalizePhone(str(fd, "phone"));
    if (!phone) fail("Enter a valid Nigerian phone number, e.g. 0803 123 4567.");
    const year = Number(str(fd, "birthYear"));
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) fail("Enter the year you were born, e.g. 2008.");
    const addr = await ip();
    const fails = await countAttempts("reset-phone", "subject", phone!, { failedOnly: true });
    if (fails >= LIMITS.phoneFailsPerPhone || (await countAttempts("reset-phone", "ip", addr, { failedOnly: true })) >= LIMITS.phoneFailsPerIp) {
      await logAttempt("reset-phone", phone!, addr, null, false);
      fail("Too many tries. For your safety, resetting by phone is paused for an hour. You can use the email option, or ask your parish admin for help.");
    }
    const [user] = await db.select().from(schema.users).where(eq(schema.users.phone, phone!));
    const ok = !!user && user.status !== "suspended" && user.birthYear === year;
    await logAttempt("reset-phone", phone!, addr, user?.id ?? null, ok);
    if (!ok) {
      const left = LIMITS.phoneFailsPerPhone - fails - 1;
      fail(left > 0 ? `Those details don't match our records. Check the phone number and year of birth and try again (${left} ${left === 1 ? "try" : "tries"} left).`
        : "Those details don't match our records. Resetting by phone is now paused for an hour for your safety.");
    }
    const { raw } = await createResetToken(user.id, "phone", addr);
    (await cookies()).set(RESET_COOKIE, raw, { httpOnly: true, sameSite: "lax", path: "/", maxAge: PHONE_RESET_MINUTES * 60, secure: await secureCookies() });
    redirect("/reset-password?via=phone");
  });
}

/** Set the new password with an email-link token (form field) or the phone cookie. */
export async function resetPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const jar = await cookies();
    const raw = str(fd, "token") || jar.get(RESET_COOKIE)?.value || "";
    const password = String(fd.get("password") ?? ""); const confirm = String(fd.get("confirm") ?? "");
    const addr = await ip();
    if ((await countAttempts("reset-submit", "ip", addr)) >= LIMITS.submitPerIp) fail("Too many tries from this network. Please wait an hour and try again.");
    if (password.length < 8) fail("Password must be at least 8 characters.");
    if (password !== confirm) fail("The two passwords don't match.");
    const done = await consumeToken(raw, await hashPassword(password));
    await logAttempt("reset-submit", raw ? raw.slice(0, 6) : "-", addr, done?.user.id ?? null, !!done);
    if (!done) fail("This reset link has expired or was already used. Please start again.");
    jar.delete(RESET_COOKIE);
    await createSession(done!.user.id);
    await audit(done!.user.id, `password.reset.${done!.method}`, { targetType: "user", targetId: done!.user.id, after: { ip: addr } });
    await sendPasswordChanged(done!.user, done!.method);
    redirect("/account?reset=1");
  });
}
