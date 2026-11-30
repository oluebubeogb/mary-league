import { requireAdminViewer } from "@/lib/admin-page";
import { db, schema } from "@/db";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getRoot } from "@/lib/units";
import { canManageUnit } from "@/lib/permissions";
import { ALL_KEYS } from "@/lib/rosary";
import { getLanguages } from "@/lib/rosary-server";
import { displayName } from "@/lib/languages";
import { LanguageManager } from "./LanguageManager";
import { IconTitle } from "@/components/ui/Label";
import { ActionForm } from "@/components/ActionForm";
import { EditPanel } from "@/components/Edit";
import { saveRosaryTextAction, restoreRosaryVersionAction, reviewAudioAction, requestAiAction, removeAudioAction, toggleLanguageAction } from "@/app/actions/rosary";
import { fmtDate } from "@/lib/format";
import { aiAvailable } from "@/lib/ai";
import Link from "next/link";
import { Heading as LiHeading, AlignLeft as LiAlignLeft, Flower2 as LiFlower2, BookOpen as LiBookOpen, Globe, Mic, MapPin, Eye, EyeOff } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export default async function RosaryAdmin({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const v = await requireAdminViewer("/admin/rosary"); if (!v) return null;
  const root = await getRoot();
  const can = canManageUnit(v, root);
  const { lang: lp } = await searchParams;
  const allLangs = await getLanguages(true);
  const lang = allLangs.some((l) => l.code === lp) ? lp! : "ig";
  const label = (c: string) => { const l = allLangs.find((x) => x.code === c); return l ? displayName(l, allLangs) : c; };
  const texts = await db.select().from(schema.rosaryTexts).where(eq(schema.rosaryTexts.language, lang)).orderBy(desc(schema.rosaryTexts.version));
  const audio = await db.select({ a: schema.rosaryAudio }).from(schema.rosaryAudio).where(and(eq(schema.rosaryAudio.language, lang), isNull(schema.rosaryAudio.unitId))).orderBy(desc(schema.rosaryAudio.createdAt));
  // Recordings she can review: her units and everything below them (national admins also review platform voices).
  const pendingRows = await db.select({ a: schema.rosaryAudio, unit: schema.units }).from(schema.rosaryAudio).leftJoin(schema.units, eq(schema.units.id, schema.rosaryAudio.unitId))
    .where(inArray(schema.rosaryAudio.status, ["pending", "processing"])).orderBy(desc(schema.rosaryAudio.createdAt));
  const pendingAll = pendingRows.filter((r) => canManageUnit(v, r.unit ?? root));
  const unitVoices = (await db.select({ a: schema.rosaryAudio, unit: schema.units }).from(schema.rosaryAudio).innerJoin(schema.units, eq(schema.units.id, schema.rosaryAudio.unitId))
    .where(eq(schema.rosaryAudio.status, "approved")).orderBy(desc(schema.rosaryAudio.createdAt)).limit(400)).filter((r) => canManageUnit(v, r.unit));
  const ai = await aiAvailable();
  const byKey = (k: string) => texts.filter((t) => t.prayerKey === k);
  return (
    <div className="space-y-8">
      <div>
        <PageHeading icon={<LiFlower2 />}>Rosary texts and audio</PageHeading>
        <p className="mt-1 text-sm muted">{can ? "Every save creates a new version; nothing is lost. Mark a text as reviewed once a fluent speaker or priest has checked it." : "National admins edit the prayers and languages. You review recordings made for your units and the units below them."}</p>
      </div>
      {can && (
        <section className="card p-5" aria-labelledby="langs">
          <IconTitle id="langs" icon={<Globe />} className="text-xl">Languages and dialects</IconTitle>
          <ul className="mt-3 flex flex-wrap gap-2">
            {allLangs.map((l) => (
              <li key={l.code} className={`chip gap-2 py-1.5 ${l.parentCode ? "bg-mist" : ""} ${l.enabled ? "" : "opacity-60"}`}>
                <span>{displayName(l, allLangs)}</span><code className="font-mono text-[11px] text-navy/60">{l.code}</code>
                {l.code !== "en" && <form action={toggleLanguageAction}><input type="hidden" name="code" value={l.code} /><button className="grid place-items-center text-marian" aria-label={l.enabled ? `Hide ${l.name}` : `Show ${l.name}`} title={l.enabled ? "Hide from the rosary" : "Show on the rosary"}>{l.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}</button></form>}
              </li>
            ))}
          </ul>
          <div className="mt-4"><LanguageManager languages={allLangs.map((l) => ({ code: l.code, name: l.name, label: displayName(l, allLangs), parentCode: l.parentCode, enabled: l.enabled }))} /></div>
        </section>
      )}
      {pendingAll.length > 0 && (
        <section className="card p-5">
          <IconTitle icon={<Mic />} className="text-xl">Recordings to review ({pendingAll.length})</IconTitle>
          <ul className="mt-3 space-y-3">
            {pendingAll.map(({ a, unit }) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold">{label(a.language)} · {a.prayerKey}</span>
                <span className="chip"><MapPin className="h-3 w-3" aria-hidden="true" />{unit?.name ?? "Everyone (national)"}</span>
                <span className="text-xs muted">{a.source === "tts" ? "Computer voice" : `Voice: ${a.voiceCredit}`} · {fmtDate(a.createdAt)}</span>
                {a.status === "processing" ? <span className="chip">Processing…</span> : <audio controls preload="none" src={`/media/${a.key}.m4a`} className="h-9" />}
                <form action={reviewAudioAction} className="ml-auto flex gap-1"><input type="hidden" name="id" value={a.id} />
                  <button name="decision" value="approve" className="btn-primary btn-sm" disabled={a.status === "processing"}>Approve</button><button name="decision" value="reject" className="btn-danger btn-sm">Reject</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {unitVoices.length > 0 && (
        <details className="card p-5">
          <summary className="cursor-pointer icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><MapPin /></span>Voices recorded for units ({unitVoices.length})</summary>
          <ul className="mt-3 space-y-2">
            {unitVoices.map(({ a, unit }) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{unit.name}</span><span className="muted">· {label(a.language)} · {a.prayerKey} · {a.voiceCredit}</span>
                <audio controls preload="none" src={`/media/${a.key}.m4a`} className="h-8" />
                <form action={removeAudioAction} className="ml-auto"><input type="hidden" name="id" value={a.id} /><button className="btn-ghost btn-sm">Remove</button></form>
              </li>
            ))}
          </ul>
        </details>
      )}
      <nav className="flex flex-wrap gap-2" aria-label="Language">{allLangs.map((l) => <Link key={l.code} href={`/admin/rosary?lang=${l.code}`} aria-current={l.code === lang ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-bold no-underline ${l.code === lang ? "bg-marian text-white" : "bg-mist text-navy"}`}>{displayName(l, allLangs)}</Link>)}</nav>
      {can && (
        <div className="flex flex-wrap gap-2">
          <ActionForm action={requestAiAction} submit="Generate computer voice for missing clips" submitClass="btn-soft btn-sm" className="flex flex-col gap-2"><input type="hidden" name="kind" value="tts" /><input type="hidden" name="language" value={lang} /></ActionForm>
          {lang !== "en" && <ActionForm action={requestAiAction} submit="AI translation drafts from English (all prayers)" submitClass="btn-soft btn-sm" className="flex flex-col gap-2"><input type="hidden" name="kind" value="translate" /><input type="hidden" name="language" value={lang} /></ActionForm>}
          {!ai && <p className="self-center text-xs muted">AI is not available (token, switch or budget).</p>}
        </div>
      )}
      <ul className="space-y-3">
        {ALL_KEYS.map((k) => {
          const versions = byKey(k); const cur = versions[0];
          const clips = audio.filter((x) => x.a.prayerKey === k);
          const approved = clips.find((x) => x.a.status === "approved");
          return (
            <li key={k} className="card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{cur?.title ?? k}</span><span className="text-xs muted font-mono">{k}</span>
                {cur?.isDraft ? <span className="chip-warn">Draft</span> : <span className="chip bg-green-100 text-green-900">Reviewed</span>}
                {cur?.source?.startsWith("English placeholder") && <span className="chip bg-red-100 text-red-900">Needs translation</span>}
                <span className="chip">{approved ? (approved.a.source === "tts" ? "Computer voice" : `Voice: ${approved.a.voiceCredit}`) : "No audio"}</span>
                <span className="ml-auto text-xs muted">v{cur?.version}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-navy/80">{cur?.text}</p>
              {can && (
                <EditPanel label="Edit text" className="mt-3">
                  <ActionForm action={saveRosaryTextAction}>
                    <input type="hidden" name="language" value={lang} /><input type="hidden" name="prayerKey" value={k} />
                    <div><label className="label icon-label" htmlFor={`t-${k}`}><span className="icon-chip" aria-hidden="true"><LiHeading /></span>Title</label><input id={`t-${k}`} name="title" defaultValue={cur?.title} className="input" /></div>
                    <div><label className="label icon-label" htmlFor={`x-${k}`}><span className="icon-chip" aria-hidden="true"><LiAlignLeft /></span>Text</label><textarea id={`x-${k}`} name="text" rows={6} defaultValue={cur?.text} className="input font-serif text-lg" /></div>
                    {k.startsWith("mystery_") && <div><label className="label icon-label" htmlFor={`m-${k}`}><span className="icon-chip" aria-hidden="true"><LiFlower2 /></span>Meditation</label><textarea id={`m-${k}`} name="meditation" rows={2} defaultValue={cur?.meditation ?? ""} className="input" /></div>}
                    <div><label className="label icon-label" htmlFor={`s-${k}`}><span className="icon-chip" aria-hidden="true"><LiBookOpen /></span>Source</label><input id={`s-${k}`} name="source" defaultValue={cur?.source ?? ""} className="input text-sm" /></div>
                    <label className="flex items-center gap-2"><input type="checkbox" name="reviewed" defaultChecked={cur ? !cur.isDraft : false} /> Reviewed by a fluent speaker or priest</label>
                  </ActionForm>
                  {lang !== "en" && <ActionForm action={requestAiAction} submit="Ask AI for a fresh draft of this prayer" submitClass="btn-ghost btn-sm" className="mt-2"><input type="hidden" name="kind" value="translate" /><input type="hidden" name="language" value={lang} /><input type="hidden" name="prayerKey" value={k} /></ActionForm>}
                  {versions.length > 1 && (
                    <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">Version history ({versions.length})</summary>
                      <ul className="mt-2 space-y-2">{versions.map((t) => <li key={t.id} className="rounded-xl bg-white p-3 text-sm"><div className="flex items-center gap-2"><strong>v{t.version}</strong><span className="muted">{fmtDate(t.createdAt)} · {t.source}</span>
                        {t.id !== cur.id && <form action={restoreRosaryVersionAction} className="ml-auto"><input type="hidden" name="id" value={t.id} /><button className="btn-ghost btn-sm">Restore</button></form>}</div><p className="mt-1 whitespace-pre-line text-navy/80">{t.text}</p></li>)}</ul>
                    </details>
                  )}
                </EditPanel>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
