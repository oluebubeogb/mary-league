// Builds the PNG/JPG images used in emails (email clients don't all show WebP or SVG).
// Run: npx tsx scripts/email-assets.tsx
import sharp from "sharp";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Newspaper, CalendarHeart, Images, Flower2, Megaphone, BellRing, KeyRound, ShieldCheck, Heart, HandHeart, Mail, UserRoundPlus, Sparkles, MapPin, Clock, Church, CircleCheck } from "lucide-react";

const out = "public/email";
const icons = { news: Newspaper, event: CalendarHeart, album: Images, rosary: Flower2, announcement: Megaphone, reminder: BellRing, key: KeyRound, shield: ShieldCheck, heart: Heart, prayer: HandHeart, mail: Mail, join: UserRoundPlus, sparkles: Sparkles, pin: MapPin, clock: Clock, church: Church, check: CircleCheck };
for (const [name, Icon] of Object.entries(icons)) {
  const glyph = renderToStaticMarkup(createElement(Icon, { size: 44, color: "#2F62B0", strokeWidth: 2 }));
  const inner = glyph.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEF4FB"/><stop offset="1" stop-color="#CFE0F3"/></linearGradient></defs>
    <rect x="0" y="0" width="96" height="96" rx="28" fill="url(#g)"/>
    <g transform="translate(26 26) scale(1.8333)" fill="none" stroke="#2F62B0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner.replace(/stroke="[^"]*"/g, "")}</g></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(`${out}/icon-${name}.png`);
}
// White glyph versions for use on blue buttons/badges.
for (const [name, Icon] of Object.entries({ arrow: undefined, rosary: Flower2 })) {
  if (!Icon) continue;
  const inner = renderToStaticMarkup(createElement(Icon, { size: 24 })).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner.replace(/stroke="[^"]*"/g, "")}</g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${out}/glyph-${name}-white.png`);
}
await sharp("public/brand/rosary-logo-512.png").resize(160, 160).png({ compressionLevel: 9 }).toFile(`${out}/logo-160.png`);
await sharp("public/images/mary-hero-2400.webp").resize(1200, 560, { fit: "cover", position: "attention" }).jpeg({ quality: 78, mozjpeg: true }).toFile(`${out}/mary-hero-1200.jpg`);
await sharp("public/images/mary-portrait-720.webp").resize(320, 320, { fit: "cover", position: "attention" }).jpeg({ quality: 80, mozjpeg: true }).toFile(`${out}/mary-portrait-320.jpg`);
console.log("email assets written to", out);
