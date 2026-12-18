import { limitJobTitle } from "../application-email/compose";
import { employerName, indefiniteArticle, isExperienced, newestFirst, statedYears } from "../application-email/template";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { jobTerms } from "../tailoring/match";
import { termAsWritten } from "../tailoring/reorders";
import { letterField } from "./safety";
import { CoverLetterParagraphsSchema } from "./schema";

const sentence = (text: string) => /[.!?]$/.test(text) ? text : text + ".";

const india = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" });

function background(resume: Resume, now: Date): string {
  const work = newestFirst(resume.experience);
  if (isExperienced(resume)) {
    const role = work.find(e => ["full_time", "part_time", "freelance"].includes(e.type))!;
    const years = statedYears(resume);
    const title = letterField(role.role);
    const employer = letterField(employerName(role));
    if (!title) return years ? `I have ${years} of experience.` : "";
    const tense = role.dates?.current ? "I am currently" : "I was most recently";
    const workAt = employer ? " at " + employer : "";
    return sentence(`${tense} ${indefiniteArticle(title)} ${title}${workAt}${years ? ", with " + years + " of experience" : ""}`);
  }
  const edu = resume.education.find(e => !["class_10", "class_12"].includes(e.level));
  const degree = letterField(edu?.degree);
  const field = letterField(edu?.fieldOfStudy);
  const course = degree && field && !degree.toLowerCase().includes(field.toLowerCase()) ? degree + " in " + field : degree ?? field;
  const school = letterField(edu?.institution);
  if (!course || !degree) return "";
  const end = edu?.dates?.end;
  // Compare only at the precision supplied. A year-only course stays ongoing through its final year.
  const today = india.format(now).slice(0, end?.length);
  const status = edu?.dates?.current || (end && (end > today || (end.length === 4 && end === today))) ? "I am pursuing"
    : end && (end < today || end.length === 10) ? "I completed" : null;
  const institution = school ? " at " + school : "";
  return sentence(`${status ?? "My education includes"} ${indefiniteArticle(course)} ${course}${institution}`);
}

// Recognize only explicit actions. Never infer ownership from a fragment or a team result.
const past = /^(?:Unit tested|Co-led|Built|Created|Implemented|Cut|Added|Worked|Designed|Developed|Integrated|Improved|Made|Tested|Optimized|Optimised|Wrote|Led|Maintained|Supported|Contributed|Reduced|Deployed|Automated|Resolved|Managed|Collaborated|Helped|Assisted)\s+/i;
const present = /^(?:Unit test|Co-lead|Build|Create|Implement|Cut|Add|Work|Design|Develop|Integrate|Improve|Make|Test|Optimize|Optimise|Write|Lead|Maintain|Support|Contribute|Reduce|Deploy|Automate|Resolve|Manage|Collaborate|Help|Assist)\s+/i;

function action(raw: string, current: boolean) {
  const text = letterField(raw)?.replace(/^I\s+/, "");
  if (!text || /["“”]/.test(text)) return;
  const verb = past.exec(text) ?? (current && present.exec(text));
  if (!verb) return;
  return sentence(verb[0].toLowerCase() + text.slice(verb[0].length));
}

export function coverLetterEvidence(resume: Resume, job: JobExtraction, limit: 3 | 4 = 3) {
  const terms = jobTerms(job).scorable;
  const work = newestFirst(resume.experience);
  const jobs = work.filter(e => ["full_time", "part_time", "freelance"].includes(e.type));
  const internships = work.filter(e => e.type === "internship");
  const employment = (entry: Resume["experience"][number]) => ({
    label: letterField(employerName(entry)), bullets: entry.bullets, current: !!entry.dates?.current,
    introduced: entry === jobs[0] && !!letterField(entry.role),
    prefix: entry.type === "internship" ? "During my internship at" : "At",
  });
  const projects = resume.projects.map(p => ({
    label: letterField(p.name), bullets: p.bullets, current: !!p.dates?.current, prefix: "On", introduced: false,
  }));
  const entries = [
    ...jobs.map(employment),
    ...(jobs.length ? projects : []),
    ...internships.map(employment),
    ...(jobs.length ? [] : projects),
  ];
  const seen = new Set<string>();
  const candidates = entries.flatMap(({ label, bullets, current, prefix, introduced }) => {
    if (!label) return [];
    return bullets.flatMap(raw => {
      const text = action(raw, current);
      if (!text || seen.has(text)) return [];
      const matches = terms.map(t => termAsWritten(text, t)).filter((s): s is string => !!s);
      if (prefix === "On" && !matches.length) return [];
      seen.add(text);
      return [{ label, prefix, text, matches, current, introduced }];
    }).sort((a, b) => b.matches.length - a.matches.length);
  });
  const selected = candidates.slice(0, limit);
  // Reserve one AI example for earlier work when the current job fills every slot.
  if (limit === 4 && selected.length === limit && selected.every(e => e.introduced)) {
    const older = candidates.find(e => !e.introduced && e.prefix === "At");
    if (older) selected[limit - 1] = older;
  }
  return selected;
}

type Evidence = ReturnType<typeof coverLetterEvidence>[number];

export function evidenceLead(source: Evidence, previous?: Evidence) {
  if (!previous && source.introduced) return "In this role, ";
  if (previous?.label === source.label && previous.prefix === source.prefix) return "";
  return `${source.prefix} ${source.label}, `;
}

function example(source: Evidence, index: number, entries: Evidence[]) {
  const lead = evidenceLead(source, entries[index - 1]);
  return `${lead}I ${!lead && index === 1 ? "also " : ""}${source.text}`;
}

function roleFit(skills: string[], copyId: string) {
  const focus = skills.join(" and ");
  const variants = focus ? [
    `This role calls for ${focus}, which matches the work I have been doing.`,
    `I am interested in this role because it would let me build on my work with ${focus}.`,
    `The focus on ${focus} matches the work I have been doing, and I would like to continue it.`,
  ] : [
    "I would like to learn more about the priorities for this role.",
    "I am interested in how my background fits the needs of this team.",
    "I would like to learn more about the work involved in this position.",
  ];
  let hash = 0;
  for (const char of copyId.toLowerCase()) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return variants[hash % variants.length]!;
}

/** No model, raw JD, inferred years, or company narrative. Sparse resumes get a shorter letter. */
export function coverLetterTemplate(resume: Resume, job: JobExtraction, copyId: string, now = new Date()): string[] {
  const role = letterField(job.role);
  const company = letterField(job.company);
  const target = role ? `the ${role} position` : "the advertised position";
  const opening = sentence(`I am applying for ${target}${company ? " at " + company : ""}`);
  const intro = background(resume, now);
  const examples = coverLetterEvidence(resume, job);
  const skills = [...new Set(examples.flatMap(e => e.matches))].slice(0, 2);
  const paragraphs = [
    [opening, intro].filter(Boolean).join(" "),
    examples.map(example).join(" "),
    roleFit(skills, copyId),
    "I would welcome the chance to discuss how I can contribute. Thank you for your time and consideration.",
  ];
  return CoverLetterParagraphsSchema.parse(limitJobTitle(paragraphs.filter(Boolean), role));
}
