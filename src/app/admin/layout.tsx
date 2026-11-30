import Link from "next/link";
import { LayoutDashboard, UserRoundCheck, ShieldAlert, Flower2, ScrollText, UsersRound, Sparkles, Bot, Settings, Lock, House, UserRound, DatabaseZap } from "lucide-react";
import { requireAdminViewer } from "@/lib/admin-page";
import { isEnvSuperAdmin } from "@/lib/auth";

export const metadata = { title: "Admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await requireAdminViewer("/admin");
  if (!v) {
    return (
      <div className="container-page max-w-lg py-16">
        <div className="card fade-up p-8 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-mist text-marian"><Lock className="h-7 w-7" aria-hidden="true" /></span>
          <h1 className="mt-4 text-2xl font-semibold">Admins only</h1>
          <p className="mt-2 muted">This area is for parish, diocesan and national admins. If you think you should have access, ask the admin of your parish or diocese to appoint you.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/account" className="btn-primary"><UserRound className="h-4 w-4" aria-hidden="true" />My account</Link>
            <Link href="/" className="btn-soft"><House className="h-4 w-4" aria-hidden="true" />Home</Link>
          </div>
        </div>
      </div>
    );
  }
  const links: [string, string, React.ReactNode][] = [
    ["/admin", "Dashboard", <LayoutDashboard key="i" />], ["/admin/approvals", "Approvals", <UserRoundCheck key="i" />], ["/admin/moderation", "Moderation", <ShieldAlert key="i" />],
    ["/admin/rosary", "Rosary", <Flower2 key="i" />], ["/admin/audit", "Audit log", <ScrollText key="i" />],
  ];
  if (v.isSuperAdmin) {
    links.push(["/admin/users", "Users", <UsersRound key="i" />], ["/admin/interests", "Interests", <Sparkles key="i" />]);
    if (isEnvSuperAdmin(v)) links.push(["/admin/ai", "AI", <Bot key="i" />]);
    links.push(["/admin/settings", "Settings", <Settings key="i" />]);
    if (isEnvSuperAdmin(v)) links.push(["/admin/seed", "Demo content", <DatabaseZap key="i" />]);
  } else if (isEnvSuperAdmin(v)) {
    links.push(["/admin/ai", "AI", <Bot key="i" />], ["/admin/seed", "Demo content", <DatabaseZap key="i" />]);
  }
  return (
    <div className="container-page min-w-0 py-6">
      <nav aria-label="Admin" className="no-scrollbar fade-up flex min-w-0 gap-1 overflow-x-auto rounded-2xl bg-mist p-1.5">
        {links.map(([h, l, icon]) => <Link key={h} href={h} className="admin-tab"><span aria-hidden="true">{icon}</span>{l}</Link>)}
      </nav>
      <div className="mt-6 min-w-0">{children}</div>
    </div>
  );
}
