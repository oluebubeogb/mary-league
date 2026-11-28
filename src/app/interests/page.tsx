import Link from "next/link";
import { interestsList } from "@/lib/content";
import { InterestPhoto } from "@/components/InterestPhoto";
import { ArrowRight, Flower2 } from "lucide-react";

export const metadata = { title: "Interests" };

export default async function Interests() {
  const list = await interestsList();
  return (
    <div className="container-page py-10">
      <p className="fade-up flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-marian"><Flower2 className="h-4 w-4" aria-hidden="true" />Rooted in prayer, growing together</p>
      <h1 className="fade-up section-title mt-2" style={{ animationDelay: "60ms" }}>Interests</h1>
      <p className="fade-up mt-2 max-w-2xl text-lg text-navy/75" style={{ animationDelay: "120ms" }}>
        Prayer is the heart of the Mary League. From that heart we grow together in faith, skills, care and leadership, in every parish and diocese.
      </p>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((i, n) => (
          <li key={i.id} className="fade-up" style={{ animationDelay: `${160 + n * 70}ms` }}>
            <Link href={`/interests/${i.slug}`} className="card card-lift group block h-full overflow-hidden no-underline">
              <div className="interest-img aspect-[3/2]">
                <InterestPhoto it={i} loading={n > 2 ? "lazy" : undefined} className="h-full w-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-navy/35 to-transparent" aria-hidden="true" />
                <h2 className="absolute bottom-3 left-4 text-2xl font-semibold text-white drop-shadow">{i.name}</h2>
              </div>
              <div className="flex items-end gap-3 p-5">
                <p className="flex-1 text-navy/75">{i.summary}</p>
                <ArrowRight className="h-5 w-5 shrink-0 text-marian transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
