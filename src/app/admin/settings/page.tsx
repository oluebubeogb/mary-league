import { requireAdminViewer } from "@/lib/admin-page";
import { isEnvSuperAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/fields";
import { saveSettingsAction, recordBackupAction } from "@/app/actions/admin";
import { mediaUrl } from "@/lib/storage";
import { getLanguages } from "@/lib/rosary-server";
import { displayName } from "@/lib/languages";
import { aiConfigured } from "@/lib/ai";
import { fmtDate } from "@/lib/format";
import { Bot as LiBot, Calculator as LiCalculator, HeartPulse as LiHeartPulse, ShieldBan as LiShieldBan, Wallet as LiWallet } from "lucide-react";
import { PenLine as LiPenLine, Mail as LiMail, Send as LiSend } from "lucide-react";
import { sendTestEmailAction } from "@/app/actions/email";
import { mailFrom, smtpConfigured, transportLabel } from "@/lib/mail";
import { db, schema } from "@/db";
import { desc } from "drizzle-orm";
import { Settings } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export default async function SettingsPage() {
  const v = await requireAdminViewer("/admin/settings"); if (!v) return null;
  if (!v.isSuperAdmin) redirect("/admin");
  const s = await getSettings();
  const langs = await getLanguages(true);
  const T = (k: keyof typeof s, label: string, long = false) => (
    <div className={long ? "sm:col-span-2" : ""}><label className="label icon-label" htmlFor={`s-${k}`}><span className="icon-chip" aria-hidden="true"><LiPenLine /></span>{label}</label>
      {long ? <textarea id={`s-${k}`} name={k} defaultValue={String(s[k] ?? "")} rows={2} className="input" /> : <input id={`s-${k}`} name={k} defaultValue={String(s[k] ?? "")} className="input" />}</div>
  );
  const outbox = isEnvSuperAdmin(v) ? await db.select({ id: schema.emailOutbox.id, to: schema.emailOutbox.to, kind: schema.emailOutbox.kind, subject: schema.emailOutbox.subject, status: schema.emailOutbox.status, error: schema.emailOutbox.error, createdAt: schema.emailOutbox.createdAt }).from(schema.emailOutbox).orderBy(desc(schema.emailOutbox.createdAt)).limit(8) : [];
  return (
    <div className="max-w-3xl min-w-0 space-y-8">
      <PageHeading icon={<Settings />}>Site settings</PageHeading>
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">Name, home page and default image</h2>
        <ActionForm action={saveSettingsAction} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          {T("siteName", "Site name")}{T("shortName", "Short name")}
          {T("heroTitle", "Home heading")}{T("motto", "Motto")}
          {T("heroSubtitle", "Home welcome line", true)}{T("tagline", "Tagline (search engines)", true)}{T("footerText", "Footer text", true)}
          <ImageField name="heroImage" label="Default hero image (used where a unit has no cover)" current={s.heroImage.startsWith("/") ? s.heroImage : mediaUrl(s.heroImage)} />
          <div className="flex items-end"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="resetHero" /> Reset to the default picture of Our Lady</label></div>
        </ActionForm>
      </section>
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">Moderation</h2>
        <ActionForm action={saveSettingsAction} className="mt-3 space-y-3">
          <input type="hidden" name="_flags" value="1" />
          <label className="flex items-start gap-2"><input type="checkbox" name="strictModeration" defaultChecked={s.strictModeration} className="mt-1.5" /> <span>Strict mode: if the AI check is unavailable, hold comments and prayer requests for an admin</span></label>
          <label className="flex items-start gap-2"><input type="checkbox" name="prayerWallPublic" defaultChecked={s.prayerWallPublic} className="mt-1.5" /> <span>Show prayer requests to visitors who are not signed in</span></label>
          <div><label className="label icon-label" htmlFor="bw"><span className="icon-chip" aria-hidden="true"><LiShieldBan /></span>Blocked words (one per line): posts with these are held</label><textarea id="bw" name="blockedWords" rows={5} defaultValue={s.blockedWords.join("\n")} className="input font-mono text-sm" /></div>
          <div><label className="label icon-label" htmlFor="ww"><span className="icon-chip" aria-hidden="true"><LiHeartPulse /></span>Wellbeing words: posts are held and the chaplain/matron alerted</label><textarea id="ww" name="wellbeingWords" rows={5} defaultValue={s.wellbeingWords.join("\n")} className="input font-mono text-sm" /></div>
        </ActionForm>
      </section>
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">AI (Replicate)</h2>
        <p className="text-sm muted">{aiConfigured() ? "REPLICATE_API_TOKEN is set." : "No REPLICATE_API_TOKEN: AI features are off and the site works without them."} AI never publishes anything by itself.</p>
        <ActionForm action={saveSettingsAction} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          <input type="hidden" name="_ai" value="1" />
          <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" name="aiEnabled" defaultChecked={s.aiEnabled} /> AI features on</label>
          <div><label className="label icon-label" htmlFor="ab"><span className="icon-chip" aria-hidden="true"><LiWallet /></span>Monthly budget (USD)</label><input id="ab" name="aiMonthlyBudgetUsd" type="number" step="1" min="0" defaultValue={s.aiMonthlyBudgetUsd} className="input" /></div>
          <div><label className="label icon-label" htmlFor="ac"><span className="icon-chip" aria-hidden="true"><LiCalculator /></span>Estimated cost per second of model time (USD)</label><input id="ac" name="aiCostPerSecondUsd" type="number" step="0.0001" defaultValue={s.aiCostPerSecondUsd} className="input" /></div>
          <div><label className="label icon-label" htmlFor="mm"><span className="icon-chip" aria-hidden="true"><LiBot /></span>Moderation model</label><input id="mm" name="modelModeration" defaultValue={s.models.moderation} className="input font-mono text-sm" /></div>
          <div><label className="label icon-label" htmlFor="mt"><span className="icon-chip" aria-hidden="true"><LiBot /></span>Translation model</label><input id="mt" name="modelTranslate" defaultValue={s.models.translate} className="input font-mono text-sm" /></div>
          <div><label className="label icon-label" htmlFor="ma"><span className="icon-chip" aria-hidden="true"><LiBot /></span>Alt-text (vision) model</label><input id="ma" name="modelAltText" defaultValue={s.models.altText} className="input font-mono text-sm" /></div>
          <div><label className="label icon-label" htmlFor="ms"><span className="icon-chip" aria-hidden="true"><LiBot /></span>Search answer model (leave empty to turn AI answers off)</label><input id="ms" name="modelSearch" defaultValue={s.models.search} className="input font-mono text-sm" /></div>
          <div className="sm:col-span-2"><p className="label">Text-to-speech model per language (owner/name or owner/name:version; must accept {"{ text }"} and return an audio URL)</p>
            <div className="grid gap-2 sm:grid-cols-2">{langs.map((l) => <div key={l.code}><label className="text-xs muted" htmlFor={`tts-${l.code}`}>{displayName(l, langs)}</label><input id={`tts-${l.code}`} name={`tts_${l.code}`} defaultValue={s.models.tts[l.code] ?? ""} className="input font-mono text-sm" placeholder="e.g. your-org/mms-tts-hau:version" /></div>)}</div></div>
        </ActionForm>
      </section>
      {isEnvSuperAdmin(v) && (
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">Backups</h2>
        <p className="text-sm">Last backup: <strong>{s.lastBackupAt ? fmtDate(s.lastBackupAt) : "never recorded"}</strong>. Follow the manual runbook in the README at least weekly and before database changes.</p>
        <form action={recordBackupAction} className="mt-2 flex flex-wrap items-center gap-2"><label className="text-sm" htmlFor="bd2">Backup taken on</label><input id="bd2" type="date" name="date" className="input w-auto py-1.5" /><button className="btn-soft btn-sm">Record backup</button></form>
      </section>
      )}
      {isEnvSuperAdmin(v) && (
      <section id="email" className="card p-5">
        <h2 className="icon-title font-serif text-xl font-semibold"><span className="icon-bubble" aria-hidden="true"><LiMail /></span>Email</h2>
        <p className="mt-2 text-sm">Sending with <strong>{transportLabel()}</strong> as <code className="text-xs">{mailFrom()}</code>.{!smtpConfigured() && " Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM to send real email; until then messages go to the server log and the dev outbox folder."}</p>
        <ActionForm action={sendTestEmailAction} className="mt-3 flex flex-wrap items-end gap-2" submit={<><LiSend className="h-4 w-4" aria-hidden="true" />Send test email</>} submitClass="btn-primary btn-sm">
          <div className="min-w-0 flex-1"><label className="label icon-label" htmlFor="test-to"><span className="icon-chip" aria-hidden="true"><LiMail /></span>Send to</label><input id="test-to" name="to" type="email" defaultValue={v.user.email ?? ""} className="input" placeholder="you@example.com" /></div>
        </ActionForm>
        {outbox.length > 0 && (
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs">
            <thead className="muted"><tr><th className="py-1 pr-2">When</th><th className="pr-2">Type</th><th className="pr-2">To</th><th className="pr-2">Status</th></tr></thead>
            <tbody>{outbox.map((m) => <tr key={m.id} className="border-t border-sky/40" title={m.subject}><td className="py-1 pr-2 whitespace-nowrap">{fmtDate(m.createdAt, { hour: "2-digit", minute: "2-digit", hour12: false })}</td><td className="pr-2">{m.kind}</td><td className="pr-2">{m.to.replace(/^(.{2}).*(@.*)$/, "$1…$2")}</td><td className={`pr-2 font-semibold ${m.status === "failed" ? "text-red-700" : m.status === "sent" ? "text-green-700" : ""}`} title={m.error ?? undefined}>{m.status}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      )}
    </div>
  );
}
