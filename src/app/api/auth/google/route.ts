import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { GOOGLE_STATE_COOKIE, googleAuthUrl, googleConfigured, safeNext } from "@/lib/google";
import { secureCookies, signValue } from "@/lib/auth";

/** Start "Continue with Google": remember a random state (and where to return), then go to Google. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"), "");
  if (!googleConfigured()) return NextResponse.redirect(new URL(`/login?error=google-off`, req.url));
  const nonce = randomBytes(16).toString("base64url");
  const res = NextResponse.redirect(googleAuthUrl(nonce, req.url));
  res.cookies.set(GOOGLE_STATE_COOKIE, signValue({ nonce, next, exp: Date.now() + 10 * 60_000 }), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 600, secure: await secureCookies(),
  });
  return res;
}
