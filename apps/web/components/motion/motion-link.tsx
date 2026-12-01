"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { duration } from "./tokens";

const MLink = motion.create(Link);

// HTML drag/animation handlers clash with motion's gesture props of the same name.
type LinkProps = Omit<
  React.ComponentProps<typeof Link>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "onAnimationEnd"
>;

/** CTA link with hover (1.02) and press (0.97) feedback. Style it with buttonVariants(). */
export function MotionLink(props: LinkProps) {
  return (
    <MLink
      {...props}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: duration.fast }}
    />
  );
}

