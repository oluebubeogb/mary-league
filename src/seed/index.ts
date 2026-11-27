/** Idempotent seed: national unit, 9 provinces, 59 dioceses, default pages, interests, rosary, feasts. */
import { db, schema, sql } from "@/db";
import { and, eq, count } from "drizzle-orm";
import unitsJson from "./units.json";
import { seedRows } from "./rosary-texts";
import { hashPassword, superAdminUsername } from "@/lib/auth";

async function upsertUnit(v: { level: "national" | "province" | "diocese"; name: string; shortName?: string; slug: string; parentId: string | null; parentPath: string; sortOrder: number; patron?: string }) {
  const where = v.parentId ? and(eq(schema.units.parentId, v.parentId), eq(schema.units.slug, v.slug)) : eq(schema.units.level, "national");
  const [found] = await db.select().from(schema.units).where(where);
  if (found) return found;
  const id = crypto.randomUUID();
  const [u] = await db.insert(schema.units).values({
    id, level: v.level, name: v.name, shortName: v.shortName, slug: v.slug, parentId: v.parentId,
    path: `${v.parentPath}${id}/`, depth: v.parentPath.split("/").filter(Boolean).length, sortOrder: v.sortOrder, patron: v.patron,
  }).returning();
  return u;
}

const NATIONAL_PAGES = {
  about: { title: "About the Mary League Girls", body: `The **Mary League Girls of Nigeria** is a Catholic association of girls and young women who love Our Lady and try to live like her: prayerful, pure, joyful and ready to serve.

We meet in our parishes and stations, pray the rosary together, serve at Mass and in our communities, and grow in faith, friendship and leadership.

*Admins: tap **Edit** to replace this text with the official description, aims and motto.*` },
  history: { title: "Our history", body: `The Mary League Girls grew in Nigerian parishes as a Marian sodality for girls, under the guidance of parish priests, chaplains and matrons.

*Admins: tap **Edit** to add the official history: when and where the association began in Nigeria, its founders, and key milestones.*` },
  patron: { title: "Our patroness: the Blessed Virgin Mary", body: `Our patroness is the **Blessed Virgin Mary**, Mother of God and Mother of the Church, honoured in Nigeria as **Our Lady, Queen of Nigeria**.

Mary said *yes* to God (Luke 1:38), stood by Jesus at the Cross, and prays for us still. We imitate her humility, purity and love, and we pray her rosary every day.

The white of our uniform recalls her purity; the blue recalls her as Queen of Heaven.` },
};

const INTERESTS = [
  { slug: "tech", name: "Tech", icon: "💻", summary: "Digital skills, coding and staying safe online.", body: "Learn digital skills together: phone and computer basics, coding clubs, design, and how to stay safe online.\n\n*Admins: edit this page to add programmes, mentors and resources.*" },
  { slug: "wellbeing", name: "Wellbeing", icon: "🌿", summary: "Health, care and someone to talk to: our chaplains and matrons.", body: "Your wellbeing matters. Talk to your parish matron or chaplain about anything that worries you. Find tips on health, rest, friendship and prayer.\n\nIf you are in danger right now, tell a trusted adult or call **112**.\n\n*Admins: edit this page to add local helplines and programmes.*" },
  { slug: "leadership", name: "Leadership", icon: "⭐", summary: "Serve, lead and speak up with confidence.", body: "Grow as a servant leader like Mary: run meetings, plan events, speak in public and serve your parish.\n\n*Admins: edit this page to add trainings and opportunities.*" },
];

