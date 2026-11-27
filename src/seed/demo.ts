/** Optional demo data for local testing and screenshots (never run in production). */
import { db, schema, sql } from "@/db";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";

async function user(username: string, displayName: string, birthYear: number, status: "pending" | "verified" = "verified") {
  const [f] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (f) return f;
  const [u] = await db.insert(schema.users).values({ username, displayName, birthYear, status, passwordHash: await hashPassword("demo-password-123") }).returning();
  return u;
}

async function child(parent: typeof schema.units.$inferSelect, level: "deanery" | "parish" | "station", name: string, slug: string, adminId: string, patron?: string) {
  const [f] = await db.select().from(schema.units).where(and(eq(schema.units.parentId, parent.id), eq(schema.units.slug, slug)));
  if (f) return f;
  const id = crypto.randomUUID();
  const [u] = await db.insert(schema.units).values({ id, level, name, slug, parentId: parent.id, path: `${parent.path}${id}/`, depth: parent.depth + 1, patron }).returning();
  await db.insert(schema.unitAdmins).values({ unitId: u.id, userId: adminId });
  return u;
}

const [aba] = await db.select().from(schema.units).where(eq(schema.units.slug, "aba-diocese"));
const [owerriP] = await db.select().from(schema.units).where(eq(schema.units.slug, "owerri-province"));
const [national] = await db.select().from(schema.units).where(eq(schema.units.level, "national"));
const ada = await user("ada.mlg", "Ada", 1990);
const chi = await user("chioma", "Chioma", 1995);
const ngozi = await user("ngozi", "Ngozi", 2011);
await db.insert(schema.unitAdmins).values({ unitId: aba.id, userId: ada.id }).onConflictDoNothing();
await db.insert(schema.unitAdmins).values({ unitId: owerriP.id, userId: ada.id }).onConflictDoNothing();
const dean = await child(aba, "deanery", "Aba Central Deanery", "aba-central-deanery", chi.id);
const par = await child(dean, "parish", "St Michael's Parish, Aba", "st-michael-parish", chi.id, "St Michael the Archangel");
await child(par, "station", "St Jude's Station", "st-jude-station", chi.id, "St Jude");
await db.insert(schema.memberships).values({ userId: ngozi.id, unitId: par.id, isPrimary: true, status: "approved", approvedBy: chi.id, decidedAt: new Date() }).onConflictDoNothing();
await db.insert(schema.carers).values([
  { unitId: aba.id, role: "chaplain", title: "Rev. Fr.", name: "Diocesan Chaplain (sample)", phone: "+234 800 000 0000", note: "Available after Sunday Mass." },
  { unitId: aba.id, role: "matron", title: "Mrs", name: "Diocesan Matron (sample)", note: "Speak to me about anything." },
]).onConflictDoNothing();
const existingPosts = await db.select().from(schema.posts).where(eq(schema.posts.unitId, national.id));
if (!existingPosts.length) {
  await db.insert(schema.posts).values([
    { unitId: national.id, authorId: ada.id, kind: "announcement", title: "Welcome to our new website", body: "Every province, diocese and parish now has its own page. Ask your parish admin to post your news and photos!", cascadeDown: true },
    { unitId: aba.id, authorId: ada.id, title: "Aba Diocese rosary rally", body: "All parishes are invited to the diocesan rosary rally at the cathedral." },
  ]);
}
console.log("[demo] done");
await sql.end();
