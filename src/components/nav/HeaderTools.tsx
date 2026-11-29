"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, MessagesSquare, Search } from "lucide-react";

const btn = "header-tool relative grid h-9 w-9 place-items-center rounded-full no-underline";
const idle = "text-navy/70 hover:bg-sky/25 hover:text-navy";
const on = "header-tool-on bg-marian text-white shadow-[0_4px_12px_rgb(47_98_176_/_0.28)]";

/**
 * Line-1 shortcuts: Bible, Groups and Search, same 36px round buttons as Search.
 * Active on /bible and /readings, /groups, and /search respectively.
 */
export function HeaderTools({ groupUnread = 0 }: { groupUnread?: number }) {
  const path = usePathname();
  const bibleOn = path.startsWith("/bible") || path.startsWith("/readings");
  const groupsOn = path.startsWith("/groups");
  const searchOn = path.startsWith("/search");
  const badge = groupUnread > 99 ? "99+" : String(groupUnread);
  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
      <Link href="/bible" className={`${btn} ${bibleOn ? on : idle}`} aria-label="Bible" title="Bible" aria-current={bibleOn ? "page" : undefined} data-testid="header-bible">
        <BookOpen className="h-5 w-5" aria-hidden="true" />
      </Link>
      <Link href="/groups" className={`${btn} ${groupsOn ? on : idle}`} aria-label={groupUnread ? `Groups, ${groupUnread} unread` : "Groups"} title="Groups" aria-current={groupsOn ? "page" : undefined} data-testid="header-groups">
        <MessagesSquare className="h-5 w-5" aria-hidden="true" />
        {groupUnread > 0 && (
          <span className="badge-pop absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-0.5 text-[10px] font-bold leading-none text-navy ring-2 ring-white" data-testid="header-groups-unread">{badge}</span>
        )}
      </Link>
      <Link href="/search" className={`${btn} ${searchOn ? on : idle}`} aria-label="Search" title="Search" aria-current={searchOn ? "page" : undefined} data-testid="header-search">
        <Search className="h-5 w-5" aria-hidden="true" />
      </Link>
    </div>
  );
}
