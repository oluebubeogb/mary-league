/** Runs against the real database (DATABASE_URL). Skipped when no database is configured. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

const hasDb = !!process.env.DATABASE_URL && process.env.SKIP_DB_TESTS !== "1";

describe.skipIf(!hasDb)("membership routing and 7-day escalation (database)", async () => {
  const { db, schema } = await import("@/db");
  const { createMembership } = await import("@/lib/memberships");
  const { escalateApprovals } = await import("@/worker/jobs");
  const tag = `t${Date.now().toString(36)}`;
  const created: { units: string[]; users: string[] } = { units: [], users: [] };
  let diocese: typeof schema.units.$inferSelect, deanery: string, parish: string, dioceseAdmin: string, parishAdmin: string, member: string;

  async function user(name: string) {
    const [u] = await db.insert(schema.users).values({ username: `${name}${tag}`.slice(0, 24), passwordHash: "x", displayName: name, status: "verified" }).returning();
    created.users.push(u.id); return u.id;
  }
  async function unit(parent: typeof schema.units.$inferSelect, level: "deanery" | "parish", name: string) {
    const id = crypto.randomUUID();
    const [u] = await db.insert(schema.units).values({ id, level, name, slug: `${name}-${tag}`, parentId: parent.id, path: `${parent.path}${id}/`, depth: parent.depth + 1 }).returning();
    created.units.push(u.id); return u;
  }

  beforeAll(async () => {
    [diocese] = await db.select().from(schema.units).where(eq(schema.units.slug, "aba-diocese"));
    dioceseAdmin = await user("dioadm"); parishAdmin = await user("paradm"); member = await user("member");
    const d = await unit(diocese, "deanery", "deanery"); deanery = d.id;
    const p = await unit(d, "parish", "parish"); parish = p.id;
    await db.insert(schema.unitAdmins).values([{ unitId: deanery, userId: dioceseAdmin }, { unitId: parish, userId: parishAdmin }]);
  });
  afterAll(async () => {
    if (created.units.length) await db.delete(schema.units).where(inArray(schema.units.id, created.units.reverse()));
    if (created.users.length) await db.delete(schema.users).where(inArray(schema.users.id, created.users));
  });

  it("routes a new request to the parish admins", async () => {
    const m = await createMembership(member, parish, "", "", true);
    expect(m).not.toBeNull();
    const [row] = await db.select().from(schema.memberships).where(eq(schema.memberships.id, m!.id));
    expect(row.approverUnitId).toBe(parish);
  });

  it("moves the request up to the deanery after 7 days without action", async () => {
    const [row] = await db.select().from(schema.memberships).where(eq(schema.memberships.userId, member));
    await db.update(schema.memberships).set({ createdAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(schema.memberships.id, row.id));
    await escalateApprovals();
    const [after] = await db.select().from(schema.memberships).where(eq(schema.memberships.id, row.id));
    expect(after.approverUnitId).toBe(deanery);
    expect(after.escalatedAt).not.toBeNull();
    const notes = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, dioceseAdmin));
    expect(notes.some((n) => n.kind === "approval")).toBe(true);
  });

  it("skips straight past a unit with no admin", async () => {
    await db.delete(schema.unitAdmins).where(eq(schema.unitAdmins.unitId, parish));
    const other = await user("member2");
    const m = await createMembership(other, parish, "", "", true);
    const [row] = await db.select().from(schema.memberships).where(eq(schema.memberships.id, m!.id));
    expect(row.approverUnitId).toBe(deanery);
  });

  it("an unlisted parish waits at the diocese with the typed name", async () => {
    const other = await user("member3");
    const m = await createMembership(other, "", diocese.id, "St Anne's Ohanze", true);
    expect(m!.unitId).toBe(diocese.id);
    expect(m!.requestedParishName).toBe("St Anne's Ohanze");
  });
});
