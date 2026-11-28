/** Default emblems for units without a profile picture. They vary by level. */
type P = { size?: number; className?: string };

/** Twin-towered cathedral: national, province, diocese. */
export function CathedralIcon({ size = 24, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M24 3v6M21 6h6" />
      <path d="M17 20l7-9 7 9" />
      <path d="M7 44V22l5-6 5 6v22M31 44V22l5-6 5 6v22" />
      <path d="M17 44V20h14v24" />
      <path d="M20.5 44v-8a3.5 3.5 0 017 0v8" />
      <circle cx="24" cy="26" r="2.6" />
      <path d="M10 28h4M34 28h4M10 35h4M34 35h4" />
      <path d="M4 44h40" />
    </svg>
  );
}

/** Steepled church: deanery and parish. */
export function ChurchIcon({ size = 24, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M24 3v7M20.5 6.5h7" />
      <path d="M18 22l6-10 6 10" />
      <path d="M18 22v22M30 22v22" />
      <path d="M8 44V30l10-8M40 44V30l-10-8" />
      <path d="M20.5 44v-7a3.5 3.5 0 017 0v7" />
      <path d="M12 34v4M36 34v4" />
      <path d="M4 44h40" />
    </svg>
  );
}

/** Small chapel: station and other outstations. */
export function ChapelIcon({ size = 24, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M24 6v8M20.5 9.5h7" />
      <path d="M9 26l15-11 15 11" />
      <path d="M12 24v18h24V24" />
      <path d="M20.5 42v-6a3.5 3.5 0 017 0v6" />
      <path d="M6 42h36" />
    </svg>
  );
}
