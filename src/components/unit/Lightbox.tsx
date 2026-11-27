"use client";
import { useEffect, useRef } from "react";
import "photoswipe/style.css";

export interface LbPhoto { id: string; key: string; w: number; h: number; alt: string; caption: string; blur: string | null }

/** Immersive gallery: fullscreen, swipe, pinch/scroll zoom, keyboard arrows and a slideshow button. */
export function Lightbox({ photos, galleryId }: { photos: LbPhoto[]; galleryId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let lightbox: { init: () => void; destroy: () => void } | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    (async () => {
      const { default: PhotoSwipeLightbox } = await import("photoswipe/lightbox");
      const lb = new PhotoSwipeLightbox({
        gallery: `#${galleryId}`, children: "a", pswpModule: () => import("photoswipe"),
        bgOpacity: 0.95, wheelToZoom: true, padding: { top: 30, bottom: 60, left: 0, right: 0 },
      });
      lb.on("uiRegister", () => {
        const pswp = lb.pswp!;
        pswp.ui!.registerElement({
          name: "slideshow", order: 8, isButton: true, title: "Slideshow",
          html: '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M11 9l13 7-13 7z" fill="currentColor"/></svg>',
          onClick: (_e: Event, el: HTMLElement) => {
            if (timer) { clearInterval(timer); timer = null; el.style.opacity = "1"; return; }
            el.style.opacity = "0.6";
            timer = setInterval(() => pswp.next(), 3500);
          },
        });
        pswp.ui!.registerElement({
          name: "caption", order: 9, isButton: false, appendTo: "root",
          onInit: (el: HTMLElement) => {
            el.className = "pswp__caption-mlg";
            Object.assign(el.style, { position: "absolute", bottom: "12px", left: "0", right: "0", textAlign: "center", color: "#fff", padding: "0 16px", fontSize: "15px", textShadow: "0 1px 3px #000" });
            pswp.on("change", () => { const p = photos[pswp.currIndex]; el.textContent = p?.caption || ""; });
          },
        });
      });
      lb.on("close", () => { if (timer) clearInterval(timer); timer = null; });
      lb.init();
      lightbox = lb as unknown as typeof lightbox;
    })();
    return () => { if (timer) clearInterval(timer); lightbox?.destroy(); };
  }, [galleryId, photos]);

  return (
    <div id={galleryId} ref={ref} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((p) => (
        <a key={p.id} href={`/media/${p.key}-lg.webp`} data-pswp-width={p.w} data-pswp-height={p.h} data-pswp-srcset={`/media/${p.key}-md.webp 1200w, /media/${p.key}-lg.webp 2048w`}
          className="group relative block aspect-square overflow-hidden rounded-xl bg-powder" style={p.blur ? { backgroundImage: `url(${p.blur})`, backgroundSize: "cover" } : undefined}>
          <img src={`/media/${p.key}-sm.webp`} alt={p.alt || "Photo"} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        </a>
      ))}
    </div>
  );
}
