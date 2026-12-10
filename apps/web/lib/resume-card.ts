import "server-only";
import {
  buildResumeCard,
  hashResumeContent,
  scoreResume,
  validPageBreaks,
  type Json,
  type Resume,
  type StoredPageBreaks,
} from "@jobtechuko/shared";
import { countResumeBlocks, layoutKey } from "@jobtechuko/templates";

/**
 * The metadata columns every write of `resumes.data` keeps in step (save,
 * create, duplicate, import, tailor): the template, the rule-based ATS score,
 * the dashboard card and the content hash (`hashResumeContent`, which ignores
 * `meta`: a template or style change isn't a content change). The dashboard
 * reads only these, never `data`. A tailored copy compares its base's
 * content_hash with the one it was made from ("Base updated since tailoring").
 */
export function resumeMetadata(resume: Resume) {
  return {
    template_id: resume.meta.templateId,
    ats_score: scoreResume(resume).score,
    card: buildResumeCard(resume, layoutKey(resume)) as unknown as Json,
    content_hash: hashResumeContent(resume),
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
