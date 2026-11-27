import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { getViewer } from "@/lib/auth";
import { canContribute, canManageUnit } from "@/lib/permissions";
import { getUnit } from "@/lib/units";
import { putObject } from "@/lib/storage";
import { enqueue } from "@/lib/queue";
import { rateLimit } from "@/lib/ratelimit";
import { MAX_UPLOAD } from "@/lib/uploads";

/** One photo per request. Admins publish directly; verified members suggest (held for review). */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return Response.json({ error: "Please sign in." }, { status: 401 });
  const fd = await req.formData();
  const albumId = String(fd.get("albumId") ?? "");
  const file = fd.get("file");
  if (fd.get("consent") !== "1") return Response.json({ error: "Please confirm photo consent." }, { status: 400 });
  if (!(file instanceof File) || !file.type.startsWith("image/")) return Response.json({ error: "Choose an image." }, { status: 400 });
  if (file.size > MAX_UPLOAD) return Response.json({ error: "Photo too large (max 12 MB)." }, { status: 400 });
  const [album] = await db.select().from(schema.albums).where(eq(schema.albums.id, albumId));
  if (!album) return Response.json({ error: "Album not found." }, { status: 404 });
  const unit = await getUnit(album.unitId);
  const admin = !!unit && canManageUnit(v, unit);
  if (!admin && !canContribute(v.user)) return Response.json({ error: "Only verified members can suggest photos." }, { status: 403 });
  if (!(await rateLimit(`photo:${v.id}`, admin ? 300 : 20, 3600))) return Response.json({ error: "Too many uploads, try later." }, { status: 429 });
  const id = crypto.randomUUID();
  const key = `photos/${album.unitId}/${id}`;
  const origKey = `orig/${id}`;
  await putObject(origKey, Buffer.from(await file.arrayBuffer()), file.type);
  await db.insert(schema.photos).values({ id, albumId, unitId: album.unitId, key, consentConfirmed: true, uploadedBy: v.id, status: "processing" });
  await enqueue("photo.process", { photoId: id, origKey });
  return Response.json({ ok: true, id });
}
