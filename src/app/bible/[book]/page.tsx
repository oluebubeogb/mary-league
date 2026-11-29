import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { BOOK_BY_SLUG, findBook, vulgatePsalm } from "@/lib/bible/books";
import { defaultTranslation, translationBooks } from "@/lib/bible/server";
import { ChevronLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ book: string }> }) {
  const b = BOOK_BY_SLUG.get((await params).book);
  return { title: b ? `${b.name} · Bible` : "Bible" };
}

export default async function BookPage({ params }: { params: Promise<{ book: string }> }) {
  const { book } = await params;
  const b = BOOK_BY_SLUG.get(book);
  if (!b) {
    const alt = findBook(decodeURIComponent(book).replace(/-/g, " "));
    if (alt) permanentRedirect(`/bible/${alt.slug}`);
    notFound();
  }
  const tr = await defaultTranslation();
  if (!tr) notFound();
  const info = (await translationBooks(tr.code)).find((x) => x.code === b.code);
  if (!info) notFound();
  return (
    <div className="container-page py-8">
      <Link href="/bible" className="btn-ghost btn-sm"><ChevronLeft className="h-4 w-4" aria-hidden="true" />All books</Link>
      <h1 className="section-title mt-3">{b.name}</h1>
      {b.douay !== b.name && <p className="muted">In the Douay-Rheims: {b.douay}</p>}
      {b.code === "EST" && <p className="mt-2 max-w-2xl text-navy/80">The Greek additions to Esther are in chapters 10:4–16:24, where the Douay-Rheims prints them.</p>}
      {b.code === "DAN" && <p className="mt-2 max-w-2xl text-navy/80">Includes the Greek additions: the Prayer of Azariah and Song of the Three Young Men (3:24–90), Susanna (13) and Bel and the Dragon (14).</p>}
      <h2 className="mt-6 text-lg font-semibold">{b.code === "PSA" ? "Psalms" : "Chapters"}</h2>
      <nav aria-label={`${b.name} chapters`} className="chapter-grid mt-2">
        {Array.from({ length: info.chapters }, (_, i) => i + 1).map((c) => (
          <Link key={c} href={`/bible/${b.slug}/${c}`} title={b.code === "PSA" && vulgatePsalm(c) !== String(c) ? `Psalm ${c} (Douay ${vulgatePsalm(c)})` : undefined}>{c}</Link>
        ))}
      </nav>
    </div>
  );
}
