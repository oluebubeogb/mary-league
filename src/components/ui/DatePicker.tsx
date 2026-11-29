"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { liturgicalDay, prettyDate, type CalendarId } from "@/lib/liturgy/calendar";
import { litColor } from "@/lib/liturgy/colors";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function iso(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function parse(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return { y, m: m - 1, d };
}

/**
 * A styled month calendar. Week starts on Monday. Today has a ring, the selected day
 * is filled in the brand colour, and a small dot hints at the liturgical colour.
 */
export function DatePicker({
  value, today, onChange, onClose, calendar = "nigeria", labelledBy,
}: {
  value: string; today: string; onChange: (iso: string) => void; onClose?: () => void;
  calendar?: CalendarId; labelledBy?: string;
}) {
  const id = useId();
  const seed = parse(value || today);
  const [y, setY] = useState(seed.y);
  const [m, setM] = useState(seed.m);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose?.(); } };
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose?.(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [onClose]);

  const shift = (n: number) => {
    const d = new Date(y, m + n, 1);
    setY(d.getFullYear()); setM(d.getMonth());
  };

  const cells = useMemo(() => {
    const first = new Date(y, m, 1);
    const startPad = (first.getDay() + 6) % 7; // Monday = 0
    const days = new Date(y, m + 1, 0).getDate();
    const prevDays = new Date(y, m, 0).getDate();
    const out: { iso: string; day: number; outside: boolean; color?: string }[] = [];
    for (let i = 0; i < startPad; i++) {
      const d = prevDays - startPad + 1 + i;
      const dt = new Date(y, m - 1, d);
      out.push({ iso: iso(dt.getFullYear(), dt.getMonth(), d), day: d, outside: true });
    }
    for (let d = 1; d <= days; d++) {
      const idt = iso(y, m, d);
      let color: string | undefined;
      try { color = litColor(liturgicalDay(idt, calendar).color).hex; } catch { /* ignore */ }
      out.push({ iso: idt, day: d, outside: false, color });
    }
    while (out.length % 7) {
      const d = out.length - (startPad + days) + 1;
      const dt = new Date(y, m + 1, d);
      out.push({ iso: iso(dt.getFullYear(), dt.getMonth(), d), day: d, outside: true });
    }
    return out;
  }, [y, m, calendar]);

  return (
    <div ref={ref} className="cal-pop" role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? id} data-testid="calendar-pop">
      <div className="cal-head">
        <button type="button" className="cal-nav" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
        <p id={id} className="cal-title">{MONTHS[m]} {y}</p>
        <button type="button" className="cal-nav" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="cal-week" aria-hidden="true">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="cal-grid">
        {cells.map((c) => {
          const selected = c.iso === value;
          const isToday = c.iso === today;
          return (
            <button
              key={c.iso} type="button"
              className={`cal-day ${selected ? "is-selected" : ""} ${isToday ? "is-today" : ""} ${c.outside ? "is-outside" : ""}`}
              aria-label={prettyDate(c.iso)}
              aria-current={isToday ? "date" : undefined}
              aria-pressed={selected}
              data-testid={`cal-day-${c.iso}`}
              onClick={() => onChange(c.iso)}
            >
              {c.day}
              {c.color && !c.outside && <i className="cal-dot" style={{ background: c.color }} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div className="cal-actions">
        <button type="button" className="cal-action" onClick={() => { const t = parse(today); setY(t.y); setM(t.m); onChange(today); }}>Today</button>
        <button type="button" className="cal-action" onClick={() => onClose?.()}>Close</button>
      </div>
    </div>
  );
}
