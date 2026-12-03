import { IMPORT_TEXT_MAX_CHARS } from "./constants";

/**
 * Text checks that run BEFORE any quota is reserved: a scanned (image-only) PDF
 * has little or no text layer, and must never cost the student an import.
 */

/** Tidy extracted text: unify line breaks, drop control characters, collapse runs of spaces and blank lines. */
export function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F­]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const SCANNED_MIN_CHARS = 200;
export const SCANNED_MIN_WORDS = 40;
export const SCANNED_MIN_CHARS_PER_PAGE = 60;

/** True when the text is too thin to be a real text-based resume (scanned, image or empty). */
export function looksScanned(text: string, pages = 1): boolean {
  const chars = text.replace(/\s/g, "").length;
  const words = (text.match(/[\p{L}\p{N}]{2,}/gu) ?? []).length;
  return chars < SCANNED_MIN_CHARS || words < SCANNED_MIN_WORDS || chars / Math.max(1, pages) < SCANNED_MIN_CHARS_PER_PAGE;
}

/** Cut to the AI input limit at a line break where possible. */
export function capImportText(text: string, max = IMPORT_TEXT_MAX_CHARS): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const cut = text.lastIndexOf("\n", max);
  return { text: text.slice(0, cut > max * 0.8 ? cut : max), truncated: true };
}
