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
  return [
    course && sentence(`My studies include ${course}${school ? " at " + school : ""}`),
  ].filter(Boolean).join(" ");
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

function evidence(resume: Resume, job: JobExtraction) {
  const terms = jobTerms(job).scorable;
  const work = newestFirst(resume.experience);
  const jobs = work.filter(e => ["full_time", "part_time", "freelance"].includes(e.type));
  const internships = work.filter(e => e.type === "internship");
  const employment = (entry: Resume["experience"][number]) => ({
    label: letterField(entry.organization), bullets: entry.bullets, current: !!entry.dates?.current,
    prefix: entry.type === "internship" ? "During my internship at" : "At",
  });
  const projects = resume.projects.map(p => ({
    label: letterField(p.name), bullets: p.bullets, current: !!p.dates?.current, prefix: "On",
  }));
  const entries = [
    ...jobs.map(employment),
    ...(jobs.length ? projects : []),
    ...internships.map(employment),
    ...(jobs.length ? [] : projects),
  ];
  const seen = new Set<string>();
  return entries.flatMap(({ label, bullets, current, prefix }) => {
    if (!label) return [];
    return bullets.flatMap(raw => {
      const text = action(raw, current);
      if (!text || seen.has(text)) return [];
      const matches = terms.map(t => termAsWritten(text, t)).filter((s): s is string => !!s);
      if (prefix === "On" && !matches.length) return [];
      seen.add(text);
      return [{ label, prefix, text, matches }];
    }).sort((a, b) => b.matches.length - a.matches.length);
  }).slice(0, 3);
}

function example({ label, prefix, text }: ReturnType<typeof evidence>[number], index: number, entries: ReturnType<typeof evidence>) {
  const previous = entries[index - 1];
  const same = previous?.label === label && previous.prefix === prefix;
  return same ? `I ${index === 1 ? "also " : ""}${text}` : `${prefix} ${label}, I ${text}`;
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
