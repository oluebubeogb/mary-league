"use client";
import { startTransition, useActionState, useState } from "react";
import { addDialectAction, addLanguageAction, type LangState } from "@/app/actions/rosary";
import { SubmitButton } from "@/components/ActionForm";
import { dialectTag, slugTag, suggestLanguageCode } from "@/lib/languages";
import { Globe, GitBranch, Tag, Languages as LiLanguages, CircleHelp, Plus } from "lucide-react";

interface L { code: string; label: string; name: string; parentCode: string | null; enabled: boolean }

/**
 * Add a language or a dialect. A language that is already here (by name, native name, ISO code
 * or a common alias such as "Ibo") is refused, and the form offers to add it as a dialect instead.
 */
export function LanguageManager({ languages }: { languages: L[] }) {
  const [langState, addLang, langPending] = useActionState<LangState, FormData>(addLanguageAction, null);
  const [dialState, addDial, dialPending] = useActionState<LangState, FormData>(addDialectAction, null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const top = languages.filter((l) => !l.parentCode);
  const [parent, setParent] = useState(top[1]?.code ?? top[0]?.code ?? "");
  const [dialect, setDialect] = useState("");
  const dup = langState?.duplicate;
  const [dupDialect, setDupDialect] = useState("");
  const [seenDup, setSeenDup] = useState<typeof dup>(undefined);
  if (dup !== seenDup) { setSeenDup(dup); setDupDialect(dup && dup.typed.toLowerCase() !== dup.name.toLowerCase() ? dup.typed : ""); }
  const parentName = (c: string) => top.find((t) => t.code === c)?.name ?? c;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={addLang} className="space-y-3 rounded-2xl bg-mist/50 p-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => addLang(fd)); }}>
        <p className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><Globe /></span>Add a language</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label icon-label" htmlFor="ln"><span className="icon-chip" aria-hidden="true"><LiLanguages /></span>Name (in English)</label>
            <input id="ln" name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Efik" className="input" /></div>
          <div><label className="label icon-label" htmlFor="lnn"><span className="icon-chip" aria-hidden="true"><LiLanguages /></span>Name in the language</label>
            <input id="lnn" name="nativeName" placeholder="optional" className="input" /></div>
          <div className="sm:col-span-2"><label className="label icon-label" htmlFor="lc"><span className="icon-chip" aria-hidden="true"><Tag /></span>Tag (ISO code)</label>
            <input id="lc" name="code" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} placeholder={name ? suggestLanguageCode(name) : "filled in for you"} className="input font-mono" />
            <p className="mt-1 text-xs muted">Leave empty and we use the standard code if we know it.</p></div>
        </div>
        {langState?.error && !dup && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{langState.error}</p>}
        {langState?.ok && langState.message && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{langState.message}</p>}
        <SubmitButton busy={langPending}><Plus className="h-4 w-4" aria-hidden="true" />Add language</SubmitButton>
      </form>

      {dup ? (
        <form action={addDial} className="dup-ask space-y-3 rounded-2xl border-2 border-gold/50 bg-[#FFF9EC] p-4" role="alertdialog" aria-labelledby="dup-q" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => addDial(fd)); }}>
          <p id="dup-q" className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><CircleHelp /></span>{dup.name} is already here</p>
          <p className="text-sm">We don&apos;t add a language twice. Is <strong>{dup.typed}</strong> a dialect of {dup.name}? Name the dialect (a town or area) and it will show as <strong>{dup.name} ({dupDialect || "…"})</strong>.</p>
          <input type="hidden" name="parentCode" value={dup.code} />
          <div><label className="label icon-label" htmlFor="dd"><span className="icon-chip" aria-hidden="true"><GitBranch /></span>Dialect of {dup.name}</label>
            <input id="dd" name="dialect" required value={dupDialect} onChange={(e) => setDupDialect(e.target.value)} placeholder="e.g. Umuahia" className="input" /></div>
          <p className="text-xs muted">Tag: <code className="font-mono">{dupDialect ? dialectTag(dup.code, dupDialect) : `${dup.code}-…`}</code></p>
          {dialState?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{dialState.error}</p>}
          {dialState?.ok && dialState.message && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{dialState.message}</p>}
          <SubmitButton busy={dialPending}>Yes, add as a dialect of {dup.name}</SubmitButton>
        </form>
      ) : (
        <form action={addDial} className="space-y-3 rounded-2xl bg-mist/50 p-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => addDial(fd)); }}>
          <p className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><GitBranch /></span>Add a dialect</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label icon-label" htmlFor="dp"><span className="icon-chip" aria-hidden="true"><Globe /></span>Main language</label>
              <select id="dp" name="parentCode" value={parent} onChange={(e) => setParent(e.target.value)} className="input">{top.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></div>
            <div><label className="label icon-label" htmlFor="dn"><span className="icon-chip" aria-hidden="true"><GitBranch /></span>Dialect</label>
              <input id="dn" name="dialect" required value={dialect} onChange={(e) => setDialect(e.target.value)} placeholder="e.g. Umuahia" className="input" /></div>
          </div>
          <p className="text-xs muted">Shows as <strong>{parentName(parent)} ({dialect || "…"})</strong>, tag <code className="font-mono">{dialect && slugTag(dialect) ? dialectTag(parent, dialect) : `${parent}-…`}</code>. It uses {parentName(parent)} texts until you add its own.</p>
          {dialState?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{dialState.error}</p>}
          {dialState?.ok && dialState.message && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{dialState.message}</p>}
          <SubmitButton busy={dialPending}><Plus className="h-4 w-4" aria-hidden="true" />Add dialect</SubmitButton>
        </form>
      )}
    </div>
  );
}
