import { db, schema } from "@/db";
import { and, asc, inArray, like } from "drizzle-orm";
import { getUnit } from "@/lib/units";

/** Parishes and stations inside a diocese (for sign-up and join pickers). */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("diocese") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json([]);
  const d = await getUnit(id);
  if (!d || d.level !== "diocese") return Response.json([]);
  const rows = await db.select({ id: schema.units.id, name: schema.units.name, level: schema.units.level }).from(schema.units)
    .where(and(like(schema.units.path, `${d.path}%`), inArray(schema.units.level, ["parish", "station"]))).orderBy(asc(schema.units.name));
  return Response.json(rows);
}
