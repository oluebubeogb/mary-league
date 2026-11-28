import { UnitAvatar } from "@/components/ui/Avatar";
import { mediaUrl } from "@/lib/media-url";

const PALETTES = [
  ["#2F62B0", "#5B8FD8"], ["#7A4FB5", "#A783D8"], ["#C9A227", "#E5C766"], ["#1F8A70", "#58B99E"], ["#C2547A", "#E68AAB"], ["#2B7A9E", "#63B3D6"],
];
function hash(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
const initials = (n: string) => n.replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "G";

/** Unit groups wear the unit's emblem; custom groups get a soft two-tone disc with initials. */
export function GroupAvatar({ group, unit, size = 48 }: { group: { id: string; kind: string; name: string; avatarImage?: string | null }; unit: { level: string; name: string; avatarImage?: string | null }; size?: number }) {
  if (group.kind === "unit") return <UnitAvatar unit={unit} size={size} />;
  const url = mediaUrl(group.avatarImage);
  if (url) return <img src={url} alt="" width={size} height={size} className="avatar shrink-0 rounded-2xl object-cover ring-2 ring-white shadow-sm" style={{ width: size, height: size }} />;
  const [a, b] = PALETTES[hash(group.id) % PALETTES.length];
  return (
    <span aria-hidden="true" className="group-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.36), background: `linear-gradient(135deg, ${a}, ${b})` }}>
      {initials(group.name)}
    </span>
  );
}
