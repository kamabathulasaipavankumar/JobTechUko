import type { LayoutSkipReason } from "./pipeline";

/**
 * What the import review says about "Your original layout": detected, or why
 * not, in plain words. Every message ends by pointing at the template list.
 */
export type LayoutMessage = { tone: "detected" | "fallback"; title: string; body: string };

const PICK = "Pick a template below; you can change it any time.";

export const LAYOUT_SKIP_MESSAGES = Object.freeze<Record<LayoutSkipReason, string>>({
  docx: "Your content is imported. We can copy the original layout only from a PDF — export your Word file as PDF and import that to keep its look.",
  // A scan with no readable text never gets here: the import route refuses it first.
  scanned: "Your content is imported, but this PDF looks scanned, so we couldn't copy its layout.",
  two_column:
    "Your content is imported. Your PDF uses two columns; our templates use one column so ATS software reads everything in the right order.",
  low_confidence: "Your content is imported, but we couldn't detect the original layout clearly enough to copy it.",
  unsupported_pdf: "Your content is imported, but we couldn't read this PDF's layout.",
});

export function layoutMessage(input: { hasProfile: boolean; reason?: LayoutSkipReason }): LayoutMessage | null {
  if (input.hasProfile) {
    return {
      tone: "detected",
      title: "Your original layout was detected",
      body: "We've selected it below: your fonts, headings and section order on a clean, ATS-friendly page. Pick another template if you prefer.",
    };
  }
  if (!input.reason) return null;
  return { tone: "fallback", title: "Original layout not available", body: `${LAYOUT_SKIP_MESSAGES[input.reason]} ${PICK}` };
}
