import Link from "next/link";
import { Heart } from "lucide-react";
import { Cross } from "@/components/icons/Cross";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import type { Metadata } from "next";
import { resolvePath } from "@/lib/units";
import { getViewer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { canManageUnit } from "@/lib/permissions";
import { UnitHero } from "@/components/unit/Shell";
import { RosaryView } from "@/components/rosary/RosaryView";
import { includeBelow } from "@/lib/unit-context";
import { UnitHome, PageView } from "@/components/unit/Home";
import { NewsList, NewsDetail, PostForm } from "@/components/unit/News";
import { EventsView, EventDetail, EventForm } from "@/components/unit/Events";
import { GalleryList, AlbumView } from "@/components/unit/Gallery";
import { PrayersView } from "@/components/unit/Prayers";
import { ManageView } from "@/components/unit/Manage";
import type { Ctx } from "@/components/unit/ctx";

type Props = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const SECTION_LABEL: Record<string, string> = { about: "About", history: "History", patron: "Patron saint", news: "News", events: "Events", gallery: "Gallery", prayers: "Prayers", rosary: "Rosary", manage: "Manage", privacy: "Privacy" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path = [] } = await params;
  const r = await resolvePath(path).catch(() => null);
  if (!r) return { title: "Not found" };
  const s = await getSettings();
  const name = r.unit.level === "national" ? s.siteName : r.unit.name;
  return {
    title: r.section ? `${SECTION_LABEL[r.section] ?? r.section} · ${name}` : r.unit.level === "national" ? { absolute: s.siteName } : name,
    description: r.unit.tagline ?? s.tagline,
    alternates: { types: { "application/rss+xml": `/api/feed/${r.unit.id}/rss` } },
  };
}

export default async function UnitPage({ params, searchParams }: Props) {
  const { path = [] } = await params;
  const sp = await searchParams;
  const r = await resolvePath(path);
  if (!r) notFound();
  if (r.redirectTo) permanentRedirect(r.redirectTo);
  const [viewer, settings, below] = await Promise.all([getViewer(), getSettings(), includeBelow(sp)]);
  const canManage = canManageUnit(viewer, r.unit);
  const ctx: Ctx = { unit: r.unit, chain: r.chain, url: r.url, viewer, canManage, settings, rest: r.rest, sp, below };
  const section = r.section ?? "";
  if (section === "manage" && !canManage) redirect(viewer ? r.url : `/login?next=${encodeURIComponent(r.url + "/manage")}`);

  let body: React.ReactNode;
  const [a, b] = r.rest;
  switch (section) {
    case "": body = <UnitHome ctx={ctx} />; break;
    case "about": case "history": case "patron": body = <PageView ctx={ctx} kind={section} />; break;
    case "news":
      if (a === "new") { if (!canManage) notFound(); body = <PostForm ctx={ctx} />; }
      else body = a ? <NewsDetail ctx={ctx} id={a} /> : <NewsList ctx={ctx} />;
      break;
    case "events":
      if (a === "new") { if (!canManage) notFound(); body = <EventForm ctx={ctx} />; }
      else body = a ? <EventDetail ctx={ctx} id={a} /> : <EventsView ctx={ctx} />;
      break;
    case "gallery": body = a ? <AlbumView ctx={ctx} id={a} /> : <GalleryList ctx={ctx} />; break;
    case "prayers": body = <PrayersView ctx={ctx} />; break;
    // The rosary page is just the header, its controls and the prayers: no hero.
    case "rosary": if (a) notFound(); return <RosaryView unit={r.unit} />;
    case "manage": body = <ManageView ctx={ctx} />; break;
    default: notFound();
  }
  void b;
  const isHome = section === "";
  const national = r.unit.level === "national";
  return (
    <>
      <UnitHero unit={r.unit} chain={r.chain} heroImage={settings.heroImage.startsWith("/") ? settings.heroImage : `/media/${settings.heroImage}`}
        title={national && isHome ? settings.heroTitle : r.unit.name}
        subtitle={isHome ? (national ? settings.heroSubtitle : r.unit.tagline) : null}
        compact={!isHome} extraCrumbs={section ? [{ label: SECTION_LABEL[section] ?? section }] : undefined}>
        {isHome && national ? (<>
          <Link href="/rosary" className="btn-primary shadow-lg"><Cross className="h-4 w-4" aria-hidden="true" />Pray the rosary</Link>
          {!viewer && <Link href="/signup" className="btn bg-white text-marian shadow-lg hover:bg-mist"><Heart className="h-4 w-4" aria-hidden="true" />Join the Mary League</Link>}
        </>) : isHome ? (
          <Link href={`${r.url}/rosary`} className="btn bg-white text-marian shadow-lg hover:bg-mist"><Cross className="h-4 w-4" aria-hidden="true" />Pray the rosary with us</Link>
        ) : null}
      </UnitHero>
      {body}
    </>
  );
}
