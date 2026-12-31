/**
 * Import limits (B6). One place, used by the API route, the landing drop zone,
 * the import page and (later) the mobile app.
 */

/** 4 MB: under Vercel's 4.5 MB request body limit, with room for multipart overhead. */
export const RESUME_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
/** Longer PDFs are rejected before extraction (a limit on what we read, not advice on resume length). */
export const IMPORT_MAX_PDF_PAGES = 5;
/** Extracted text sent to the AI is cut to this length (with a warning). */
export const IMPORT_TEXT_MAX_CHARS = 20_000;
/** Pasted text limits. */
export const IMPORT_PASTE_MIN_CHARS = 80;
export const IMPORT_PASTE_MAX_CHARS = 30_000;

/** Accepted file types, for <input accept> and messages. Checked by magic bytes on the server. */
export const RESUME_UPLOAD_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function formatUploadLimit(bytes = RESUME_UPLOAD_MAX_BYTES): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

/** Resumes per account; the database enforces it with a trigger (migration *_limits_and_hardening.sql). */
export const MAX_RESUMES_PER_USER = 50;
