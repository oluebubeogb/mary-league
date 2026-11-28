"use client";
import { useEffect, useState } from "react";
import { HandHeart as LiHandHeart } from "lucide-react";

/** Textarea that keeps a local draft, so an intention typed offline isn't lost. */
export function PrayerDraft() {
  const [v, setV] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the draft from localStorage after mount
  useEffect(() => { setV(localStorage.getItem("mlg-prayer-draft") ?? ""); }, []);
  return (
    <div>
      <label className="label icon-label" htmlFor="pr-body"><span className="icon-chip" aria-hidden="true"><LiHandHeart /></span>Your intention</label>
      <textarea id="pr-body" name="body" rows={4} maxLength={1000} required value={v}
        onChange={(e) => { setV(e.target.value); localStorage.setItem("mlg-prayer-draft", e.target.value); }}
        onBlur={(e) => { if (!e.target.form) return; e.target.form.addEventListener("submit", () => localStorage.removeItem("mlg-prayer-draft"), { once: true }); }}
        className="input" placeholder="Please pray for…" />
      <p className="mt-1 text-xs muted">Saved on this phone as you type, even offline.</p>
    </div>
  );
}
