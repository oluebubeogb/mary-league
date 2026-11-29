"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; hint?: string; indent?: boolean };

/**
 * A custom dropdown: rounded card, check on the selected item, keyboard access
 * (arrows, Home/End, typeahead, Enter, Esc), closes on outside click.
 */
export function Select({
  id, value, onChange, options, labelledBy, ariaLabel, icon, appearance = "input",
  name, placeholder, attention, className = "",
}: {
  id?: string; value: string; onChange: (v: string) => void; options: SelectOption[];
  labelledBy?: string; ariaLabel?: string; icon?: React.ReactNode;
  appearance?: "input" | "chip"; name?: string; placeholder?: string; attention?: boolean; className?: string;
}) {
  const autoId = useId();
  const bid = id ?? autoId;
  const listId = `${bid}-list`;
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const selected = options.find((o) => o.value === value);
  const label = selected?.label ?? placeholder ?? "Choose";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setHi((i) => {
          const n = options.length;
          return n ? (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n : 0;
        });
      }
      if (e.key === "Home") { e.preventDefault(); setHi(0); }
      if (e.key === "End") { e.preventDefault(); setHi(Math.max(0, options.length - 1)); }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const opt = options[hi]; if (opt) { onChange(opt.value); setOpen(false); btn.current?.focus(); }
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const q = e.key.toLowerCase();
        const i = options.findIndex((o) => o.label.toLowerCase().startsWith(q));
        if (i >= 0) setHi(i);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, hi, options, onChange, value]);

  useEffect(() => {
    if (!open) return;
    const el = ref.current?.querySelector<HTMLElement>(`[data-idx="${hi}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [hi, open]);

  const triggerCls = appearance === "chip"
    ? `pick-chip ${className}`
    : `input flex w-full cursor-pointer items-center gap-2 text-left ${className}`;

  return (
    <div ref={ref} className={`relative ${appearance === "chip" ? "inline-flex" : ""} ${attention ? "pick-chip-attn" : ""}`}>
      <select id={bid} name={name} value={value} tabIndex={-1} aria-hidden="true" className="sr-only"
        onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <button
        ref={btn} type="button"
        className={triggerCls}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-labelledby={labelledBy} aria-label={ariaLabel}
        onClick={() => { setHi(Math.max(0, options.findIndex((o) => o.value === value))); setOpen((o) => !o); }}
      >
        {icon && <span className={appearance === "chip" ? "pick-chip-icon" : "grid shrink-0 place-items-center text-marian"} aria-hidden="true">{icon}</span>}
        <span className={appearance === "chip" ? "pick-chip-text" : "min-w-0 flex-1 truncate"}>{label}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-navy/45 transition-transform ${open ? "rotate-180" : ""} ${appearance === "chip" ? "pick-chip-caret" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul
          id={listId} role="listbox" aria-labelledby={bid}
          className="select-panel absolute z-50 mt-2 max-h-72 min-w-[14rem] overflow-auto py-1.5"
          data-testid="select-panel"
        >
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={on} data-idx={i}
                className={`select-option ${on ? "is-on" : ""} ${i === hi ? "is-hi" : ""} ${o.indent ? "is-indent" : ""}`}
                onPointerMove={() => setHi(i)}
                onClick={() => { onChange(o.value); setOpen(false); btn.current?.focus(); }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-navy/55">{o.hint}</span>}
                </span>
                {on && <Check className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
