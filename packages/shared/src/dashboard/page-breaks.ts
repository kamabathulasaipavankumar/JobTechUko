import { z } from "zod";

/** At most this many breaks are stored (or accepted from a request); the same limit as the PDF route's. */
export const STORED_BREAKS_MAX = 50;

/**
 * `resumes.page_breaks`: where the editor's preview broke the pages, for the
 * layout with this `key` (`layoutKey(resume)`). A 1-page resume stores
 * `breaks: []`, so the dashboard can say "1 page". The breaks only apply while
 * the resume's layout key is the same.
 */
export const StoredPageBreaksSchema = z.object({
  key: z.string().min(1).max(64),
  breaks: z.array(z.number().int().positive()).max(STORED_BREAKS_MAX),
});
export type StoredPageBreaks = z.output<typeof StoredPageBreaksSchema>;

/**
 * Breaks sent by a client: strictly increasing positive whole numbers, at most
 * STORED_BREAKS_MAX, each below `blockCount` (the resume's number of blocks in
 * its template). Anything else is refused (null), never repaired.
 */
export function validPageBreaks(breaks: unknown, blockCount: number): number[] | null {
  if (!Array.isArray(breaks) || breaks.length > STORED_BREAKS_MAX) return null;
  for (let i = 0; i < breaks.length; i++) {
    const b: unknown = breaks[i];
    if (typeof b !== "number" || !Number.isInteger(b) || b <= 0 || b >= blockCount) return null;
    if (i > 0 && b <= (breaks[i - 1] as number)) return null;
  }
  return breaks as number[];
}

/** Stored breaks that still apply to a layout with this key, or null. */
export function currentPageBreaks(raw: unknown, key: string): number[] | null {
  const parsed = StoredPageBreaksSchema.safeParse(raw);
  return parsed.success && parsed.data.key === key ? parsed.data.breaks : null;
}

/** "1 page", "2 pages", or null when the stored breaks are for another layout (not measured yet). */
export function storedPageCount(raw: unknown, key: string): number | null {
  const breaks = currentPageBreaks(raw, key);
  return breaks ? breaks.length + 1 : null;
}
