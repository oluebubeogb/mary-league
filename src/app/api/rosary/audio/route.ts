import { db, schema } from "@/db";
import { getViewer } from "@/lib/auth";
import { canContribute } from "@/lib/permissions";
import { putObject } from "@/lib/storage";
import { enqueue } from "@/lib/queue";
import { ALL_KEYS } from "@/lib/rosary";
import { isKnownLanguage } from "@/lib/rosary-server";
import { canRecordFor } from "@/lib/rosary-perms";
import { getRoot, getUnit } from "@/lib/units";
import { rateLimit } from "@/lib/ratelimit";

/**
 * Voice contributions from the recording studio. Each recording belongs to a unit (parish, deanery,
 * diocese...) so Umuahia's Igbo voices stay distinct from Abakaliki's. Reviewed by that unit's admins (or above).
 */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v || !canContribute(v.user)) return Response.json({ error: "Only verified members can record." }, { status: 403 });
  if (!(await rateLimit(`audio:${v.id}`, 60, 3600))) return Response.json({ error: "Too many uploads, try later." }, { status: 429 });
  const fd = await req.formData();
  const language = String(fd.get("language") ?? "");
  const prayerKey = String(fd.get("prayerKey") ?? "");
  const unitId = String(fd.get("unitId") ?? "");
  const file = fd.get("file");
  if (!(await isKnownLanguage(language)) || !ALL_KEYS.includes(prayerKey)) return Response.json({ error: "Unknown prayer." }, { status: 400 });
  const unit = /^[0-9a-f-]{36}$/.test(unitId) ? await getUnit(unitId) : await getRoot();
  if (!unit) return Response.json({ error: "Unknown unit." }, { status: 400 });
  if (!(await canRecordFor(v, unit))) return Response.json({ error: `Only members of ${unit.name} (or its admins) can record for it.` }, { status: 403 });
  if (fd.get("consent") !== "1") return Response.json({ error: "Please confirm consent to share your voice." }, { status: 400 });
  if (!(file instanceof File) || file.size < 1000 || file.size > 15 * 1024 * 1024) return Response.json({ error: "Recording missing or too large." }, { status: 400 });
  const id = crypto.randomUUID();
  const key = `audio/${language}/${prayerKey}/${id}`;
  await putObject(`orig/${id}`, Buffer.from(await file.arrayBuffer()), file.type || "audio/webm");
  await db.insert(schema.rosaryAudio).values({
    id, language, prayerKey, key, unitId: unit.level === "national" ? null : unit.id,
    voiceUserId: v.id, voiceCredit: v.user.displayName.split(/\s+/)[0], source: "human", status: "processing",
  });
  await enqueue("audio.process", { audioId: id, origKey: `orig/${id}` });
  return Response.json({ ok: true });
}
