import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getViewer } from "@/lib/auth";
import { canContribute } from "@/lib/permissions";
import { buildBundle, menuLanguages } from "@/lib/rosary-server";
import { canRecordFor } from "@/lib/rosary-perms";
import { getRoot, getUnit, pathIds } from "@/lib/units";
import { rememberedUnit } from "@/lib/unit-context";
import type { Unit } from "@/db/schema";
import { Recorder } from "./Recorder";
import { IconTitle } from "@/components/ui/Label";
import { Mic } from "lucide-react";

export const metadata = { title: "Record a prayer" };

export default async function RecordPage({ searchParams }: { searchParams: Promise<{ unit?: string; lang?: string }> }) {
  const v = await getViewer();
  const sp = await searchParams;
  if (!v) redirect(`/login?next=${encodeURIComponent(`/rosary/record${sp.unit ? `?unit=${sp.unit}` : ""}`)}`);
  if (!canContribute(v.user)) redirect("/account");

  // Places she can record for: her parish/station and every unit above it, plus units she administers.
  const ms = await db.select({ path: schema.units.path }).from(schema.memberships).innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId))
    .where(and(eq(schema.memberships.userId, v.id), eq(schema.memberships.status, "approved")));
  const ids = new Set<string>([...ms.flatMap((m) => pathIds(m.path)), ...v.adminUnitIds]);
  const root = await getRoot();
  const rows = ids.size ? await db.select().from(schema.units).where(inArray(schema.units.id, [...ids])) : [];
  const options: Unit[] = [];
  for (const u of rows.sort((a, b) => a.depth - b.depth)) if (await canRecordFor(v, u)) options.push(u);
  if (!options.some((u) => u.id === root.id)) options.unshift(root);
  const wanted = sp.unit && /^[0-9a-f-]{36}$/.test(sp.unit) ? await getUnit(sp.unit) : await rememberedUnit();
  const unit = wanted && options.some((o) => o.id === wanted.id) ? wanted : options[options.length - 1];

  const languages = await menuLanguages();
  const bundles = await Promise.all(languages.map((l) => buildBundle(l.code, unit)));
  const own = await db.select({ language: schema.rosaryAudio.language, prayerKey: schema.rosaryAudio.prayerKey, status: schema.rosaryAudio.status }).from(schema.rosaryAudio)
    .where(and(unit.level === "national" ? isNull(schema.rosaryAudio.unitId) : eq(schema.rosaryAudio.unitId, unit.id), inArray(schema.rosaryAudio.status, ["approved", "pending", "processing"])));
  const texts = Object.fromEntries(bundles.map((b) => [b.language, Object.values(b.texts).map((t) => ({
    key: t.key, title: t.title, text: t.text,
    state: own.some((o) => o.language === b.language && o.prayerKey === t.key && o.status === "approved") ? "done" as const : own.some((o) => o.language === b.language && o.prayerKey === t.key) ? "waiting" as const : null,
  }))]));
  const initialLang = languages.some((l) => l.code === sp.lang) ? sp.lang! : languages.find((l) => l.code !== "en")?.code ?? "en";
  return (
    <div className="container-page max-w-2xl py-8">
      <IconTitle as="h1" icon={<Mic />} className="section-title">Lend your voice to the rosary</IconTitle>
      <p className="mt-2 muted">Read one prayer at a time in a quiet place, in your own language or dialect. Your recording is played for {unit.level === "national" ? "everyone" : <strong>{unit.name}</strong>} after an admin there listens to it. You are credited by first name only.</p>
      <Recorder texts={texts} languages={languages} initialLang={initialLang} unit={{ id: unit.id, name: unit.level === "national" ? "Everyone (national)" : unit.name }}
        units={options.map((o) => ({ id: o.id, name: o.level === "national" ? "Everyone (national)" : o.name, level: o.level }))} />
    </div>
  );
}
