"use client";

import { motion } from "motion/react";
import { useId } from "react";

/**
 * Wraps a key phrase with a gradient underline that draws in on load (400ms).
 * The text itself renders immediately (LCP); only the decorative stroke animates.
 * Reduced motion: MotionConfig skips the draw, so the line is simply shown.
 */
export function HeadlineUnderline({ children }: { children: React.ReactNode }) {
  const gradientId = useId();
  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="relative z-10">{children}</span>
      <svg
        aria-hidden
        viewBox="0 0 300 12"
        preserveAspectRatio="none"
        className="absolute -bottom-1 left-0 h-3 w-full overflow-visible sm:-bottom-1.5"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" style={{ stopColor: "var(--brand-gradient-from)" }} />
            <stop offset="100%" style={{ stopColor: "var(--brand-gradient-to)" }} />
          </linearGradient>
        </defs>
        <motion.path
          d="M2 8 C 60 2, 140 2, 200 6 S 280 10, 298 4"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </span>
  );
}
