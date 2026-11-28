/** "Continue with Google" via a plain OAuth 2.0 / OpenID Connect code flow (no extra dependency). */
export const GOOGLE_STATE_COOKIE = "mlg_g_state";
export const GOOGLE_PENDING_COOKIE = "mlg_g_pending";

export interface GoogleProfile { sub: string; email: string | null; emailVerified: boolean; name: string; givenName: string; picture: string | null }
export interface PendingGoogle extends GoogleProfile { exp: number; next?: string }

export function googleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appOrigin(reqUrl?: string) {
  const env = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  if (env) return env;
  return reqUrl ? new URL(reqUrl).origin : "http://localhost:3000";
}

export const googleRedirectUri = (reqUrl?: string) => `${appOrigin(reqUrl)}/api/auth/google/callback`;

export function googleAuthUrl(state: string, reqUrl?: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(reqUrl),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export async function exchangeGoogleCode(code: string, reqUrl?: string): Promise<GoogleProfile> {
  const tr = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(reqUrl), grant_type: "authorization_code",
    }),
  });
  if (!tr.ok) throw new Error(`Google token exchange failed (${tr.status})`);
  const tok = (await tr.json()) as { access_token?: string };
  if (!tok.access_token) throw new Error("Google returned no access token");
  const ur = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } });
  if (!ur.ok) throw new Error(`Google userinfo failed (${ur.status})`);
  const u = (await ur.json()) as { sub: string; email?: string; email_verified?: boolean; name?: string; given_name?: string; picture?: string };
  if (!u.sub) throw new Error("Google returned no account id");
  return {
    sub: u.sub, email: u.email?.toLowerCase() ?? null, emailVerified: !!u.email_verified,
    name: u.name ?? u.given_name ?? "", givenName: u.given_name ?? (u.name ?? "").split(" ")[0] ?? "", picture: u.picture ?? null,
  };
}

export function safeNext(next: string | null | undefined, fallback = "/") {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
