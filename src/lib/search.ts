/**
 * Site search: Postgres full-text search (websearch syntax: "quoted phrases", -exclude, or) over everything
 * the viewer is allowed to read, with typo tolerance:
 *  - "Did you mean": each unknown word is matched against a word list built from PUBLIC text only
 *    (search_terms), so a suggestion can never leak a word from a private chat or a prayer request;
 *  - trigram similarity on names and titles (places, groups, people, news, events), so "Owery" finds Owerri.
 *
 * Who sees what:
 *  - everyone: the Bible, published news, events, About/History/Patron pages, places, interests, albums;
 *  - signed-in: prayer requests (visible, not expired; anonymous ones without a name); group names;
 *  - group messages: only in groups the viewer belongs to (myGroups);
 *  - drafts: only in units the viewer runs; people: admins only, within the units they run.
 */
import { db, schema } from "@/db";
import { sql, type SQL } from "drizzle-orm";
import type { Viewer } from "@/lib/auth";
import type { Unit } from "@/db/schema";
import { getChain, urlFromChain } from "@/lib/units";
import { myGroups, groupName } from "@/lib/groups";
import { BOOK_BY_CODE } from "@/lib/bible/books";
import { parseReference, refUrl } from "@/lib/bible/reference";
import { defaultTranslation } from "@/lib/bible/server";
import { getSettings } from "@/lib/settings";

