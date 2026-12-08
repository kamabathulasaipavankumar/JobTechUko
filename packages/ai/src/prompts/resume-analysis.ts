import {
  ACTION_VERBS,
  AnalysisResultSchema,
  EDITABLE_FIELDS,
  EditCoreSchema,
  SectionKeySchema,
  untrusted,
  untrustedDataRule,
  type AnalysisResult,
  InvalidTargetsSchema,
  SuggestionPrioritySchema,
  diagnoseSectionField,
  emptyInvalidTargetCounts,
  type AnalysisSuggestion,
  type Resume,
} from "@resumora/shared";
import { z } from "zod";
import { defineTask, type WireFormat } from "../task";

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
  '- op "add": add an element to a list field (`before` null); op "remove": `before` = the exact element text (`after` null).',
  '- To fill an empty text field (e.g. a missing headline or summary), use "replace" with `before` "" (an empty string, never null).',
  `- Only these fields may be changed (section: fields): ${EDITABLE_LIST}. Use the item "id" values from the JSON as itemId; personal and summary have itemId null.`,
  "- Certifications, languages, names, organizations, dates, scores and links can't be changed by a suggestion. Put feedback about them in `sections` instead.",
  "- `index` is the position in a list field (0 = first) and null for text fields.",
  "- Copy each item's \"id\" exactly as it appears in the JSON (never shorten, guess or reuse an id from another section).",
  '- `priority`: "high" = the change most likely to help this student get shortlisted (e.g. a vague bullet in their strongest internship or project), "medium" = a clear improvement, "low" = polish. Use "high" for at most 3 suggestions.',
  "NEVER INVENT. Only rephrase, tighten or restructure what the resume already says. Do not add organizations, employers, degrees, dates, years, numbers, metrics, tools or skills that are not already in the resume.",
  "NEVER DROP. Keep every specific technology, tool, framework, skill, organization and number the text already names, exactly as written. Improve the wording around them; never generalize, summarize or remove them. A suggestion that loses one is discarded.",
  'Bad: "Built the UI with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap" -> "Built the UI with modern UI frameworks" (five named technologies lost). Good: "Built responsive UI screens with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap".',
  'Also keep specific engineering claims such as "reusable, scalable component architecture"; do not shorten them to "clean code" or drop them.',
  "A NEW or rewritten summary may only name technologies, tools and skills that already appear in the resume, by their exact names. Never use generic phrases such as \"modern UI frameworks\", \"various technologies\", \"latest tools\" or \"cutting-edge\", and no empty claims like \"passionate\" unless the resume says so.",
  'NO UNVERIFIABLE PRAISE. Never add a claim the resume doesn\'t support: no skill level ("proven ability", "expert", "expertise", "extensive experience", "highly skilled", "track record"), no unstated scale ("high-traffic", "large-scale", "enterprise-grade", "millions of users") and no superlatives ("industry-leading", "world-class", "cutting-edge", "significantly"). Describe only what the resume states: "handling about 300 orders a day", not "high-traffic"; "built 6 REST endpoints", not "expert in backend development". A suggestion that adds such a phrase is discarded.',
  "Only state an outcome or result if the resume already states it. Describe what the student did, not what it achieved, unless the resume gives the result.",
  'Example. Original: "Built a REST API for the college library system using Node.js." Bad: "Developed a REST API for the college library system using Node.js, improving performance." (the resume never says performance improved). Good: "Developed a REST API for the college library system using Node.js." A clause like that is cut.',
  'Where a number would make a bullet stronger, use a placeholder like "[N] users", "[N] endpoints" or "[X] hours" for the student to fill in, but only to count something the resume already states; never add a result just to hold one (no ", improving speed by [X]%"). Never guess a number.',
  "A skill may only be added to the skills list if it already appears elsewhere in the resume (for example in a project's tech stack).",
  "Prefer strong action verbs, one clear result per bullet, 8-30 words, no first person.",
].join("\n");

/* ---------------------------------------------------- fake provider fixture */

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const stripEnd = (s: string) => s.trim().replace(/[.!;,\s]+$/, "");

