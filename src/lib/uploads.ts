import sharp from "sharp";
import { putObject } from "./storage";

export const MAX_UPLOAD = 12 * 1024 * 1024;

/** Re-encode an uploaded image to WebP (max 1600px). Re-encoding drops EXIF and GPS data. */
export async function saveImage(file: File | null, prefix: string, maxWidth = 1600): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD) throw new Error("Image is too large (max 12 MB).");
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  const input = Buffer.from(await file.arrayBuffer());
  const out = await sharp(input, { failOn: "none" }).rotate().resize({ width: maxWidth, height: maxWidth, fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  const key = `uploads/${prefix}/${crypto.randomUUID()}.webp`;
  await putObject(key, out, "image/webp");
  return key;
}
