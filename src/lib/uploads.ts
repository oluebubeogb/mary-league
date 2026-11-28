import sharp from "sharp";
import { putObject } from "./storage";

/** Errors whose message is safe to show to the person (picked up by guard.attempt). */
const userError = (m: string) => Object.assign(new Error(m), { userFacing: true });

export const MAX_UPLOAD = 12 * 1024 * 1024;

/** Re-encode an uploaded image to WebP (max 1600px). Re-encoding drops EXIF and GPS data. */
export async function saveImage(file: File | null, prefix: string, maxWidth = 1600): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD) throw userError("Image is too large (max 12 MB).");
  if (!file.type.startsWith("image/")) throw userError("Please choose an image file.");
  const input = Buffer.from(await file.arrayBuffer());
  const out = await sharp(input, { failOn: "none" }).rotate().resize({ width: maxWidth, height: maxWidth, fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  const key = `uploads/${prefix}/${crypto.randomUUID()}.webp`;
  await putObject(key, out, "image/webp");
  return key;
}

/** Square profile picture (users, parishes, dioceses...): centre-cropped WebP, EXIF stripped. */
export async function saveAvatar(file: File | null, prefix: string, size = 384): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD) throw userError("Image is too large (max 12 MB).");
  if (!file.type.startsWith("image/")) throw userError("Please choose an image file.");
  return saveAvatarBuffer(Buffer.from(await file.arrayBuffer()), prefix, size);
}

export async function saveAvatarBuffer(input: Buffer, prefix: string, size = 384): Promise<string> {
  const out = await sharp(input, { failOn: "none" }).rotate().resize({ width: size, height: size, fit: "cover", position: "attention" }).webp({ quality: 80 }).toBuffer();
  const key = `uploads/avatars/${prefix}/${crypto.randomUUID()}.webp`;
  await putObject(key, out, "image/webp");
  return key;
}
