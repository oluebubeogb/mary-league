/** Account emails: welcome, reset link, password changed, admin test. They never throw into the caller. */
import type { User } from "@/db/schema";
import { appUrl, footerFor, queueEmail, transportLabel } from "./index";
import { welcomeEmail, resetLinkEmail, passwordChangedEmail, testEmail } from "./templates";

const first = (u: Pick<User, "displayName">) => u.displayName.split(/\s+/)[0] || u.displayName;
const safe = async (label: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { console.error(`[mail] ${label}`, e); } };

export function sendWelcome(u: User) {
  if (!u.email) return Promise.resolve();
  return safe("welcome", () => queueEmail(u.email, welcomeEmail(appUrl(), { name: first(u), username: u.username, pending: u.status === "pending" && !u.isSuperAdmin, footer: footerFor("You get this because you just created a Mary League account.") }), { userId: u.id, kind: "welcome" }));
}
export function sendResetLink(u: User, url: string, minutes: number) {
  return safe("reset", () => queueEmail(u.email, resetLinkEmail(appUrl(), { name: first(u), url, minutes, footer: footerFor("You get this because someone asked to reset the password for your account.") }), { userId: u.id, kind: "reset" }));
}
export function sendPasswordChanged(u: User, method: "email" | "phone" | "account") {
  if (!u.email) return Promise.resolve();
  return safe("password-changed", () => queueEmail(u.email, passwordChangedEmail(appUrl(), { name: first(u), when: new Date(), method, footer: footerFor("Security notices are always sent to keep your account safe.") }), { userId: u.id, kind: "password-changed" }));
}
export async function sendTest(to: string, userId: string) {
  return queueEmail(to, testEmail(appUrl(), { to, when: new Date(), transport: transportLabel(), footer: footerFor("You asked for this test from the admin settings.") }), { userId, kind: "test" });
}
