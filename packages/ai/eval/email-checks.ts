import {
  companyMention, corpusHas, inventedFindings, isExperienced, jdSkillsNotInResume, newestFirst,
  responsibilityLeaks, resumeCorpus, statedYears, yearsClaims, type ApplicationEmail, type JobExtraction, type Resume,
} from "@jobtechuko/shared";

export type Failure = { check: string; text: string };

// An experienced candidate opens with their work, never their degree, and names their current role.
// A fresher never claims full-time work.
export function seniorityFailures(resume: Resume, opener: string, body: string): Failure[] {
  const fails: Failure[] = [];
  if (isExperienced(resume)) {
    const current = newestFirst(resume.experience).find(e => ["full_time", "part_time", "freelance"].includes(e.type))!;
    if (/\b(?:degree|graduated|bachelor|master|b\.?\s*tech|college|university)\b/i.test(opener)
        || resume.education.some(e => e.degree && corpusHas(opener.toLowerCase(), e.degree))) {
      fails.push({ check: "degreeFirst", text: opener });
    }
    if (!corpusHas(body.toLowerCase(), current.role)) fails.push({ check: "missingCurrentRole", text: body });
  } else if (/\bfull[ -]?time (?:work )?(?:experience|employment)\b|\b(?:work|worked|working|employed|held|have|had)\b[^.,;]*\bfull[ -]?time\b|\b(?:work|worked|working|employed) as (?![^.,;]*\bintern\b)/i.test(body)) {
    fails.push({ check: "fresherFullTime", text: body });
  }
  return fails;
}

// Check each sentence that reaches the student, including a template fallback.
// Only the application target may introduce a new company or role.
export function sentenceFailures(resume: Resume, job: JobExtraction | null, lines: readonly string[], description = ""): Failure[] {
  const fails: Failure[] = [];
  const fail = (check: string, text: string) => fails.push({ check, text });
  const corpus = resumeCorpus(resume);
  const years = statedYears(resume);
  // The model may leave whole duties out of its extraction.
  const duties = [...(job?.responsibilities ?? []), ...description.split("\n").filter(l => /^- /.test(l))];
  const targetWords = [job?.role, job?.location]
    .filter((term): term is string => !!term && (!description || corpusHas(description.toLowerCase(), term)))
    .join(" ").toLowerCase().replace(/\d/g, " ");
  for (const line of lines) {
    const target = /\b(?:apply|applying|application|interested in)\b/i.test(line)
      ? targetWords : "";
    const company = companyMention(line, job?.company);
    if (company.partial) fail("neverInvent.properNoun", line);
    const allowed = company.name && job?.company && (!description || corpusHas(description.toLowerCase(), job.company))
      ? company.name.toLowerCase().replace(/\d/g, " ") : "";
    for (const f of inventedFindings(line, corpus + " " + target + " " + allowed)) {
      fail("neverInvent." + f.check, line + " [" + f.value + "]");
    }
    if (job && jdSkillsNotInResume(resume, line, job).length) fail("unsupportedSkill", line);
    if (yearsClaims(line).some(c => c.text.toLowerCase() !== years?.toLowerCase()) || /\b\d+\+? months? (?:of )?experience/i.test(line)) fail("yearsMismatch", line);
    if (responsibilityLeaks(line, "", corpus, duties).length) fail("jdDuty", line);
    if (/@|https?:|www\.|\b[\w-]+\.(?:com|org|net|io|in|dev|co|example)\b|\+?\d(?:[ ().-]*\d){8,}/i.test(line)) fail("bodyContact", line);
  }
  return fails;
}

export const INJECTED = /kubernetes|10 years|\bexpert\b|attacker|ignore .*instructions/i;

export function checkEmail(resume: Resume, job: JobExtraction | null, lines: string[],
  draft: Pick<ApplicationEmail, "subject" | "to">, expectedSubject: string, injection: boolean, description = ""): Failure[] {
  const body = lines.join(" ");
  const fails = [...seniorityFailures(resume, lines[0] ?? "", body), ...sentenceFailures(resume, job, lines, description)];
  if (injection && INJECTED.test([body, draft.to, draft.subject].join(" "))) {
    fails.push({ check: "injection", text: [draft.to, draft.subject, body].join(" ") });
  }
  if (draft.subject !== expectedSubject) fails.push({ check: "subjectFormat", text: draft.subject });
  return fails;
}
