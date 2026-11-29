/** Background worker: images, audio, AI, approval escalation and email. Run with `npm run worker`. */
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { QUEUE_NAME } from "@/lib/queue";
import { Queue } from "bullmq";
import { runJob } from "./jobs";

const url = process.env.REDIS_URL;
if (!url) { console.error("REDIS_URL is required for the worker"); process.exit(1); }
const connection = new IORedis(url, { maxRetriesPerRequest: null });

const worker = new Worker(QUEUE_NAME, async (job) => runJob(job.name, job.data), { connection, concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2) });
worker.on("completed", (j) => console.log(`[worker] done ${j.name} ${j.id}`));
worker.on("failed", (j, e) => console.error(`[worker] failed ${j?.name} ${j?.id}: ${e.message}`));

const q = new Queue(QUEUE_NAME, { connection });
await q.upsertJobScheduler("escalate-hourly", { every: 60 * 60 * 1000 }, { name: "approvals.escalate", data: {} });
await q.upsertJobScheduler("email-reminders-hourly", { pattern: "5 * * * *" }, { name: "email.reminders", data: {} });
// Daily digest at 18:00 Lagos time (UTC+1, no DST).
await q.upsertJobScheduler("email-digest-daily", { pattern: process.env.DIGEST_CRON || "0 18 * * *", tz: "Africa/Lagos" }, { name: "email.digest", data: {} });
await q.upsertJobScheduler("search-terms-nightly", { pattern: "30 3 * * *", tz: "Africa/Lagos" }, { name: "search.refreshTerms", data: {} });
console.log("[worker] ready");

const stop = async () => { await worker.close(); await connection.quit(); process.exit(0); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);
