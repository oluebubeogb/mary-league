import Link from "next/link";
import type { Unit } from "@/db/schema";
import { LEVEL_LABEL } from "@/lib/permissions";
import { mediaUrl } from "@/lib/storage";
import { urlFromChain } from "@/lib/units";
import { sectionUrl } from "@/lib/content";

export function Breadcrumbs({ chain, extra }: { chain: Unit[]; extra?: { label: string; href?: string }[] }) {
  const items = chain.map((u, i) => ({ label: u.level === "national" ? "National" : u.shortName ?? u.name, href: urlFromChain(chain.slice(0, i + 1)) }));
  const all = [...items, ...(extra ?? [])];
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-white/90">
        {all.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true" className="text-white/60">›</span>}
            {it.href && i < all.length - 1 ? <Link href={it.href} className="text-white/90 no-underline hover:underline">{it.label}</Link> : <span aria-current={i === all.length - 1 ? "page" : undefined} className="font-semibold text-white">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function UnitHero({ unit, chain, heroImage, title, subtitle, compact, extraCrumbs, children }: { children?: React.ReactNode; unit: Unit; chain: Unit[]; heroImage: string; title?: string; subtitle?: string | null; compact?: boolean; extraCrumbs?: { label: string; href?: string }[] }) {
  const img = mediaUrl(unit.coverImage) ?? heroImage;
  const isDefault = !unit.coverImage;
  return (
    <section className="relative overflow-hidden bg-navy">
      <picture>
        {isDefault && img.includes("virgin-in-prayer") && <source media="(max-width: 640px)" srcSet="/images/virgin-in-prayer-960.webp" />}
        <img src={img} alt="" aria-hidden="true" fetchPriority="high" className={`absolute inset-0 h-full w-full object-cover ${isDefault ? "object-[50%_20%]" : ""} opacity-80`} />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/35 to-transparent" />
      <div className={`container-page relative ${compact ? "py-8 sm:py-10" : "py-14 sm:py-24"}`}>
        {chain.length > 1 || extraCrumbs ? <Breadcrumbs chain={chain} extra={extraCrumbs} /> : null}
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-powder">{unit.level === "national" ? "Mary League Girls" : LEVEL_LABEL[unit.level]}</p>
        <h1 className={`mt-1 max-w-3xl font-semibold text-white ${compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-6xl"}`}>{title ?? unit.name}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-lg text-white/90">{subtitle}</p>}
        {unit.patron && !compact && <p className="mt-3 text-sm text-powder">Patron: {unit.patron}</p>}
        {children && <div className="mt-6 flex flex-wrap gap-2">{children}</div>}
      </div>
    </section>
  );
}

export function SectionTabs({ base, active, canManage }: { base: string; active: string; canManage: boolean }) {
  const tabs = [["", "Home"], ["about", "About"], ["news", "News"], ["events", "Events"], ["gallery", "Gallery"], ["prayers", "Prayers"]];
  if (canManage) tabs.push(["manage", "Manage"]);
  return (
    <nav aria-label="Unit sections" className="border-b border-sky/40 bg-white">
      <div className="container-page flex gap-1 overflow-x-auto py-2">
        {tabs.map(([s, label]) => {
          const href = s ? sectionUrl(base, s) : base;
          const on = active === s;
          return <Link key={s} href={href} aria-current={on ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold no-underline ${on ? "bg-marian text-white" : "text-navy/70 hover:bg-mist"} ${s === "manage" ? "ml-auto" : ""}`}>{label}</Link>;
        })}
      </div>
    </nav>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-sky bg-mist/40 p-6 text-center text-navy/70">{children}</div>;
}
