import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { isAdminAnywhere } from "@/lib/permissions";

export const metadata = { title: "Admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/admin");
  if (!isAdminAnywhere(v)) redirect("/account");
  const links: [string, string][] = [["/admin", "Dashboard"], ["/admin/approvals", "Approvals"], ["/admin/moderation", "Moderation"], ["/admin/rosary", "Rosary"], ["/admin/audit", "Audit log"]];
  if (v.isSuperAdmin) links.push(["/admin/users", "Users"], ["/admin/interests", "Interests"], ["/admin/ai", "AI"], ["/admin/settings", "Settings"]);
  return (
    <div className="container-page py-6">
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto rounded-2xl bg-mist p-1.5">
        {links.map(([h, l]) => <Link key={h} href={h} className="shrink-0 rounded-xl px-3.5 py-1.5 text-sm font-bold text-navy no-underline hover:bg-white">{l}</Link>)}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
