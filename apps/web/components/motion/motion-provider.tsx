"use client";

import { MotionConfig } from "motion/react";

/**
 * reducedMotion="user": when the OS asks for reduced motion, Motion skips
 * transform animations (opacity still fades), so nothing moves on screen.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
