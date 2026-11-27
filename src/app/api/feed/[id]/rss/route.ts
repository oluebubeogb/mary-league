import { getUnit, unitUrl } from "@/lib/units";
import { newsForUnit } from "@/lib/content";
import { excerpt } from "@/lib/markdown";

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unit = /^[0-9a-f-]{36}$/.test(id) ? await getUnit(id) : null;
  if (!unit) return new Response("Not found", { status: 404 });
  const app = process.env.APP_URL ?? "";
  const base = await unitUrl(unit);
  const rows = await newsForUnit(unit, { limit: 30 });
  const items = await Promise.all(rows.map(async ({ post, unit: pu }) => {
    const u = `${app}${(await unitUrl(pu)).replace(/\/$/, "")}/news/${post.id}`;
    return `<item><title>${x(post.title)}</title><link>${u}</link><guid>${u}</guid><pubDate>${post.publishedAt.toUTCString()}</pubDate><description>${x(excerpt(post.body, 400))}</description></item>`;
  }));
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${x(unit.name)}</title><link>${app}${base}</link><description>News from ${x(unit.name)}</description>${items.join("")}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
