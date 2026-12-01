"use client";

import { motion } from "motion/react";
import { duration, easeOut } from "./tokens";

/**
 * Subtle lift on pointer hover and a slight press on tap. Transform only (no
 * layout shift); pair with `transition-shadow hover:shadow-md` on the card for depth.
 * Purely decorative: the card works the same without it.
 */
export function HoverLift({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ duration: duration.fast, ease: easeOut }}
    >
      {children}
    </motion.div>
  );
}
