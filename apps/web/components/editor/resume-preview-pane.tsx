"use client";

import type { Resume } from "@resumora/shared";
import { A4, ResumeTemplate, estimatePages, getTemplatePaper } from "@resumora/templates";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Live A4 preview: renders the resume template at its true page size
 * (794×1123 px) and scales it down to the column width. Shows whether the
 * content fits on one page; overflow stays visible (faded) past a page-break line.
 */
export function ResumePreviewPane({ resume, className }: { resume: Resume; className?: string }) {
  // Keeps typing smooth: the page re-renders at lower priority than the form.
  const deferred = useDeferredValue(resume);

  const frameRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [contentHeight, setContentHeight] = useState<number>(A4.heightPx);

  useEffect(() => {
    const frame = frameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;
    const observer = new ResizeObserver(() => {
      setScale(frame.clientWidth / A4.widthPx);
      setContentHeight(page.scrollHeight);
    });
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  // C3: rounded up, so an overflow never reads "1.0 pages".
  const { overflows, pages } = estimatePages(contentHeight);
  const height = Math.max(A4.heightPx, contentHeight);
  // C7: fade with the active template's paper color.
  const paper = getTemplatePaper(deferred.meta.templateId).paper;

  return (
    <div role="region" aria-label="Resume preview" className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="font-heading text-sm font-semibold">Live preview</p>
        {overflows ? (
          <p className="flex items-center gap-1.5 rounded-full bg-highlight px-2.5 py-1 text-xs font-semibold text-highlight-foreground">
            <TriangleAlertIcon className="size-3.5" aria-hidden />
            About {pages.toFixed(1)} pages: trim to fit one
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs font-medium text-success">
            <CheckIcon className="size-3.5" aria-hidden />
            Fits on one page
          </p>
        )}
      </div>

      <div ref={frameRef} className="w-full">
        <div
          className={cn(
            "relative overflow-hidden rounded-md shadow-lg ring-1 ring-foreground/10 transition-opacity duration-150",
            scale === 0 && "opacity-0",
          )}
          style={{ height: height * scale }}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ width: A4.widthPx, transform: `scale(${scale || 0.0001})` }}
          >
            <div ref={pageRef}>
              <ResumeTemplate resume={deferred} embedded />
            </div>
            {overflows ? (
              <>
                {/* Fade what won't fit on page 1 (paper color, not a theme token: the page is always white). */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0"
                  style={{ top: A4.heightPx, background: `${paper}99` }}
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 flex items-center gap-3 px-6"
                  style={{ top: A4.heightPx - 1 }}
                >
                  <span className="h-0 flex-1 border-t-2 border-dashed border-destructive" />
                  <span className="rounded-full bg-destructive px-3 py-1 text-[13px] font-semibold text-destructive-foreground">
                    End of page 1
                  </span>
                  <span className="h-0 flex-1 border-t-2 border-dashed border-destructive" />
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
