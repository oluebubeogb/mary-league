import sharp from "sharp";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { db, schema } from "@/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getObject, putObject, deleteObject } from "@/lib/storage";
import { runModel, outputText, outputUrl, MODERATION_PROMPT, parseModeration, aiAvailable } from "@/lib/ai";
import { languageLabel } from "@/lib/rosary-server";
import { getSettings } from "@/lib/settings";
import { notifyUnit, notifyAdminsOf } from "@/lib/notify";
import { resolveApprover, type ChainNode } from "@/lib/approval";
import { pathIds } from "@/lib/units";
import type { JobName } from "@/lib/queue";

export async function runJob(name: JobName | string, data: Record<string, unknown>) {
  switch (name) {
    case "photo.process": return processPhoto(data.photoId as string, data.origKey as string);
    case "audio.process": return processAudio(data.audioId as string, data.origKey as string);
    case "moderate": return moderate(data.type as "comment" | "prayer", data.id as string);
    case "ai.altText": return altText(data.photoId as string);
    case "ai.tts": return tts(data.language as string, data.prayerKey as string, (data.requestedBy as string) ?? null);
    case "ai.translate": return translate(data.language as string, data.prayerKey as string, (data.requestedBy as string) ?? null);
    case "approvals.escalate": return escalateApprovals();
    case "email.send": return (await import("@/lib/mail")).sendOutbox(data.id as string);
    case "email.activity": return (await import("@/lib/mail/activity")).fanOutActivity(data.kind as never, data.targetId as string);
    case "email.reminders": return (await import("@/lib/mail/activity")).sendEventReminders();
    case "email.digest": return (await import("@/lib/mail/activity")).sendDigests();
    case "chat.linkPreview": return (await import("@/lib/chat")).attachLinkPreview(data.messageId as string, data.url as string);
    case "chat.announce": return (await import("@/lib/mail/group")).sendGroupAnnouncement(data.messageId as string);
    // Spelling suggestions for search: rebuilt nightly from public text (news, events, pages...).
    case "search.refreshTerms": return (await import("@/seed/content")).refreshSearchTerms();
    default: throw new Error(`Unknown job ${name}`);
  }
}

export const VARIANTS = { sm: 480, md: 1200, lg: 2048 } as const;

/** Resize to WebP variants (EXIF/GPS stripped), make a blur placeholder, then drop the original. */
export async function processPhoto(photoId: string, origKey: string) {
  const obj = await getObject(origKey);
  if (!obj) throw new Error("original missing");
  const [photo] = await db.select().from(schema.photos).where(eq(schema.photos.id, photoId));
  if (!photo) return;
  const base = sharp(obj.body, { failOn: "none" }).rotate();
  const meta = await base.metadata();
  for (const [name, w] of Object.entries(VARIANTS)) {
    const buf = await sharp(obj.body, { failOn: "none" }).rotate().resize({ width: w, height: w, fit: "inside", withoutEnlargement: true }).webp({ quality: name === "sm" ? 60 : 75 }).toBuffer();
    await putObject(`${photo.key}-${name}.webp`, buf, "image/webp");
  }
  const blur = await sharp(obj.body, { failOn: "none" }).rotate().resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer();
  const portrait = (meta.orientation ?? 1) >= 5;
  const width = portrait ? meta.height : meta.width;
  const height = portrait ? meta.width : meta.height;
  const [uploaderIsAdmin] = photo.uploadedBy ? await db.select().from(schema.unitAdmins).where(eq(schema.unitAdmins.userId, photo.uploadedBy)).limit(1) : [];
  const [uploader] = photo.uploadedBy ? await db.select().from(schema.users).where(eq(schema.users.id, photo.uploadedBy)) : [];
  const published = !!uploaderIsAdmin || !!uploader?.isSuperAdmin;
  await db.update(schema.photos).set({
    width, height, blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`, status: published ? "published" : "pending",
  }).where(eq(schema.photos.id, photoId));
  await deleteObject(origKey);
  if (!published) await notifyUnit(photo.unitId, { kind: "photo", title: "A photo is waiting for review", link: "/admin/moderation" });
  else await (await import("@/lib/mail/activity")).queueActivity("album", photo.albumId, { delaySec: (await import("@/lib/mail/activity")).albumDelaySec() });
  if (!photo.altText && (await aiAvailable())) await altText(photoId);
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args);
    let out = ""; let err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${c}: ${err.slice(-400)}`))));
  });
}

