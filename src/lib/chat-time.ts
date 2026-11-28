/** Chat timestamps in Lagos time (client-safe). */
const TZ = "Africa/Lagos";
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const timeOf = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(d));

export function dayLabel(d: Date | string, now = new Date()) {
  const x = new Date(d);
  const k = dayKey(x);
  if (k === dayKey(now)) return "Today";
  if (k === dayKey(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  const diff = (now.getTime() - x.getTime()) / 86_400_000;
  if (diff < 6) return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long" }).format(x);
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "long", ...(diff > 300 ? { year: "numeric" } : {}) }).format(x);
}
export const sameDay = (a: Date | string, b: Date | string) => dayKey(new Date(a)) === dayKey(new Date(b));

/** For lists: 14:05 today, "Yesterday", weekday, or 12 Nov. */
export function shortStamp(d: Date | string, now = new Date()) {
  const x = new Date(d);
  const l = dayLabel(x, now);
  if (l === "Today") return timeOf(x);
  if (l === "Yesterday") return l;
  if ((now.getTime() - x.getTime()) / 86_400_000 < 6) return l.slice(0, 3);
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(x);
}
