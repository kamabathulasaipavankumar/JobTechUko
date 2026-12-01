"use client";

import { motion, type Variants } from "motion/react";
import { duration, easeOut, rise, stagger } from "./tokens";


const item: Variants = {
  hidden: { opacity: 0, y: rise },
  visible: { opacity: 1, y: 0, transition: { duration: duration.base, ease: easeOut } },
};

/**
 * A <ul> whose <StaggerItem> children enter one after another (40ms apart).
 * `inView`: start when scrolled into view (once), for below-the-fold sections.
 * Items already on screen keep their state across refresh(); only new ones animate.
 */
export function StaggerList({
  children,
  className,
  inView = false,
  staggerDelay = stagger,
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  inView?: boolean;
  /** Seconds between items (default 40ms; use ~0.12 for step-by-step reveals). */
  staggerDelay?: number;
  "aria-label"?: string;
}) {
  const list: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: staggerDelay } },
  };
  return (
    <motion.ul
      className={className}
      aria-label={ariaLabel}
      variants={list}
      initial="hidden"
      {...(inView
        ? { whileInView: "visible", viewport: { once: true, amount: 0.2 } }
        : { animate: "visible" })}
    >
      {children}
    </motion.ul>
  );
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.li className={className} variants={item}>
      {children}
    </motion.li>
  );
}
