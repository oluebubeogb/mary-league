import { existsSync } from "fs";
import path from "path";
import { mediaUrl } from "@/lib/media-url";

/**
 * Picture for an interest card, the interest page and the admin list:
 *  1. a picture uploaded by an admin (Interests → edit), else
 *  2. a file dropped in public/interests/<slug>.(jpg|jpeg|png|webp), else
 *  3. the shared soft-blue placeholder.
 * A dropped .jpg/.png wins over the generated <slug>.webp placeholder, so photos can be added without converting.
 * Optional smaller files named <slug>-800.webp (or -800.jpg/.png) are used in srcset.
 */
const EXT = ["jpg", "jpeg", "png", "webp"];
const seen = new Map<string, { src: string; srcSet?: string } | null>();

/** Keep faces and the main subject in view when the picture is cropped (cards are 3:2; the page hero is a wide, short band). */
const POSITION: Record<string, string> = {
  faith: "center 42%",
  tech: "center 32%",
  wellbeing: "58% 30%",
  leadership: "center 38%",
};

export function interestPosition(slug: string): string {
  return POSITION[slug] ?? "center";
}

function fileFor(dir: string, stem: string): string | null {
  const hit = EXT.map((e) => `${stem}.${e}`).find((f) => existsSync(path.join(dir, f)));
  return hit ? `/interests/${hit}` : null;
}

function lookup(slug: string): { src: string; srcSet?: string } | null {
  if (!seen.has(slug) || process.env.NODE_ENV !== "production") {
    const dir = path.join(process.cwd(), "public", "interests");
    const src = fileFor(dir, slug);
    if (!src) seen.set(slug, null);
    else {
      const sm = fileFor(dir, `${slug}-800`);
      seen.set(slug, sm ? { src, srcSet: `${sm} 800w, ${src} 1200w` } : { src });
    }
  }
  return seen.get(slug) ?? null;
}

export function interestImage(it: { slug: string; coverImage: string | null }): string {
  return interestPicture(it).src;
}

export function interestPicture(it: { slug: string; coverImage: string | null }): {
  src: string; srcSet?: string; sizes?: string; position: string;
} {
  const up = mediaUrl(it.coverImage);
  if (up) return { src: up, position: "center" };
  const hit = lookup(it.slug);
  const src = hit?.src ?? "/interests/placeholder.webp";
  return {
    src,
    srcSet: hit?.srcSet,
    sizes: hit?.srcSet ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px" : undefined,
    position: interestPosition(it.slug),
  };
}
