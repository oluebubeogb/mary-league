"use client";
import { useRef, useState } from "react";
import { RichTextField } from "./RichText";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import { UserAvatar } from "./ui/Avatar";


/** Every long text on the site uses the rich text editor (kept under the old name for existing forms). */
export function MarkdownField({ name, defaultValue = "", rows = 10, label = "Text" }: { name: string; defaultValue?: string; rows?: number; label?: string }) {
  return <RichTextField name={name} defaultValue={defaultValue} label={label} minRows={Math.max(6, Math.min(rows, 14))} />;
}

export function ImageField({ name, label = "Image", current, removeName }: { name: string; label?: string; current?: string | null; removeName?: string }) {
  const [src, setSrc] = useState<string | null>(current ?? null);
  return (
    <div className="min-w-0">
      <span className="label icon-label"><span className="icon-chip" aria-hidden="true"><ImagePlus /></span>{label}</span>
      <div className="flex min-w-0 items-center gap-3">
        {src && <img src={src} alt="" className="fade-in h-16 w-16 shrink-0 rounded-xl object-cover shadow-sm" />}
        <input type="file" name={name} accept="image/*" className="file-input min-w-0 flex-1 text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) setSrc(URL.createObjectURL(f)); }} />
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
