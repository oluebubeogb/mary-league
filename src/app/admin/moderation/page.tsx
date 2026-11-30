import { requireAdminViewer } from "@/lib/admin-page";
import Link from "next/link";
import { db, schema } from "@/db";
import { and, desc, eq, inArray, or, gt } from "drizzle-orm";
import { subtreeCond } from "@/lib/admin-scope";
import { moderateAction } from "@/app/actions/community";
import { reviewPhotoAction } from "@/app/actions/content";
import { timeAgo } from "@/lib/format";
import { ShieldAlert } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

function Flags({ flags }: { flags: string[] }) {
  return <span className="flex flex-wrap gap-1">{flags.map((f) => <span key={f} className={f === "wellbeing" ? "chip bg-red-100 text-red-900" : "chip-warn"}>{f}</span>)}</span>;
}

export default async function Moderation() {
  const v = await requireAdminViewer("/admin/moderation"); if (!v) return null;
  const scope = subtreeCond(v);
  const [comments, prayers, photos] = await Promise.all([
    db.select({ c: schema.comments, unit: schema.units, author: schema.users.displayName }).from(schema.comments).innerJoin(schema.units, eq(schema.units.id, schema.comments.unitId)).innerJoin(schema.users, eq(schema.users.id, schema.comments.authorId))
      .where(and(or(inArray(schema.comments.status, ["held", "checking"]), and(eq(schema.comments.status, "visible"), gt(schema.comments.reportCount, 0))), scope)).orderBy(desc(schema.comments.createdAt)).limit(100),
    db.select({ p: schema.prayerRequests, unit: schema.units, author: schema.users.displayName }).from(schema.prayerRequests).innerJoin(schema.units, eq(schema.units.id, schema.prayerRequests.unitId)).innerJoin(schema.users, eq(schema.users.id, schema.prayerRequests.authorId))
      .where(and(or(inArray(schema.prayerRequests.status, ["held", "checking"]), and(eq(schema.prayerRequests.status, "visible"), gt(schema.prayerRequests.reportCount, 0))), scope)).orderBy(desc(schema.prayerRequests.wellbeingFlag), desc(schema.prayerRequests.createdAt)).limit(100),
    db.select({ ph: schema.photos, unit: schema.units }).from(schema.photos).innerJoin(schema.units, eq(schema.units.id, schema.photos.unitId)).where(and(eq(schema.photos.status, "pending"), scope)).limit(60),
  ]);
  return (
    <div className="space-y-10">
      <div>
        <PageHeading icon={<ShieldAlert />}>Moderation</PageHeading>
        <p className="mt-1 text-sm muted">Items from under-18s, anything flagged by keywords or AI, and anything reported three times wait here. A wellbeing flag also alerts the unit&apos;s linked chaplain and matron: please follow up kindly, in person where possible.</p>
      </div>
      <section>
        <h2 className="font-serif text-xl font-semibold">Prayer requests ({prayers.length})</h2>
        <ul className="mt-3 space-y-3">
          {prayers.map(({ p, unit, author }) => (
            <li key={p.id} className={`card p-4 ${p.wellbeingFlag ? "border-red-300" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{author}</span><span className="muted">{unit.name} · {timeAgo(p.createdAt)} · {p.visibility}</span><Flags flags={p.flags} />{p.reportCount > 0 && <span className="chip-warn">{p.reportCount} reports</span>}</div>
              <p className="mt-2 whitespace-pre-line">{p.body}</p>
              <form action={moderateAction} className="mt-3 flex gap-2"><input type="hidden" name="type" value="prayer" /><input type="hidden" name="id" value={p.id} />
                <button name="decision" value="approve" className="btn-primary btn-sm">Publish</button><button name="decision" value="remove" className="btn-danger btn-sm">Remove</button></form>
            </li>
          ))}
          {!prayers.length && <li className="text-sm muted">Nothing waiting.</li>}
        </ul>
      </section>
      <section>
        <h2 className="font-serif text-xl font-semibold">Comments ({comments.length})</h2>
        <ul className="mt-3 space-y-3">
          {comments.map(({ c, unit, author }) => (
            <li key={c.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{author}</span><span className="muted">{unit.name} · on a {c.targetType} · {timeAgo(c.createdAt)}</span><Flags flags={c.flags} />{c.status === "checking" && <span className="chip">AI check running</span>}</div>
              <p className="mt-2 whitespace-pre-line">{c.body}</p>
              <form action={moderateAction} className="mt-3 flex gap-2"><input type="hidden" name="type" value="comment" /><input type="hidden" name="id" value={c.id} />
                <button name="decision" value="approve" className="btn-primary btn-sm">Publish</button><button name="decision" value="remove" className="btn-danger btn-sm">Remove</button></form>
            </li>
          ))}
          {!comments.length && <li className="text-sm muted">Nothing waiting.</li>}
        </ul>
      </section>
      <section>
        <h2 className="font-serif text-xl font-semibold">Suggested photos ({photos.length})</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map(({ ph, unit }) => (
            <li key={ph.id} className="card overflow-hidden">
              <img src={`/media/${ph.key}-sm.webp`} alt={ph.altText} className="aspect-square w-full object-cover" />
              <p className="px-2 pt-1 text-xs muted">{unit.name}</p>
              <form action={reviewPhotoAction} className="flex gap-1 p-2"><input type="hidden" name="photoId" value={ph.id} />
                <button name="decision" value="approve" className="btn-primary btn-sm flex-1">Publish</button><button name="decision" value="reject" className="btn-danger btn-sm">✕</button></form>
            </li>
          ))}
        </ul>
        {!photos.length && <p className="text-sm muted">Nothing waiting.</p>}
      </section>
      <p className="text-xs muted">Need the keyword list? <Link href="/admin/settings">Settings</Link> (super-admin).</p>
    </div>
  );
}
