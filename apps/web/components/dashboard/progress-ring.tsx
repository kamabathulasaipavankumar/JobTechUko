import type { StrengthBand } from "@jobtechuko/shared";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Colours per band: tokens only. The band is always also written as text next to the ring. */
export const BAND_STROKE: Readonly<Record<StrengthBand, string>> = Object.freeze({
  strong: "stroke-success",
  good: "stroke-primary",
  needs_work: "stroke-highlight-foreground",
});

export const BAND_BADGE: Readonly<Record<StrengthBand, string>> = Object.freeze({
  strong: "bg-success text-success-foreground",
  good: "bg-primary text-primary-foreground",
  needs_work: "bg-highlight text-highlight-foreground",
});

/**
 * A circular progress ring (0-100), filling once on first paint (CSS,
 * animate-ring). Decorative: the number and band are given as text by the caller.
 */
export function ProgressRing({
  value,
  size,
  stroke,
  band,
  children,
  className,
}: {
  value: number;
  size: number;
  stroke: number;
  band: StrengthBand;
  children?: ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} className="fill-card stroke-muted" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className={cn("animate-ring fill-none", BAND_STROKE[band])}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          style={{ "--ring-c": c } as CSSProperties}
        />
      </svg>
      {children ? <span className="absolute inset-0 flex items-center justify-center">{children}</span> : null}
    </span>
  );
}

/** A number counting up from 0 on first paint (CSS); screen readers get the number itself. */
export function CountUp({ value }: { value: number }) {
  return (
    <span className="tabular-nums">
      <span className="sr-only">{value}</span>
      <span aria-hidden className="count-up animate-count" style={{ "--count": value } as CSSProperties} />
    </span>
  );
}