/** Trim silence, normalise loudness (-16 LUFS), encode AAC (m4a) and Opus (ogg). */
export async function processAudio(audioId: string, origKey: string) {
  const [a] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.id, audioId));
  if (!a) return;
  const obj = await getObject(origKey);
  if (!obj) throw new Error("original missing");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mlg-audio-"));
  try {
    const inp = path.join(dir, "in");
    await fs.writeFile(inp, obj.body);
    // Two steps: ffmpeg 7.1 aborts when silenceremove+areverse+loudnorm and resampling share one graph.
    const trim = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.2,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.3,areverse";
    const norm = "loudnorm=I=-16:TP=-1.5:LRA=11";
    const wav = path.join(dir, "trim.wav");
    await run("ffmpeg", ["-y", "-nostdin", "-i", inp, "-af", trim, "-ac", "1", "-c:a", "pcm_s16le", wav]);
    await run("ffmpeg", ["-y", "-nostdin", "-i", wav, "-af", norm, "-ac", "1", "-ar", "44100", "-c:a", "aac", "-b:a", "64k", path.join(dir, "out.m4a")]);
    await run("ffmpeg", ["-y", "-nostdin", "-i", wav, "-af", norm, "-ac", "1", "-c:a", "libopus", "-b:a", "48k", path.join(dir, "out.ogg")]);
    const dur = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(dir, "out.m4a")]);
    await putObject(`${a.key}.m4a`, await fs.readFile(path.join(dir, "out.m4a")), "audio/mp4");
    await putObject(`${a.key}.ogg`, await fs.readFile(path.join(dir, "out.ogg")), "audio/ogg");
    await db.update(schema.rosaryAudio).set({ status: "pending", durationSec: String(Number(dur.trim()) || 0) }).where(eq(schema.rosaryAudio.id, audioId));
    await deleteObject(origKey);
    // Tell the nearest admins: the recording's own unit, else the first unit above it that has admins.
    const [root] = await db.select().from(schema.units).where(eq(schema.units.level, "national"));
    const [own] = a.unitId ? await db.select().from(schema.units).where(eq(schema.units.id, a.unitId)) : [];
    const ids = (own ? own.path : root?.path ?? "").split("/").filter(Boolean).reverse();
    const admins = ids.length ? await db.select({ unitId: schema.unitAdmins.unitId }).from(schema.unitAdmins).where(inArray(schema.unitAdmins.unitId, ids)) : [];
    const target = ids.find((id) => admins.some((x) => x.unitId === id)) ?? root?.id;
    const label = await languageLabel(a.language);
    if (target) await notifyAdminsOf([target], { kind: "audio", title: `New ${label} rosary recording${own ? ` for ${own.name}` : ""} to review`, link: "/admin/rosary" });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/** AI screening for comments and prayer requests. Never publishes on its own if flagged. */
export async function moderate(type: "comment" | "prayer", id: string) {
  const table = type === "comment" ? schema.comments : schema.prayerRequests;
  const [item] = await db.select().from(table).where(eq(table.id, id));
  if (!item || item.status !== "checking") return;
  const s = await getSettings();
  const r = await runModel("moderation", s.models.moderation, { prompt: MODERATION_PROMPT(item.body), max_tokens: 120, temperature: 0 }, { inputRef: `${type}:${id}` });
  if (!r.ok) {
    // AI unavailable: strict mode holds it for a person; otherwise publish (keywords already passed).
    await db.update(table).set({ status: s.strictModeration ? "held" : "visible", flags: [...(item.flags ?? []), "ai-unavailable"] }).where(eq(table.id, id));
    if (s.strictModeration) await notifyUnit(item.unitId, { kind: "moderation", title: "An item is waiting for review", link: "/admin/moderation" });
    return;
  }
  const verdict = parseModeration(outputText(r.output));
  const flags = [...(item.flags ?? []), ...verdict.categories.map((c) => `ai:${c}`)];
  if (verdict.wellbeing) flags.push("wellbeing");
  const held = verdict.flag || verdict.wellbeing;
  if (type === "prayer") {
    await db.update(schema.prayerRequests).set({ status: held ? "held" : "visible", flags, wellbeingFlag: verdict.wellbeing || (item as { wellbeingFlag: boolean }).wellbeingFlag }).where(eq(schema.prayerRequests.id, id));
  } else {
    await db.update(schema.comments).set({ status: held ? "held" : "visible", flags }).where(eq(schema.comments.id, id));
  }
  if (held) {
    await notifyUnit(item.unitId, {
      kind: verdict.wellbeing ? "wellbeing" : "moderation",
      title: verdict.wellbeing ? "A member may need care (wellbeing flag)" : "An item was flagged for review",
      link: "/admin/moderation",
    }, { includeCarers: verdict.wellbeing });
  }
}

