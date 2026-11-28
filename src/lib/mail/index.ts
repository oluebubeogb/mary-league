/**
 * Outgoing email. Every message is written to `email_outbox` first, then sent by the worker
 * (`email.send`, 3 attempts with backoff). With no SMTP_HOST the message is "logged": printed to the
 * console and saved under MAIL_OUTBOX_DIR (default .mail-outbox) so development never fails.
 */
import nodemailer, { type Transporter } from "nodemailer";
import { promises as fs } from "fs";
import path from "path";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { enqueue } from "@/lib/queue";
import { signValue, unsignValue } from "@/lib/auth";
import type { EmailMode } from "@/db/schema";
import type { Footer, Rendered } from "./templates";

export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");

export function smtpConfigured() { return !!process.env.SMTP_HOST; }
export function transportLabel() {
  return smtpConfigured() ? `SMTP ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || (secure() ? 465 : 587)}` : "dev outbox (SMTP not configured)";
}
const secure = () => ["1", "true", "yes"].includes((process.env.SMTP_SECURE ?? "").toLowerCase());
export function mailFrom() { return process.env.MAIL_FROM || "Mary League Girls <no-reply@maryleague.ng>"; }

const g = globalThis as unknown as { __mailer?: Transporter };
function transporter(): Transporter {
  if (!g.__mailer) {
    const port = Number(process.env.SMTP_PORT || (secure() ? 465 : 587));
    g.__mailer = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: secure(),
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
      // Local catchers / self-signed relays: allow opting out of TLS verification explicitly.
      tls: process.env.SMTP_TLS_REJECT_UNAUTHORIZED === "false" ? { rejectUnauthorized: false } : undefined,
      pool: true, maxConnections: 3,
    });
  }
  return g.__mailer;
}

/** Seed accounts (`…-seed@beuden.com.ng`) never get email unless ALLOW_SEED_EMAILS=1. */
export function isSeedEmail(email: string | null | undefined) {
  if (!email) return false;
  return /-seed@beuden\.com\.ng$/i.test(email.trim()) && !["1", "true", "yes"].includes((process.env.ALLOW_SEED_EMAILS ?? "").toLowerCase());
}

