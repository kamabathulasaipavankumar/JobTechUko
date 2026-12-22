"use client";

import { MinusIcon, PlusIcon, Redo2Icon, Undo2Icon } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
// "resumora:" is the product's old name, kept on purpose: a new key would reset everyone's zoom.
const ZOOM_KEY = "resumora:preview-zoom:v1";

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 10) / 10));

/** Per-viewer convenience: remembered in localStorage (wrapped; works without it). */
const zoomListeners = new Set<() => void>();
/** Fallback when storage is blocked (private mode): the zoom still works for this visit. */
let memoryZoom = 1;
function readZoom(): number {
  try {
    const raw = localStorage.getItem(ZOOM_KEY);
    const value = Number(raw);
    return raw !== null && Number.isFinite(value) && value > 0 ? clampZoom(value) : memoryZoom;
  } catch {
    return memoryZoom;
  }
}

export function usePreviewZoom() {
  const zoom = useSyncExternalStore(
    (onChange) => {
      zoomListeners.add(onChange);
      return () => zoomListeners.delete(onChange);
    },
    readZoom,
    () => 1,
  );
  const setZoom = useCallback((next: number) => {
    memoryZoom = clampZoom(next);
    try {
      localStorage.setItem(ZOOM_KEY, String(memoryZoom));
    } catch {
      // Storage blocked: memoryZoom keeps it for this visit.
    }
    zoomListeners.forEach((l) => l());
  }, []);
  return [zoom, setZoom] as const;
}

/** Undo / Redo and zoom (− / % / +; the % resets to fit the width). */
export function PreviewTools({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoom,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoom: (zoom: number) => void;
}) {
  const percent = Math.round(zoom * 100);
  return (
    <div className="flex flex-wrap items-center gap-1" data-tour="preview-tools"
      onMouseDown={e => {
        // Keep the caret in the active editor during a history or zoom click.
        if (document.activeElement?.matches("[data-inline-input]")) e.preventDefault();
      }}>
      <div role="group" aria-label="History" className="flex items-center">
        <Button variant="ghost" size="icon-sm" aria-label="Undo" aria-keyshortcuts="Control+Z" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
          <Undo2Icon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Redo"
          aria-keyshortcuts="Control+Shift+Z"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={onRedo}
        >
          <Redo2Icon aria-hidden />
        </Button>
      </div>
      <span className="mx-1 h-6 w-px bg-border" aria-hidden />
      <div role="group" aria-label="Zoom" className="flex items-center">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom out"
          disabled={zoom <= ZOOM_MIN}
          onClick={() => onZoom(clampZoom(zoom - ZOOM_STEP))}
        >
          <MinusIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="min-w-16 tabular-nums"
          aria-label={`Zoom ${percent}%. Fit to width`}
          title="Fit to width"
          onClick={() => onZoom(1)}
        >
          {percent}%
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom in"
          disabled={zoom >= ZOOM_MAX}
          onClick={() => onZoom(clampZoom(zoom + ZOOM_STEP))}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}
