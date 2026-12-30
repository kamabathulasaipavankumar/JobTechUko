"use client";

import { useEffect } from "react";

export function InputModality() {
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

  return null;
}
