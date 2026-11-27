import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { desc, ilike, or } from "drizzle-orm";
import { getViewer } from "@/lib/auth";
import { setUserStatusAction } from "@/app/actions/admin";
import { fmtDate } from "@/lib/format";
import { ageGroup } from "@/lib/permissions";

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const v = (await getViewer())!;
  if (!v.isSuperAdmin) redirect("/admin");
  const { q } = await searchParams;
  const rows = await db.select().from(schema.users).where(q ? or(ilike(schema.users.username, `%${q}%`), ilike(schema.users.displayName, `%${q}%`)) : undefined).orderBy(desc(schema.users.createdAt)).limit(200);
  return (
    <div>
      <h1 className="section-title">Accounts</h1>
      <form className="mt-3 flex gap-2"><input name="q" defaultValue={q} placeholder="Search username or name" className="input max-w-sm" aria-label="Search" /><button className="btn-soft">Search</button></form>
      <table className="mt-4 w-full text-left text-sm">
        <thead><tr className="border-b border-sky"><th className="py-2">Name</th><th>Username</th><th>Age group</th><th>Status</th><th>Joined</th><th /></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className="border-b border-sky/30">
            <td className="py-1.5">{u.displayName}{u.isSuperAdmin && <span className="chip-gold ml-1">super</span>}</td><td>@{u.username}</td><td>{ageGroup(u.birthYear)}</td><td>{u.status}</td><td>{fmtDate(u.createdAt)}</td>
            <td>{u.id !== v.id && <form action={setUserStatusAction} className="flex gap-1"><input type="hidden" name="userId" value={u.id} />
              {u.status !== "suspended" ? <button name="status" value="suspended" className="btn-ghost btn-sm text-red-700">Suspend</button> : <button name="status" value="verified" className="btn-ghost btn-sm">Restore</button>}</form>}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="mt-3 text-xs muted">Year of birth is never shown; only an age group, for safeguarding.</p>
    </div>
  );
}
