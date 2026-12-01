"use client";

import { motion } from "motion/react";
import { duration, easeOut, rise } from "./tokens";

/** Page/section entrance: opacity + small rise. Not for the landing hero headline (LCP). */
export function FadeIn({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: rise }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.base, ease: easeOut, delay }}
    >
      {children}
    </motion.div>
  );
}
