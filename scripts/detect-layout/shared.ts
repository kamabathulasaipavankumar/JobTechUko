// Narrow entry point for the CLI's TypeScript loader. Use the actual app
// definitions without evaluating AI, tailoring, email and resume fixtures.
export { RESUME_UPLOAD_MAX_BYTES, IMPORT_MAX_PDF_PAGES, IMPORT_PASTE_MAX_CHARS, formatUploadLimit } from "../../packages/shared/src/import/constants";
export { looksScanned, normalizeExtractedText } from "../../packages/shared/src/import/text";
export { ACCENT_IDS, CONTACT_ITEMS, ORIGINAL_LAYOUT_THRESHOLD, OriginalLayoutSchema, SectionTitleSchema } from "../../packages/shared/src/schemas/style";
export { PRODUCT_NAME } from "../../packages/shared/src/brand";
export { effectiveStyle } from "../../packages/shared/src/format/original-layout";