/** Marian feasts and rosary months (fixed-date only; moveable feasts are added by admins). */
function feasts(year: number) {
  const d = (m: number, day: number) => new Date(Date.UTC(year, m - 1, day, 8, 0));
  return [
    { title: "Mary, Mother of God", startsAt: d(1, 1) },
    { title: "Our Lady of Lourdes", startsAt: d(2, 11) },
    { title: "The Annunciation of the Lord", startsAt: d(3, 25) },
    { title: "Month of Mary (May devotion)", startsAt: d(5, 1), endsAt: d(5, 31) },
    { title: "Our Lady of Fatima", startsAt: d(5, 13) },
    { title: "The Visitation of Mary", startsAt: d(5, 31) },
    { title: "The Assumption of Mary", startsAt: d(8, 15) },
    { title: "The Queenship of Mary", startsAt: d(8, 22) },
    { title: "The Nativity of Mary", startsAt: d(9, 8) },
    { title: "Our Lady of Sorrows", startsAt: d(9, 15) },
    { title: "Our Lady, Queen of Nigeria", startsAt: d(10, 1) },
    { title: "Month of the Holy Rosary (October)", startsAt: d(10, 1), endsAt: d(10, 31) },
    { title: "Our Lady of the Rosary", startsAt: d(10, 7) },
    { title: "The Presentation of Mary", startsAt: d(11, 21) },
    { title: "The Immaculate Conception", startsAt: d(12, 8) },
    { title: "Our Lady of Guadalupe", startsAt: d(12, 12) },
  ];
}

export async function seed() {
  const national = await upsertUnit({ level: "national", name: "Mary League Girls of Nigeria", shortName: "National", slug: "national", parentId: null, parentPath: "/", sortOrder: 0, patron: "The Blessed Virgin Mary, Queen of Nigeria" });
  let pi = 0; let nd = 0;
  for (const p of unitsJson.provinces) {
    const prov = await upsertUnit({ level: "province", name: p.name, shortName: p.shortName, slug: p.slug, parentId: national.id, parentPath: national.path, sortOrder: pi++ });
    let di = 0;
    for (const d of p.dioceses) {
      await upsertUnit({ level: "diocese", name: d.name, shortName: d.shortName, slug: d.slug, parentId: prov.id, parentPath: prov.path, sortOrder: d.metropolitan ? 0 : ++di });
      nd++;
    }
  }
  for (const [kind, v] of Object.entries(NATIONAL_PAGES)) {
    await db.insert(schema.pages).values({ unitId: national.id, kind, title: v.title, body: v.body }).onConflictDoNothing();
  }
  let order = 0;
  for (const i of INTERESTS) await db.insert(schema.interests).values({ ...i, sortOrder: order++ }).onConflictDoNothing();

  const [{ n: textCount }] = await db.select({ n: count() }).from(schema.rosaryTexts);
  if (Number(textCount) === 0) {
    await db.insert(schema.rosaryTexts).values(seedRows().map((r) => ({ ...r, version: 1 })));
  }

  const [{ n: feastCount }] = await db.select({ n: count() }).from(schema.events).where(and(eq(schema.events.unitId, national.id), eq(schema.events.isFeast, true)));
  if (Number(feastCount) === 0) {
    const y = new Date().getFullYear();
    for (const year of [y, y + 1]) {
      await db.insert(schema.events).values(feasts(year).map((f) => ({ ...f, unitId: national.id, allDay: true, isFeast: true, cascadeDown: true, description: "Marian feast. Pray the rosary with your parish today." })));
    }
  }

  const sa = superAdminUsername();
  const pw = process.env.SUPER_ADMIN_PASSWORD;
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.username, sa));
  if (!existing && pw) {
    const [u] = await db.insert(schema.users).values({ username: sa, displayName: sa.charAt(0).toUpperCase() + sa.slice(1), passwordHash: await hashPassword(pw), status: "verified", isSuperAdmin: true, birthYear: null }).returning();
    await db.insert(schema.unitAdmins).values({ unitId: national.id, userId: u.id }).onConflictDoNothing();
    console.log(`[seed] created super-admin "${sa}" from SUPER_ADMIN_PASSWORD`);
  } else if (existing && !existing.isSuperAdmin) {
    await db.update(schema.users).set({ isSuperAdmin: true, status: "verified" }).where(eq(schema.users.id, existing.id));
    await db.insert(schema.unitAdmins).values({ unitId: national.id, userId: existing.id }).onConflictDoNothing();
  }
  console.log(`[seed] national + ${pi} provinces + ${nd} dioceses ready`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await seed();
  await sql.end();
}
