import {
  ACTION_VERBS,
  AnalysisResultSchema,
  EDITABLE_FIELDS,
  untrusted,
  untrustedDataRule,
  type AnalysisResult,
  type EditCore,
  type Resume,
} from "@resumora/shared";
import { defineTask } from "../task";

/**
 * "Get AI feedback": overall summary, strengths, gaps, per-section feedback
 * and change proposals (ResumeEdit without ids). The server post-filters every
 * proposal (target exists, expected text matches, never-invent) before storing.
 */

/**
 * What the model sees: content with ids, and NO personal data. Name, email,
 * phone, city/state and every link are removed (only the headline is kept from
 * Basics). Data minimization: the model doesn't need them to give feedback.
 */
export function slimResumeForAi(resume: Resume) {
  return {
    personal: { headline: resume.personal.headline ?? "" },
    summary: resume.summary ?? "",
    education: resume.education.map(({ id, level, institution, degree, fieldOfStudy, boardOrUniversity, dates, score, highlights }) => ({
      id, level, institution, degree, fieldOfStudy, boardOrUniversity, dates, score, highlights,
    })),
    experience: resume.experience.map(({ id, type, role, organization, dates, bullets }) => ({ id, type, role, organization, dates, bullets })),
    projects: resume.projects.map(({ id, name, role, description, techStack, dates, bullets }) => ({
      id, name, role, description, techStack, dates, bullets,
    })),
    skills: resume.skills,
    certifications: resume.certifications.map(({ id, name, issuer, date }) => ({ id, name, issuer, date })),
    achievements: resume.achievements,
    positionsOfResponsibility: resume.positionsOfResponsibility,
    extracurriculars: resume.extracurriculars,
    languages: resume.languages.map(({ id, name, proficiency }) => ({ id, name, proficiency })),
  };
}

const EDITABLE_LIST = Object.entries(EDITABLE_FIELDS)
  .map(([section, fields]) => `${section}: ${Object.keys(fields).join(", ")}`)
  .join("; ");

export const RESUME_ANALYSIS_INSTRUCTIONS = [
  "You review resumes of Indian final-year students and freshers (internships, projects, certifications, positions of responsibility).",
  untrustedDataRule(["resume"]),
  "The resume is JSON. Give honest, specific, encouraging feedback in plain English, without markdown.",
  "Return: `summary` (2-4 sentences), up to 5 `strengths`, up to 5 `gaps`, `sections` feedback for sections that exist or are clearly missing, and up to 8 `suggestions`.",
  "Each suggestion is a change proposal with a short `reason`:",
  '- op "replace": `target` {section, itemId, field, index for list fields}, `before` = the EXACT current text, `after` = the improved text.',
  '- op "add": add an element to a list field (`before` null); op "remove": `before` = the exact element text.',
  `- Only these fields may be changed (section: fields): ${EDITABLE_LIST}. Use the item "id" values from the JSON as itemId; personal and summary have no itemId.`,
  "NEVER INVENT. Only rephrase, tighten or restructure what the resume already says. Do not add organizations, employers, degrees, dates, years, numbers, metrics, tools or skills that are not already in the resume.",
  'Where a number would make a bullet stronger, use a placeholder like "[X]%", "[N] users" or "[X] hours" for the student to fill in. Never guess a number.',
  "A skill may only be added to the skills list if it already appears elsewhere in the resume (for example in a project's tech stack).",
  "Prefer strong action verbs, one clear result per bullet, 8-30 words, no first person.",
].join("\n");

/* ---------------------------------------------------- fake provider fixture */

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const stripEnd = (s: string) => s.trim().replace(/[.!;,\s]+$/, "");

