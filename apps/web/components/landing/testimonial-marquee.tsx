"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Testimonial } from "@/lib/marketing/social-proof";
import { cn } from "@/lib/utils";

function Quote({ t }: { t: Testimonial }) {
  return (
    <figure className="flex w-72 shrink-0 flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm sm:w-80">
      <blockquote className="text-sm text-card-foreground">&ldquo;{t.quote}&rdquo;</blockquote>
      <figcaption className="text-sm">
        <span className="font-semibold">{t.name}</span>
        {t.detail ? <span className="text-muted-foreground"> · {t.detail}</span> : null}
      </figcaption>
    </figure>
  );
}

/**
 * Auto-scrolling testimonials with a visible Pause control; also pauses on
 * hover/focus (WCAG 2.2.2). Reduced motion: a static, wrapping list.
 */
export function TestimonialMarquee({ testimonials }: { testimonials: Testimonial[] }) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);

  if (reduce) {
    return (
      <ul className="flex flex-wrap justify-center gap-4">
        {testimonials.map((t) => (
          <li key={t.name + t.quote}>
            <Quote t={t} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="group relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <ul
          className={cn(
            "flex w-max gap-4 animate-marquee group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]",
            paused && "[animation-play-state:paused]",
          )}
        >
          {[...testimonials, ...testimonials].map((t, i) => (
            <li key={i} aria-hidden={i >= testimonials.length || undefined}>
              <Quote t={t} />
            </li>
          ))}
        </ul>
      </div>
      <Button variant="outline" size="sm" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
        {paused ? <PlayIcon aria-hidden /> : <PauseIcon aria-hidden />}
        {paused ? "Play testimonials" : "Pause testimonials"}
      </Button>
    </div>
  );
}
