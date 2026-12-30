"use client";

import { ChevronsLeftRightIcon } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

/**
 * Before/after comparison (main's design: vertical divider, round handle,
 * Before/After pills). Pointer drag anywhere on the frame (vertical page
 * scroll still works on touch via `touch-action: pan-y`); keyboard and screen
 * readers use a native range input (WCAG 2.2 dragging alternative). Plain
 * state and a CSS transition instead of a motion runtime: the landing page
 * ships no animation library. Reduced motion drops the transition (globals.css).
 */
export function ComparisonSlider({ before, after }: { before: ReactNode; after: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const [value, setValue] = useState(50);
  const [dragging, setDragging] = useState(false);

  const set = (next: number) => setValue(Math.round(Math.min(100, Math.max(0, next))));
  function fromPointer(clientX: number) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) set(((clientX - rect.left) / rect.width) * 100);
  }
  const motion = dragging ? "" : " transition-[clip-path,left] duration-150 ease-out";

  return (
    <div
      ref={frameRef}
      data-comparison=""
      // pt-12: a strip for the Before/After pills so they never cover resume content.
      className="relative grid cursor-ew-resize touch-pan-y grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border bg-muted pt-12 shadow-lg select-none"
      onPointerDown={e => {
        if (e.button !== 0) return;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e.clientX);
      }}
      onPointerMove={e => dragging && fromPointer(e.clientX)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      {/* Both layers share one grid cell, so the frame fits the taller resume. */}
      <div className="col-start-1 row-start-1" data-side="before" aria-hidden>{before}</div>
      <div className={"col-start-1 row-start-1" + motion} data-side="after" aria-hidden
        style={{ clipPath: `inset(0 0 0 ${value}%)` }}>{after}</div>

      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-foreground px-2.5 py-1 text-xs font-semibold text-background shadow-sm">
        Before
      </span>
      <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-success-foreground shadow-sm">
        After
      </span>

      {/* Divider + handle (visual; the range input below is the accessible control). */}
      <div className={"pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary" + motion} style={{ left: `${value}%` }}>
        <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary bg-card text-primary shadow-md">
          <ChevronsLeftRightIcon className="size-5" aria-hidden />
        </span>
      </div>

      <label htmlFor={inputId} className="sr-only">Compare before and after: drag or use arrow keys</label>
      <input id={inputId} type="range" min={0} max={100} step={1} value={value}
        onChange={e => set(e.currentTarget.valueAsNumber)}
        aria-valuetext={`${value}% showing before, ${100 - value}% after`}
        className="peer sr-only" />
      {/* Focus ring for keyboard users, drawn around the whole frame. */}
      <span className="pointer-events-none absolute inset-0 rounded-2xl ring-ring ring-offset-2 ring-offset-background peer-focus-visible:ring-2" aria-hidden />
    </div>
  );
}
