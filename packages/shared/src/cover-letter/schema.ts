import { z } from "zod";
import { TEMPLATE_REASONS } from "../application-email/schema";
import { jsonByteLength } from "../json-byte-length";

export const COVER_LETTER_VERSION = 1;
export const COVER_LETTER_MAX_BYTES = 16 * 1024;

// Each item is one plain-text paragraph. Export supplies all surrounding lines.
const paragraph = z.string().trim().min(1).regex(/^[^\u0000-\u001f\u007f\u2028\u2029]+$/, "Use one paragraph per field");
export const CoverLetterParagraphsSchema = z.array(paragraph).min(3).max(4);
export const CoverLetterEditSchema = z.strictObject({ paragraphs: CoverLetterParagraphsSchema });

const fields = {
  v: z.literal(COVER_LETTER_VERSION),
  jobId: z.uuid(),
  paragraphs: CoverLetterParagraphsSchema,
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
};

export const CoverLetterSchema = z.discriminatedUnion("source", [
  z.strictObject({ ...fields, source: z.literal("ai") }),
  z.strictObject({ ...fields, source: z.literal("template"), templateReason: z.enum(TEMPLATE_REASONS) }),
]).refine(letter => {
  // jsonb::text adds one space per colon and comma in this flat object and its array.
  const keys = Object.keys(letter).length;
  return jsonByteLength(letter) + keys * 2 - 1 + letter.paragraphs.length - 1 <= COVER_LETTER_MAX_BYTES;
}, "Cover letter exceeds 16 KiB");
export type CoverLetter = z.infer<typeof CoverLetterSchema>;

// Omitting the timestamps asserts that there is no existing draft.
export const CoverLetterRequestSchema = z.strictObject({
  mode: z.enum(["ai", "template"]),
  previousCreatedAt: z.iso.datetime().nullable().optional(),
  previousEditedAt: z.iso.datetime().nullable().optional(),
});
export type CoverLetterRequest = z.infer<typeof CoverLetterRequestSchema>;
export type CoverLetterResponse = { ok: true; draft: CoverLetter } | { ok: false; error: string; code?: string };
