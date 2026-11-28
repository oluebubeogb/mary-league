import { Queue } from "bullmq";
import { getRedis } from "./redis";

export const QUEUE_NAME = "mlg";
export type JobName =
  | "photo.process" | "audio.process" | "moderate" | "ai.altText" | "ai.tts" | "ai.translate" | "approvals.escalate"
  | "email.send" | "email.activity" | "email.digest" | "email.reminders"
  | "chat.linkPreview" | "chat.announce";

const g = globalThis as unknown as { __queue?: Queue | null };

function queue(): Queue | null {
  const conn = getRedis();
  if (!conn) return null;
  if (g.__queue === undefined) g.__queue = new Queue(QUEUE_NAME, { connection: conn, defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 500, removeOnFail: 1000 } });
  return g.__queue;
}

/** Enqueue for the worker; if Redis is unavailable run the job in-process so nothing is lost. */
export async function enqueue(name: JobName, data: Record<string, unknown>, opts: { delay?: number; jobId?: string } = {}) {
  const q = queue();
  const conn = getRedis();
  if (q && conn && conn.status === "ready") {
    try { await q.add(name, data, opts); return "queued"; } catch { /* fall back */ }
  }
  if (opts.delay) {
    // No Redis: honour the delay in-process (best effort; lost if the server restarts).
    setTimeout(() => { void import("@/worker/jobs").then(({ runJob }) => runJob(name, data)).catch((e) => console.error(`[inline job ${name}]`, e)); }, opts.delay).unref?.();
    return "inline";
  }
  const { runJob } = await import("@/worker/jobs");
  void runJob(name, data).catch((e) => console.error(`[inline job ${name}]`, e));
  return "inline";
}
