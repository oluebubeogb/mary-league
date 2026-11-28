import type { Event } from "@/db/schema";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (d: Date) => { const t = new Date(d.getTime() + 3_600_000); return t.toISOString().slice(0, 10).replace(/-/g, ""); };

export function icsFor(events: Event[], name: string, baseUrl: string) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mary League Girls Association of Nigeria//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(name)}`, "X-WR-TIMEZONE:Africa/Lagos"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@mlg`, `DTSTAMP:${stamp(new Date())}`);
    if (e.allDay) {
      const end = new Date((e.endsAt ?? e.startsAt).getTime() + 86_400_000);
      lines.push(`DTSTART;VALUE=DATE:${day(e.startsAt)}`, `DTEND;VALUE=DATE:${day(end)}`);
    } else {
      lines.push(`DTSTART:${stamp(e.startsAt)}`, `DTEND:${stamp(e.endsAt ?? new Date(e.startsAt.getTime() + 3_600_000))}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.venue) lines.push(`LOCATION:${esc(e.venue)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description.slice(0, 1000))}`);
    lines.push(`URL:${baseUrl}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
