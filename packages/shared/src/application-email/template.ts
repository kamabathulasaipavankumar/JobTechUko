import { yearsClaims } from "../edits/years-claims";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { jobTerms, textHasJobTerm } from "../tailoring/match";
import { termAsWritten } from "../tailoring/reorders";

const DEGREE_LEVELS = new Set(["postgraduate", "undergraduate", "diploma"]);
/** Work that isn't an internship: a resume with one is "experienced". */
const WORK_TYPES = new Set(["full_time", "part_time", "freelance"]);
/** At most this many skill sentences, each naming 1-2 of the job's terms from one real bullet. */
const SKILL_LINES = 2;

type Experience = Resume["experience"][number];
type TemplateJob = Pick<JobExtraction, "role" | "company"> & Partial<Pick<JobExtraction, "mustHave" | "niceToHave" | "keywords">>;

/** "Example Pvt. Ltd." + "." -> one full stop. */
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** Letter names have their own sounds (an S, a U). Prefer spoken-word exceptions first. */
export function indefiniteArticle(title: string) {
  const word = title.trimStart();
  if (/^(?:honest|honou?r|hour|heir)/i.test(word)) return "an";
  if (/^(?:uni(?:v|t|f|on)|user|use|euro|one\b|NASA\b|NATO\b|SaaS\b)/i.test(word)) return "a";
  if (/^[A-Z](?:[A-Z]|[.&-]|\s|$)/.test(word)) return /^[AEFHILMNORSX]/.test(word) ? "an" : "a";
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/** Imported headings can include the location twice. Only strip a separate, matching suffix. */
export function employerName({ organization, location }: Pick<Experience, "organization" | "location">): string {
  const name = organization.trim();
  const place = location?.trim();
  if (!place || name.slice(-place.length).toLowerCase() !== place.toLowerCase()) return name;
  const prefix = name.slice(0, -place.length);
  if (!/[\s,|–—]$/.test(prefix)) return name;
  return prefix.replace(/(?:\s+-|[,|–—])?\s*$/, "").trimEnd() || name;
}

/** Has work that isn't only internships (full-time, part-time or freelance). */
export function isExperienced(resume: Resume): boolean {
  return resume.experience.some((e) => WORK_TYPES.has(e.type));
}

/** Newest first: current roles, then by end date, then by start date; undated ones keep the resume's order, last. */
export function newestFirst(entries: readonly Experience[]): Experience[] {
  const key = (e: Experience) => (e.dates?.current ? "9999-99" : (e.dates?.end ?? e.dates?.start ?? ""));
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const ka = key(a.e);
      const kb = key(b.e);
      if (ka !== kb) return ka === "" ? 1 : kb === "" ? -1 : kb.localeCompare(ka);
      return (b.e.dates?.start ?? "").localeCompare(a.e.dates?.start ?? "") || a.i - b.i;
    })
    .map(({ e }) => e);
}

/**
 * The years of experience the resume itself states (headline, then summary),
 * exactly as written ("2.5+ years", "over 3 years"), only when "experience"
 * follows it ("3 years of experience", "3+ years of professional experience");
 * null when it states none. Never computed from dates.
 */
export function statedYears(resume: Resume): string | null {
  for (const text of [resume.personal.headline, resume.summary]) {
    if (!text) continue;
    for (const claim of yearsClaims(text)) {
      const after = text.slice(text.indexOf(claim.text) + claim.text.length);
      if (/^\s+(?:of\s+)?(?:[a-z-]+\s+){0,2}experience\b/i.test(after)) {
        return claim.text.replace(/\byrs\b/i, "years").replace(/\byr\b/i, "year");
      }
    }
  }
  return null;
}

/**
 * The free template's sentences: built in code from the copy and the job's
 * extraction only, so it can never invent anything. Used when the student
 * picks Free template, and when AI is off, the quota is used up or the
 * model's draft doesn't pass the filter. `now` decides the tense of a course
 * in progress.
 *
 * - Fresher (no work beyond internships): the role, the degree, a few skills,
 *   the first internship or project.
 * - Experienced: the most recent role (with the years only when the resume
 *   states them), the roles newest first (the current or latest always,
 *   internships only if there's room), then 1-2 of the job's terms per
 *   sentence from one real bullet of that entry. No degree line.
 */
