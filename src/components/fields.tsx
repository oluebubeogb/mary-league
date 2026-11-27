"use client";
import { useRef, useState } from "react";
import { marked } from "marked";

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
        <label className="label" htmlFor={`f-${name}`}>{label}</label>
        <div className="flex gap-1" role="toolbar" aria-label="Formatting">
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
      <span className="label">{label}</span>
      <div className="flex items-center gap-3">
        {src && <img src={src} alt="" className="h-16 w-16 rounded-xl object-cover" />}
        <input type="file" name={name} accept="image/*" className="text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) setSrc(URL.createObjectURL(f)); }} />
      </div>
      {removeName && current && <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" name={removeName} /> Remove current image</label>}
      <p className="mt-1 text-xs muted">Location data is removed automatically. Only upload photos you have consent to share.</p>
    </div>
  );
}
