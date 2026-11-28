import { NextRequest } from "next/server";
import { getObject } from "@/lib/storage";
import { db, schema } from "@/db";
import { eq, or } from "drizzle-orm";
import { getViewer } from "@/lib/auth";
import { canManageUnit } from "@/lib/permissions";
import { getUnit, getRoot } from "@/lib/units";

/** Serves media from S3/MinIO or disk. Unpublished photos and unapproved audio are admin-only. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await params;
  const key = parts.map(decodeURIComponent).join("/");
  if (key.includes("..")) return new Response("Bad key", { status: 400 });
  let isPublic = true;
  if (key.startsWith("photos/")) {
    const base = key.replace(/-(sm|md|lg)\.webp$/, "");
    const [p] = await db.select().from(schema.photos).where(eq(schema.photos.key, base));
    if (!p) return new Response("Not found", { status: 404 });
    if (p.status !== "published") {
      isPublic = false;
      const v = await getViewer(); const u = await getUnit(p.unitId);
      if (!(v && u && (canManageUnit(v, u) || p.uploadedBy === v.id))) return new Response("Not found", { status: 404 });
    }
  } else if (key.startsWith("audio/")) {
    const base = key.replace(/\.(m4a|ogg)$/, "");
    const [a] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.key, base));
    if (!a || key.endsWith(".orig")) return new Response("Not found", { status: 404 });
    if (a.status !== "approved") {
      isPublic = false;
      const v = await getViewer(); const root = await getRoot();
      if (!(v && (canManageUnit(v, root) || a.voiceUserId === v.id))) return new Response("Not found", { status: 404 });
    }
  } else if (key.startsWith("groups/")) {
    // Chat files: only people who can read the group.
    isPublic = false;
    const [a] = await db.select().from(schema.groupAttachments).where(or(eq(schema.groupAttachments.key, key), eq(schema.groupAttachments.thumbKey, key))).limit(1);
    if (!a) return new Response("Not found", { status: 404 });
    const { getGroup, accessFor } = await import("@/lib/groups");
    const g = await getGroup(a.groupId);
    if (!g || !(await accessFor(await getViewer(), g)).canRead) return new Response("Not found", { status: 404 });
    if (a.key === key && a.kind !== "image") {
      const obj = await getObject(key);
      if (!obj) return new Response("Not found", { status: 404 });
      const inline = a.kind === "pdf" && req.nextUrl.searchParams.get("dl") !== "1";
      const ascii = a.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
      return new Response(new Uint8Array(obj.body), { headers: {
        "Content-Type": a.mime, "Content-Length": String(obj.body.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.name)}`,
        ...(inline ? {} : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
      } });
    }
  } else if (key.startsWith("orig/")) {
    return new Response("Not found", { status: 404 });
  }
  const obj = await getObject(key);
  if (!obj) return new Response("Not found", { status: 404 });
  // Email clients (Outlook, older Gmail apps) can't show WebP: ?fmt=jpg converts on the fly.
  if (req.nextUrl.searchParams.get("fmt") === "jpg" && obj.contentType === "image/webp") {
    const sharp = (await import("sharp")).default;
    const jpg = await sharp(obj.body).flatten({ background: "#ffffff" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": isPublic ? "public, max-age=2592000, immutable" : "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Length": String(jpg.length) } });
  }
  const total = obj.body.length;
  const headers: Record<string, string> = {
    "Content-Type": obj.contentType,
    "Cache-Control": isPublic ? "public, max-age=2592000, immutable" : "private, no-store",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  };
  // Range support for audio scrubbing (iOS Safari needs it).
  const range = req.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
      if (start <= end && start < total) {
        return new Response(new Uint8Array(obj.body.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) } });
      }
    }
  }
  return new Response(new Uint8Array(obj.body), { headers: { ...headers, "Content-Length": String(total) } });
}
