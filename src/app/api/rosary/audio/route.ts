import { db, schema } from "@/db";
import { getViewer } from "@/lib/auth";
import { canContribute } from "@/lib/permissions";
import { putObject } from "@/lib/storage";
import { enqueue } from "@/lib/queue";
import { ALL_KEYS, LANGUAGES } from "@/lib/rosary";
import { rateLimit } from "@/lib/ratelimit";

/** Voice contributions from the recording studio: always reviewed by a national admin before use. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v || !canContribute(v.user)) return Response.json({ error: "Only verified members can record." }, { status: 403 });
  if (!(await rateLimit(`audio:${v.id}`, 60, 3600))) return Response.json({ error: "Too many uploads, try later." }, { status: 429 });
  const fd = await req.formData();
  const language = String(fd.get("language") ?? "");
  const prayerKey = String(fd.get("prayerKey") ?? "");
  const file = fd.get("file");
  if (!LANGUAGES.some((l) => l.code === language) || !ALL_KEYS.includes(prayerKey)) return Response.json({ error: "Unknown prayer." }, { status: 400 });
  if (fd.get("consent") !== "1") return Response.json({ error: "Please confirm consent to share your voice." }, { status: 400 });
  if (!(file instanceof File) || file.size < 1000 || file.size > 15 * 1024 * 1024) return Response.json({ error: "Recording missing or too large." }, { status: 400 });
  const id = crypto.randomUUID();
  const key = `audio/${language}/${prayerKey}/${id}`;
  await putObject(`orig/${id}`, Buffer.from(await file.arrayBuffer()), file.type || "audio/webm");
  await db.insert(schema.rosaryAudio).values({ id, language, prayerKey, key, voiceUserId: v.id, voiceCredit: v.user.displayName, source: "human", status: "processing" });
  await enqueue("audio.process", { audioId: id, origKey: `orig/${id}` });
  return Response.json({ ok: true });
}
