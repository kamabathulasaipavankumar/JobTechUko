import { PRODUCT_NAME } from "../brand";
import type { LayoutSkipReason } from "./pipeline";

/**
 * What the import review says about "Your original layout": detected, or why
 * not, in plain words. Every message ends by pointing at the template list.
 */
export type LayoutMessage = { tone: "detected" | "fallback"; title: string; body: string };

const PICK = "Pick a template below; you can change it any time.";

export const LAYOUT_SKIP_MESSAGES = Object.freeze<Record<LayoutSkipReason, string>>({
  docx: "We can match your original layout only from a PDF. This file is a Word document.",
  scanned: "Your PDF looks like a scan, so we couldn't read its layout.",
  two_column:
    `Your PDF uses two columns. ${PRODUCT_NAME} templates use one column, so ATS software reads them in the right order.`,
  low_confidence: "We couldn't detect your original layout clearly enough to copy it.",
  unsupported_pdf: "We couldn't read the layout of this PDF.",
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
