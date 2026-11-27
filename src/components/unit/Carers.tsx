import type { Carer, Visibility } from "@/db/schema";
import { mediaUrl } from "@/lib/storage";

function show(v: Visibility, signedIn: boolean, admin: boolean) {
  return v === "public" || (v === "members" && signedIn) || (v === "admins" && admin);
}

export function CarersCard({ carers, signedIn, admin }: { carers: Carer[]; signedIn: boolean; admin: boolean }) {
  if (!carers.length) return null;
  return (
    <section aria-labelledby="carers-h" className="card p-5">
      <h2 id="carers-h" className="font-serif text-xl font-semibold">Chaplain and Matron</h2>
      <p className="text-sm muted">They look after our wellbeing. Speak to them about anything.</p>
      <ul className="mt-4 space-y-4">
        {carers.map((c) => (
          <li key={c.id} className="flex gap-3">
            {c.photo ? <img src={mediaUrl(c.photo)!} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-powder text-xl font-serif text-navy">{c.name.charAt(0)}</span>}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-marian">{c.role === "chaplain" ? "Chaplain" : "Matron"}</p>
              <p className="font-semibold">{[c.title, c.name].filter(Boolean).join(" ")}</p>
              {c.note && show(c.visibility.note, signedIn, admin) && <p className="text-sm muted">{c.note}</p>}
              <div className="mt-1 flex flex-wrap gap-x-4 text-sm">
                {c.phone && show(c.visibility.phone, signedIn, admin) && <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a>}
                {c.email && show(c.visibility.email, signedIn, admin) && <a href={`mailto:${c.email}`}>{c.email}</a>}
                {(c.phone || c.email) && !signedIn && <span className="muted">Sign in to see contact details</span>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
