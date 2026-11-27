import { db, schema } from "@/db";

export async function audit(actorId: string | null, action: string, opts: { unitId?: string | null; targetType?: string; targetId?: string; before?: unknown; after?: unknown } = {}) {
  await db.insert(schema.auditLog).values({
    actorId, action, unitId: opts.unitId ?? null, targetType: opts.targetType ?? null, targetId: opts.targetId ?? null,
    before: (opts.before ?? null) as object, after: (opts.after ?? null) as object,
  });
}
