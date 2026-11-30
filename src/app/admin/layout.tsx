import Link from "next/link";
import { Lock, House, UserRound } from "lucide-react";
import { requireAdminViewer } from "@/lib/admin-page";
import { isEnvSuperAdmin } from "@/lib/auth";
import { AdminNav, type AdminLink } from "@/components/admin/AdminNav";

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
  const links: AdminLink[] = [
    { href: "/admin", label: "Dashboard", icon: "dashboard" },
    { href: "/admin/approvals", label: "Approvals", icon: "approvals" },
    { href: "/admin/moderation", label: "Moderation", icon: "moderation" },
    { href: "/admin/rosary", label: "Rosary", icon: "rosary" },
    { href: "/admin/audit", label: "Audit log", icon: "audit" },
  ];
  if (v.isSuperAdmin) {
    links.push({ href: "/admin/users", label: "Users", icon: "users" }, { href: "/admin/interests", label: "Interests", icon: "interests" });
    if (isEnvSuperAdmin(v)) links.push({ href: "/admin/ai", label: "AI", icon: "ai" });
    links.push({ href: "/admin/settings", label: "Settings", icon: "settings" });
    if (isEnvSuperAdmin(v)) links.push({ href: "/admin/seed", label: "Demo content", icon: "seed" });
  } else if (isEnvSuperAdmin(v)) {
    links.push({ href: "/admin/ai", label: "AI", icon: "ai" }, { href: "/admin/seed", label: "Demo content", icon: "seed" });
  }
  return (
    <div className="container-page min-w-0 py-6">
      <nav aria-label="Admin" className="fade-up min-w-0">
        <AdminNav links={links} />
      </nav>
      <div className="mt-6 min-w-0">{children}</div>
    </div>
  );
}
