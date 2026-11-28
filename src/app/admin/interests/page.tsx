import { requireAdminViewer } from "@/lib/admin-page";
import { redirect } from "next/navigation";
import Link from "next/link";
import { interestsList } from "@/lib/content";
import { toggleInterestAction, saveInterestAction } from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { AlignLeft as LiAlignLeft, Smile as LiSmile, Tag as LiTag } from "lucide-react";

export default async function InterestsAdmin() {
  const v = await requireAdminViewer("/admin/interests"); if (!v) return null;
  if (!v.isSuperAdmin) redirect("/admin");
  const list = await interestsList(true);
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="section-title">Interests</h1>
      <ul className="divide-y divide-sky/40">
        {list.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-3">
            <span className="text-2xl" aria-hidden="true">{i.icon}</span>
            <Link href={`/interests/${i.slug}`} className="font-semibold">{i.name}</Link>
            <span className={i.enabled ? "chip bg-green-100 text-green-900" : "chip"}>{i.enabled ? "On" : "Off"}</span>
            <form action={toggleInterestAction} className="ml-auto"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="enabled" value={i.enabled ? "0" : "1"} /><button className="btn-soft btn-sm">{i.enabled ? "Switch off" : "Switch on"}</button></form>
          </li>
        ))}
      </ul>
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">Add an interest</h2>
        <ActionForm action={saveInterestAction} submit="Add" resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-[1fr_100px]">
          <div><label className="label icon-label" htmlFor="ni"><span className="icon-chip" aria-hidden="true"><LiTag /></span>Name</label><input id="ni" name="name" required className="input" placeholder="e.g. Music" /></div>
          <div><label className="label icon-label" htmlFor="nic"><span className="icon-chip" aria-hidden="true"><LiSmile /></span>Icon</label><input id="nic" name="icon" className="input" placeholder="🎵" /></div>
          <div className="sm:col-span-2"><label className="label icon-label" htmlFor="ns"><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Summary</label><input id="ns" name="summary" className="input" /></div>
        </ActionForm>
      </section>
    </div>
  );
}
