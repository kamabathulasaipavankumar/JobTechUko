import { ATS_BAND_LABEL, type AtsBand } from "@jobtechuko/shared";
import { cn } from "@/lib/utils";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Ring colour by band; the band label is always shown as text too (colour is never the only cue). */
const STROKE: Record<AtsBand, string> = {
  needs_work: "stroke-destructive",
  good: "stroke-primary",
  strong: "stroke-success",
};

/**
 * The ATS score as a ring (score / 100) with the number in the middle and the
 * band label inside it, or under it (`labelBelow`) where a longer label would crowd a small ring.
 */
export function ScoreRing({
  score,
  band,
  label,
  labelBelow = false,
  className,
}: {
  score: number;
  band: AtsBand;
  label?: string;
  labelBelow?: boolean;
  className?: string;
}) {
  const filled = (Math.max(0, Math.min(100, score)) / 100) * CIRCUMFERENCE;
  const text = label ?? ATS_BAND_LABEL[band];
  const ring = (
    <div className={cn("relative size-28 shrink-0", className)}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={RADIUS} className="fill-none stroke-muted" strokeWidth={8} />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          className={cn("fill-none transition-[stroke-dasharray] duration-300 motion-reduce:transition-none", STROKE[band])}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-heading text-3xl leading-none font-bold tabular-nums">{score}</span>
        {labelBelow ? null : (
          <>
            {/* Read as "58, Fair match", not "58Fair match" (the stack is visual only). */}
            <span className="sr-only">, </span>
            <span className="mt-1 text-xs font-semibold">{text}</span>
          </>
        )}
      </div>
    </div>
  );
  if (!labelBelow) return ring;
  return (
    <div className="flex shrink-0 flex-col items-center gap-1.5">
      {ring}
      <span className="sr-only">, </span>
      <span className="text-xs font-semibold whitespace-nowrap">{text}</span>
    </div>
  );
}
