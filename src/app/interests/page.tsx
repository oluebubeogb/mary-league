import Link from "next/link";
import { interestsList } from "@/lib/content";
import { mediaUrl } from "@/lib/storage";

export const metadata = { title: "Interests" };

export default async function Interests() {
  const list = await interestsList();
  return (
    <div className="container-page py-10">
      <h1 className="section-title">Interests</h1>
      <p className="mt-1 max-w-2xl muted">Grow beyond prayer: skills, care and leadership, at every level of the Mary League.</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {list.map((i) => (
          <li key={i.id}>
            <Link href={`/interests/${i.slug}`} className="card block h-full overflow-hidden no-underline hover:border-marian">
              {i.coverImage ? <img src={mediaUrl(i.coverImage)!} alt="" className="aspect-[16/9] w-full object-cover" /> : <div className="grid aspect-[16/9] place-items-center bg-powder text-5xl" aria-hidden="true">{i.icon}</div>}
              <div className="p-5"><h2 className="text-xl font-semibold text-navy">{i.name}</h2><p className="mt-1 text-navy/75">{i.summary}</p></div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