/** Deterministic rephrase of a bullet that only reuses its own words + a placeholder; no outcome clause (v8). */
function strongerBullet(text: string): string {
  const parts = words(stripEnd(text));
  const first = (parts[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const body = ACTION_VERBS.has(first) ? parts : ["Delivered", ...parts.slice(1)];
  return `${body.join(" ")} for [N] users.`;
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
  const suggestions: AnalysisSuggestion[] = [];

  const exp = resume.experience.find((e) => e.bullets.length > 0);
  if (exp) {
    suggestions.push({
      op: "replace",
      target: { section: "experience", itemId: exp.id, field: "bullets", index: 0 },
      before: exp.bullets[0]!,
      after: strongerBullet(exp.bullets[0]!),
      reason: "Lead with an action verb and say how many people used it; fill in the number.",
      priority: "high",
    });
  }
  const project = resume.projects.find((p) => p.bullets.length > 0);
  if (project) {
    suggestions.push({
      op: "replace",
      target: { section: "projects", itemId: project.id, field: "bullets", index: 0 },
      before: project.bullets[0]!,
      after: strongerBullet(project.bullets[0]!),
      reason: "Say how many people used the project; fill in the number.",
      priority: "high",
    });
  }
  if (resume.personal.headline) {
    suggestions.push({
      op: "replace",
      target: { section: "personal", field: "headline" },
      before: resume.personal.headline,
      after: `${stripEnd(resume.personal.headline)} · open to [role] roles`,
      reason: "Say which role you're targeting.",
      priority: "medium",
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
      priority: "low",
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

/* ------------------------------------------------------- wire (strict mode) */

const ANALYSIS_SECTIONS: readonly string[] = ["personal", ...SectionKeySchema.options];

/**
 * What the model is asked for, with strict JSON-schema mode on Groq: every
 * property required, `null` instead of optional, so there are no missing keys
 * or wrong types.
 *
 * Section, field and op names are plain strings on purpose. Groq checks enums
 * AFTER generation and rejects the WHOLE response when one value is outside
 * the list (one suggestion aimed at "certifications" failed a full analysis,
 * and the repair call failed the same way). fromWire checks them per item and
 * drops (and counts) only the bad ones. Lengths and counts are checked there too.
 */
export const AnalysisWireSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  sections: z.array(z.object({ section: z.string(), feedback: z.string() })),
  suggestions: z.array(
    z.object({
      op: z.string(),
      target: z.object({
        section: z.string(),
        itemId: z.string().nullable(),
        field: z.string(),
        index: z.number().int().nullable(),
      }),
      before: z.string().nullable(),
      after: z.string().nullable(),
      reason: z.string(),
      /** "high" | "medium" | "low"; a plain string on the wire (see above), anything else reads as "medium". */
      priority: z.string(),
    }),
  ),
});
type AnalysisWire = z.infer<typeof AnalysisWireSchema>;

/** The analysis plus why proposals were unusable as returned (counts only, per INVALID_TARGET_REASONS). */
export const AnalysisTaskOutputSchema = AnalysisResultSchema.extend({ discarded: InvalidTargetsSchema });
export type AnalysisTaskOutput = z.infer<typeof AnalysisTaskOutputSchema>;

const lines = (values: readonly string[], max: number) =>
  values.map((v) => v.trim()).filter(Boolean).slice(0, max);

/**
 * Wire -> candidate AnalysisResult. Lists are trimmed to their limits, and a
 * proposal that isn't a valid edit (e.g. "replace" without `before`) is
 * dropped and counted, instead of failing the whole analysis. Never adds text.
 */
export function analysisFromWire(value: unknown): unknown {
  const parsed = AnalysisWireSchema.safeParse(value);
  if (!parsed.success) return value; // let AnalysisTaskOutputSchema report it
  const wire = parsed.data;
  const suggestions: AnalysisSuggestion[] = [];
  const discarded = emptyInvalidTargetCounts();
  for (const s of wire.suggestions) {
    // Unknown op, or a section/field suggestions may not change (e.g. certifications).
    if (!["replace", "add", "remove"].includes(s.op)) {
      discarded.invalidShape++;
      continue;
    }
    const sectionField = diagnoseSectionField(s.target.section, s.target.field, s.op);
    if (sectionField) {
      discarded[sectionField]++;
      continue;
    }
    const target = {
      section: s.target.section,
      field: s.target.field,
      ...(s.target.itemId ? { itemId: s.target.itemId } : {}),
      ...(s.target.index !== null ? { index: s.target.index } : {}),
    };
    const candidate =
      s.op === "replace"
        ? { op: s.op, target, before: s.before ?? "", after: s.after, reason: s.reason }
        : s.op === "add"
          ? { op: s.op, target, after: s.after, reason: s.reason }
          : { op: s.op, target, before: s.before, reason: s.reason };
    const edit = EditCoreSchema.safeParse(candidate);
    const priority = SuggestionPrioritySchema.catch("medium").parse(s.priority.trim().toLowerCase());
    // Not a valid edit as returned, or beyond the limit of 8: counted as invalidShape.
    if (edit.success && suggestions.length < 8) suggestions.push({ ...edit.data, priority });
    else discarded.invalidShape++;
  }
  return {
    summary: wire.summary,
    strengths: lines(wire.strengths, 5),
    gaps: lines(wire.gaps, 5),
    sections: wire.sections.filter((s) => ANALYSIS_SECTIONS.includes(s.section) && s.feedback.trim()).slice(0, 11),
    suggestions,
    discarded,
  };
}

/** AnalysisResult -> wire shape (the fake provider answers in it, like a real model). */
export function analysisToWire(result: AnalysisResult): AnalysisWire {
  return {
    summary: result.summary,
    strengths: result.strengths,
    gaps: result.gaps,
    sections: result.sections,
    suggestions: result.suggestions.map((s) => ({
      op: s.op,
      target: {
        section: s.target.section,
        itemId: s.target.itemId ?? null,
        field: s.target.field,
        index: s.target.index ?? null,
      },
      before: s.before ?? null,
      after: s.after ?? null,
      reason: s.reason,
      priority: s.priority ?? "medium",
    })),
  };
}

const analysisWire: WireFormat<AnalysisTaskOutput> = {
  schema: AnalysisWireSchema,
  fromWire: analysisFromWire,
  toWire: analysisToWire,
};

export const resumeAnalysisTask = defineTask<{ resume: Resume }, AnalysisTaskOutput>({
  name: "resume-analysis",
  version: 8,
  feature: "analysis",
  schema: AnalysisTaskOutputSchema,
  wire: analysisWire,
  strictSchema: true,
  maxOutputTokens: 3_000,
  instructions: RESUME_ANALYSIS_INSTRUCTIONS,
  prompt: ({ resume }) => untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 30_000),
  fake: ({ resume }) => ({ ...fakeResumeAnalysis(resume), discarded: emptyInvalidTargetCounts() }),
});
