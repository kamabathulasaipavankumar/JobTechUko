"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Soft brand-gradient glow behind the hero card. A slow ambient float (6s
 * loop) is the one deliberate exception to the ~400ms motion budget: it is
 * decorative, transform-only and fully static under reduced motion.
 */
export function FloatingGlow({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className={cn(
        "pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-from/25 via-primary/10 to-brand-to/25 blur-2xl sm:-inset-10",
        className,
      )}
      animate={reduce ? undefined : { y: [0, -10, 0], scale: [1, 1.03, 1] }}
      transition={reduce ? undefined : { duration: 6, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}
