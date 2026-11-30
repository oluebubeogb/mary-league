"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronsLeft, ChevronsRight } from "lucide-react";

/**
 * A horizontal row that grows chevrons and edge fades only when items overflow
 * in that direction. The arrows scroll by about one viewport of the row.
 * The current item (aria-current=page) is scrolled into view on load.
 */
export function OverflowNav({
  children,
  className = "",
  scrollerClassName = "",
}: {
  children: React.ReactNode;
  className?: string;
  scrollerClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setLeft(scrollLeft > 2);
    setRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>("[aria-current=page]");
    if (active) {
      const target = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, target) });
    }
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const start = requestAnimationFrame(update);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      cancelAnimationFrame(start);
    };
  }, [update, children]);

  const jump = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(180, Math.round(el.clientWidth * 0.75)), behavior: "smooth" });
  };

  return (
    <div className={`scroll-nav ${className}`.trim()} data-overflow-left={left ? "1" : "0"} data-overflow-right={right ? "1" : "0"}>
      {left && (
        <>
          <div className="scroll-nav-fade is-l" aria-hidden="true" />
          <button type="button" className="scroll-nav-btn is-l" aria-label="Scroll left" data-testid="scroll-nav-prev" onClick={() => jump(-1)}>
            <ChevronsLeft aria-hidden="true" />
          </button>
        </>
      )}
      <div ref={ref} className={`scroll-nav-scroller no-scrollbar ${scrollerClassName}`.trim()}>
        {children}
      </div>
      {right && (
        <>
          <div className="scroll-nav-fade is-r" aria-hidden="true" />
          <button type="button" className="scroll-nav-btn is-r" aria-label="Scroll right" data-testid="scroll-nav-next" onClick={() => jump(1)}>
            <ChevronsRight aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
