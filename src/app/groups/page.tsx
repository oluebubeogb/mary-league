import Link from "next/link";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { asc, eq } from "drizzle-orm";
import { MessagesSquare, Search, Plus, Compass, Inbox, Users, Megaphone, Paperclip, Check, Clock, ShieldCheck, Lock } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { groupName, lastMessages, memberCounts, myGroups, searchGroups, unreadCounts, type GroupRow } from "@/lib/groups";
import { canManageUnit } from "@/lib/permissions";
import { excerpt } from "@/lib/markdown";
import { shortStamp } from "@/lib/chat-time";
import { GroupAvatar } from "@/components/groups/GroupAvatar";
import { AutoRefresh } from "@/components/groups/AutoRefresh";
import { JoinButton } from "@/components/groups/JoinButton";

export const metadata = { title: "Groups" };
export const dynamic = "force-dynamic";

const LEVEL: Record<string, string> = { national: "National", province: "Province", diocese: "Diocese", deanery: "Deanery", parish: "Parish", station: "Station" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; unit?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/groups");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const tab = sp.tab === "discover" || q || sp.unit ? "discover" : "mine";
  const mine = await myGroups(v);
  const mineIds = new Set(mine.map((g) => g.id));
  const unread = await unreadCounts(v.id, mine.map((g) => g.id));
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);
  const canCreate = v.isSuperAdmin || v.adminPaths.length > 0;

  let list: GroupRow[] = mine;
  let status: Record<string, "member" | "pending" | "admin" | "none" | "unit"> = {};
  if (tab === "discover") {
    list = await searchGroups(q, { unitId: sp.unit || undefined });
    const rows = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.userId, v.id));
    const by = new Map(rows.map((r) => [r.groupId, r.status]));
    status = Object.fromEntries(list.map((g) => {
      if (mineIds.has(g.id)) return [g.id, "member"];
      if (canManageUnit(v, g.unit)) return [g.id, "admin"];
      if (g.kind === "unit") return [g.id, "unit"];
      return [g.id, by.get(g.id) === "pending" ? "pending" : "none"];
    }));
  }
  const counts = await memberCounts(list);
  const last = await lastMessages(list.map((g) => g.id));
  const units = tab === "discover" ? await db.select({ id: schema.units.id, name: schema.units.name, depth: schema.units.depth, level: schema.units.level }).from(schema.units).orderBy(asc(schema.units.path)) : [];

  return (
    <div className="container-page max-w-3xl py-6 sm:py-10">
      <AutoRefresh ms={tab === "mine" ? 15000 : 60000} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="fade-up flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-marian"><MessagesSquare className="h-4 w-4" aria-hidden="true" />Sisters in conversation</p>
          <h1 className="fade-up section-title mt-1" style={{ animationDelay: "60ms" }}>Groups</h1>
        </div>
        {canCreate && <Link href="/groups/new" className="btn-primary btn-sm fade-up mt-2 shrink-0" data-testid="new-group"><Plus className="h-4 w-4" aria-hidden="true" />New group</Link>}
      </div>

      <form action="/groups" className="groups-search fade-up mt-5" style={{ animationDelay: "100ms" }} role="search">
        <Search className="h-5 w-5 text-navy/40" aria-hidden="true" />
        <input name="q" defaultValue={q} placeholder="Search groups, parishes, dioceses…" aria-label="Search groups" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-navy/40" />
        <input type="hidden" name="tab" value="discover" />
        {tab === "discover" && (
          <select name="unit" defaultValue={sp.unit ?? ""} aria-label="Only groups in" className="groups-unit-filter">
            <option value="">All units</option>
            {units.map((u) => <option key={u.id} value={u.id}>{"\u2002".repeat(u.depth)}{u.name}</option>)}
          </select>
        )}
        <button className="btn-soft btn-sm" type="submit">Search</button>
      </form>

      <nav className="seg-tabs fade-up mt-4" aria-label="Groups" style={{ animationDelay: "140ms" }}>
        <Link href="/groups" aria-current={tab === "mine" ? "page" : undefined} className="seg-tab"><Inbox aria-hidden="true" />My groups{totalUnread > 0 && <span className="unread-dot">{totalUnread > 99 ? "99+" : totalUnread}</span>}</Link>
        <Link href="/groups?tab=discover" aria-current={tab === "discover" ? "page" : undefined} className="seg-tab"><Compass aria-hidden="true" />Discover</Link>
      </nav>

      {tab === "discover" && (q || sp.unit) && <p className="mt-4 text-sm muted">{list.length} group{list.length === 1 ? "" : "s"}{q ? <> matching “{q}”</> : null}. <Link href="/groups?tab=discover">Clear</Link></p>}

      {list.length === 0 ? (
        <div className="card mt-6 grid place-items-center gap-3 px-6 py-12 text-center">
          <span className="icon-bubble" aria-hidden="true"><Users /></span>
          {tab === "mine"
            ? <><p className="font-serif text-xl">No groups yet</p><p className="max-w-sm muted">When your membership of a parish or diocese is approved, its group appears here. You can also discover choirs, executives and camps.</p><Link href="/groups?tab=discover" className="btn-soft">Discover groups</Link></>
            : <><p className="font-serif text-xl">Nothing found</p><p className="muted">Try another name or a broader unit.</p></>}
        </div>
      ) : (
        <ul className="group-list mt-4" data-testid="group-list">
          {list.map((g, i) => {
            const name = groupName(g, g.unit);
            const lm = last[g.id];
            const n = unread[g.id] ?? 0;
            const st = status[g.id];
            const preview = lm ? `${lm.kind === "announcement" ? "📣 " : ""}${lm.authorName ? lm.authorName.split(/\s+/)[0] + ": " : ""}${excerpt(lm.body, 90) || (lm.files ? `📎 ${lm.files} file${lm.files === 1 ? "" : "s"}` : "")}` : g.description || "No messages yet";
            const inside = tab === "mine" || st === "member" || st === "admin";
            return (
              <li key={g.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 12) * 35 + 160}ms` }}>
                <div className={`group-row ${n ? "has-unread" : ""}`}>
                  <Link href={inside ? `/groups/${g.id}` : `/groups/${g.id}/info`} className="group-row-link" aria-label={`${name}${n ? `, ${n} unread` : ""}`} />
                  <GroupAvatar group={g} unit={g.unit} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="min-w-0 truncate font-bold text-navy">{name}</span>
                      <span className="ml-auto shrink-0 text-xs text-navy/50">{lm ? shortStamp(lm.createdAt) : ""}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className={`min-w-0 flex-1 truncate text-sm ${n ? "font-semibold text-navy" : "text-navy/60"}`}>
                        {lm?.kind === "announcement" && <Megaphone className="mr-1 inline h-3.5 w-3.5 text-gold" aria-hidden="true" />}
                        {lm && !excerpt(lm.body, 5) && lm.files ? <Paperclip className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" /> : null}
                        {preview}
                      </p>
                      {n > 0 && <span className="unread-badge" data-testid="unread-badge">{n > 99 ? "99+" : n}</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-navy/50">
                      <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" />{counts[g.id]} member{counts[g.id] === 1 ? "" : "s"}</span>
                      {g.kind === "custom" ? <span className="group-kind">{g.unit.name}</span> : <span>{LEVEL[g.unit.level] ?? "Unit"} group</span>}
                      {tab === "discover" && (
                        <span className="relative z-[1] ml-auto">
                          {st === "member" ? <span className="chip"><Check className="h-3.5 w-3.5" aria-hidden="true" />Member</span>
                            : st === "admin" ? <span className="chip"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Admin</span>
                            : st === "pending" ? <span className="chip-warn"><Clock className="h-3.5 w-3.5" aria-hidden="true" />Requested</span>
                            : st === "unit" ? <span className="chip" title="Join the unit to take part"><Lock className="h-3.5 w-3.5" aria-hidden="true" />Unit members</span>
                            : <JoinButton groupId={g.id} />}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
