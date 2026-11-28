import Link from "next/link";
import { House, Newspaper, CalendarHeart, Images, HandHeart, Sparkles, Info, Flower2, LogIn, UserRoundPlus } from "lucide-react";
import { UserMenu } from "./UserMenu";

/** Site logo: the blue-and-white rosary. */
export function Logo({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`logo-badge grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-sky/60 shadow-[0_2px_8px_rgba(47,98,176,0.18)] ${className}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={size > 64 ? "/brand/rosary-logo-512.png" : "/brand/rosary-logo-160.webp"} alt="" width={size} height={size} className="h-[88%] w-[88%] object-contain" />
    </span>
  );
}

const NAV = [
  ["/", "Home", <House key="i" />], ["/rosary", "Rosary", <Flower2 key="i" />], ["/news", "News", <Newspaper key="i" />], ["/events", "Events", <CalendarHeart key="i" />],
  ["/gallery", "Gallery", <Images key="i" />], ["/prayers", "Prayers", <HandHeart key="i" />], ["/interests", "Interests", <Sparkles key="i" />], ["/about", "About", <Info key="i" />],
] as const;

export interface HeaderViewer { name: string; username: string; avatar: string | null; admin: boolean; status: string }

export function Header({ siteName, viewer, unread }: { siteName: string; viewer: HeaderViewer | null; unread: number }) {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-sky/40 bg-white/90 backdrop-blur-md">
      <div className="container-page flex h-16 items-center gap-3">
        <Link href="/" className="group flex min-w-0 items-center gap-2.5 no-underline" aria-label={`${siteName} home`}>
          <Logo className="transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-105" />
          <span className="truncate font-serif text-lg font-semibold leading-tight text-navy">{siteName}</span>
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-0.5 2xl:flex">
          {NAV.map(([href, label, icon]) => (
            <Link key={href} href={href} className="nav-link">
              <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span id="offline-badge" hidden className="chip-warn">Offline</span>
          {viewer ? (
            <UserMenu viewer={viewer} unread={unread} />
          ) : (
            <>
              <Link href="/login" className="btn-ghost btn-sm"><LogIn className="h-4 w-4" aria-hidden="true" />Sign in</Link>
              <Link href="/signup" className="btn-primary btn-sm"><UserRoundPlus className="h-4 w-4" aria-hidden="true" />Join</Link>
            </>
          )}
        </div>
      </div>
      <nav aria-label="Sections" className="border-t border-sky/30 2xl:hidden">
        <div className="no-scrollbar container-page flex gap-1 overflow-x-auto py-1.5 max-sm:px-3">
          {NAV.slice(1).map(([href, label, icon]) => (
            <Link key={href} href={href} className="nav-link shrink-0 text-sm">
              <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
