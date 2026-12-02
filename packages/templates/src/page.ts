/** A4 at 96 CSS px per inch: 210 × 297 mm. Templates render at this size; the app scales it. */
export const A4 = { widthPx: 794, heightPx: 1123, widthMm: 210, heightMm: 297 } as const;

/**
 * How many A4 pages content of this height needs, rounded UP to one decimal
 * so an overflow never reads as "1.0 pages" (review C3). 2px tolerance for rounding.
 */
export function estimatePages(contentHeightPx: number): { overflows: boolean; pages: number } {
  const overflows = contentHeightPx > A4.heightPx + 2;
  if (!overflows) return { overflows: false, pages: 1 };
  return { overflows: true, pages: Math.ceil((contentHeightPx / A4.heightPx) * 10) / 10 };
}
