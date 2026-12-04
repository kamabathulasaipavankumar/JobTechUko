"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** lg: the connector only makes sense with the panel and preview side by side. */
const WIDE = "(min-width: 64rem)";

type Line = { x1: number; y1: number; x2: number; y2: number };

const inView = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

/**
 * Desktop (lg and up): a thin line from the focused suggestion card to the
 * place it points at in the preview. Purely visual (aria-hidden, no pointer
 * events): the highlight itself and the card's location label carry the
 * meaning. Recomputed on scroll and resize; hidden when either end is off
 * screen. No animation beyond a short fade.
 */
export function PreviewConnector({ from, to }: { from: HTMLElement | null; to: HTMLElement | null }) {
  const [line, setLine] = useState<Line | null>(null);
  const wide = useWide();

  const active = Boolean(from && to && wide);

  useEffect(() => {
    if (!from || !to || !wide) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const a = from.getBoundingClientRect();
        const b = to.getBoundingClientRect();
        // Only when the card sits left of the preview (the workspace layout) and both are visible.
        if (!inView(a) || !inView(b) || a.right > b.left || !from.isConnected || !to.isConnected) {
          setLine(null);
          return;
        }
        setLine({ x1: a.right, y1: a.top + Math.min(a.height / 2, 28), x2: b.left - 4, y2: b.top + b.height / 2 });
      });
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(from);
    observer.observe(to);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [from, to, wide]);

  if (!active || !line) return null;
  const midX = (line.x1 + line.x2) / 2;
  return (
    <svg
      aria-hidden
      data-preview-connector
      className="pointer-events-none fixed inset-0 z-20 size-full animate-in fade-in-0 duration-150"
    >
      <path
        d={`M ${line.x1} ${line.y1} C ${midX} ${line.y1}, ${midX} ${line.y2}, ${line.x2} ${line.y2}`}
        className="fill-none stroke-ring"
        strokeWidth={1.5}
      />
      <circle cx={line.x1} cy={line.y1} r={3} className="fill-ring" />
      <circle cx={line.x2} cy={line.y2} r={3} className="fill-ring" />
    </svg>
  );
}

function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
