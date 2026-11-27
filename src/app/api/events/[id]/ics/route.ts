import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { icsFor } from "@/lib/ical";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [e] = await db.select().from(schema.events).where(eq(schema.events.id, id));
  if (!e) return new Response("Not found", { status: 404 });
  return new Response(icsFor([e], e.title, process.env.APP_URL ?? ""), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="event.ics"` } });
}
