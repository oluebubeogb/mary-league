import { requireAdminViewer } from "@/lib/admin-page";
import { db, schema } from "@/db";
import { desc, eq, inArray, or, isNull } from "drizzle-orm";
import { subtreeIds } from "@/lib/units";
import { fmtDateTime } from "@/lib/format";
import { ScrollText } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export default async function Audit() {
  const v = await requireAdminViewer("/admin/audit"); if (!v) return null;
  let where;
  if (!v.isSuperAdmin) {
    const ids = (await Promise.all(v.adminPaths.map((p) => subtreeIds({ path: p })))).flat();
    where = or(inArray(schema.auditLog.unitId, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]), eq(schema.auditLog.actorId, v.id));
  }
  const rows = await db.select({ a: schema.auditLog, actor: schema.users.username, unit: schema.units.name }).from(schema.auditLog)
    .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.actorId)).leftJoin(schema.units, eq(schema.units.id, schema.auditLog.unitId))
    .where(where).orderBy(desc(schema.auditLog.createdAt)).limit(300);
  void isNull;
  return (
    <div>
      <PageHeading icon={<ScrollText />}>Audit log</PageHeading>
      <p className="mt-1 text-sm muted">Every admin action, newest first.</p>
      <div className="mt-4 min-w-0 overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-sm">
        <thead><tr className="border-b border-sky"><th className="py-2">When (WAT)</th><th>Who</th><th>Action</th><th>Where</th></tr></thead>
        <tbody>{rows.map(({ a, actor, unit }) => <tr key={a.id} className="border-b border-sky/30"><td className="py-1.5 pr-2">{fmtDateTime(a.createdAt)}</td><td>@{actor ?? "system"}</td><td className="font-mono text-xs">{a.action}</td><td>{unit ?? ""}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
