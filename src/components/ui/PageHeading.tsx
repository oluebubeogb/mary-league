/** Page H1 with a soft-tinted icon, aligned to the title. Use the same icon as the nav where there is one. */
export function PageHeading({
  icon,
  children,
  className = "",
  id,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <h1 id={id} className={`page-heading section-title ${className}`.trim()}>
      <span className="page-heading-icon" aria-hidden="true">{icon}</span>
      <span className="min-w-0">{children}</span>
    </h1>
  );
}
