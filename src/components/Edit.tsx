/** Inline edit panel for admins: a native <details>, so it works without JavaScript too. */
export function EditPanel({ label = "Edit", children, open = false, className = "" }: { label?: string; children: React.ReactNode; open?: boolean; className?: string }) {
  return (
    <details className={`group rounded-2xl border border-dashed border-marian/40 bg-mist/40 ${className}`} open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-bold text-marian">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
        {label}
        <span className="ml-auto text-xs font-semibold text-navy/50 group-open:hidden">Admin</span>
      </summary>
      <div className="border-t border-dashed border-marian/30 p-4">{children}</div>
    </details>
  );
}
