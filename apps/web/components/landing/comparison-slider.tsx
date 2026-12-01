"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { ChevronsLeftRightIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Before/after comparison. Pointer drag anywhere on the frame (vertical page
 * scroll still works on touch via `touch-action: pan-y`); keyboard and screen
 * readers use a native range input (WCAG 2.2 dragging alternative).
 */
export function ComparisonSlider({
  before,
  after,
  beforeLabel = "Before",
  afterLabel = "After",
  className,
}: {
  before: React.ReactNode;
  after: React.ReactNode;
  beforeLabel?: string;
  afterLabel?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const [value, setValue] = useState(50);
  const raw = useMotionValue(50);
  const spring = useSpring(raw, { stiffness: 400, damping: 40 });
  const position = reduce ? raw : spring;
  const clipPath = useTransform(position, (v) => `inset(0 0 0 ${v}%)`);
  const left = useTransform(position, (v) => `${v}%`);
  const dragging = useRef(false);

  function set(next: number) {
    const clamped = Math.min(100, Math.max(0, next));
    raw.set(clamped);
    setValue(Math.round(clamped));
  }

  function fromPointer(clientX: number) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    set(((clientX - rect.left) / rect.width) * 100);
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div
        ref={frameRef}
        // pt-12: a strip for the Before/After badges so they never cover resume content.
        className="relative grid grid-cols-[minmax(0,1fr)] cursor-ew-resize touch-pan-y overflow-hidden rounded-2xl border bg-muted pt-12 shadow-lg select-none"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {/* Both layers share one grid cell, so the frame fits the taller resume. */}
        <div className="col-start-1 row-start-1" aria-hidden>
          {before}
        </div>
        <motion.div className="col-start-1 row-start-1" style={{ clipPath }} aria-hidden>
          {after}
        </motion.div>

        <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-foreground px-2.5 py-1 text-xs font-semibold text-background shadow-sm">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-success-foreground shadow-sm">
          {afterLabel}
        </span>

        {/* Divider + handle (visual; the range input below is the accessible control). */}
        <motion.div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary" style={{ left }}>
          <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary bg-card text-primary shadow-md">
            <ChevronsLeftRightIcon className="size-5" aria-hidden />
          </span>
        </motion.div>

        <label htmlFor={inputId} className="sr-only">
          Compare before and after: drag or use arrow keys
        </label>
        <input
          id={inputId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
          aria-valuetext={`${value}% showing ${beforeLabel.toLowerCase()}, ${100 - value}% ${afterLabel.toLowerCase()}`}
          className="peer sr-only"
        />
        {/* Focus ring for keyboard users, drawn around the whole frame. */}
        <span className="pointer-events-none absolute inset-0 rounded-2xl ring-ring ring-offset-2 ring-offset-background peer-focus-visible:ring-2" aria-hidden />
      </div>
    </div>
  );
}
