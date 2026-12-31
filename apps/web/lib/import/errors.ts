import { IMPORT_MAX_PDF_PAGES, IMPORT_PASTE_MAX_CHARS, formatUploadLimit, type ImportErrorCode } from "@jobtechuko/shared";

/** A file or text problem found before any quota is used. */
export class ImportFileError extends Error {
  constructor(readonly code: ImportErrorCode) {
    super(code);
    this.name = "ImportFileError";
  }
}

/** Plain messages for every import error code (the web page shows them as-is). */
export const IMPORT_ERROR_MESSAGE: Record<ImportErrorCode, string> = {
  unauthorized: "Please log in again to import your resume.",
  forbidden: "This request isn't allowed. Reload the page and try again.",
  too_large: `That file is larger than ${formatUploadLimit()}. Please choose a smaller one.`,
  empty: "That file looks empty. Please choose another one.",
  unsupported_type: "Please upload a PDF or DOCX file.",
  old_doc: "Old .doc files aren't supported. Open it in Word or Google Docs and save it as .docx or PDF.",
  image: "That's an image, not a document. Upload the original PDF or DOCX, or paste the text instead.",
  too_many_pages: `That PDF has more than ${IMPORT_MAX_PDF_PAGES} pages, the most we can read. Upload a shorter version, or paste your most recent experience.`,
  unsafe_file: "We couldn't open that file safely. Save it again as PDF or DOCX and try once more.",
  unreadable: "We couldn't read that file. It may be damaged or password-protected. Try saving it again, or paste the text.",
  scanned: "This looks like a scanned resume. Upload the original PDF/DOCX or paste the text instead.",
  no_text: "We couldn't find text in this document (it may be in text boxes or images). Paste the text instead.",
  text_too_short: "That's too short to be a resume. Paste your whole resume.",
  text_too_long: `That's more text than we can read at once (${IMPORT_PASTE_MAX_CHARS.toLocaleString("en-IN")} characters). Paste your most recent experience first.`,
  resume_limit: "You've reached 50 base resumes. Delete one you don't need, then import again.",
  ai: "Something went wrong. Please try again.",
};

export const IMPORT_ERROR_STATUS: Record<ImportErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  too_large: 413,
  empty: 400,
  unsupported_type: 415,
  old_doc: 415,
  image: 415,
  too_many_pages: 422,
  unsafe_file: 422,
  unreadable: 422,
  scanned: 422,
  no_text: 422,
  text_too_short: 400,
  text_too_long: 413,
  resume_limit: 409,
  ai: 503,
};
