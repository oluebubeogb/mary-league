import { mediaUrl } from "@/lib/media-url";
import { CathedralIcon, ChapelIcon, ChurchIcon } from "./church-icons";

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?";

/** A person's round picture, or her initials on a soft blue disc. */
export function UserAvatar({ src, name, size = 36, className = "" }: { src?: string | null; name: string; size?: number; className?: string }) {
  const url = mediaUrl(src);
  const style = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.4)) };
  if (url) return <img src={url} alt="" width={size} height={size} loading="lazy" style={style} className={`avatar shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} />;
  return (
    <span aria-hidden="true" style={style} className={`avatar grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-powder to-mist font-bold text-marian ring-2 ring-white ${className}`}>
      {initials(name)}
    </span>
  );
}

type UnitLike = { level: string; name: string; avatarImage?: string | null };

const LEVEL_STYLE: Record<string, { bg: string; fg: string; Icon: typeof CathedralIcon; scale: number }> = {
  national: { bg: "from-marian to-marian-dark", fg: "text-white", Icon: CathedralIcon, scale: 0.62 },
  province: { bg: "from-[#3E74C4] to-marian", fg: "text-white", Icon: CathedralIcon, scale: 0.6 },
  diocese: { bg: "from-powder to-sky", fg: "text-marian-dark", Icon: CathedralIcon, scale: 0.6 },
  deanery: { bg: "from-mist to-powder", fg: "text-marian", Icon: ChurchIcon, scale: 0.58 },
  parish: { bg: "from-[#FFF7E6] to-[#F3E3B5]", fg: "text-[#8a6d12]", Icon: ChurchIcon, scale: 0.58 },
  station: { bg: "from-[#F1F7FF] to-mist", fg: "text-marian/80", Icon: ChapelIcon, scale: 0.54 },
};

/** A parish, diocese or other unit: its own picture, or an emblem that varies by level. */
export function UnitAvatar({ unit, size = 44, className = "" }: { unit: UnitLike; size?: number; className?: string }) {
  const url = mediaUrl(unit.avatarImage);
  const style = { width: size, height: size };
  if (url) return <img src={url} alt="" width={size} height={size} loading="lazy" style={style} className={`avatar shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm ${className}`} />;
  const s = LEVEL_STYLE[unit.level] ?? LEVEL_STYLE.parish;
  return (
    <span aria-hidden="true" style={style} className={`avatar grid shrink-0 place-items-center rounded-full bg-gradient-to-br ${s.bg} ${s.fg} ring-2 ring-white shadow-sm ${className}`}>
      <s.Icon size={Math.round(size * s.scale)} />
    </span>
  );
}
