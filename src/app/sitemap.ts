import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { pathIds, urlFromChain } from "@/lib/units";
import type { Unit } from "@/db/schema";
import { shiftDate } from "@/lib/liturgy/calendar";

/** Request-time only: there is no database during a Docker/Coolify image build. */
export const dynamic = "force-dynamic";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const abs = (path: string) => `${APP}${path === "/" ? "" : path}`;

/** Public site pages and daily readings, which do not need the database. */
function staticEntries(): MetadataRoute.Sitemap {
  const out: MetadataRoute.Sitemap = [
    { url: abs("/"), changeFrequency: "daily", priority: 1 },
    { url: abs("/bible"), changeFrequency: "monthly", priority: 0.8 },
    { url: abs("/readings"), changeFrequency: "daily", priority: 0.9 },
    { url: abs("/rosary"), changeFrequency: "monthly", priority: 0.8 },
    { url: abs("/prayers"), changeFrequency: "daily", priority: 0.6 },
    { url: abs("/interests"), changeFrequency: "monthly", priority: 0.5 },
    { url: abs("/about"), changeFrequency: "yearly", priority: 0.5 },
    { url: abs("/credits"), changeFrequency: "yearly", priority: 0.3 },
    { url: abs("/privacy"), changeFrequency: "yearly", priority: 0.4 },
    { url: abs("/search"), changeFrequency: "monthly", priority: 0.4 },
  ];
  // Daily readings for the years the lectionary covers, plus a year either side.
  for (let d = "2025-11-30"; d <= "2028-12-02"; d = shiftDate(d, 1)) {
    out.push({ url: abs(`/readings/${d}`), changeFrequency: "yearly", priority: 0.4 });
  }
  return out;
}

async function liveEntries(): Promise<MetadataRoute.Sitemap> {
  const [units, posts, events] = await Promise.all([
    db.select().from(schema.units),
    db.select({ id: schema.posts.id, unitId: schema.posts.unitId, updatedAt: schema.posts.updatedAt, publishedAt: schema.posts.publishedAt }).from(schema.posts).where(eq(schema.posts.status, "published")),
    db.select({ id: schema.events.id, unitId: schema.events.unitId, startsAt: schema.events.startsAt }).from(schema.events),
  ]);
  const byId = new Map(units.map((u) => [u.id, u]));
  const urlOf = (u: Unit) => urlFromChain(pathIds(u.path).map((id) => byId.get(id)).filter(Boolean) as Unit[]);
  const out: MetadataRoute.Sitemap = [];
  for (const u of units) {
    const base = urlOf(u);
    const last = { changeFrequency: "weekly" as const, priority: u.level === "national" ? 0.8 : 0.6 };
    out.push({ url: abs(base || "/"), ...last });
    for (const s of ["news", "events", "gallery", "about", "prayers", "rosary"] as const) {
      out.push({ url: abs(`${base === "/" ? "" : base}/${s}`), changeFrequency: s === "news" || s === "events" ? "daily" : "weekly", priority: 0.5 });
    }
  }
  for (const p of posts) {
    const u = byId.get(p.unitId); if (!u) continue;
    const base = urlOf(u);
    out.push({ url: abs(`${base === "/" ? "" : base}/news/${p.id}`), lastModified: p.updatedAt ?? p.publishedAt, changeFrequency: "monthly", priority: 0.5 });
  }
  for (const e of events) {
    const u = byId.get(e.unitId); if (!u) continue;
    const base = urlOf(u);
    out.push({ url: abs(`${base === "/" ? "" : base}/events/${e.id}`), lastModified: e.startsAt, changeFrequency: "weekly", priority: 0.4 });
  }
  return out;
}

const cachedLive = unstable_cache(liveEntries, ["sitemap-live"], { revalidate: 3600 });

/** Public URLs: site pages, every unit, published news, events, and daily readings for the years we cover. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const out = staticEntries();
  try {
    out.push(...await cachedLive());
  } catch {
    // No database at image-build time, or a runtime outage: still list static pages and readings.
  }
  return out;
}
