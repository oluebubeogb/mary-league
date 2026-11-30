import { requireEnvSuperPage } from "@/lib/admin-page";
import { db, schema } from "@/db";
import { desc } from "drizzle-orm";
import { monthSpend, aiConfigured } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/format";
import { Bot } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export default async function AiPage() {
  const v = await requireEnvSuperPage("/admin/ai"); if (!v) return null;
  const [jobs, spend, s] = await Promise.all([db.select().from(schema.aiJobs).orderBy(desc(schema.aiJobs.createdAt)).limit(100), monthSpend(), getSettings()]);
  const pct = s.aiMonthlyBudgetUsd ? Math.min(100, Math.round((spend / s.aiMonthlyBudgetUsd) * 100)) : 0;
  return (
    <div className="space-y-6">
      <PageHeading icon={<Bot />}>AI usage</PageHeading>
      <div className="card p-5">
        <p>{aiConfigured() ? "Replicate connected." : "No REPLICATE_API_TOKEN set."} This month: <strong>${spend.toFixed(2)}</strong> of ${s.aiMonthlyBudgetUsd} ({pct}%). Admins are warned at 80%; AI pauses at 100%.</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-powder"><div className={`h-full ${pct >= 80 ? "bg-gold" : "bg-marian"}`} style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="min-w-0 overflow-x-auto"><table className="w-full min-w-[32rem] text-left text-sm">
        <thead><tr className="border-b border-sky"><th className="py-2">When (WAT)</th><th>Task</th><th>Model</th><th>Status</th><th>Cost</th></tr></thead>
        <tbody>{jobs.map((j) => <tr key={j.id} className="border-b border-sky/30 align-top"><td className="py-2 pr-2">{fmtDateTime(j.createdAt)}</td><td>{j.kind}<div className="text-xs muted">{j.inputRef}</div></td><td className="font-mono text-xs">{j.model}</td><td>{j.status}{j.error && <div className="text-xs text-red-700">{j.error.slice(0, 120)}</div>}</td><td>${Number(j.costUsd).toFixed(4)}</td></tr>)}</tbody>
      </table></div>
      {!jobs.length && <p className="muted">No AI calls yet.</p>}
    </div>
  );
}
