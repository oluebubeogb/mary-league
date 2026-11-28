"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { attempt, fail, requireEnvSuper, requireViewer, str, type ActionState } from "@/lib/guard";
import { PREF_KEYS, applyUnsubscribe, readUnsubscribeToken, savePrefs, smtpConfigured, type Prefs } from "@/lib/mail";
import { sendTest } from "@/lib/mail/notices";
import { normalizeEmail } from "@/lib/identity";
import { audit } from "@/lib/audit";
import type { EmailMode } from "@/db/schema";

const MODES: EmailMode[] = ["instant", "digest", "off"];

/** Account → Email updates. */
export async function saveEmailPrefsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const patch: Partial<Prefs> = { allOff: fd.get("allOn") !== "on" };
    for (const k of PREF_KEYS) {
      const m = str(fd, k) as EmailMode;
      if (MODES.includes(m)) (patch as Record<string, unknown>)[k] = m;
    }
    await savePrefs(v.id, patch);
    refresh();
    return { ok: true, message: patch.allOff ? "Activity emails are off. You'll still get security emails." : "Email preferences saved." };
  });
}

/** One-click unsubscribe page buttons (the token is the proof; no sign-in needed). */
export async function unsubscribeAction(fd: FormData) {
  const t = str(fd, "t");
  const v = readUnsubscribeToken(t);
  if (!v) redirect("/unsubscribe?bad=1");
  const scope = str(fd, "scope") === "all" ? "all" : v.k;
  await applyUnsubscribe({ ...v, k: scope });
  redirect(`/unsubscribe?t=${encodeURIComponent(t)}&done=${scope}`);
}
export async function resubscribeAction(fd: FormData) {
  const t = str(fd, "t");
  const v = readUnsubscribeToken(t);
  if (!v) redirect("/unsubscribe?bad=1");
  const scope = str(fd, "scope");
  if (scope === "all") await savePrefs(v.u, { allOff: false });
  else if ((PREF_KEYS as readonly string[]).includes(scope)) await savePrefs(v.u, { [scope]: "instant", allOff: false } as Partial<Prefs>);
  redirect(`/unsubscribe?t=${encodeURIComponent(t)}&undone=1`);
}

/** Admin settings: send a test email (env super-admin only). */
export async function sendTestEmailAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireEnvSuper();
    const to = normalizeEmail(str(fd, "to")) ?? (v.user.email ?? null);
    if (!to) fail("Enter an email address to send the test to.");
    const id = await sendTest(to!, v.id);
    await audit(v.id, "email.test", { targetType: "email", targetId: id ?? undefined, after: { to } });
    if (!id) fail("That address is a seed account, so no email was sent (set ALLOW_SEED_EMAILS=1 to allow it).");
    return { ok: true, message: smtpConfigured() ? `Test email queued for ${to}. It should arrive in a minute.` : `SMTP isn't configured, so the test was written to the dev outbox and the server log instead of being sent to ${to}.` };
  });
}