export async function altText(photoId: string) {
  const [p] = await db.select().from(schema.photos).where(eq(schema.photos.id, photoId));
  if (!p || p.altText) return;
  const img = await getObject(`${p.key}-md.webp`);
  if (!img) return;
  const s = await getSettings();
  const dataUri = `data:image/webp;base64,${img.body.toString("base64")}`;
  const r = await runModel("alt_text", s.models.altText, {
    image: dataUri,
    prompt: "Write one short, factual alt text sentence (max 20 words) describing this photo for a blind reader. Do not guess names or ages.",
    max_tokens: 60,
  }, { inputRef: `photo:${photoId}` });
  if (!r.ok) return;
  const t = outputText(r.output).trim().replace(/^"|"$/g, "").slice(0, 300);
  if (t) await db.update(schema.photos).set({ altText: t, altTextIsAi: true }).where(eq(schema.photos.id, photoId));
}

async function currentText(language: string, prayerKey: string) {
  const [t] = await db.select().from(schema.rosaryTexts).where(and(eq(schema.rosaryTexts.language, language), eq(schema.rosaryTexts.prayerKey, prayerKey))).orderBy(desc(schema.rosaryTexts.version)).limit(1);
  return t;
}

/** Computer-voice clip for a prayer that has no approved recording yet. Admin listens before publishing. */
export async function tts(language: string, prayerKey: string, requestedBy: string | null) {
  const s = await getSettings();
  const model = s.models.tts?.[language];
  if (!model) return { ok: false, error: `No TTS model set for ${await languageLabel(language)}. Add one in Settings → AI.` };
  const t = await currentText(language, prayerKey);
  if (!t) return { ok: false, error: "No text" };
  const r = await runModel("tts", model, { text: t.text }, { inputRef: `rosary:${language}:${prayerKey}`, requestedBy });
  if (!r.ok) return r;
  const url = outputUrl(r.output);
  if (!url) return { ok: false, error: "Model returned no audio URL" };
  const res = await fetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  const key = `audio/${language}/${prayerKey}/tts-${Date.now()}`;
  await putObject(`${key}.orig`, buf, res.headers.get("content-type") ?? "audio/wav");
  const [a] = await db.insert(schema.rosaryAudio).values({ language, prayerKey, key, source: "tts", voiceCredit: "Computer voice", status: "processing" }).returning();
  await processAudio(a.id, `${key}.orig`);
  return { ok: true };
}

/** Draft translation from English into Igbo/Yoruba/Hausa; saved as a new *draft* version. */
export async function translate(language: string, prayerKey: string, requestedBy: string | null) {
  const s = await getSettings();
  const en = await currentText("en", prayerKey);
  if (!en || language === "en") return { ok: false, error: "No English text" };
  const prompt = `Translate this Catholic prayer from English into ${await languageLabel(language)} as used by Catholics in Nigeria. Use correct diacritics. Reply with only the translation.\n\nTitle: ${en.title}\n\n${en.text}`;
  const r = await runModel("translate", s.models.translate, { prompt, max_tokens: 800, temperature: 0.2 }, { inputRef: `rosary:${language}:${prayerKey}`, requestedBy });
  if (!r.ok) return r;
  const text = outputText(r.output).trim();
  if (!text) return { ok: false, error: "Empty translation" };
  const cur = await currentText(language, prayerKey);
  await db.insert(schema.rosaryTexts).values({
    language, prayerKey, title: cur?.title ?? en.title, text, meditation: cur?.meditation ?? null,
    source: `AI draft (Replicate ${s.models.translate}) from English; needs review by a fluent speaker`, isDraft: true,
    version: (cur?.version ?? 0) + 1, editedBy: requestedBy,
  });
  return { ok: true };
}

/** Re-route pending membership requests: no admin at the parish, or 7 days with no action, moves them up. */
export async function escalateApprovals(now = new Date()) {
  const pending = await db.select({ m: schema.memberships, path: schema.units.path }).from(schema.memberships)
    .innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).where(eq(schema.memberships.status, "pending"));
  let moved = 0;
  for (const { m, path: p } of pending) {
    const ids = pathIds(p).reverse();
    const chainUnits = await db.select({ id: schema.units.id, level: schema.units.level }).from(schema.units).where(inArray(schema.units.id, ids));
    const admins = await db.select({ unitId: schema.unitAdmins.unitId }).from(schema.unitAdmins).where(inArray(schema.unitAdmins.unitId, ids));
    const chain: ChainNode[] = ids.map((id) => ({ unitId: id, level: chainUnits.find((c) => c.id === id)!.level, adminCount: admins.filter((a) => a.unitId === id).length }));
    const r = resolveApprover(chain, m.createdAt, now);
    if (r.unitId !== m.approverUnitId) {
      await db.update(schema.memberships).set({ approverUnitId: r.unitId, escalatedAt: r.reason === "timeout" ? now : m.escalatedAt }).where(eq(schema.memberships.id, m.id));
      await notifyAdminsOf([r.unitId], { kind: "approval", title: r.reason === "timeout" ? "A membership request waited 7 days and moved to you" : "A membership request needs your approval", link: "/admin/approvals" });
      moved++;
    }
  }
  return { checked: pending.length, moved };
}
