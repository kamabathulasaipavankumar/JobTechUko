import "server-only";
import {
  buildResumeCard,
  scoreResume,
  validPageBreaks,
  type Json,
  type Resume,
  type StoredPageBreaks,
} from "@jobtechuko/shared";
import { countResumeBlocks, layoutKey } from "@jobtechuko/templates";

/**
 * The metadata columns every write of `resumes.data` keeps in step (save,
 * create, duplicate, import): the template, the rule-based ATS score and the
 * dashboard card. The dashboard reads only these, never `data`.
 */
export function resumeMetadata(resume: Resume) {
  return {
    template_id: resume.meta.templateId,
    ats_score: scoreResume(resume).score,
    card: buildResumeCard(resume, layoutKey(resume)) as unknown as Json,
  };
}

/**
 * Page breaks a client measured for this exact resume, ready for
 * `resumes.page_breaks`, or null when they don't fit it. The key is computed
 * here from the resume being stored, never taken from the client, and each
 * break must be below the resume's block count.
 */
export function storedPageBreaks(resume: Resume, breaks: unknown): StoredPageBreaks | null {
  const valid = validPageBreaks(breaks, countResumeBlocks(resume));
  return valid ? { key: layoutKey(resume), breaks: valid } : null;
}
