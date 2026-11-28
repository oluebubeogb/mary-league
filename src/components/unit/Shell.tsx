import Link from "next/link";
import type { Unit } from "@/db/schema";
import { LEVEL_LABEL } from "@/lib/permissions";
import { mediaUrl } from "@/lib/storage";
import { urlFromChain } from "@/lib/units";
import { sectionUrl } from "@/lib/content";
import { House, Info, Newspaper, CalendarHeart, Images, HandHeart, Wrench, Sparkles, Flower2 } from "lucide-react";
import { UnitAvatar } from "@/components/ui/Avatar";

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

const DEFAULT_HERO = "/images/mary-hero-1600.webp";

export function UnitHero({ unit, chain, heroImage, title, subtitle, compact, extraCrumbs, children }: { children?: React.ReactNode; unit: Unit; chain: Unit[]; heroImage: string; title?: string; subtitle?: string | null; compact?: boolean; extraCrumbs?: { label: string; href?: string }[] }) {
  const img = mediaUrl(unit.coverImage) ?? heroImage;
  const isMary = !unit.coverImage && img.startsWith("/images/mary-hero");
  return (
    <section className="hero relative overflow-hidden bg-navy">
      <picture>
        {isMary && <source media="(max-width: 640px)" srcSet="/images/mary-hero-mobile-900.webp" />}
        {isMary && <source media="(min-width: 1700px)" srcSet="/images/mary-hero-2400.webp" />}
        <img src={isMary ? DEFAULT_HERO : img} alt="" aria-hidden="true" fetchPriority="high"
          className={`hero-img absolute inset-0 h-full w-full object-cover ${isMary ? "object-[50%_18%] sm:object-[72%_22%]" : ""} ${isMary ? "opacity-95" : "opacity-80"}`} />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/30 to-transparent" />
      <div className={`absolute inset-0 hidden bg-gradient-to-r ${isMary ? "from-navy/80 via-navy/45 to-transparent" : "from-navy/50 to-transparent"} sm:block`} />
      <div className="hero-shine pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className={`container-page relative ${compact ? "py-8 sm:py-10" : isMary ? "pt-60 pb-12 sm:py-28" : "py-16 sm:py-28"}`}>
        {chain.length > 1 || extraCrumbs ? <div className="fade-up"><Breadcrumbs chain={chain} extra={extraCrumbs} /></div> : null}
        <div className="mt-3 flex items-center gap-4">
          {unit.level !== "national" && <span className="fade-up hidden sm:block"><UnitAvatar unit={unit} size={compact ? 52 : 72} className="shadow-lg ring-4! ring-white/70!" /></span>}
          <div className="min-w-0">
            <p className="fade-up text-xs font-bold uppercase tracking-[0.2em] text-powder" style={{ animationDelay: "40ms" }}>{unit.level === "national" ? "Mary League Girls Association" : LEVEL_LABEL[unit.level]}</p>
            <h1 className={`fade-up mt-1 max-w-3xl font-semibold text-white drop-shadow-sm ${compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-6xl"}`} style={{ animationDelay: "90ms" }}>{title ?? unit.name}</h1>
          </div>
        </div>
        {subtitle && <p className="fade-up mt-3 max-w-2xl text-lg text-white/90" style={{ animationDelay: "150ms" }}>{subtitle}</p>}
        {unit.patron && !compact && <p className="fade-up mt-3 inline-flex items-center gap-1.5 text-sm text-powder" style={{ animationDelay: "190ms" }}><Sparkles className="h-4 w-4" aria-hidden="true" />Patron: {unit.patron}</p>}
        {children && <div className="fade-up mt-6 flex flex-wrap gap-2" style={{ animationDelay: "230ms" }}>{children}</div>}
      </div>
    </section>
  );
}

const TAB_ICONS: Record<string, React.ReactNode> = {
  "": <House />, about: <Info />, news: <Newspaper />, events: <CalendarHeart />, gallery: <Images />, prayers: <HandHeart />, manage: <Wrench />,
};

export function SectionTabs({ base, active, canManage }: { base: string; active: string; canManage: boolean }) {
  const tabs = [["", "Home"], ["about", "About"], ["news", "News"], ["events", "Events"], ["gallery", "Gallery"], ["prayers", "Prayers"]];
  if (canManage) tabs.push(["manage", "Manage"]);
  return (
    <nav aria-label="Unit sections" className="border-b border-sky/40 bg-white">
      <div className="no-scrollbar container-page flex gap-1 overflow-x-auto py-2">
        {tabs.map(([s, label]) => {
          const href = s ? sectionUrl(base, s) : base;
          const on = active === s;
          return <Link key={s} href={href} aria-current={on ? "page" : undefined} className={`tab-pill ${on ? "tab-pill-on" : ""} ${s === "manage" ? "ml-auto" : ""}`}><span aria-hidden="true">{TAB_ICONS[s]}</span>{label}</Link>;
        })}
      </div>
    </nav>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="fade-in rounded-2xl border border-dashed border-sky bg-mist/40 p-6 text-center text-navy/70"><Flower2 className="mx-auto mb-2 h-6 w-6 text-sky" aria-hidden="true" />{children}</div>;
}
