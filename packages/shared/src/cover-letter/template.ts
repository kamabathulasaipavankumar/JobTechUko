import { isExperienced, newestFirst, statedYears } from "../application-email/template";
import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { jobTerms } from "../tailoring/match";
import { termAsWritten } from "../tailoring/reorders";
import { letterField } from "./safety";
import { CoverLetterParagraphsSchema } from "./schema";

const sentence = (text: string) => /[.!?]$/.test(text) ? text : text + ".";

function background(resume: Resume): string {
  const work = newestFirst(resume.experience);
  if (isExperienced(resume)) {
    const role = work.find(e => ["full_time", "part_time", "freelance"].includes(e.type))!;
    const years = statedYears(resume);
    const title = letterField(role.role);
    const employer = letterField(role.organization);
    return [
      title && sentence(`My ${role.dates?.current ? "current role is" : "most recent role was"} ${title}${employer ? " at " + employer : ""}`),
      years && `I have ${years} of experience.`,
    ].filter(Boolean).join(" ");
  }
  const edu = resume.education.find(e => !["class_10", "class_12"].includes(e.level));
  const degree = letterField(edu?.degree);
  const field = letterField(edu?.fieldOfStudy);
  const course = degree && field && !degree.toLowerCase().includes(field.toLowerCase()) ? degree + " in " + field : degree ?? field;
  const school = letterField(edu?.institution);
  const internship = work.find(e => e.type === "internship");
  const employer = letterField(internship?.organization);
  return [
    course && sentence(`My studies include ${course}${school ? " at " + school : ""}`),
    employer && sentence(`I ${internship?.dates?.current ? "am completing" : "undertook"} an internship at ${employer}`),
  ].filter(Boolean).join(" ");
}

// Keep a bullet with its own source. A term in a skills list or another entry cannot
// turn a requested skill into something used on this project.
function evidence(resume: Resume, job: JobExtraction) {
  const terms = jobTerms(job).scorable;
  const entries = [
    ...newestFirst(resume.experience).map(e => ({ label: letterField(e.organization), prefix: "At", bullets: e.bullets })),
    ...resume.projects.map(p => ({ label: letterField(p.name), prefix: "On", bullets: p.bullets })),
  ];
  const seen = new Set<string>();
  return entries.flatMap(({ label, prefix, bullets }) => bullets.flatMap(raw => {
    const text = letterField(raw);
    if (!label || !text || seen.has(text)) return [];
    seen.add(text);
    const matches = terms.map(t => termAsWritten(text, t)).filter((s): s is string => !!s);
    return [{ label, prefix, text, matches }];
  })).sort((a, b) => b.matches.length - a.matches.length).slice(0, 2);
}

function example({ label, prefix, text }: ReturnType<typeof evidence>[number], index: number, entries: ReturnType<typeof evidence>) {
  const previous = entries[index - 1];
  const context = previous?.label === label && previous.prefix === prefix ? "I also" : `${prefix} ${label}, I`;
  // Add a subject only to clear action verbs. Preserve fragments, acronyms and passive results verbatim.
  if (/^(?:Built|Created|Implemented|Cut|Added|Worked|Designed|Developed|Integrated|Improved|Made|Tested|Optimized|Optimised|Wrote|Led)\b/.test(text)) {
    return sentence(`${context} ${text[0]!.toLowerCase()}${text.slice(1)}`);
  }
  return `My resume describes the work at ${label} in these terms: “${sentence(text)}”`;
}

/** No model, raw JD, inferred years, or company narrative. Sparse resumes get a shorter letter. */
export function coverLetterTemplate(resume: Resume, job: JobExtraction): string[] {
  const role = letterField(job.role);
  const company = letterField(job.company);
  const target = role ? `the ${role} position` : "the advertised position";
  const opening = sentence(`I am applying for ${target}${company ? " at " + company : ""}`);
  const intro = background(resume);
  const examples = evidence(resume, job);
  const skills = [...new Set(examples.flatMap(e => e.matches))].slice(0, 2);
  const paragraphs = [
    (isExperienced(resume) ? [intro, opening] : [opening, intro]).filter(Boolean).join(" "),
    examples.map(example).join(" "),
    skills.length
      ? `The emphasis on ${skills.join(" and ")} in the job description is what drew me to this role. I would welcome the chance to discuss the decisions behind this work and how I could apply what I learned to the problems your team is working on.`
      : "I would like to learn more about the priorities for this role and discuss how my background fits the work you need done.",
    "Thank you for considering my application. I would be glad to answer questions about my resume and discuss the position in an interview.",
  ];
  return CoverLetterParagraphsSchema.parse(paragraphs.filter(Boolean));
}
