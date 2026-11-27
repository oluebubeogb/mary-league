import { sql } from "@/db";
import { getRedis } from "@/lib/redis";
import { storageDriver } from "@/lib/storage";

export async function GET() {
  let dbOk = false;
  try { await sql`select 1`; dbOk = true; } catch {}
  const r = getRedis();
  return Response.json({ ok: dbOk, db: dbOk, redis: r ? r.status : "not-configured", storage: storageDriver }, { status: dbOk ? 200 : 503 });
}
