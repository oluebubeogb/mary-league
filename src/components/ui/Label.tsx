/** Form label with a small friendly icon in front. Pass the icon as an element, e.g. icon={<Mail />}. */
export function IconLabel({ htmlFor, icon, children, hint, className = "" }: { htmlFor?: string; icon: React.ReactNode; children: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={`label icon-label ${className}`}>
      <span className="icon-chip" aria-hidden="true">{icon}</span>
      <span>{children}{hint && <span className="ml-1 font-normal text-navy/50">{hint}</span>}</span>
    </label>
  );
}

/** Section heading with an icon bubble. */
export function IconTitle({ icon, children, id, as: Tag = "h2", className = "" }: { icon: React.ReactNode; children: React.ReactNode; id?: string; as?: "h1" | "h2" | "h3"; className?: string }) {
  return (
    <Tag id={id} className={`icon-title ${className}`}>
      <span className="icon-bubble" aria-hidden="true">{icon}</span>
      <span>{children}</span>
    </Tag>
  );
}
