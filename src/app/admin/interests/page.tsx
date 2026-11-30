import { requireAdminViewer } from "@/lib/admin-page";
import { redirect } from "next/navigation";
import Link from "next/link";
import { interestsList } from "@/lib/content";
import { toggleInterestAction, saveInterestAction } from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { AlignLeft as LiAlignLeft, Tag as LiTag, Sparkles } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";
import { InterestPhoto } from "@/components/InterestPhoto";
import { ImageField } from "@/components/fields";

export default async function InterestsAdmin() {
  const v = await requireAdminViewer("/admin/interests"); if (!v) return null;
  if (!v.isSuperAdmin) redirect("/admin");
  const list = await interestsList(true);
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeading icon={<Sparkles />}>Interests</PageHeading>
      <ul className="divide-y divide-sky/40">
        {list.map((i) => (
          <li key={i.id} className="flex min-w-0 items-center gap-3 py-3">
            <InterestPhoto it={i} sizes="64px" className="h-12 w-16 shrink-0 rounded-xl object-cover ring-1 ring-sky/50" />
            <Link href={`/interests/${i.slug}`} className="min-w-0 truncate font-semibold" title={i.name}>{i.name}</Link>
            <span className={i.enabled ? "chip bg-green-100 text-green-900" : "chip"}>{i.enabled ? "On" : "Off"}</span>
            <form action={toggleInterestAction} className="ml-auto"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="enabled" value={i.enabled ? "0" : "1"} /><button className="btn-soft btn-sm">{i.enabled ? "Switch off" : "Switch on"}</button></form>
          </li>
        ))}
      </ul>
      <section className="card p-5">
        <h2 className="font-serif text-xl font-semibold">Add an interest</h2>
        <ActionForm action={saveInterestAction} submit="Add" resetOnSuccess className="mt-3 grid gap-3">
          <div><label className="label icon-label" htmlFor="ni"><span className="icon-chip" aria-hidden="true"><LiTag /></span>Name</label><input id="ni" name="name" required className="input" placeholder="e.g. Music" /></div>
          <ImageField name="cover" label="Picture (optional)" />
          <p className="text-xs muted">No picture? Drop one in <code>public/interests/&lt;slug&gt;.jpg</code> (or .png/.webp) on the server, or upload one later from the interest page.</p>
          <div ><label className="label icon-label" htmlFor="ns"><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Summary</label><input id="ns" name="summary" className="input" /></div>
        </ActionForm>
      </section>
    </div>
  );
}
