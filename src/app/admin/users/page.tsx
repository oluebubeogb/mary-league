import { requireAdminViewer } from "@/lib/admin-page";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { desc, ilike, or } from "drizzle-orm";
import { setUserStatusAction } from "@/app/actions/admin";
import { fmtDate } from "@/lib/format";
import { ageGroup } from "@/lib/permissions";
import { UsersRound, Search, Mail, Phone } from "lucide-react";
import { IconTitle } from "@/components/ui/Label";
import { UserAvatar } from "@/components/ui/Avatar";

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const v = await requireAdminViewer("/admin/users"); if (!v) return null;
  if (!v.isSuperAdmin) redirect("/admin");
  const { q } = await searchParams;
  const rows = await db.select().from(schema.users).where(q ? or(ilike(schema.users.username, `%${q}%`), ilike(schema.users.displayName, `%${q}%`), ilike(schema.users.email, `%${q}%`), ilike(schema.users.phone, `%${q}%`)) : undefined).orderBy(desc(schema.users.createdAt)).limit(200);
  return (
    <div>
      <IconTitle as="h1" icon={<UsersRound />} className="section-title">Accounts</IconTitle>
      <form className="mt-3 flex min-w-0 flex-wrap gap-2"><input name="q" defaultValue={q} placeholder="Search username, name, email or phone" className="input min-w-0 max-w-sm flex-1" aria-label="Search" /><button className="btn-soft"><Search className="h-4 w-4" aria-hidden="true" />Search</button></form>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="border-b border-sky"><th className="py-2">Name</th><th>Username</th><th>Sign-in</th><th>Age group</th><th>Status</th><th>Joined</th><th /></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className="border-b border-sky/30">
            <td className="py-1.5"><span className="flex min-w-0 items-center gap-2"><UserAvatar src={u.avatarImage} name={u.displayName} size={30} /><span className="min-w-0 truncate" title={u.displayName}>{u.displayName}</span>{u.isSuperAdmin && <span className="chip-gold shrink-0 ml-1">super</span>}</span></td><td>@{u.username}</td><td className="text-navy/60"><span className="flex items-center gap-1.5">{u.email && <Mail className="h-3.5 w-3.5" aria-label="has email" />}{u.phone && <Phone className="h-3.5 w-3.5" aria-label="has phone" />}{u.googleId && <span className="text-[11px] font-bold">G</span>}</span></td><td>{ageGroup(u.birthYear)}</td><td>{u.status}</td><td>{fmtDate(u.createdAt)}</td>
            <td>{u.id !== v.id && <form action={setUserStatusAction} className="flex gap-1"><input type="hidden" name="userId" value={u.id} />
              {u.status !== "suspended" ? <button name="status" value="suspended" className="btn-ghost btn-sm text-red-700">Suspend</button> : <button name="status" value="verified" className="btn-ghost btn-sm">Restore</button>}</form>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="mt-3 text-xs muted">Year of birth is never shown; only an age group, for safeguarding.</p>
    </div>
  );
}
