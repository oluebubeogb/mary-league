/** Replicate integration with a monthly budget cap. Everything degrades gracefully without a token. */
import { createHash } from "crypto";
import { db, schema } from "@/db";
import { and, eq, gte, sql } from "drizzle-orm";
import { getSettings, setSetting, getSettingRaw } from "./settings";
import { notifyUsers, envSuperAdminIds } from "./notify";

const API = "https://api.replicate.com/v1";
export const aiConfigured = () => !!process.env.REPLICATE_API_TOKEN;

function monthStart(d = new Date()) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }

export async function monthSpend(): Promise<number> {
  const [r] = await db.select({ s: sql<string>`coalesce(sum(${schema.aiJobs.costUsd}),0)` }).from(schema.aiJobs)
    .where(gte(schema.aiJobs.createdAt, monthStart()));
  return Number(r?.s ?? 0);
}

export async function aiAvailable(): Promise<boolean> {
  if (!aiConfigured()) return false;
  const s = await getSettings();
  if (!s.aiEnabled) return false;
  return (await monthSpend()) < s.aiMonthlyBudgetUsd;
}

const headers = () => ({ Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`, "Content-Type": "application/json", Prefer: "wait=60" });

async function createPrediction(model: string, input: Record<string, unknown>) {
  const [ref, version] = model.split(":");
  if (version) {
    return fetch(`${API}/predictions`, { method: "POST", headers: headers(), body: JSON.stringify({ version, input }) });
  }
  const r = await fetch(`${API}/models/${ref}/predictions`, { method: "POST", headers: headers(), body: JSON.stringify({ input }) });
  if (r.status !== 404 && r.status !== 422) return r;
  // Community model: resolve its latest version.
  const m = await fetch(`${API}/models/${ref}`, { headers: headers() });
  if (!m.ok) return r;
  const mj = await m.json();
  const v = mj?.latest_version?.id;
  if (!v) return r;
  return fetch(`${API}/predictions`, { method: "POST", headers: headers(), body: JSON.stringify({ version: v, input }) });
}

type Prediction = { id: string; status: string; output: unknown; error?: string; metrics?: { predict_time?: number }; urls?: { get: string } };

export interface RunResult { ok: boolean; output?: unknown; error?: string; jobId?: string; cached?: boolean }

export async function runModel(kind: string, model: string, input: Record<string, unknown>, opts: { inputRef?: string; requestedBy?: string | null } = {}): Promise<RunResult> {
  if (!model) return { ok: false, error: "No model configured for this task." };
  const inputHash = createHash("sha256").update(model + JSON.stringify(input)).digest("hex");
  const [hit] = await db.select().from(schema.aiJobs).where(and(eq(schema.aiJobs.kind, kind), eq(schema.aiJobs.inputHash, inputHash), eq(schema.aiJobs.status, "done"))).limit(1);
  if (hit) return { ok: true, output: hit.output, jobId: hit.id, cached: true };
  if (!(await aiAvailable())) {
    return { ok: false, error: aiConfigured() ? "AI paused: monthly budget reached or AI switched off." : "AI not configured (no REPLICATE_API_TOKEN)." };
  }
  const [job] = await db.insert(schema.aiJobs).values({ kind, model, input, inputHash, inputRef: opts.inputRef, requestedBy: opts.requestedBy ?? null, status: "running" }).returning();
  try {
    const r = await createPrediction(model, input);
    if (!r.ok) throw new Error(`Replicate ${r.status}: ${(await r.text()).slice(0, 300)}`);
    let p = (await r.json()) as Prediction;
    const started = Date.now();
    while (!["succeeded", "failed", "canceled"].includes(p.status)) {
      if (Date.now() - started > 5 * 60_000) throw new Error("Timed out waiting for Replicate");
      await new Promise((res) => setTimeout(res, 2000));
      const g = await fetch(p.urls!.get, { headers: headers() });
      p = (await g.json()) as Prediction;
    }
    const s = await getSettings();
    const cost = (p.metrics?.predict_time ?? 0) * s.aiCostPerSecondUsd;
    if (p.status !== "succeeded") throw Object.assign(new Error(p.error ?? p.status), { cost });
    await db.update(schema.aiJobs).set({ status: "done", output: p.output as object, costUsd: cost.toFixed(5) }).where(eq(schema.aiJobs.id, job.id));
    await budgetWarning();
    return { ok: true, output: p.output, jobId: job.id };
  } catch (e) {
    const err = e as Error & { cost?: number };
    await db.update(schema.aiJobs).set({ status: "failed", error: err.message, costUsd: (err.cost ?? 0).toFixed(5) }).where(eq(schema.aiJobs.id, job.id));
    return { ok: false, error: err.message, jobId: job.id };
  }
}

async function budgetWarning() {
  const s = await getSettings();
  const spend = await monthSpend();
  const month = new Date().toISOString().slice(0, 7);
  const warned = (await getSettingRaw("aiWarnedMonth")) as string | undefined;
  if (spend >= 0.8 * s.aiMonthlyBudgetUsd && warned !== month) {
    await setSetting("aiWarnedMonth" as never, month);
    await notifyUsers(await envSuperAdminIds(), {
      kind: "ai-budget", title: `AI spend is at $${spend.toFixed(2)} of $${s.aiMonthlyBudgetUsd}`,
      body: "At 100% AI pauses until next month; the site keeps working without it.", link: "/admin/ai",
    });
  }
}

export function outputText(o: unknown): string {
  if (typeof o === "string") return o;
  if (Array.isArray(o)) return o.map((x) => (typeof x === "string" ? x : "")).join("");
  if (o && typeof o === "object" && "text" in o) return String((o as { text: unknown }).text);
  return "";
}

export function outputUrl(o: unknown): string | null {
  if (typeof o === "string" && o.startsWith("http")) return o;
  if (Array.isArray(o)) { const u = o.find((x) => typeof x === "string" && x.startsWith("http")); return (u as string) ?? null; }
  if (o && typeof o === "object") {
    for (const k of ["audio_out", "audio", "url", "output", "wav"]) {
      const v = (o as Record<string, unknown>)[k];
      if (typeof v === "string" && v.startsWith("http")) return v;
    }
  }
  return null;
}

export const MODERATION_PROMPT = (text: string) => `You are a strict content moderator for a Catholic girls' association in Nigeria whose members include children.
Check the message below for: sexual content, bullying or insults, hate, violence, requests to move to private chat, sharing of contact details, scams, or anything unsafe for children.
Also say whether the writer may be in distress or at risk (self-harm, abuse, crisis) so a chaplain can help.
Reply with only JSON like {"flag": false, "categories": [], "wellbeing": false}.

Message:
"""${text.slice(0, 2000)}"""`;

export function parseModeration(out: string): { flag: boolean; categories: string[]; wellbeing: boolean } {
  const m = out.match(/\{[\s\S]*\}/);
  if (!m) return { flag: true, categories: ["unparsed"], wellbeing: false };
  try {
    const j = JSON.parse(m[0]);
    return { flag: !!j.flag, categories: Array.isArray(j.categories) ? j.categories.map(String) : [], wellbeing: !!j.wellbeing };
  } catch { return { flag: true, categories: ["unparsed"], wellbeing: false }; }
}

export const LANG_NAMES: Record<string, string> = { en: "English", ig: "Igbo", yo: "Yoruba", ha: "Hausa" };
