import Link from "next/link";
import { LogIn, UserRoundPlus } from "lucide-react";
import { UnitFilter } from "./nav/UnitFilter";
import { SiteNav } from "./nav/SiteNav";
import { HeaderTools } from "./nav/HeaderTools";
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

export interface HeaderViewer { name: string; username: string; avatar: string | null; admin: boolean; status: string }

/**
 * Line 1: logo and name, the unit filter, then Bible, Groups, Search and the avatar menu.
 * Line 2 (tablet and desktop): Home, Rosary, News, Events, Gallery, Prayers, Interests and About, following the unit in view. Manage is its own line-2 item, and is also in the avatar menu, for admins of the unit in view. When the row overflows, edge chevrons scroll it. On phones, line 2 is hidden and the tab bar is used instead.
 */
export function Header({ siteName, viewer, unread, groupUnread = 0 }: { siteName: string; viewer: HeaderViewer | null; unread: number; groupUnread?: number }) {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-sky/40 bg-white/90 backdrop-blur-md">
      <div className="container-page flex h-16 items-center gap-2 sm:gap-3">
        <Link href="/" className="group flex shrink-0 items-center gap-2.5 no-underline" aria-label={`${siteName} home`}>
          <Logo className="transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-105" />
          <span className="hidden max-w-[13rem] truncate font-serif text-lg font-semibold leading-tight text-navy sm:block lg:max-w-none">{siteName}</span>
        </Link>
        <span className="hidden h-7 w-px bg-sky/50 sm:block" aria-hidden="true" />
        <UnitFilter />
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span id="offline-badge" hidden className="chip-warn">Offline</span>
          <HeaderTools groupUnread={viewer ? groupUnread : 0} />
          {viewer ? (
            <UserMenu viewer={viewer} unread={unread} />
          ) : (
            <>
              <Link href="/login" className="btn-ghost btn-sm max-sm:px-2.5!"><LogIn className="h-4 w-4" aria-hidden="true" /><span className="max-[380px]:sr-only">Sign in</span></Link>
              <Link href="/signup" className="btn-primary btn-sm max-sm:hidden"><UserRoundPlus className="h-4 w-4" aria-hidden="true" />Join</Link>
            </>
          )}
        </div>
      </div>
      <SiteNav />
    </header>
  );
}
