"use server";
import { queueActivity } from "@/lib/mail/activity";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { attempt, fail, str, bool, requireManage, type ActionState } from "@/lib/guard";
import { getRoot } from "@/lib/units";
import { audit } from "@/lib/audit";
import { enqueue } from "@/lib/queue";
import { ALL_KEYS } from "@/lib/rosary";
import { aiAvailable } from "@/lib/ai";
import { getLanguages, isKnownLanguage } from "@/lib/rosary-server";
import { canReviewAudio } from "@/lib/rosary-perms";
import { dialectTag, displayName, findDuplicateLanguage, langKey, suggestLanguageCode, validateTag } from "@/lib/languages";
import { requireViewer } from "@/lib/guard";

async function requireNational() {
  const root = await getRoot();
  return requireManage(root.id);
}


export async function saveRosaryTextAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    const language = str(fd, "language"); const prayerKey = str(fd, "prayerKey");
    if (!(await isKnownLanguage(language)) || !ALL_KEYS.includes(prayerKey)) fail("Unknown prayer.");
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
  const viewer = await requireViewer();
  const id = str(fd, "id");
  const decision = str(fd, "decision") === "approve" ? "approved" : "rejected";
  const [a] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.id, id));
  if (!a) return;
  // Admins of the recording's unit or any unit above it (even if the unit has its own admins).
  if (!(await canReviewAudio(viewer, a.unitId))) fail("Only admins of this unit (or above) can review its recordings.");
  if (decision === "approved" && a.source === "human") {
    // A human recording replaces any computer voice for the same prayer in the same place.
    await db.update(schema.rosaryAudio).set({ status: "rejected" }).where(and(eq(schema.rosaryAudio.language, a.language), eq(schema.rosaryAudio.prayerKey, a.prayerKey), eq(schema.rosaryAudio.source, "tts"), eq(schema.rosaryAudio.status, "approved"), a.unitId ? eq(schema.rosaryAudio.unitId, a.unitId) : isNull(schema.rosaryAudio.unitId)));
  }
  await db.update(schema.rosaryAudio).set({ status: decision, reviewedBy: viewer.id }).where(eq(schema.rosaryAudio.id, id));
  await audit(viewer.id, `rosary.audio.${decision}`, { unitId: a.unitId, targetType: "rosary_audio", targetId: id });
  if (decision === "approved" && a.source === "human") await queueActivity("rosary", id, { delaySec: 120 });
  refresh();
}

export async function removeAudioAction(fd: FormData) {
  const viewer = await requireViewer();
  const [a] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.id, str(fd, "id")));
  if (!a) return;
  if (!(await canReviewAudio(viewer, a.unitId))) fail("Only admins of this unit (or above) can remove its recordings.");
  await db.update(schema.rosaryAudio).set({ status: "rejected", reviewedBy: viewer.id }).where(eq(schema.rosaryAudio.id, a.id));
  await audit(viewer.id, "rosary.audio.remove", { unitId: a.unitId, targetType: "rosary_audio", targetId: a.id });
  refresh();
}

export type LangState = (ActionState & {
  /** Set when the language already exists: the form asks whether it is a dialect. */
  duplicate?: { code: string; name: string; typed: string; suggestedTag: string };
}) | null;

