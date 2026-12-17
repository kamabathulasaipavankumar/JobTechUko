import type { Resume } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";

const DEGREE_LEVELS = new Set(["postgraduate", "undergraduate", "diploma"]);

/**
 * The free template's sentences: built in code from the copy and the job's
 * role and company only, so it can never invent anything. Used when the
 * student picks [Use free template], and when AI is off, the quota is used up
 * or the model's draft doesn't pass the filter. `now` decides the tense of a
 * course in progress.
 */
export function templateLines(resume: Resume, extraction: Pick<JobExtraction, "role" | "company"> | null, now: Date): string[] {
  const role = extraction?.role?.trim();
  const company = extraction?.company?.trim();
  const lines = [`I am applying for ${role ? `the ${role} role` : "the open role"}${company ? ` at ${company}` : ""}.`];

  const edu = resume.education.find((e) => DEGREE_LEVELS.has(e.level)) ?? resume.education[0];
  if (edu) {
    const course = [edu.degree, edu.fieldOfStudy && `in ${edu.fieldOfStudy}`].filter(Boolean).join(" ");
    const month = now.toISOString().slice(0, 7);
    const ongoing = edu.dates?.current || (edu.dates?.end !== undefined && edu.dates.end >= month);
    lines.push(
      course
        ? `${ongoing ? "I am pursuing" : "I completed"} ${course} at ${edu.institution}.`
        : `${ongoing ? "I study" : "I studied"} at ${edu.institution}.`,
    );
  }

  const skills = [...new Set(resume.skills.flatMap((g) => g.skills))].slice(0, 5);
  if (skills.length > 1) lines.push(`My skills include ${skills.slice(0, -1).join(", ")} and ${skills.at(-1)}.`);
  else if (skills.length === 1) lines.push(`My skills include ${skills[0]}.`);

  const job = resume.experience[0];
  const project = resume.projects[0];
  if (job) lines.push(`${job.dates?.current ? "I work" : "I worked"} as ${job.role} at ${job.organization}.`);
  else if (project) lines.push(`One of my projects is ${project.name}.`);

  lines.push("I would be glad to discuss how my skills match this role.");
  return lines;
}
