import { or, like, sql, type SQL } from "drizzle-orm";
import { schema } from "@/db";
import type { Viewer } from "./auth";

/** SQL condition: units.path is within any unit the viewer administers. */
export function subtreeCond(v: Viewer): SQL {
  if (v.isSuperAdmin) return sql`true`;
  if (!v.adminPaths.length) return sql`false`;
  return or(...v.adminPaths.map((p) => like(schema.units.path, `${p}%`)))!;
}
