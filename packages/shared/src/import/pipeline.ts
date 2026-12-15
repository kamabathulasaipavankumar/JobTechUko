import type { Resume } from "../schemas/resume";
import type { ImportDraft } from "./draft";
import { groundDraft } from "./ground";
import { draftToResume } from "./map";
import { restoreContacts, type RedactionMap } from "./redact";
import { importWarnings, type ImportWarning } from "./warnings";

/**
 * After the AI: restore contacts → never-invent grounding against the original
 * text → map to a Resume with fresh ids → warnings. Pure; the import route runs
 * it as the metered task's post-process step (a throw refunds the import).
 */
export function finishImport(
  draft: ImportDraft,
  {
    values,
    sourceText,
    truncated,
    newId,
  }: { values: RedactionMap; sourceText: string; truncated: boolean; newId: () => string },
): ImportResult {
  const restored = restoreContacts(draft, values);
  const grounded = groundDraft(restored.value, sourceText);
  const dropped = restored.unknown + grounded.dropped;
  const { resume, stats } = draftToResume(grounded.draft, { newId });
  return { resume, warnings: importWarnings(resume, { stats, dropped, truncated }), dropped };
}

/** The parsed resume may be incomplete (invalid) until the student fixes it on the review screen. */
export type ImportResult = { usageId?: string; resume: Resume; warnings: ImportWarning[]; dropped: number };

/** Error codes of POST /api/import (the web page and the mobile app map them to UI). */
export type ImportErrorCode =
  | "unauthorized"
  | "forbidden"
  | "too_large"
  | "empty"
  | "unsupported_type"
  | "old_doc"
  | "image"
  | "too_many_pages"
  | "unsafe_file"
  | "unreadable"
  | "scanned"
  | "no_text"
  | "text_too_short"
  | "text_too_long"
  | "resume_limit"
  | "ai";

export type ImportResponse = ({ ok: true } & ImportResult) | { ok: false; code: ImportErrorCode | "consent_required"; error: string };
