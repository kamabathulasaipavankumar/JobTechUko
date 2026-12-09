"use client";

import type { Resume } from "@jobtechuko/shared";
import { ResumeTemplate, fitToOnePage, getResumeSpec, measureBlocks, pageCapacity, paginate, type FitResult } from "@jobtechuko/templates";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { loadResumeFont } from "@/components/resume/resume-font";

/**
 * "Fit to one page", measured the way the preview paginates: each candidate
 * style (`fitToOnePage`, packages/templates) is rendered off-screen at full A4
 * size, its blocks measured and paginated with that style's page capacity.
 * Returns the first style that fits, or "too-long" (then nothing changes).
 */
export async function findOnePageStyle(resume: Resume): Promise<FitResult | { kind: "font-unavailable" }> {
  const spec = getResumeSpec(resume);
  // Measuring with a fallback font would give the wrong answer.
  if (!(await loadResumeFont(spec.font.family))) return { kind: "font-unavailable" };

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.setAttribute("inert", "");
  // Off-screen, unscaled (measureBlocks reads scale 1), out of the page flow.
  host.style.cssText = "position:fixed;left:-20000px;top:0;width:794px;visibility:hidden;pointer-events:none;contain:layout paint";
  document.body.append(host);
  const root = createRoot(host);
  try {
    return await fitToOnePage(getResumeSpec({ ...resume, meta: { ...resume.meta, style: undefined } }), resume.meta.style, (style) => {
      const candidate: Resume = { ...resume, meta: { ...resume.meta, style } };
      flushSync(() => root.render(<ResumeTemplate resume={candidate} embedded />));
      const sizes = measureBlocks(host);
      return sizes !== null && paginate(sizes, pageCapacity(getResumeSpec(candidate))).length === 0;
    });
  } finally {
    root.unmount();
    host.remove();
  }
}
