"use client";

import { motion } from "motion/react";
import { duration, easeOut } from "./tokens";

/** Section fade-up when scrolled into view (once). 320ms, 12px rise. */
export function Reveal({
  children,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "section";
}) {
  const Component = as === "section" ? motion.section : motion.div;
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: duration.slow, ease: easeOut }}
    >
      {children}
    </Component>
  );
}
