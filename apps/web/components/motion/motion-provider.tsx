"use client";

import { MotionConfig } from "motion/react";
import { useEffect } from "react";

/**
 * reducedMotion="user": when the OS asks for reduced motion, Motion skips
 * transform animations (opacity still fades), so nothing moves on screen.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  // Track input modality across portals, including Escape during a pointer-opened dialog.
  useEffect(() => {
    const root = document.documentElement;
    const keyboard = () => root.setAttribute("data-keyboard-ui", "");
    const pointer = () => root.removeAttribute("data-keyboard-ui");
    window.addEventListener("keydown", keyboard, true);
    window.addEventListener("pointerdown", pointer, true);
    return () => {
      window.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("pointerdown", pointer, true);
      pointer();
    };
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
