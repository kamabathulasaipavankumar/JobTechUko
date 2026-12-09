"use client";

import type { ResumeFontId } from "@jobtechuko/shared";
import { fontFaceCss, fontLoadDescriptors } from "@jobtechuko/templates";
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
const pending = new Map<ResumeFontId, Promise<boolean>>();

/** Adds the font's faces (once) and resolves true when they have loaded. */
export function loadResumeFont(id: ResumeFontId): Promise<boolean> {
  const descriptors = fontLoadDescriptors(id);
  if (descriptors.length === 0) return document.fonts.ready.then(() => true);
  const existing = pending.get(id);
  if (existing) return existing;
  status.set(id, "loading");
  const style = document.createElement("style");
  style.dataset.resumeFont = id;
  style.textContent = fontFaceCss(id);
  document.head.append(style);
  const promise = Promise.all(descriptors.map((d) => document.fonts.load(d)))
    .then((faces) => faces.every((f) => f.length > 0))
    // Offline or blocked: the preview shows a fallback font and its breaks are never sent.
    .catch(() => false)
    .then((ok) => {
      status.set(id, ok ? "ready" : "failed");
      notify();
      return ok;
    });
  pending.set(id, promise);
  return promise;
}

export function useResumeFont(id: ResumeFontId): { ready: boolean } {
  useEffect(() => {
    void loadResumeFont(id);
  }, [id]);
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
