"use client";
import { useRef, useState } from "react";
import { marked } from "marked";
import { Camera, ImagePlus, Trash2, PenLine } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { UserAvatar } from "./ui/Avatar";


export function MarkdownField({ name, defaultValue = "", rows = 10, label = "Text" }: { name: string; defaultValue?: string; rows?: number; label?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const wrap = (before: string, after = before, placeholder = "text") => {
    const el = ta.current; if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const sel = value.slice(s, e) || placeholder;
    const next = value.slice(0, s) + before + sel + after + value.slice(e);
    setValue(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, s + before.length + sel.length); });
  };
  const tools: [string, () => void, string][] = [
    ["B", () => wrap("**"), "Bold"], ["I", () => wrap("*"), "Italic"], ["H", () => wrap("\n## ", "\n", "Heading"), "Heading"],
    ["•", () => wrap("\n- ", "", "List item"), "List"], ["🔗", () => wrap("[", "](https://)", "link text"), "Link"], ["❝", () => wrap("\n> ", "", "Quote"), "Quote"],
  ];
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label className="label icon-label" htmlFor={`f-${name}`}><span className="icon-chip" aria-hidden="true"><PenLine /></span>{label}</label>
        <div className="flex gap-1" role="toolbar" aria-label="Formatting">
          {/* eslint-disable-next-line react-hooks/refs -- the ref is only read inside click handlers */}
          {tools.map(([t, fn, title]) => <button key={title} type="button" title={title} aria-label={title} onClick={fn} className="h-8 min-w-8 rounded-lg bg-mist px-2 text-sm font-bold text-navy hover:bg-powder">{t}</button>)}
          <button type="button" onClick={() => setPreview((p) => !p)} className="h-8 rounded-lg bg-mist px-2 text-xs font-semibold text-marian hover:bg-powder">{preview ? "Edit" : "Preview"}</button>
        </div>
      </div>
      {preview ? (
        <div className="prose-mlg min-h-32 rounded-xl border border-sky bg-white p-3" dangerouslySetInnerHTML={{ __html: marked.parse(value, { async: false }) as string }} />
      ) : null}
      <textarea ref={ta} id={`f-${name}`} name={name} rows={rows} value={value} onChange={(e) => setValue(e.target.value)} className={`input font-mono text-[15px] ${preview ? "hidden" : ""}`} />
      <p className="mt-1 text-xs muted">Formatting: **bold**, *italic*, ## heading, - list, [link](https://…)</p>
    </div>
  );
}

export function ImageField({ name, label = "Image", current, removeName }: { name: string; label?: string; current?: string | null; removeName?: string }) {
  const [src, setSrc] = useState<string | null>(current ?? null);
  return (
    <div>
      <span className="label icon-label"><span className="icon-chip" aria-hidden="true"><ImagePlus /></span>{label}</span>
      <div className="flex items-center gap-3">
        {src && <img src={src} alt="" className="fade-in h-16 w-16 rounded-xl object-cover shadow-sm" />}
        <input type="file" name={name} accept="image/*" className="file-input text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) setSrc(URL.createObjectURL(f)); }} />
      </div>
      {removeName && current && <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name={removeName} /> Remove current image</label>}
      <p className="mt-1 text-xs muted">Location data is removed automatically. Only upload photos you have consent to share.</p>
    </div>
  );
}

/**
 * Round profile-picture picker with a live preview. `current` is a media key or URL.
 * `fallback` is shown when there is no picture (e.g. a church emblem); otherwise initials of fallbackName.
 */
export function AvatarField({ name, removeName, current, label = "Profile picture", fallbackName = "?", fallback, help }: {
  name: string; removeName?: string; current?: string | null; label?: string; fallbackName?: string; fallback?: React.ReactNode; help?: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = remove ? null : preview ?? mediaUrl(current);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" onClick={() => inputRef.current?.click()} className="avatar-pick group relative rounded-full" aria-label={`Choose ${label.toLowerCase()}`}>
        {shown ? <img src={shown} alt="" className="fade-in h-20 w-20 rounded-full object-cover ring-4 ring-white shadow-md" /> : fallback ? <span className="block">{fallback}</span> : <UserAvatar name={fallbackName} size={80} className="shadow-md" />}
        <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-marian text-white shadow-md ring-2 ring-white transition-transform group-hover:scale-110" aria-hidden="true"><Camera className="h-4 w-4" /></span>
      </button>
      <div className="min-w-0 flex-1">
        <span className="label icon-label"><span className="icon-chip" aria-hidden="true"><Camera /></span>{label}</span>
        <input ref={inputRef} type="file" name={name} accept="image/*" className="file-input text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPreview(URL.createObjectURL(f)); setRemove(false); } }} />
        {removeName && current && (
          <label className="mt-2 flex items-center gap-2 text-sm text-red-700"><input type="checkbox" name={removeName} checked={remove} onChange={(e) => setRemove(e.target.checked)} /><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove picture</label>
        )}
        <p className="mt-1 text-xs muted">{help ?? "A square photo works best. We crop it into a circle and remove location data."}</p>
      </div>
    </div>
  );
}
