import { commentsFor } from "@/lib/content";
import { canContribute } from "@/lib/permissions";
import type { Viewer } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { addCommentAction, reportAction } from "@/app/actions/community";
import { timeAgo } from "@/lib/format";
import Link from "next/link";

export async function Comments({ targetType, targetId, viewer }: { targetType: "post" | "event" | "album"; targetId: string; viewer: Viewer | null }) {
  const rows = await commentsFor(targetType, targetId, viewer?.id ?? null);
  return (
    <section aria-labelledby="comments-h" className="mt-10">
      <h2 id="comments-h" className="font-serif text-2xl font-semibold">Comments {rows.length ? <span className="text-base muted">({rows.filter((r) => r.c.status === "visible").length})</span> : null}</h2>
      <ul className="mt-4 space-y-3">
        {rows.map(({ c, author }) => (
          <li key={c.id} className="rounded-2xl bg-mist/60 p-4">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-bold">{author.displayName}</span><span className="muted">· {timeAgo(c.createdAt)}</span>
              {c.status !== "visible" && <span className="chip-warn">Waiting for review</span>}
            </div>
            <p className="mt-1 whitespace-pre-line">{c.body}</p>
            {viewer && c.authorId !== viewer.id && c.status === "visible" && (
              <details className="mt-1 text-xs"><summary className="cursor-pointer muted">Report</summary>
                <ActionForm action={reportAction} submit="Send report" submitClass="btn-soft btn-sm" className="mt-2 flex flex-wrap gap-2">
                  <input type="hidden" name="targetType" value="comment" /><input type="hidden" name="targetId" value={c.id} />
                  <input name="reason" className="input max-w-xs py-1.5 text-sm" placeholder="What's wrong? (optional)" />
                </ActionForm>
              </details>
            )}
          </li>
        ))}
      </ul>
      {canContribute(viewer?.user ?? null) ? (
        <ActionForm action={addCommentAction} submit="Post comment" resetOnSuccess className="mt-4 space-y-2">
          <input type="hidden" name="targetType" value={targetType} /><input type="hidden" name="targetId" value={targetId} />
          <label htmlFor="comment-body" className="sr-only">Your comment</label>
          <textarea id="comment-body" name="body" rows={3} maxLength={1500} required className="input" placeholder="Write something kind…" />
          <p className="text-xs muted">Comments are checked before they appear. Please don&apos;t share phone numbers or addresses.</p>
        </ActionForm>
      ) : viewer ? (
        <p className="mt-4 text-sm muted">You can comment once your parish admin approves your membership.</p>
      ) : (
        <p className="mt-4 text-sm muted"><Link href="/login">Sign in</Link> or <Link href="/signup">join</Link> to comment.</p>
      )}
    </section>
  );
}
