"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { DatePicker } from "@/components/ui/DatePicker";
import { lagosToday, prettyDate, shiftDate } from "@/lib/liturgy/calendar";

/** Icon-only previous / today / next, plus a styled calendar that navigates on pick. */
export function ReadingsNav({ date, today }: { date: string; today?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const go = (d: string) => { setOpen(false); if (d !== date) router.push(`/readings/${d}`); };
  const now = today ?? lagosToday();
  const labelId = useId();
  return (
    <nav className="readings-nav" aria-label="Choose a day">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={`/readings/${shiftDate(date, -1)}`} className="nav-icon-btn" rel="prev" data-testid="prev-day" title="Previous day" aria-label="Previous day"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></Link>
        {date !== now ? (
          <Link href="/readings" className="nav-icon-btn" data-testid="today-btn" title="Today" aria-label="Today"><CalendarCheck className="h-5 w-5" aria-hidden="true" /></Link>
        ) : (
          <span className="nav-icon-btn is-current" data-testid="today-btn" title="Today" aria-label="Today" aria-current="date"><CalendarCheck className="h-5 w-5" aria-hidden="true" /></span>
        )}
        <Link href={`/readings/${shiftDate(date, 1)}`} className="nav-icon-btn" rel="next" data-testid="next-day" title="Next day" aria-label="Next day"><ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>
        <div className="relative ml-auto">
          <button type="button" id={labelId} className="nav-date-btn" title="Choose a date" aria-label={`Choose a date, currently ${prettyDate(date)}`} aria-haspopup="dialog" aria-expanded={open} data-testid="readings-date" onClick={() => setOpen((o) => !o)}>
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            <span>{prettyDate(date)}</span>
          </button>
          {open && (
            <div className="absolute right-0 top-full z-50 mt-2">
              <DatePicker value={date} today={now} onChange={go} onClose={() => setOpen(false)} labelledBy={labelId} />
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
