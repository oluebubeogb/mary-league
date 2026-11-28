"use client";
import { Music, Crown, Tent, HandHeart, Users } from "lucide-react";

const ICONS = { music: Music, crown: Crown, tent: Tent, heart: HandHeart, users: Users };

/** Quick-fill chips under the group name field. */
export function NameSuggest({ target, items }: { target: string; items: { label: string; icon: keyof typeof ICONS }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map(({ label, icon }) => { const Icon = ICONS[icon]; return (
        <button key={label} type="button" className="suggest-chip" onClick={() => {
          const el = document.getElementById(target) as HTMLInputElement | null;
          const unit = document.getElementById("unitId") as HTMLSelectElement | null;
          const unitName = unit?.selectedOptions[0]?.textContent?.trim() ?? "";
          if (el) { el.value = unitName ? `${unitName.replace(/ (Parish|Diocese|Province|Deanery)$/i, "")} ${label}` : label; el.focus(); }
        }}><Icon aria-hidden="true" />{label}</button>
      ); })}
    </div>
  );
}