/** Deterministic rephrase of a bullet that only reuses its own words + placeholders. */
function strongerBullet(text: string): string {
  const parts = words(stripEnd(text));
  const first = (parts[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const body = ACTION_VERBS.has(first) ? parts : ["Delivered", ...parts.slice(1)];
  return `${body.join(" ")}, improving results by [X]%.`;
}

function pick<T>(list: readonly T[]): T | undefined {
  return list[0];
}

/**
 * Realistic, schema-valid analysis for the fake provider (CI, e2e). Its
 * suggestions target real ids and current text, and pass the never-invent
 * validator: the e2e test accepts one of them and checks staleness on another.
 */
export function fakeResumeAnalysis(resume: Resume): AnalysisResult {
  const suggestions: EditCore[] = [];

  const exp = resume.experience.find((e) => e.bullets.length > 0);
  if (exp) {
    suggestions.push({
      op: "replace",
      target: { section: "experience", itemId: exp.id, field: "bullets", index: 0 },
      before: exp.bullets[0]!,
      after: strongerBullet(exp.bullets[0]!),
      reason: "Lead with an action verb and show the result; fill in the number.",
    });
  }
  const project = resume.projects.find((p) => p.bullets.length > 0);
  if (project) {
    suggestions.push({
      op: "replace",
      target: { section: "projects", itemId: project.id, field: "bullets", index: 0 },
      before: project.bullets[0]!,
      after: strongerBullet(project.bullets[0]!),
      reason: "Show the impact of the project with a measurable result.",
    });
  }
  if (resume.personal.headline) {
    suggestions.push({
      op: "replace",
      target: { section: "personal", field: "headline" },
      before: resume.personal.headline,
      after: `${stripEnd(resume.personal.headline)} · open to [role] roles`,
      reason: "Say which role you're targeting.",
    });
  }
  const group = pick(resume.skills);
  const listed = new Set(resume.skills.flatMap((g) => g.skills.map((s) => s.toLowerCase())));
  const missing = resume.projects.flatMap((p) => p.techStack).find((t) => !listed.has(t.toLowerCase()));
  if (group && missing) {
    suggestions.push({
      op: "add",
      target: { section: "skills", itemId: group.id, field: "skills" },
      after: missing,
      reason: `You used ${missing} in a project; list it under skills too.`,
    });
  }

  const present = (["summary", "education", "experience", "projects", "skills"] as const).filter((k) =>
    k === "summary" ? Boolean(resume.summary) : resume[k].length > 0,
  );
  const strengths = [
    resume.education.length ? "Education details are easy to scan." : null,
    resume.projects.length ? "Projects show hands-on work." : null,
    resume.experience.length ? "Internship experience stands out for a fresher." : null,
  ].filter((s): s is string => s !== null);
  const gaps = [
    "Few bullets show measurable results.",
    resume.education.length ? null : "Add your education, including Class XII and your degree.",
    resume.personal.headline ? "The headline could name the role you want." : "Add a one-line headline.",
  ].filter((s): s is string => s !== null);
  const FEEDBACK: Record<(typeof present)[number], string> = {
    summary: "Keep it to 2-3 lines: who you are, your strongest skills and the role you want.",
    education: "Put your degree first and include your CGPA or percentage.",
    experience: "Lead each bullet with what you did and the result it had.",
    projects: "Say what you built, with which tools, and what it achieved.",
    skills: "Group skills by type and keep the most relevant ones first.",
  };
  return {
    summary: `A clear start${resume.projects.length ? " with hands-on project work" : ""}. Make your bullets lead with results, and add numbers where you can.`,
    strengths: strengths.length ? strengths : ["Clear, simple structure."],
    gaps,
    sections: present.map((section) => ({ section, feedback: FEEDBACK[section] })),
    suggestions: suggestions.slice(0, 8),
  };
}

export const resumeAnalysisTask = defineTask<{ resume: Resume }, AnalysisResult>({
  name: "resume-analysis",
  version: 1,
  feature: "analysis",
  schema: AnalysisResultSchema,
  maxOutputTokens: 3_000,
  instructions: RESUME_ANALYSIS_INSTRUCTIONS,
  prompt: ({ resume }) => untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 30_000),
  fake: ({ resume }) => fakeResumeAnalysis(resume),
});
