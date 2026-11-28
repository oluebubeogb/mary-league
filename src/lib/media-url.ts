/** URL the browser uses. Media is proxied by the app at /media/<key> so access rules apply. (Client-safe.) */
export function mediaUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("/") || key.startsWith("http")) return key;
  return `/media/${key}`;
}