// ---------- preferences & unsubscribe ----------
export const PREF_KEYS = ["news", "announcements", "groupAnnouncements", "events", "reminders", "albums", "rosary"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
export const PREF_LABELS: Record<PrefKey, { label: string; hint: string; icon: string }> = {
  news: { label: "News", hint: "New posts from your units", icon: "news" },
  announcements: { label: "Announcements", hint: "Important notices", icon: "announcement" },
  groupAnnouncements: { label: "Group announcements", hint: "From group admins in your groups", icon: "group" },
  events: { label: "New events", hint: "When an event is added", icon: "event" },
  reminders: { label: "Event reminders", hint: "The day before an event", icon: "reminder" },
  albums: { label: "Photo albums", hint: "New gallery photos", icon: "album" },
  rosary: { label: "Rosary voices", hint: "New approved recordings", icon: "rosary" },
};
export type Prefs = Record<PrefKey, EmailMode> & { allOff: boolean };
export const DEFAULT_PREFS: Prefs = { news: "instant", announcements: "instant", groupAnnouncements: "instant", events: "instant", reminders: "instant", albums: "digest", rosary: "digest", allOff: false };

export async function getPrefs(userId: string): Promise<Prefs> {
  const [p] = await db.select().from(schema.emailPrefs).where(eq(schema.emailPrefs.userId, userId));
  if (!p) return { ...DEFAULT_PREFS };
  return { news: p.news, announcements: p.announcements, groupAnnouncements: p.groupAnnouncements, events: p.events, reminders: p.reminders, albums: p.albums, rosary: p.rosary, allOff: p.allOff } as Prefs;
}
export async function savePrefs(userId: string, patch: Partial<Prefs>) {
  const cur = await getPrefs(userId);
  const next = { ...cur, ...patch, updatedAt: new Date() };
  await db.insert(schema.emailPrefs).values({ userId, ...next }).onConflictDoUpdate({ target: schema.emailPrefs.userId, set: next });
}

type Unsub = { p: "unsub"; u: string; k: PrefKey | "all" };
export function unsubscribeToken(userId: string, kind: PrefKey | "all") { return signValue({ p: "unsub", u: userId, k: kind } satisfies Unsub); }
export function readUnsubscribeToken(t: string | null | undefined): Unsub | null {
  const v = unsignValue<Unsub>(t);
  return v && v.p === "unsub" && v.u && (v.k === "all" || (PREF_KEYS as readonly string[]).includes(v.k)) ? v : null;
}
export async function applyUnsubscribe(v: Unsub) {
  if (v.k === "all") await savePrefs(v.u, { allOff: true });
  else await savePrefs(v.u, { [v.k]: "off" } as Partial<Prefs>);
}
export function unsubscribeUrl(userId: string, kind: PrefKey | "all") { return `${appUrl()}/unsubscribe?t=${encodeURIComponent(unsubscribeToken(userId, kind))}`; }

export function footerFor(reason: string, userId?: string | null, kind?: PrefKey | "all"): Footer {
  return { reason, prefsUrl: `${appUrl()}/account#email`, unsubscribeUrl: userId && kind ? unsubscribeUrl(userId, kind) : null, transactional: !kind };
}

// ---------- queue & send ----------
export type QueueOpts = { userId?: string | null; kind: string; unsubscribe?: { userId: string; kind: PrefKey | "all" } };

/** Record the message and hand it to the worker. Returns the outbox id (or null when skipped). */
export async function queueEmail(to: string | null | undefined, msg: Rendered, opts: QueueOpts): Promise<string | null> {
  if (!to) return null;
  const headers: Record<string, string> = {};
  if (opts.unsubscribe) {
    const t = unsubscribeToken(opts.unsubscribe.userId, opts.unsubscribe.kind);
    headers["List-Unsubscribe"] = `<${appUrl()}/api/unsubscribe?t=${encodeURIComponent(t)}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const skipped = isSeedEmail(to);
  const [row] = await db.insert(schema.emailOutbox).values({
    userId: opts.userId ?? null, to, kind: opts.kind, subject: msg.subject, html: msg.html, text: msg.text, headers,
    status: skipped ? "skipped" : "queued", error: skipped ? "seed account" : null,
  }).returning({ id: schema.emailOutbox.id });
  if (skipped) return null;
  await enqueue("email.send", { id: row.id });
  return row.id;
}

/** Worker job: deliver one outbox row. Throws on SMTP failure so the queue retries. */
export async function sendOutbox(id: string) {
  const [m] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.id, id));
  if (!m || m.status === "sent" || m.status === "logged" || m.status === "skipped") return;
  const attempts = m.attempts + 1;
  if (!smtpConfigured()) {
    const dir = process.env.MAIL_OUTBOX_DIR || path.join(process.cwd(), ".mail-outbox");
    try {
      await fs.mkdir(dir, { recursive: true });
      const base = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${m.kind}-${id.slice(0, 8)}`);
      await fs.writeFile(`${base}.html`, m.html); await fs.writeFile(`${base}.txt`, `To: ${m.to}\nSubject: ${m.subject}\n\n${m.text}`);
    } catch { /* read-only disk: console only */ }
    console.log(`[mail] (not sent, SMTP not configured) to=${m.to} kind=${m.kind} subject="${m.subject}"`);
    await db.update(schema.emailOutbox).set({ status: "logged", attempts, sentAt: new Date() }).where(eq(schema.emailOutbox.id, id));
    return;
  }
  try {
    const info = await transporter().sendMail({
      from: mailFrom(), to: m.to, replyTo: process.env.MAIL_REPLY_TO || undefined,
      subject: m.subject, html: m.html, text: m.text, headers: (m.headers as Record<string, string>) ?? {},
    });
    await db.update(schema.emailOutbox).set({ status: "sent", attempts, sentAt: new Date(), messageId: info.messageId ?? null, error: null }).where(eq(schema.emailOutbox.id, id));
  } catch (e) {
    await db.update(schema.emailOutbox).set({ status: "failed", attempts, error: String((e as Error).message ?? e).slice(0, 500) }).where(eq(schema.emailOutbox.id, id));
    throw e;
  }
}
