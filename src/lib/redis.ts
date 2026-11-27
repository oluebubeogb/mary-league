import IORedis from "ioredis";

const g = globalThis as unknown as { __redis?: IORedis | null };

export function redisUrl() { return process.env.REDIS_URL || ""; }

/** Shared connection, or null when Redis is not configured. */
export function getRedis(): IORedis | null {
  if (!redisUrl()) return null;
  if (g.__redis === undefined) {
    const r = new IORedis(redisUrl(), { maxRetriesPerRequest: null, enableOfflineQueue: false, lazyConnect: false });
    r.on("error", () => {});
    g.__redis = r;
  }
  return g.__redis ?? null;
}
