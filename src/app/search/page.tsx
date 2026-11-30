import Link from "next/link";
import { Search as SearchIcon, BookOpen, ArrowRight } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { search, TYPE_LABEL, SEARCH_TYPES, type SearchType } from "@/lib/search";
import { aiEnabledFor } from "@/lib/search-ai";
import { AiAnswer } from "@/components/search/AiAnswer";
import { PageHeading } from "@/components/ui/PageHeading";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return { title: q ? `“${q.slice(0, 60)}” · Search` : "Search", robots: { index: false } };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 120);
  const type = (SEARCH_TYPES as readonly string[]).includes(sp.type ?? "") ? (sp.type as SearchType) : "all";
  const page = Math.max(1, Math.min(20, Number(sp.page) || 1));
  const viewer = await getViewer();
  const r = q ? await search(viewer, q, { type, offset: type === "all" ? 0 : (page - 1) * 20 }) : null;
  const ai = q && viewer ? await aiEnabledFor(viewer) : false;
  const href = (t: string, extra = "") => `/search?q=${encodeURIComponent(q)}${t !== "all" ? `&type=${t}` : ""}${extra}`;
  const types = r?.types ?? [];
  return (
    <div className="container-page max-w-3xl py-8">
      <PageHeading icon={<SearchIcon />}>Search</PageHeading>
      <form action="/search" className="mt-3 flex gap-2" role="search">
        {type !== "all" && <input type="hidden" name="type" value={type} />}
        <label htmlFor="sq" className="sr-only">Search</label>
        <input id="sq" name="q" defaultValue={q} className="input" placeholder="Search news, events, the Bible, places…" autoFocus={!q} data-testid="search-input" />
        <button className="btn-primary" data-testid="search-submit"><SearchIcon className="h-4 w-4" aria-hidden="true" /><span className="max-sm:sr-only">Search</span></button>
      </form>
      {!viewer && <p className="muted mt-2 text-sm"><Link href={`/login?next=${encodeURIComponent(href(type))}`}>Sign in</Link> to also search your groups and prayer requests.</p>}

      {q && (
        <nav className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto" aria-label="Filter results">
          {["all", ...types].map((t) => (
            <Link key={t} href={href(t)} className={`tab-pill shrink-0 ${t === type ? "tab-pill-on" : ""}`} aria-current={t === type ? "page" : undefined}>{t === "all" ? "All" : TYPE_LABEL[t as SearchType]}</Link>
          ))}
        </nav>
      )}

      {r && (
        <div className="mt-5 space-y-6">
          {r.autoCorrected && <p data-testid="autocorrected">No results for <strong>{r.q}</strong>. Showing results for <strong>{r.used}</strong>.</p>}
          {!r.autoCorrected && r.suggestion && <p data-testid="did-you-mean">Did you mean <Link href={href(type).replace(`q=${encodeURIComponent(q)}`, `q=${encodeURIComponent(r.suggestion)}`)} className="font-semibold">{r.suggestion}</Link>?</p>}
          {r.reference && (
            <Link href={r.reference.url} className="card card-lift flex items-center gap-3 p-4 no-underline" data-testid="reference-hit">
              <BookOpen className="h-5 w-5 text-marian" aria-hidden="true" /><span className="flex-1"><span className="muted block text-xs font-bold uppercase tracking-wider">Go to passage</span><span className="font-semibold text-navy">{r.reference.label}</span></span><ArrowRight className="h-4 w-4 text-marian" aria-hidden="true" />
            </Link>
          )}
          {ai && r.total > 0 && <AiAnswer q={r.used} />}
          {r.total === 0 && !r.reference && <p className="muted" data-testid="no-results">Nothing found for “{q}”. Try fewer or different words.</p>}
          {(type === "all" ? types : [type as SearchType]).filter((t) => r.hits[t]?.length).map((t) => (
            <section key={t} aria-labelledby={`h-${t}`} data-testid={`results-${t}`}>
              <div className="flex items-baseline justify-between">
                <h2 id={`h-${t}`} className="text-lg font-semibold">{TYPE_LABEL[t]}</h2>
                {type === "all" && r.hits[t]!.length >= 5 && <Link href={href(t)} className="text-sm font-semibold">More {TYPE_LABEL[t].toLowerCase()}</Link>}
              </div>
              <ul className="mt-1">
                {r.hits[t]!.map((h) => (
                  <li key={h.id}>
                    <Link href={h.url} className="search-hit" data-testid="search-hit">
                      <span className="flex items-baseline gap-2"><span className="font-semibold">{h.title}</span>{h.meta && <span className="muted text-xs">{h.meta}</span>}</span>
                      {h.snippet && <span className="search-snippet mt-0.5 block text-[0.95rem] text-navy/80" dangerouslySetInnerHTML={{ __html: h.snippet }} />}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {type !== "all" && (r.hits[type]?.length ?? 0) >= 20 || page > 1 ? (
            <nav className="flex justify-between" aria-label="Pages">
              {page > 1 ? <Link href={href(type, `&page=${page - 1}`)} className="btn-soft btn-sm">Previous</Link> : <span />}
              {(r.hits[type as SearchType]?.length ?? 0) >= 20 && <Link href={href(type, `&page=${page + 1}`)} className="btn-soft btn-sm">Next</Link>}
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
