import { STYLE_LIMITS, type ResumeStyle } from "@jobtechuko/shared";
import type { TemplateSpec } from "./spec";
import { HARD_TO_READ_PT, PT_PER_INCH, bodySizePt } from "./style";

/**
 * "Fit to one page": the styles to try, in order, each a little tighter than
 * the one before. Style only, never content. One setting at a time, each down
 * to its limit before the next: section spacing → line spacing → top/bottom
 * margins → text size (text size never below 9pt here, `HARD_TO_READ_PT`, and
 * never changed if the student already set it below that). Values that are
 * already at or below a step are kept; every value lands on the slider's step grid.
 */
export function fitCandidates(base: TemplateSpec, style: ResumeStyle | undefined): ResumeStyle[] {
  const out: ResumeStyle[] = [];
  let current: ResumeStyle = { ...style };
  const descend = (value: number, limits: { min: number; step: number }, ok: (v: number) => boolean, set: (v: number) => ResumeStyle) => {
    let steps = Math.ceil((value - limits.min) / limits.step - 1e-6) - 1;
    for (; steps >= 0; steps--) {
      const v = Math.round((limits.min + steps * limits.step) * 100) / 100;
      if (!ok(v)) break;
      current = set(v);
      out.push(current);
    }
  };
  const always = () => true;
  descend(current.sectionSpacing ?? 100, STYLE_LIMITS.sectionSpacing, always, (v) => ({ ...current, sectionSpacing: v }));
  descend(current.lineSpacing ?? 100, STYLE_LIMITS.lineSpacing, always, (v) => ({ ...current, lineSpacing: v }));
  const marginY = current.marginY ?? Math.round((base.page.paddingY / PT_PER_INCH) * 100) / 100;
  descend(marginY, STYLE_LIMITS.margin, always, (v) => ({ ...current, marginY: v }));
  const body = current.bodySize ?? 100;
  if (bodySizePt(base, { bodySize: body }) >= HARD_TO_READ_PT) {
    descend(body, STYLE_LIMITS.bodySize, (v) => bodySizePt(base, { bodySize: v }) >= HARD_TO_READ_PT, (v) => ({ ...current, bodySize: v }));
  }
  return out;
}

export type FitResult =
  | { kind: "already" }
  | { kind: "fits"; style: ResumeStyle }
  /** Doesn't fit even at the limits: nothing changes. */
  | { kind: "too-long" };

/**
 * Tries the current style, then each candidate, and returns the FIRST that
 * fits on one page (so it changes as little as possible). `fitsOnePage` lays
 * the resume out with a style: the browser preview's measurement in the app,
 * react-pdf in tests.
 */
export async function fitToOnePage(
  base: TemplateSpec,
  style: ResumeStyle | undefined,
  fitsOnePage: (style: ResumeStyle | undefined) => boolean | Promise<boolean>,
): Promise<FitResult> {
  if (await fitsOnePage(style)) return { kind: "already" };
  for (const candidate of fitCandidates(base, style)) {
    if (await fitsOnePage(candidate)) return { kind: "fits", style: candidate };
  }
  return { kind: "too-long" };
}
