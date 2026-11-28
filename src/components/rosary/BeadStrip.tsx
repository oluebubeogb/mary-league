"use client";
import { useEffect, useMemo, useRef } from "react";
import type { Bead } from "@/lib/rosary";

const SIZE: Record<Bead["kind"], number> = { cross: 30, our_father: 20, hail_mary: 14, glory: 6, medal: 22 };
const GAP = 9;
const H = 64;
const CY = 32;

function label(b: Bead) {
  if (b.kind === "cross") return "Crucifix: Sign of the Cross and Creed";
  if (b.kind === "medal") return b.decade === 6 ? "Medal: closing prayers" : "Medal";
  if (b.kind === "glory") return b.decade ? `Glory Be, decade ${b.decade}` : "Glory Be";
  if (b.kind === "our_father") return b.decade ? `Mystery ${b.decade} and Our Father` : "Our Father";
  return b.decade ? `Hail Mary ${b.n} of 10, decade ${b.decade}` : `Hail Mary ${b.n} of 3`;
}

/**
 * The whole rosary laid out as one straight, evenly spaced strand of wooden beads.
 * Prayed beads are polished dark wood, the current bead glows gold, the rest are pale wood.
 * The strip scrolls by itself so the current bead stays in the middle.
 */
export function BeadStrip({ beads, step, onJump }: { beads: Bead[]; step: number; onJump: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => {
    let x = 18;
    const out: { b: Bead; x: number; r: number }[] = [];
    beads.forEach((b, i) => {
      const s = SIZE[b.kind];
      if (i > 0) x += SIZE[beads[i - 1].kind] / 2 + GAP + s / 2;
      // A little more air between decades so the strand reads in groups of ten.
      if (b.kind === "our_father" && b.decade > 0) x += 6;
      out.push({ b, x, r: s / 2 });
    });
    return { items: out, width: x + 26 };
  }, [beads]);
  const cur = beads.findIndex((b) => b.steps.includes(step));

  useEffect(() => {
    const el = box.current; const it = layout.items[cur];
    if (!el || !it) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: Math.max(0, it.x - el.clientWidth / 2), behavior: reduce ? "auto" : "smooth" });
  }, [cur, layout]);

  return (
    <div ref={box} className="bead-strip no-scrollbar relative overflow-x-auto" role="group" aria-label="Rosary beads (tap a bead to jump to it)">
      <svg width={layout.width} height={H} viewBox={`0 0 ${layout.width} ${H}`} className="block">
        <defs>
          <radialGradient id="w-pale" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#F2DDC0" /><stop offset=".55" stopColor="#D8B48A" /><stop offset="1" stopColor="#B48a5e" /></radialGradient>
          <radialGradient id="w-done" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#C68A55" /><stop offset=".5" stopColor="#8A5530" /><stop offset="1" stopColor="#4E2C14" /></radialGradient>
          <radialGradient id="w-of-pale" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#E6C9A3" /><stop offset=".55" stopColor="#C29469" /><stop offset="1" stopColor="#99683F" /></radialGradient>
          <radialGradient id="w-of-done" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#A8693B" /><stop offset=".5" stopColor="#6B3B1C" /><stop offset="1" stopColor="#3A1E0B" /></radialGradient>
          <radialGradient id="w-cur" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#F6DFA9" /><stop offset=".5" stopColor="#C99A4E" /><stop offset="1" stopColor="#8A5E22" /></radialGradient>
          <linearGradient id="w-flat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#D7AE7E" /><stop offset=".5" stopColor="#A8723F" /><stop offset="1" stopColor="#6E4321" /></linearGradient>
          <linearGradient id="w-flat-done" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#A86E3E" /><stop offset=".5" stopColor="#6E3F1E" /><stop offset="1" stopColor="#3F220D" /></linearGradient>
          <radialGradient id="halo"><stop offset=".45" stopColor="#C9A227" stopOpacity=".55" /><stop offset="1" stopColor="#C9A227" stopOpacity="0" /></radialGradient>
          {/* Wood grain: stretched noise multiplied over the beads. */}
          <filter id="grain" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035 0.6" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.13  0 0 0 0 0.04  0 0 0 0.9 -0.2" result="g" />
            <feComposite in="g" in2="SourceGraphic" operator="in" result="gi" />
            <feBlend in="SourceGraphic" in2="gi" mode="multiply" />
          </filter>
        </defs>
        {/* the cord */}
        <line x1={layout.items[0]?.x ?? 0} x2={layout.items[layout.items.length - 1]?.x ?? 0} y1={CY} y2={CY} stroke="#B9C6D6" strokeWidth="1.6" strokeLinecap="round" />
        {cur >= 0 && <circle className="bead-halo" cx={layout.items[cur].x} cy={CY} r={layout.items[cur].r + 11} fill="url(#halo)" />}
        <g filter="url(#grain)">
          {layout.items.map(({ b, x, r }, i) => {
            const done = i < cur, on = i === cur;
            const common = { className: `bead ${on ? "bead-on" : done ? "bead-done" : "bead-next"}`, onClick: () => b.steps.length && onJump(b.steps[0]), role: "button", tabIndex: 0, "aria-label": `${label(b)}${on ? " (now)" : done ? " (prayed)" : ""}`, "aria-current": on ? ("step" as const) : undefined, onKeyDown: (e: React.KeyboardEvent) => { if ((e.key === "Enter" || e.key === " ") && b.steps.length) { e.preventDefault(); onJump(b.steps[0]); } } };
            if (b.kind === "cross") {
              const f = on ? "url(#w-cur)" : done ? "url(#w-flat-done)" : "url(#w-flat)";
              return (
                <g key={i} {...common} style={{ transformOrigin: `${x}px ${CY}px` }}>
                  <rect x={x - 12} y={CY - 18} width={24} height={36} fill="transparent" />
                  <path d={`M${x - 3.2} ${CY - 16} h6.4 v8.6 h8 v6.4 h-8 v17 h-6.4 v-17 h-8 v-6.4 h8 z`} fill={f} stroke="#5A3418" strokeWidth=".8" strokeLinejoin="round" />
                  <path d={`M${x} ${CY - 13} v26 M${x - 9} ${CY - 4.4} h18`} stroke="#F3D9B5" strokeOpacity=".35" strokeWidth=".8" />
                </g>
              );
            }
            if (b.kind === "medal") {
              const f = on ? "url(#w-cur)" : done ? "url(#w-flat-done)" : "url(#w-flat)";
              return (
                <g key={i} {...common} style={{ transformOrigin: `${x}px ${CY}px` }}>
                  <ellipse cx={x} cy={CY} rx={r - 2} ry={r + 2} fill={f} stroke="#5A3418" strokeWidth=".9" />
                  <ellipse cx={x} cy={CY} rx={r - 5} ry={r - 1} fill="none" stroke="#F3D9B5" strokeOpacity=".45" strokeWidth=".8" />
                  <text x={x} y={CY + 3.6} textAnchor="middle" fontFamily="Georgia,serif" fontSize="10" fontWeight="700" fill="#3A1E0B" fillOpacity=".75">M</text>
                </g>
              );
            }
            if (b.kind === "glory") return <circle key={i} {...common} cx={x} cy={CY} r={on ? 4.5 : 3} fill={on ? "#C9A227" : done ? "#6B3B1C" : "#CDB495"} style={{ transformOrigin: `${x}px ${CY}px` }} />;
            const big = b.kind === "our_father";
            const fill = on ? "url(#w-cur)" : done ? (big ? "url(#w-of-done)" : "url(#w-done)") : big ? "url(#w-of-pale)" : "url(#w-pale)";
            return (
              <g key={i} {...common} style={{ transformOrigin: `${x}px ${CY}px` }}>
                <circle cx={x} cy={CY} r={r} fill={fill} stroke={on ? "#8A5E22" : done ? "#3A1E0B" : "#A27B52"} strokeWidth={big ? 1 : 0.8} />
                <ellipse cx={x - r * 0.32} cy={CY - r * 0.38} rx={r * 0.34} ry={r * 0.2} fill="#fff" fillOpacity={done ? 0.28 : 0.4} />
              </g>
            );
          })}
        </g>
        {/* tiny marks under prayed decades' Our Father beads */}
        {layout.items.map(({ b, x, r }, i) => (b.kind === "our_father" && b.decade > 0 ? <text key={`d${i}`} x={x} y={CY + r + 12} textAnchor="middle" fontSize="9" fontWeight="700" fill={i <= cur ? "#2F62B0" : "#9FB3CB"}>{b.decade}</text> : null))}
      </svg>
    </div>
  );
}