export function templateLines(resume: Resume, extraction: TemplateJob | null, now: Date): string[] {
  const role = extraction?.role?.trim();
  const company = extraction?.company?.trim();
  const applying = `${role ? `the ${role} role` : "the open role"}${company ? ` at ${company}` : ""}`;
  if (isExperienced(resume)) return experiencedLines(resume, extraction, applying);

  const lines = [`I am applying for ${applying}.`];
  const edu = resume.education.find((e) => DEGREE_LEVELS.has(e.level)) ?? resume.education[0];
  if (edu) {
    const course = [edu.degree, edu.fieldOfStudy && `in ${edu.fieldOfStudy}`].filter(Boolean).join(" ");
    const month = now.toISOString().slice(0, 7);
    const ongoing = edu.dates?.current || (edu.dates?.end !== undefined && edu.dates.end >= month);
    lines.push(
      sentence(
        course
          ? `${ongoing ? "I am pursuing" : "I completed"} ${course} at ${edu.institution}`
          : `${ongoing ? "I study" : "I studied"} at ${edu.institution}`,
      ),
    );
  }

  const skills = [...new Set(resume.skills.flatMap((g) => g.skills))].slice(0, 5);
  if (skills.length > 1) lines.push(`My skills include ${skills.slice(0, -1).join(", ")} and ${skills.at(-1)}.`);
  else if (skills.length === 1) lines.push(`My skills include ${skills[0]}.`);

  const job = resume.experience[0];
  const project = resume.projects[0];
  if (job) lines.push(sentence(`${job.dates?.current ? "I work" : "I worked"} as ${job.role} at ${employerName(job)}`));
  else if (project) lines.push(`One of my projects is ${project.name}.`);

  lines.push("I would be glad to discuss how my skills match this role.");
  return lines;
}

function experiencedLines(resume: Resume, extraction: TemplateJob | null, applying: string): string[] {
  const all = newestFirst(resume.experience);
  const work = all.filter((e) => WORK_TYPES.has(e.type));
  const latest = work[0]!;
  const years = statedYears(resume);

  const lines = [
    years
      ? `I am ${indefiniteArticle(latest.role)} ${latest.role} with ${years} of experience, and I am applying for ${applying}.`
      : `I am applying for ${applying}.`,
  ];

  // The current or latest role always; a second slot for the next role, else an internship if there's room.
  const [second] = [...work.slice(1), ...all.filter((e) => e.type === "internship")];
  const first = latest.dates?.current
    ? `I currently work as ${latest.role} at ${employerName(latest)}`
    : `Most recently, I worked as ${latest.role} at ${employerName(latest)}`;
  lines.push(sentence(second ? `${first}, and before that as ${second.role} at ${employerName(second)}` : first));

  // 1-2 of the job's terms per sentence, each from one real bullet (as the bullet writes them).
  const terms = extraction ? jobTerms({ mustHave: [], niceToHave: [], keywords: [], ...extraction } as JobExtraction).scorable : [];
  const used = new Set<string>();
  for (const entry of [...work, ...all.filter((e) => !WORK_TYPES.has(e.type))]) {
    if (lines.length - 2 >= SKILL_LINES) break; // after the opening and the roles
    for (const bullet of entry.bullets) {
      const named = terms
        .filter((t) => !used.has(t.key) && textHasJobTerm(bullet, t))
        .map((t) => ({ key: t.key, text: termAsWritten(bullet, t) }))
        .filter((t): t is { key: string; text: string } => t.text !== null)
        .filter((t, i, list) => list.findIndex((x) => x.text.toLowerCase() === t.text.toLowerCase()) === i)
        .slice(0, 2);
      if (named.length === 0) continue;
      for (const t of named) used.add(t.key);
      const what = named.map((t) => t.text).join(" and ");
      lines.push(sentence(`At ${employerName(entry)}, I worked with ${what}`));
      break; // one sentence per entry
    }
  }

  lines.push("I would be glad to discuss how my experience matches this role.");
  return lines;
}
