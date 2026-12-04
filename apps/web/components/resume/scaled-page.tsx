"use client";

import { A4 } from "@resumora/templates";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shows an A4 template page (794 px wide) scaled to the width of its container.
 * Used by the editor preview, the template picker thumbnails and the landing page.
 *
 * - `cropHeight` (page px): show only the top of the page, with a soft fade.
 * - `overlay`: extra layers drawn in page coordinates (e.g. the page-break line).
 * - `onContentHeight`: the page's full height in page px (for the one-page check).
 * - `zoom`: 1 = fit to the container's width (default); above 1 the page is
 *   wider than the container and scrolls sideways; below 1 it's centered.
 * - `pageClassName`: classes for the visible page box (shadow, ring).
 */
export function ScaledPage({
  children,
  overlay,
  cropHeight,
  fadeColor,
  onContentHeight,
  zoom,
  className,
  pageClassName,
  ...rest
}: {
  children: ReactNode;
  overlay?: (contentHeight: number) => ReactNode;
  cropHeight?: number;
  /** Paper color for the crop fade (the template's, not a theme token: paper is always white). */
  fadeColor?: string;
  onContentHeight?: (height: number) => void;
  zoom?: number;
  className?: string;
  pageClassName?: string;
  /** Marks the editor's main preview page (tests target it; thumbnails don't set it). */
  "data-preview-page"?: boolean;
  /** Shows draft marks (`[data-draft]`) on the editor's preview page. */
  "data-show-draft"?: boolean;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const onHeightRef = useRef(onContentHeight);
  const [fit, setFit] = useState(0);
  const [contentHeight, setContentHeight] = useState<number>(A4.heightPx);

  useEffect(() => {
    onHeightRef.current = onContentHeight;
  }, [onContentHeight]);

  useEffect(() => {
    const frame = frameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;
    const observer = new ResizeObserver(() => {
      setFit(frame.clientWidth / A4.widthPx);
      const height = page.scrollHeight;
      setContentHeight(height);
      onHeightRef.current?.(height);
    });
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  const fullHeight = Math.max(A4.heightPx, contentHeight);
  const height = cropHeight ? Math.min(cropHeight, fullHeight) : fullHeight;
  const scale = fit * (zoom ?? 1);

  return (
    <div ref={frameRef} className={cn("w-full", zoom !== undefined && zoom > 1 && "overflow-x-auto", className)} {...rest}>
      <div
        className={cn(
          "relative overflow-hidden transition-opacity duration-150",
          zoom !== undefined && "mx-auto",
          scale === 0 && "opacity-0",
          pageClassName,
        )}
        style={{ height: height * scale, width: zoom !== undefined ? A4.widthPx * scale : undefined }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: A4.widthPx, transform: `scale(${scale || 0.0001})` }}
        >
          <div ref={pageRef}>{children}</div>
          {overlay?.(contentHeight)}
          {cropHeight && fadeColor ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0"
              style={{
                top: height - 160,
                height: 160,
                background: `linear-gradient(to bottom, ${fadeColor}00, ${fadeColor})`,
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
