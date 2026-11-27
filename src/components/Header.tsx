import Link from "next/link";

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="120" fill="#2F62B0" />
      <circle cx="256" cy="256" r="190" fill="none" stroke="#BBD3EE" strokeWidth="16" strokeDasharray="2 28" strokeLinecap="round" />
      <text x="256" y="318" textAnchor="middle" fontFamily="Georgia,serif" fontSize="200" fill="#fff" fontWeight="bold">M</text>
    </svg>
  );
}

const NAV = [
  ["/", "Home"], ["/rosary", "Rosary"], ["/news", "News"], ["/events", "Events"], ["/gallery", "Gallery"],
  ["/prayers", "Prayers"], ["/interests", "Interests"], ["/about", "About"],
] as const;

export function Header({ siteName, viewer, unread }: { siteName: string; viewer: { name: string; admin: boolean; status: string } | null; unread: number }) {
  return (
    <header className="sticky top-0 z-40 border-b border-sky/40 bg-white/95 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-3">
        <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={`${siteName} home`}>
          <Logo />
          <span className="font-serif text-lg font-semibold leading-tight text-navy">{siteName}</span>
        </Link>
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-full px-3 py-1.5 text-[15px] font-semibold text-navy/80 no-underline hover:bg-mist hover:text-marian">{label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span id="offline-badge" hidden className="chip-warn">Offline</span>
          {viewer ? (
            <>
              {viewer.admin && <Link href="/admin" className="btn-soft btn-sm hidden sm:inline-flex">Admin</Link>}
              <Link href="/account" className="btn-ghost btn-sm relative" aria-label={`Your account${unread ? `, ${unread} new notifications` : ""}`}>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-powder font-bold text-navy">{viewer.name.charAt(0).toUpperCase()}</span>
                <span className="hidden sm:inline">{viewer.name}</span>
                {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-navy">{unread}</span>}
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost btn-sm">Sign in</Link>
              <Link href="/signup" className="btn-primary btn-sm">Join</Link>
            </>
          )}
        </div>
      </div>
      <nav aria-label="Sections" className="flex gap-1 overflow-x-auto border-t border-sky/30 px-3 py-1.5 lg:hidden">
        {NAV.slice(1).map(([href, label]) => (
          <Link key={href} href={href} className="shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-navy/80 no-underline hover:bg-mist">{label}</Link>
        ))}
      </nav>
    </header>
  );
}