export const SEARCH_TYPES = ["bible", "news", "events", "pages", "places", "interests", "albums", "groups", "messages", "prayers", "people"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
export const TYPE_LABEL: Record<SearchType, string> = {
  bible: "Bible", news: "News", events: "Events", pages: "Pages", places: "Places", interests: "Interests", albums: "Albums",
  groups: "Groups", messages: "Messages", prayers: "Prayer requests", people: "People",
};
export type Hit = { type: SearchType; id: string; title: string; snippet: string; url: string; meta?: string; rank: number };
export type SearchResult = {
  q: string; used: string; suggestion: string | null; autoCorrected: boolean;
  reference: { label: string; url: string } | null;
  hits: Partial<Record<SearchType, Hit[]>>; total: number; types: SearchType[];
};

const HL = `StartSel=<mark>,StopSel=</mark>,MaxWords=28,MinWords=12,MaxFragments=2,FragmentDelimiter=" … "`;
const strip = (col: SQL) => sql`regexp_replace(coalesce(${col}, ''), '<[^>]+>|[#*_>\`\\[\\]()]', ' ', 'g')`;
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** ts_headline output: escape everything except our own <mark> tags. */
const safeSnippet = (s: string | null) => escHtml(s ?? "").replace(/&lt;mark&gt;/g, "<mark>").replace(/&lt;\/mark&gt;/g, "</mark>");

const rowsOf = <T,>(r: unknown) => r as unknown as T[];

export function typesFor(v: Viewer | null, prayersPublic = false): SearchType[] {
  return SEARCH_TYPES.filter((t) => {
    if (t === "prayers") return !!v || prayersPublic;
    if (t === "messages" || t === "groups") return !!v;
    if (t === "people") return !!v && (v.isSuperAdmin || v.adminPaths.length > 0);
    return true;
  });
}

/** Spelling suggestion for the whole query, word by word, from the public word list. */
export async function suggest(q: string): Promise<string | null> {
  const words = q.toLowerCase().match(/[a-z]+/g) ?? [];
  const check = [...new Set(words.filter((w) => w.length >= 3))].slice(0, 8);
  if (!check.length) return null;
  const known = new Set(rowsOf<{ word: string }>(await db.execute(sql`select word from search_terms where word in ${sql`(${sql.join(check.map((w) => sql`${w}`), sql`, `)})`}`)).map((r) => r.word));
  let changed = false; let out = q;
  for (const w of check) {
    if (known.has(w)) continue;
    const [best] = rowsOf<{ word: string }>(await db.execute(sql`
      select word from search_terms where word % ${w} and similarity(word, ${w}) >= 0.34
      order by levenshtein(word, ${w}) + (1 - similarity(word, ${w})) * 2, ndoc desc limit 1`));
    if (best && best.word !== w) { out = out.replace(new RegExp(`\\b${w}\\b`, "i"), best.word); changed = true; }
  }
  return changed ? out : null;
}

const unitCache = new Map<string, string>();
async function unitUrlById(unitId: string): Promise<string> {
  if (unitCache.has(unitId)) return unitCache.get(unitId)!;
  const [u] = await db.select().from(schema.units).where(sql`${schema.units.id} = ${unitId}`);
  const url = u ? urlFromChain(await getChain(u as Unit)) : "/";
  unitCache.set(unitId, url); return url;
}
const sub = (base: string, rest: string) => `${base === "/" ? "" : base}/${rest}`;

function manageCond(v: Viewer | null, pathCol: SQL): SQL {
  if (!v) return sql`false`;
  if (v.isSuperAdmin) return sql`true`;
  if (!v.adminPaths.length) return sql`false`;
  return sql`(${sql.join(v.adminPaths.map((p) => sql`${pathCol} like ${p + "%"}`), sql` or `)})`;
}

async function searchType(t: SearchType, v: Viewer | null, q: string, limit: number, offset: number): Promise<Hit[]> {
  const tq = sql`websearch_to_tsquery('english', ${q})`;
  const like = `%${q.replace(/[%_\\]/g, "").slice(0, 60)}%`;
  switch (t) {
    case "bible": {
      const tr = await defaultTranslation(); if (!tr) return [];
      const rows = rowsOf<{ book: string; chapter: number; verse: number; verse_end: number | null; s: string; r: number }>(await db.execute(sql`
        select book, chapter, verse, verse_end, ts_headline('english', text, ${tq}, ${HL}) s, ts_rank(search_tsv, ${tq}) r
        from bible_verses where translation = ${tr.code} and search_tsv @@ ${tq} order by r desc, book, chapter, verse limit ${limit} offset ${offset}`));
      return rows.map((r) => {
        const b = BOOK_BY_CODE.get(r.book)!;
        const label = `${b.code === "PSA" ? "Psalm" : b.name} ${r.chapter}:${r.verse}${r.verse_end ? `–${r.verse_end}` : ""}`;
        return { type: t, id: `${r.book}.${r.chapter}.${r.verse}`, title: label, snippet: safeSnippet(r.s), url: refUrl(r.book, r.chapter, r.verse, r.verse_end ?? r.verse), meta: tr.shortName, rank: r.r };
      });
    }
    case "news": {
      const rows = rowsOf<{ id: string; unit_id: string; title: string; status: string; s: string; r: number; at: Date }>(await db.execute(sql`
        select p.id, p.unit_id, p.title, p.status, p.published_at at, ts_headline('english', ${strip(sql`p.body`)}, ${tq}, ${HL}) s,
          ts_rank(p.search_tsv, ${tq}) + similarity(p.title, ${q}) r
        from posts p join units u on u.id = p.unit_id
        where (p.search_tsv @@ ${tq} or p.title % ${q}) and u.status = 'active'
          and (p.status = 'published' or ${manageCond(v, sql`u.path`)})
        order by r desc, p.published_at desc limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.title, snippet: safeSnippet(r.s), url: sub(await unitUrlById(r.unit_id), `news/${r.id}`), meta: r.status === "draft" ? "Draft" : new Date(r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }), rank: r.r })));
    }
    case "events": {
      const rows = rowsOf<{ id: string; unit_id: string; title: string; s: string; r: number; at: Date }>(await db.execute(sql`
        select e.id, e.unit_id, e.title, e.starts_at at, ts_headline('english', coalesce(e.venue, '') || ' ' || ${strip(sql`e.description`)}, ${tq}, ${HL}) s,
          ts_rank(e.search_tsv, ${tq}) + similarity(e.title, ${q}) r
        from events e join units u on u.id = e.unit_id
        where (e.search_tsv @@ ${tq} or e.title % ${q}) and u.status = 'active'
        order by r desc, e.starts_at desc limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.title, snippet: safeSnippet(r.s), url: sub(await unitUrlById(r.unit_id), `events/${r.id}`), meta: new Date(r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }), rank: r.r })));
    }
    case "pages": {
      const rows = rowsOf<{ id: string; unit_id: string; kind: string; title: string; uname: string; s: string; r: number }>(await db.execute(sql`
        select p.id, p.unit_id, p.kind, p.title, u.name uname, ts_headline('english', ${strip(sql`p.body`)}, ${tq}, ${HL}) s, ts_rank(p.search_tsv, ${tq}) r
        from pages p join units u on u.id = p.unit_id where p.search_tsv @@ ${tq} and u.status = 'active'
        order by r desc limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.title, snippet: safeSnippet(r.s), url: sub(await unitUrlById(r.unit_id), r.kind), meta: r.uname, rank: r.r })));
    }
    case "places": {
      const rows = rowsOf<{ id: string; name: string; level: string; patron: string | null; r: number }>(await db.execute(sql`
        select id, name, level, patron, ts_rank(search_tsv, ${tq}) + greatest(similarity(name, ${q}), word_similarity(${q}, name)) r
        from units where status = 'active' and (search_tsv @@ ${tq} or name ilike ${like} or short_name ilike ${like} or ${q} <% name)
        order by r desc, depth limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.name, snippet: escHtml(r.patron ?? ""), url: await unitUrlById(r.id), meta: r.level[0].toUpperCase() + r.level.slice(1), rank: r.r })));
    }
    case "interests": {
      const rows = rowsOf<{ slug: string; id: string; name: string; s: string; r: number }>(await db.execute(sql`
        select id, slug, name, ts_headline('english', summary || ' ' || ${strip(sql`body`)}, ${tq}, ${HL}) s, ts_rank(search_tsv, ${tq}) r
        from interests where enabled and (search_tsv @@ ${tq} or name % ${q}) order by r desc limit ${limit} offset ${offset}`));
      return rows.map((r) => ({ type: t, id: r.id, title: r.name, snippet: safeSnippet(r.s), url: `/interests/${r.slug}`, rank: r.r }));
    }
    case "albums": {
      const rows = rowsOf<{ id: string; unit_id: string; title: string; s: string; r: number }>(await db.execute(sql`
        select a.id, a.unit_id, a.title, ts_headline('english', a.description, ${tq}, ${HL}) s, ts_rank(a.search_tsv, ${tq}) r
        from albums a join units u on u.id = a.unit_id where (a.search_tsv @@ ${tq} or a.title % ${q}) and u.status = 'active'
        order by r desc limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.title, snippet: safeSnippet(r.s), url: sub(await unitUrlById(r.unit_id), `gallery/${r.id}`), rank: r.r })));
    }
    case "groups": {
      if (!v) return [];
      const rows = rowsOf<{ id: string; kind: string; name: string; uname: string; s: string; r: number }>(await db.execute(sql`
        select g.id, g.kind, g.name, u.name uname, ts_headline('english', g.description, ${tq}, ${HL}) s,
          ts_rank(g.search_tsv, ${tq}) + greatest(similarity(g.name, ${q}), similarity(u.name, ${q})) r
        from groups g join units u on u.id = g.unit_id
        where g.archived_at is null and (g.search_tsv @@ ${tq} or g.name % ${q} or (g.kind = 'unit' and (u.name ilike ${like} or u.name % ${q})))
        order by r desc limit ${limit} offset ${offset}`));
      return rows.map((r) => ({ type: t, id: r.id, title: groupName({ kind: r.kind, name: r.name }, { name: r.uname }), snippet: safeSnippet(r.s), url: `/groups/${r.id}`, meta: r.kind === "unit" ? "Unit group" : "Group", rank: r.r }));
    }
    case "messages": {
      if (!v) return [];
      const mine = await myGroups(v);
      if (!mine.length) return [];
      const ids = mine.map((g) => g.id);
      const rows = rowsOf<{ id: string; group_id: string; author: string | null; s: string; r: number; at: Date }>(await db.execute(sql`
        select m.id, m.group_id, us.display_name author, m.created_at at,
          ts_headline('english', regexp_replace(m.body, '<[^>]+>', ' ', 'g'), ${tq}, ${HL}) s, ts_rank(m.search_tsv, ${tq}) r
        from group_messages m left join users us on us.id = m.author_id
        where m.deleted_at is null and m.group_id in ${sql`(${sql.join(ids.map((x) => sql`${x}`), sql`, `)})`} and m.search_tsv @@ ${tq}
        order by r desc, m.created_at desc limit ${limit} offset ${offset}`));
      return rows.map((r) => {
        const g = mine.find((x) => x.id === r.group_id)!;
        return { type: t, id: r.id, title: groupName(g, g.unit), snippet: safeSnippet(r.s), url: `/groups/${r.group_id}?m=${r.id}`, meta: `${r.author ?? "Someone"} · ${new Date(r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}`, rank: r.r };
      });
    }
    case "prayers": {
      // Same rule as the prayer wall: signed-in members, or everyone when the wall is public.
      if (!v && !(await getSettings()).prayerWallPublic) return [];
      const rows = rowsOf<{ id: string; unit_id: string; anonymous: boolean; author: string; uname: string; s: string; r: number }>(await db.execute(sql`
        select p.id, p.unit_id, p.anonymous, us.display_name author, u.name uname, ts_headline('english', p.body, ${tq}, ${HL}) s, ts_rank(p.search_tsv, ${tq}) r
        from prayer_requests p join units u on u.id = p.unit_id join users us on us.id = p.author_id
        where p.status = 'visible' and p.expires_at > now() and p.search_tsv @@ ${tq}
        order by r desc, p.created_at desc limit ${limit} offset ${offset}`));
      return Promise.all(rows.map(async (r) => ({ type: t, id: r.id, title: r.anonymous || !v ? "Prayer request" : `Prayer request from ${r.author}`, snippet: safeSnippet(r.s), url: sub(await unitUrlById(r.unit_id), "prayers"), meta: r.uname, rank: r.r })));
    }
    case "people": {
      if (!v || (!v.isSuperAdmin && !v.adminPaths.length)) return [];
      const scope = v.isSuperAdmin ? sql`true` : sql`exists (select 1 from memberships m join units mu on mu.id = m.unit_id where m.user_id = us.id and m.status = 'approved' and ${manageCond(v, sql`mu.path`)})`;
      const rows = rowsOf<{ id: string; username: string; display_name: string; r: number; unit: string | null }>(await db.execute(sql`
        select us.id, us.username, us.display_name, greatest(similarity(us.display_name, ${q}), similarity(us.username, ${q}), word_similarity(${q}, us.display_name)) r,
          (select mu.name from memberships m join units mu on mu.id = m.unit_id where m.user_id = us.id and m.status = 'approved' order by mu.depth desc limit 1) unit
        from users us where us.status <> 'suspended' and ${scope}
          and (us.display_name ilike ${like} or us.username ilike ${like} or us.display_name % ${q} or ${q} <% us.display_name)
        order by r desc limit ${limit} offset ${offset}`));
      return rows.map((r) => ({ type: t, id: r.id, title: r.display_name, snippet: escHtml(`@${r.username}`), url: v.isSuperAdmin ? `/admin/users?q=${encodeURIComponent(r.username)}` : "/admin", meta: r.unit ?? undefined, rank: r.r }));
    }
  }
}

export async function search(v: Viewer | null, rawQ: string, opts: { type?: SearchType | "all"; limit?: number; offset?: number } = {}): Promise<SearchResult> {
  const q = rawQ.replace(/\s+/g, " ").trim().slice(0, 120);
  const allowed = typesFor(v, (await getSettings()).prayerWallPublic);
  const types = !opts.type || opts.type === "all" ? allowed : allowed.filter((t) => t === opts.type);
  const empty: SearchResult = { q, used: q, suggestion: null, autoCorrected: false, reference: null, hits: {}, total: 0, types: allowed };
  if (q.length < 2) return empty;
  const ref = parseReference(q);
  const reference = ref && ref.segments.length ? { label: ref.label, url: refUrl(ref.book.code, ref.segments[0].c1, ref.segments[0].v2 >= 999 ? undefined : ref.segments[0].v1, ref.segments[0].v2 >= 999 ? undefined : ref.segments[0].c2 === ref.segments[0].c1 ? ref.segments[0].v2 : undefined) } : null;
  const limit = opts.limit ?? (types.length > 1 ? 5 : 20);
  const run = async (query: string) => {
    const hits: Partial<Record<SearchType, Hit[]>> = {};
    let total = 0;
    await Promise.all(types.map(async (t) => { const h = await searchType(t, v, query, limit, opts.offset ?? 0); if (h.length) { hits[t] = h; total += h.length; } }));
    return { hits, total };
  };
  const [first, suggestion] = await Promise.all([run(q), suggest(q)]);
  if (first.total === 0 && suggestion) {
    const second = await run(suggestion);
    if (second.total) return { ...empty, reference, used: suggestion, suggestion, autoCorrected: true, ...second };
    return { ...empty, reference, ...first }; // a suggestion that finds nothing either is not worth showing
  }
  // With results already, only offer "Did you mean" when the corrected query finds clearly more.
  if (suggestion && first.total > 0) {
    const second = await run(suggestion);
    if (second.total <= first.total) return { ...empty, reference, suggestion: null, ...first };
  }
  return { ...empty, reference, suggestion, ...first };
}
