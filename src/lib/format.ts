export const TZ = "Africa/Lagos";
export function fmtDate(d: Date | string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en-NG", { timeZone: TZ, day: "numeric", month: "short", year: "numeric", ...opts }).format(new Date(d));
}
export function fmtDateTime(d: Date | string) {
  return new Intl.DateTimeFormat("en-NG", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d)) + " WAT";
}
export function fmtTime(d: Date | string) {
  return new Intl.DateTimeFormat("en-NG", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d));
}
/** yyyy-mm-ddThh:mm in Lagos time, for <input type="datetime-local">. */
export function toLocalInput(d: Date | string | null | undefined) {
  if (!d) return "";
  const t = new Date(new Date(d).getTime() + 60 * 60_000);
  return t.toISOString().slice(0, 16);
}
export function lagosParts(d: Date) {
  const t = new Date(d.getTime() + 60 * 60_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), day: t.getUTCDate(), dow: t.getUTCDay() };
}
export function timeAgo(d: Date | string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
}
