import { PT_TO_PX } from "./spec";

/** A4 at 96 CSS px per inch: 210 × 297 mm. Templates render at this size; the app scales it. */
export const A4 = { widthPx: 794, heightPx: 1123, widthMm: 210, heightMm: 297 } as const;

/** A measured block: the space above it and its own height, both in pt. */
export type BlockSize = { gap: number; height: number };

/**
 * Page breaks for blocks of these sizes: the indexes of the blocks that start
 * pages 2, 3, … The same rule react-pdf applies to unbreakable blocks:
 * - blocks stack with their gap; a block that would end below `capacity` (pt,
 *   from the top of the content area) starts the next page
 * - a block that starts a page keeps its gap (react-pdf keeps a moved block's
 *   top margin)
 * - a block taller than a page still gets a page to itself (never an empty page)
 * Pure; `pageCapacity(spec)` gives the capacity (margins and slack included).
 */
export function paginate(blocks: readonly BlockSize[], capacity: number): number[] {
  const breaks: number[] = [];
  let bottom = 0;
  let onPage = 0;
  blocks.forEach((block, i) => {
    const end = bottom + block.gap + block.height;
    onPage += 1;
    if (end > capacity + 0.01 && onPage > 1) {
      onPage = 1;
      breaks.push(i);
      bottom = block.gap + block.height;
    } else {
      bottom = end;
    }
  });
  return breaks;
}

/**
 * Sizes of the blocks rendered inside `root` (the preview), from their
 * `data-block` / `data-gap` marks, in pt. Works on scaled pages (CSS
 * transforms): each block is divided by its own page's scale. Null when a page
 * isn't laid out yet (hidden, or not scaled to its column yet), so a
 * half-measured render never changes the breaks.
 */
export function measureBlocks(root: Element): BlockSize[] | null {
  const sizes: BlockSize[] = [];
  const pages = root.querySelectorAll<HTMLElement>("article[data-template]");
  if (pages.length === 0) return null;
  for (const page of Array.from(pages)) {
    const scale = page.getBoundingClientRect().width / A4.widthPx;
    if (!(scale > 0.05)) return null;
    for (const el of Array.from(page.querySelectorAll<HTMLElement>("[data-block]"))) {
      sizes[Number(el.dataset.block)] = { gap: Number(el.dataset.gap), height: el.getBoundingClientRect().height / scale / PT_TO_PX };
    }
  }
  // Every block once, in order (a partial render can't be paginated).
  for (let i = 0; i < sizes.length; i++) if (!sizes[i]) return null;
  return sizes.length > 0 ? sizes : null;
}

/** At most this many breaks are accepted from a download request (a resume this long isn't plausible). */
export const MAX_PAGE_BREAKS = 50;

/** "14,31" ↔ [14, 31]: page breaks in a download URL. */
export function formatPageBreaks(breaks: readonly number[]): string {
  return breaks.join(",");
}

/**
 * Parses page breaks from a download URL. Undefined unless they are strictly
 * increasing positive whole numbers, at most MAX_PAGE_BREAKS of them; the
 * renderer also checks them against the resume's block count.
 */
export function parsePageBreaks(value: string | null | undefined): number[] | undefined {
  if (!value || value.length > 400 || !/^\d{1,4}(,\d{1,4})*$/.test(value)) return undefined;
  const breaks = value.split(",").map(Number);
  if (breaks.length > MAX_PAGE_BREAKS) return undefined;
  return breaks.every((b, i) => b > 0 && (i === 0 || b > breaks[i - 1]!)) ? breaks : undefined;
}
