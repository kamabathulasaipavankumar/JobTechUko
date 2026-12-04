"use client";

import type { Resume, TemplateId } from "@resumora/shared";
import { A4, ResumeTemplate, estimatePages, getTemplatePaper } from "@resumora/templates";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { useDeferredValue, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ScaledPage } from "@/components/resume/scaled-page";
import { cn } from "@/lib/utils";

/**
 * Live A4 preview: renders the resume template at its true page size
 * (794×1123 px) and scales it down to the column width. Shows whether the
 * content fits on one page; overflow stays visible (faded) past a page-break line.
 * The PDF renders the same template spec, so this is what the download looks like.
 */
export function ResumePreviewPane({
  resume,
  tools,
  banner,
  zoom,
  highlight,
  draftTargets,
  showDraft = true,
  onHighlightElement,
  className,
}: {
  resume: Resume;
  /** Controls shown in the preview header (undo/redo, zoom). */
  tools?: ReactNode;
  /** Shown between the header and the page (the draft toolbar). */
  banner?: ReactNode;
  /** 1 = fit to the column width. */
  zoom?: number;
  /**
   * `data-target` keys of the place to highlight, most specific first (from
   * targetFallbacks): the first one found is marked and scrolled into view.
   */
  highlight?: readonly string[] | null;
  /** One fallback list per draft change: each found element is marked as changed. */
  draftTargets?: readonly (readonly string[])[];
  /** false: hide the draft marks ("Hide changes"), to see the clean result. */
  showDraft?: boolean;
  /** The highlighted element (or null), for the connector line. */
  onHighlightElement?: (element: HTMLElement | null) => void;
  className?: string;
}) {
  // Keeps typing smooth: the page re-renders at lower priority than the form.
  const deferred = useDeferredValue(resume);
  const [contentHeight, setContentHeight] = useState<number>(A4.heightPx);
  const regionRef = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef<HTMLElement | null>(null);

  // Marks are DOM attributes on the template's own elements (so the template
  // stays pure). Re-applied after every render, because the page re-renders.
  useLayoutEffect(() => {
    const page = regionRef.current?.querySelector<HTMLElement>("[data-preview-page]");
    if (!page) return;
    const find = (keys: readonly string[]) => {
      for (const key of keys) {
        const el = page.querySelector<HTMLElement>(`[data-target="${CSS.escape(key)}"]`);
        if (el) return el;
      }
      return null;
    };
    page.querySelectorAll("[data-highlight]").forEach((el) => el.removeAttribute("data-highlight"));
    page.querySelectorAll("[data-draft]").forEach((el) => el.removeAttribute("data-draft"));
    for (const keys of draftTargets ?? []) find(keys)?.setAttribute("data-draft", "");

    const target = highlight?.length ? find(highlight) : null;
    target?.setAttribute("data-highlight", "");
    onHighlightElement?.(target);
    if (target && target !== scrolledTo.current && target.offsetParent !== null) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
    scrolledTo.current = target;
  });

  // C3: rounded up, so an overflow never reads "1.0 pages".
  const { overflows, pages } = estimatePages(contentHeight);
  const templateId: TemplateId = deferred.meta.templateId;
  // C7: fade with the active template's paper color.
  const paper = getTemplatePaper(templateId).paper;

  return (
    <div ref={regionRef} role="region" aria-label="Resume preview" data-tour="live-preview" className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
        {tools}
      </div>
      {banner}

      <ScaledPage
        data-preview-page
        data-show-draft={showDraft || undefined}
        zoom={zoom}
        pageClassName="rounded-md shadow-lg ring-1 ring-foreground/10"
        className="pb-1"
        onContentHeight={setContentHeight}
        overlay={(height) =>
          height > A4.heightPx + 2 ? (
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
          ) : null
        }
      >
        <ResumeTemplate resume={deferred} embedded />
      </ScaledPage>
    </div>
  );
}
