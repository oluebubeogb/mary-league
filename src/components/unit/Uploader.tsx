"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Uploads photos one by one (works on slow connections) to /api/photos. */
export function Uploader({ albumId, isAdmin }: { albumId: string; isAdmin: boolean }) {
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  async function go() {
    setError(null);
    let done = 0;
    for (const f of files) {
      setProgress(`Uploading ${done + 1} of ${files.length}…`);
      const fd = new FormData();
      fd.append("albumId", albumId); fd.append("consent", consent ? "1" : "0"); fd.append("file", f);
      const r = await fetch("/api/photos", { method: "POST", body: fd });
      if (!r.ok) { const j = await r.json().catch(() => ({})); setError(j.error ?? `Upload failed (${r.status})`); break; }
      done++;
    }
    setProgress(done ? `${done} photo(s) uploaded${isAdmin ? "" : " and sent to the admins for review"}. Processing…` : null);
    setFiles([]);
    setTimeout(() => router.refresh(), 1500);
  }
  return (
    <div className="space-y-3">
      <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="text-sm" aria-label="Choose photos" />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
        <span>I confirm everyone clearly shown in these photos (and a parent, for children) agreed to them being shared here. I won&apos;t tag names on faces.</span></label>
      <button type="button" className="btn-primary btn-sm" disabled={!files.length || !consent || !!progress?.startsWith("Uploading")} onClick={go}>
        {isAdmin ? "Upload" : "Suggest"} {files.length ? `${files.length} photo(s)` : "photos"}
      </button>
      {progress && <p role="status" className="text-sm text-green-800">{progress}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
