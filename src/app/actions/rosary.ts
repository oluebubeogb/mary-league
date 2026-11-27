"use server";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, desc, eq } from "drizzle-orm";
import { attempt, fail, str, bool, requireManage, type ActionState } from "@/lib/guard";
import { getRoot } from "@/lib/units";
import { audit } from "@/lib/audit";
import { enqueue } from "@/lib/queue";
import { ALL_KEYS, LANGUAGES } from "@/lib/rosary";
import { aiAvailable } from "@/lib/ai";

async function requireNational() {
  const root = await getRoot();
  return requireManage(root.id);
}

const LANGS = LANGUAGES.map((l) => l.code as string);

export async function saveRosaryTextAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    const language = str(fd, "language"); const prayerKey = str(fd, "prayerKey");
    if (!LANGS.includes(language) || !ALL_KEYS.includes(prayerKey)) fail("Unknown prayer.");
    const text = String(fd.get("text") ?? "").trim();
    if (!text) fail("Text can't be empty.");
    const [cur] = await db.select().from(schema.rosaryTexts).where(and(eq(schema.rosaryTexts.language, language), eq(schema.rosaryTexts.prayerKey, prayerKey))).orderBy(desc(schema.rosaryTexts.version)).limit(1);
    const version = (cur?.version ?? 0) + 1;
    await db.insert(schema.rosaryTexts).values({
      language, prayerKey, title: str(fd, "title") || cur?.title || prayerKey, text, meditation: str(fd, "meditation") || null,
      source: str(fd, "source") || cur?.source || null, isDraft: !bool(fd, "reviewed"), version, editedBy: viewer.id,
    });
    await audit(viewer.id, "rosary.text.save", { targetType: "rosary_text", targetId: `${language}:${prayerKey}`, before: cur ? { text: cur.text, version: cur.version } : null, after: { text, version } });
    refresh();
    return { ok: true, message: `Saved as version ${version}.` };
  });
}

export async function restoreRosaryVersionAction(fd: FormData) {
  const { viewer } = await requireNational();
  const [old] = await db.select().from(schema.rosaryTexts).where(eq(schema.rosaryTexts.id, str(fd, "id")));
  if (!old) return;
  const [cur] = await db.select().from(schema.rosaryTexts).where(and(eq(schema.rosaryTexts.language, old.language), eq(schema.rosaryTexts.prayerKey, old.prayerKey))).orderBy(desc(schema.rosaryTexts.version)).limit(1);
  await db.insert(schema.rosaryTexts).values({ language: old.language, prayerKey: old.prayerKey, title: old.title, text: old.text, meditation: old.meditation, source: `${old.source ?? ""} (restored from v${old.version})`.trim(), isDraft: old.isDraft, version: cur.version + 1, editedBy: viewer.id });
  await audit(viewer.id, "rosary.text.restore", { targetType: "rosary_text", targetId: `${old.language}:${old.prayerKey}`, after: { from: old.version } });
  refresh();
}

export async function reviewAudioAction(fd: FormData) {
  const { viewer } = await requireNational();
  const id = str(fd, "id");
  const decision = str(fd, "decision") === "approve" ? "approved" : "rejected";
  const [a] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.id, id));
  if (!a) return;
  if (decision === "approved" && a.source === "human") {
    // A human recording replaces any computer voice for the same prayer.
    await db.update(schema.rosaryAudio).set({ status: "rejected" }).where(and(eq(schema.rosaryAudio.language, a.language), eq(schema.rosaryAudio.prayerKey, a.prayerKey), eq(schema.rosaryAudio.source, "tts"), eq(schema.rosaryAudio.status, "approved")));
  }
  await db.update(schema.rosaryAudio).set({ status: decision, reviewedBy: viewer.id }).where(eq(schema.rosaryAudio.id, id));
  await audit(viewer.id, `rosary.audio.${decision}`, { targetType: "rosary_audio", targetId: id });
  refresh();
}

export async function requestAiAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    if (!(await aiAvailable())) fail("AI isn't available: add REPLICATE_API_TOKEN, switch AI on, or wait for next month's budget.");
    const kind = str(fd, "kind");
    const language = str(fd, "language");
    if (!LANGS.includes(language)) fail("Unknown language.");
    const keys = str(fd, "prayerKey") ? [str(fd, "prayerKey")] : ALL_KEYS;
    let n = 0;
    for (const prayerKey of keys) {
      if (kind === "tts") {
        const has = await db.select().from(schema.rosaryAudio).where(and(eq(schema.rosaryAudio.language, language), eq(schema.rosaryAudio.prayerKey, prayerKey))).limit(1);
        if (has.length && keys.length > 1) continue;
        await enqueue("ai.tts", { language, prayerKey, requestedBy: viewer.id }); n++;
      } else if (kind === "translate" && language !== "en") {
        await enqueue("ai.translate", { language, prayerKey, requestedBy: viewer.id }); n++;
      }
    }
    return { ok: true, message: n ? `${n} job(s) queued. Results appear here for review.` : "Nothing to do." };
  });
}
