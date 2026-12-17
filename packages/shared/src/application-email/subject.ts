import { normalizeDashes } from "../edits/dashes";

export const SUBJECT_MAX = 150;

/** What the job post says about the subject line, found in code. */
export type SubjectInstruction = {
  /** A subject the post gives ("Subject: Application for UI Engineer - <Your Name>"), as written. */
  format: string | null;
  /** A job code or requisition id ("REQ-2041", "JC/UI/07"). */
  jobCode: string | null;
};

// "Subject: …", "subject line should be …", "with the subject '…'", "mention … in the subject line as …"
const SUBJECT_FORMAT =
  /\bsubject(?:\s+line)?\s*(?:should\s+be|must\s+be|as|:|-|=)\s*["“'‘]?([^"”’\n]{3,200}?)["”'’]?\s*(?:\.?\s*$|\n|\.\s)/im;
// "Job Code: REQ-2041", "Req ID #4471", "Ref. No. JC/UI/07", "Position ID - SE-12". The code needs a digit.
const JOB_CODE =
  /\b(?:job\s*(?:code|id|ref(?:erence)?(?:\s*(?:no\.?|number))?)|req(?:uisition)?\.?\s*(?:id|no\.?|number|code)?|ref(?:erence)?\.?\s*(?:no\.?|number|id|code)|position\s*(?:code|id|no\.?)|opening\s*id)(?![a-z])\s*[:#.-]?\s*([A-Z0-9][A-Z0-9/_.-]{1,30}[A-Z0-9])\b/gi;

const NAME_SLOT = /<\s*(?:your\s+)?(?:full\s+)?name\s*>|\[\s*(?:your\s+)?(?:full\s+)?name\s*\]|\{\s*(?:your\s+)?(?:full\s+)?name\s*\}|\byour\s+(?:full\s+)?name\b/gi;
const ROLE_SLOT = /<\s*(?:position|role|job\s+title)\s*>|\[\s*(?:position|role|job\s+title)\s*\]|\{\s*(?:position|role|job\s+title)\s*\}/gi;
const CODE_SLOT = /<\s*(?:job\s+code|req(?:uisition)?\s+id|ref(?:erence)?\s+no\.?)\s*>|\[\s*(?:job\s+code|req(?:uisition)?\s+id|ref(?:erence)?\s+no\.?)\s*\]/gi;

export function findSubjectInstruction(jd: string): SubjectInstruction {
  const text = normalizeDashes(jd);
  const format = SUBJECT_FORMAT.exec(text)?.[1]?.trim() ?? null;
  // The first code with a digit ("Job ID: please apply" is no code).
  const code = [...text.matchAll(JOB_CODE)].map((m) => m[1]!).find((c) => /\d/.test(c)) ?? null;
  return {
    format: format && /[a-z]/i.test(format) ? format : null,
    jobCode: code ? code.toUpperCase() : null,
  };
}

/**
 * One safe subject line: no line breaks (a mailto/Gmail link can't add
 * headers through it), no addresses or links, single spaces, at most SUBJECT_MAX.
 */
export function cleanSubject(subject: string): string {
  return normalizeDashes(subject)
    .replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ")
    .replace(/\S+@\S+|\bhttps?:\/\/\S+|\bwww\.\S+/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, SUBJECT_MAX)
    .trim();
}

/**
 * The subject the job post asks for: its format (filling "<Your Name>",
 * "[Role]" and "<Job Code>" slots; a job code the format doesn't hold is
 * added at the end), else the default with its job code; null when the post
 * gives neither (then `defaultSubject`).
 */
export function subjectFromJobPost(
  instruction: SubjectInstruction,
  { name, role }: { name: string; role?: string | null },
): string | null {
  const roleText = role?.trim() || "the open role";
  if (instruction.format) {
    let subject = instruction.format.replace(NAME_SLOT, name).replace(ROLE_SLOT, roleText);
    if (instruction.jobCode) subject = subject.replace(CODE_SLOT, instruction.jobCode);
    if (instruction.jobCode && !subject.toUpperCase().includes(instruction.jobCode)) subject = `${subject} - ${instruction.jobCode}`;
    return cleanSubject(subject) || null;
  }
  if (instruction.jobCode) return defaultSubject({ name, role, jobCode: instruction.jobCode });
  return null;
}

/** Between the parts of the default subject (an en dash; each part is cleaned on its own). */
export const SUBJECT_SEPARATOR = " – ";

/**
 * "Application for <Role> – <Full name>", plus " – <job code>" when the post
 * has one. Always made in code: no degree or skill suffix, nothing from the model.
 */
export function defaultSubject({ name, role, jobCode }: { name: string; role?: string | null; jobCode?: string | null }): string {
  const parts = [`Application for ${role?.trim() || "the open role"}`, name, ...(jobCode ? [jobCode] : [])];
  return parts.map(cleanSubject).filter(Boolean).join(SUBJECT_SEPARATOR).slice(0, SUBJECT_MAX).trim();
}