/** Add a language. Blocks duplicates (by name, native name, ISO code or common alias) and offers to add a dialect instead. */
export async function addLanguageAction(_: LangState, fd: FormData): Promise<LangState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    const name = str(fd, "name").replace(/\s+/g, " ");
    const nativeName = str(fd, "nativeName") || null;
    let code = str(fd, "code").toLowerCase();
    if (name.length < 2) fail("Type the language name, e.g. Efik.");
    const all = await getLanguages(true);
    const dup = findDuplicateLanguage({ name, nativeName, code: code || null }, all);
    if (dup) {
      return { ok: false, error: `${dup.name} is already here (tag "${dup.code}"). Is "${name}" a dialect of ${dup.name}?`, duplicate: { code: dup.code, name: dup.name, typed: name, suggestedTag: dialectTag(dup.code, name === dup.name ? "" : name) } };
    }
    code ||= suggestLanguageCode(name);
    const bad = validateTag(code); if (bad) fail(bad);
    if (code.includes("-")) fail("A language tag has no dash. To add a dialect, use “Add a dialect”.");
    if (all.some((l) => l.code === code)) fail(`The tag "${code}" is already used.`);
    const aliases = [...new Set([langKey(name), langKey(nativeName), code].filter(Boolean))];
    await db.insert(schema.rosaryLanguages).values({ code, name, nativeName, aliases, sortOrder: all.filter((l) => !l.parentCode).length, createdBy: viewer.id });
    await audit(viewer.id, "rosary.language.add", { targetType: "rosary_language", targetId: code, after: { name, nativeName } });
    refresh();
    return { ok: true, message: `${name} added (tag "${code}"). Add its prayers below, then members can record it.` };
  }) as Promise<LangState>;
}

/** Add a dialect under an existing language: shown as "Igbo (Umuahia)", tag "ig-umuahia". */
export async function addDialectAction(_: LangState, fd: FormData): Promise<LangState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    const parentCode = str(fd, "parentCode");
    let name = str(fd, "dialect").replace(/\s+/g, " ");
    const all = await getLanguages(true);
    const parent = all.find((l) => l.code === parentCode && !l.parentCode);
    if (!parent) fail("Choose the main language first.");
    // "Igbo (Umuahia)" or "Umuahia Igbo" typed in full: keep just the dialect part.
    name = name.replace(/^(.*)\((.+)\)\s*$/, "$2").trim();
    const pk = langKey(parent!.name);
    if (langKey(name).startsWith(pk + " ")) name = name.slice(parent!.name.length).trim();
    if (langKey(name).endsWith(" " + pk)) name = name.slice(0, name.length - parent!.name.length).trim();
    if (name.length < 2) fail(`Name the dialect, e.g. "Umuahia" for Igbo (Umuahia).`);
    if (langKey(name) === pk) fail(`${parent!.name} itself is already here. Name the dialect, e.g. a town or area.`);
    const code = dialectTag(parent!.code, name);
    const bad = validateTag(code); if (bad) fail(bad);
    const clash = all.find((l) => l.code === code || (l.parentCode === parent!.code && langKey(l.name) === langKey(name)));
    if (clash) fail(`${displayName(clash, all)} is already here (tag "${clash.code}").`);
    await db.insert(schema.rosaryLanguages).values({ code, name, nativeName: str(fd, "nativeName") || null, parentCode: parent!.code, aliases: [langKey(name)], createdBy: viewer.id });
    await audit(viewer.id, "rosary.dialect.add", { targetType: "rosary_language", targetId: code, after: { name, parent: parent!.code } });
    refresh();
    return { ok: true, message: `${parent!.name} (${name}) added with tag "${code}". It uses ${parent!.name} texts until you add its own.` };
  }) as Promise<LangState>;
}

export async function toggleLanguageAction(fd: FormData) {
  const { viewer } = await requireNational();
  const code = str(fd, "code");
  if (code === "en") return; // English is the fallback for every language.
  const [l] = await db.select().from(schema.rosaryLanguages).where(eq(schema.rosaryLanguages.code, code));
  if (!l) return;
  await db.update(schema.rosaryLanguages).set({ enabled: !l.enabled }).where(eq(schema.rosaryLanguages.code, code));
  await audit(viewer.id, l.enabled ? "rosary.language.hide" : "rosary.language.show", { targetType: "rosary_language", targetId: code });
  refresh();
}

export async function requestAiAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const { viewer } = await requireNational();
    if (!(await aiAvailable())) fail("AI isn't available: add REPLICATE_API_TOKEN, switch AI on, or wait for next month's budget.");
    const kind = str(fd, "kind");
    const language = str(fd, "language");
    if (!(await isKnownLanguage(language))) fail("Unknown language.");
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
