import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { spGet } from "./ctx";
import { newsForUnit, sectionUrl, urlsForUnits, interestsList } from "@/lib/content";
import { renderMarkdown, excerpt } from "@/lib/markdown";
import { mediaUrl } from "@/lib/storage";
import { fmtDate } from "@/lib/format";
import { Empty } from "./Shell";
import { Comments } from "./Comments";
import { ActionForm } from "@/components/ActionForm";
import { MarkdownField, ImageField } from "@/components/fields";
import { savePostAction, deletePostAction } from "@/app/actions/content";

import type { Post } from "@/db/schema";
import { Heading as LiHeading, LayoutList as LiLayoutList, Sparkles as LiSparkles } from "lucide-react";

export async function NewsList({ ctx }: { ctx: Ctx }) {
  const { unit, url, canManage, sp } = ctx;
  const below = spGet(sp, "below") === "1";
  const rows = await newsForUnit(unit, { includeBelow: below, limit: 60, drafts: canManage });
  const urls = await urlsForUnits(rows.map((r) => r.unit));
  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="section-title">News and announcements</h1>
        <div className="flex gap-2">
          <Link href={below ? sectionUrl(url, "news") : `${sectionUrl(url, "news")}?below=1`} className="btn-soft btn-sm">{below ? "Only this level" : "Include levels below"}</Link>
          <a href={`/api/feed/${unit.id}/rss`} className="btn-ghost btn-sm">RSS</a>
          {canManage && <Link href={`${sectionUrl(url, "news")}/new`} className="btn-primary btn-sm">+ New post</Link>}
        </div>
      </div>
      {rows.length ? (
        <ul className="mt-6 space-y-4">
          {rows.map(({ post, unit: pu }) => (
            <li key={post.id}>
              <Link href={`${sectionUrl(urls[pu.id], "news")}/${post.id}`} className="card flex gap-4 overflow-hidden p-0 no-underline hover:border-marian">
                {post.coverImage && <img src={mediaUrl(post.coverImage)!} alt="" loading="lazy" className="hidden w-48 shrink-0 object-cover sm:block" />}
                <div className="p-4">
                  <div className="flex flex-wrap gap-1.5">
                    {post.kind === "announcement" && <span className="chip-gold">Announcement</span>}
                    {post.status === "draft" && <span className="chip-warn">Draft</span>}
                    {pu.id !== unit.id && <span className="chip">{pu.name}</span>}
                  </div>
                  <h2 className="mt-1 text-xl font-semibold text-navy">{post.title}</h2>
                  <p className="text-sm muted">{fmtDate(post.publishedAt)}</p>
                  <p className="mt-1 text-navy/80">{excerpt(post.body, 200)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : <div className="mt-6"><Empty>No news yet.</Empty></div>}
    </div>
  );
}

export async function PostForm({ ctx, post }: { ctx: Ctx; post?: Post }) {
  const interests = await interestsList();
  return (
    <div className="container-page max-w-3xl py-8">
      <h1 className="section-title">{post ? "Edit post" : `New post for ${ctx.unit.name}`}</h1>
      <ActionForm action={savePostAction} className="mt-6 space-y-4" submit={post ? "Save changes" : "Publish"}>
        <input type="hidden" name="unitId" value={ctx.unit.id} />{post && <input type="hidden" name="id" value={post.id} />}
        <div><label className="label icon-label" htmlFor="p-title"><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id="p-title" name="title" required defaultValue={post?.title} className="input" /></div>
        <MarkdownField name="body" defaultValue={post?.body ?? ""} rows={12} />
        <ImageField name="cover" label="Cover picture" current={mediaUrl(post?.coverImage)} removeName="removeCover" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label icon-label" htmlFor="p-kind"><span className="icon-chip" aria-hidden="true"><LiLayoutList /></span>Type</label><select id="p-kind" name="kind" defaultValue={post?.kind ?? "news"} className="input"><option value="news">News</option><option value="announcement">Announcement</option></select></div>
          <div><label className="label icon-label" htmlFor="p-int"><span className="icon-chip" aria-hidden="true"><LiSparkles /></span>Interest (optional)</label><select id="p-int" name="interestId" defaultValue={post?.interestId ?? ""} className="input"><option value="">None</option>{interests.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
        </div>
        <label className="flex items-start gap-2"><input type="checkbox" name="cascadeDown" defaultChecked={post?.cascadeDown} className="mt-1.5" /> <span>Also show on every page below {ctx.unit.name} (cascade down)</span></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="draft" defaultChecked={post?.status === "draft"} /> Save as draft (only admins see it)</label>
      </ActionForm>
    </div>
  );
}

export async function NewsDetail({ ctx, id }: { ctx: Ctx; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [post] = await db.select().from(schema.posts).where(and(eq(schema.posts.id, id), eq(schema.posts.unitId, ctx.unit.id)));
  if (!post) {
    // Cascaded post opened under a lower unit: send to its home.
    notFound();
  }
  if (post.status === "draft" && !ctx.canManage) notFound();
  const [author] = post.authorId ? await db.select({ displayName: schema.users.displayName }).from(schema.users).where(eq(schema.users.id, post.authorId)) : [];
  if (ctx.rest[1] === "edit" && ctx.canManage) return <PostForm ctx={ctx} post={post} />;
  return (
    <article className="container-page max-w-3xl py-8">
      <Link href={sectionUrl(ctx.url, "news")} className="text-sm font-semibold">← All news</Link>
      <div className="mt-3 flex flex-wrap gap-1.5">{post.kind === "announcement" && <span className="chip-gold">Announcement</span>}{post.status === "draft" && <span className="chip-warn">Draft</span>}</div>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{post.title}</h1>
      <p className="mt-2 text-sm muted">{fmtDate(post.publishedAt)}{author ? ` · ${author.displayName}` : ""} · {ctx.unit.name}</p>
      {post.coverImage && <img src={mediaUrl(post.coverImage)!} alt="" className="mt-6 w-full rounded-2xl" />}
      <div className="prose-mlg mt-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body) }} />
      {ctx.canManage && (
        <div className="mt-8 flex gap-2">
          <Link href={`${sectionUrl(ctx.url, "news")}/${post.id}/edit`} className="btn-soft btn-sm">Edit post</Link>
          <form action={deletePostAction}><input type="hidden" name="unitId" value={ctx.unit.id} /><input type="hidden" name="id" value={post.id} /><button className="btn-danger btn-sm">Delete</button></form>
        </div>
      )}
      <Comments targetType="post" targetId={post.id} viewer={ctx.viewer} />
    </article>
  );
}

