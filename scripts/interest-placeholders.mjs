// Generates soft blue-and-white placeholder pictures for interests: public/interests/<slug>.webp
// Run: node scripts/interest-placeholders.mjs [slug ...]   (replace the files with real photos any time)
import sharp from "sharp";
import { mkdirSync } from "fs";

const W = 1200, H = 800;
const motifs = {
  faith: `<g fill="none" stroke="#fff" stroke-linecap="round">
      ${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `<line x1="${600 + Math.cos(a) * 150}" y1="${380 + Math.sin(a) * 150}" x2="${600 + Math.cos(a) * 330}" y2="${380 + Math.sin(a) * 330}" stroke-opacity=".22" stroke-width="6"/>`; }).join("")}
    </g>
    <path d="M582 230 h36 v100 h86 v36 h-86 v190 h-36 v-190 h-86 v-36 h86 z" fill="#fff" fill-opacity=".9"/>
    ${Array.from({ length: 11 }, (_, i) => `<circle cx="${380 + i * 44}" cy="${640 + Math.sin(i / 10 * Math.PI) * 40}" r="${i % 10 === 0 ? 13 : 9}" fill="#fff" fill-opacity=".75"/>`).join("")}`,
  tech: `<g stroke="#fff" stroke-opacity=".55" stroke-width="6" fill="none" stroke-linecap="round">
      <path d="M300 300 h180 v120 h160"/><path d="M300 520 h120 v-60 h260 v140 h200"/><path d="M900 240 v140 h-140"/><path d="M640 420 v-160"/></g>
    ${[[300,300],[300,520],[640,420],[640,260],[880,600],[900,240],[760,380]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="18" fill="#fff" fill-opacity=".85"/>`).join("")}
    <rect x="470" y="330" width="260" height="180" rx="28" fill="#fff" fill-opacity=".9"/><rect x="505" y="365" width="190" height="110" rx="12" fill="#BBD3EE"/>`,
  wellbeing: `<path d="M600 180 C 800 260 820 520 600 640 C 380 520 400 260 600 180 Z" fill="#fff" fill-opacity=".85"/>
    <path d="M600 210 V 620" stroke="#A9C8E8" stroke-width="10" stroke-linecap="round"/>
    ${[300,380,460,540].map((y, i) => `<path d="M600 ${y} q ${60 + i * 8} -40 ${110 - i * 10} -70 M600 ${y} q -${60 + i * 8} -40 -${110 - i * 10} -70" stroke="#A9C8E8" stroke-width="7" fill="none" stroke-linecap="round"/>`).join("")}
    <circle cx="330" cy="250" r="60" fill="#fff" fill-opacity=".35"/><circle cx="900" cy="560" r="90" fill="#fff" fill-opacity=".25"/>`,
  leadership: `<path d="M600 190 l52 106 117 17 -85 82 20 117 -104 -55 -104 55 20 -117 -85 -82 117 -17 z" fill="#fff" fill-opacity=".9"/>
    <path d="M360 640 h480" stroke="#fff" stroke-opacity=".7" stroke-width="10" stroke-linecap="round"/>
    ${[420,520,620,720,800].map((x, i) => `<circle cx="${x}" cy="${600 - (i % 2) * 16}" r="22" fill="#fff" fill-opacity=".6"/>`).join("")}`,
  placeholder: `<g fill="#fff">${Array.from({ length: 10 }, (_, i) => `<circle cx="${420 + i * 40}" cy="${400 + Math.sin(i / 9 * Math.PI) * -60}" r="${i % 9 === 0 ? 16 : 11}" fill-opacity=".8"/>`).join("")}</g>
    <path d="M585 470 h30 v70 h55 v30 h-55 v110 h-30 v-110 h-55 v-30 h55 z" fill="#fff" fill-opacity=".85"/>`,
};

function svg(slug) {
  const m = motifs[slug] ?? motifs.placeholder;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEF4FB"/><stop offset=".55" stop-color="#BBD3EE"/><stop offset="1" stop-color="#8FB3DF"/></linearGradient>
    <radialGradient id="glow" cx=".3" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="gold" cx=".85" cy=".9" r=".5"><stop offset="0" stop-color="#E9D9A6" stop-opacity=".25"/><stop offset="1" stop-color="#C9A227" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#glow)"/><rect width="${W}" height="${H}" fill="url(#gold)"/>
  <circle cx="1040" cy="120" r="220" fill="#fff" fill-opacity=".18"/><circle cx="140" cy="720" r="260" fill="#fff" fill-opacity=".14"/>
  ${m}
</svg>`;
}

mkdirSync("public/interests", { recursive: true });
const forced = process.argv.slice(2);
// By default only (re)write placeholder.webp, so real photos in public/interests/<slug>.webp are left alone.
const slugs = forced.length ? forced : ["placeholder"];
for (const s of slugs) {
  await sharp(Buffer.from(svg(s))).webp({ quality: 82 }).toFile(`public/interests/${s}.webp`);
  console.log("wrote", `public/interests/${s}.webp`);
}
