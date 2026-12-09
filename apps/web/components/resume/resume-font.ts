"use client";

import type { ResumeFontId } from "@resumora/shared";
import { fontFaceCss, fontLoadDescriptors } from "@resumora/templates";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Loads a resume font for the preview, lazily: its @font-face rules are added
 * to the page the first time a resume uses it, and its files download only
 * then (the default font is the app's own and is always ready).
 *
 * `ready` tells the preview when its measurements are final: page breaks
 * measured with a fallback font would not match the PDF, so they are never
 * sent with a download until the chosen font has loaded.
 */
type Status = "loading" | "ready" | "failed";
const status = new Map<ResumeFontId, Status>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function loadResumeFont(id: ResumeFontId) {
  const descriptors = fontLoadDescriptors(id);
  if (descriptors.length === 0 || status.has(id)) return;
  status.set(id, "loading");
  const style = document.createElement("style");
  style.dataset.resumeFont = id;
  style.textContent = fontFaceCss(id);
  document.head.append(style);
  Promise.all(descriptors.map((d) => document.fonts.load(d)))
    .then((faces) => status.set(id, faces.every((f) => f.length > 0) ? "ready" : "failed"))
    // Offline or blocked: the preview shows a fallback font and its breaks are never sent.
    .catch(() => status.set(id, "failed"))
    .finally(notify);
}

export function useResumeFont(id: ResumeFontId): { ready: boolean } {
  useEffect(() => loadResumeFont(id), [id]);
  const ready = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => fontLoadDescriptors(id).length === 0 || status.get(id) === "ready",
    () => fontLoadDescriptors(id).length === 0,
  );
  return { ready };
}
