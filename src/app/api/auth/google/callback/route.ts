import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, getViewer, promoteIfListed, secureCookies, signValue, unsignValue } from "@/lib/auth";
import { GOOGLE_PENDING_COOKIE, GOOGLE_STATE_COOKIE, exchangeGoogleCode, googleConfigured, safeNext, type PendingGoogle } from "@/lib/google";

/**
 * Google sends people back here. Existing accounts (matched by Google id, or by a verified email)
 * are signed in; new people are sent to /signup/google to pick a username first.
 */
export async function GET(req: NextRequest) {
  const back = (path: string) => NextResponse.redirect(new URL(path, req.url));
  if (!googleConfigured()) return back("/login?error=google-off");
  const sp = req.nextUrl.searchParams;
  const state = unsignValue<{ nonce: string; next: string }>(req.cookies.get(GOOGLE_STATE_COOKIE)?.value);
  if (sp.get("error")) return back("/login?error=google-cancelled");
  if (!state || state.nonce !== sp.get("state") || !sp.get("code")) return back("/login?error=google-state");

  let profile;
  try { profile = await exchangeGoogleCode(sp.get("code")!, req.url); }
  catch (e) { console.error("[google]", e); return back("/login?error=google-failed"); }

  const next = safeNext(state.next, "");
  // Already signed in: link Google to this account.
  const viewer = await getViewer();
  if (viewer) {
    const [other] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.googleId, profile.sub));
    if (other && other.id !== viewer.id) return back("/account?google=taken");
    await db.update(schema.users).set({ googleId: profile.sub }).where(eq(schema.users.id, viewer.id));
    const res = back("/account?google=linked"); res.cookies.delete(GOOGLE_STATE_COOKIE); return res;
  }

  let [user] = await db.select().from(schema.users).where(eq(schema.users.googleId, profile.sub));
  if (!user && profile.email && profile.emailVerified) {
    [user] = await db.select().from(schema.users).where(eq(schema.users.email, profile.email));
    if (user) await db.update(schema.users).set({ googleId: profile.sub }).where(eq(schema.users.id, user.id));
  }
  if (user) {
    if (user.status === "suspended") return back("/login?error=suspended");
    user = await promoteIfListed(user);
    const res = back(user.isSuperAdmin && !next ? "/admin" : next || "/");
    await createSession(user.id, res);
    res.cookies.delete(GOOGLE_STATE_COOKIE);
    return res;
  }

  const pending: PendingGoogle = { ...profile, next, exp: Date.now() + 30 * 60_000 };
  const res = back("/signup/google");
  res.cookies.delete(GOOGLE_STATE_COOKIE);
  res.cookies.set(GOOGLE_PENDING_COOKIE, signValue(pending), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 1800, secure: await secureCookies() });
  return res;
}
