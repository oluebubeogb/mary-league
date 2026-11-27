import { getUnit, unitUrl } from "@/lib/units";
import { eventsForUnit } from "@/lib/content";
import { icsFor } from "@/lib/ical";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unit = /^[0-9a-f-]{36}$/.test(id) ? await getUnit(id) : null;
  if (!unit) return new Response("Not found", { status: 404 });
  const rows = await eventsForUnit(unit, { from: new Date(Date.now() - 30 * 86_400_000), to: new Date(Date.now() + 400 * 86_400_000) });
  const base = (process.env.APP_URL ?? "") + (await unitUrl(unit));
  return new Response(icsFor(rows.map((r) => r.event), unit.name, base), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
