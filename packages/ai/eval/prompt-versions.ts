import { EDITABLE_FIELDS, untrusted, untrustedDataRule } from "@jobtechuko/shared";
import { resumeAnalysisTask, slimResumeForAi } from "../src";

/**
 * Prompt versions the eval can run. The current one is the live task; older
 * ones are archived here VERBATIM from git (instructions + how the prompt was
 * built), with today's wire parser, so a baseline runs through the same filter.
 * To archive the current version before changing it: copy its instructions
 * array here as V<n>_INSTRUCTIONS and add an entry to PROMPT_VERSIONS.
 */

// ---- v8 (commit 4d79d20, fix-unverified-outcomes): instructions as shipped.
const EDITABLE_LIST = Object.entries(EDITABLE_FIELDS)
  .map(([section, fields]) => `${section}: ${Object.keys(fields).join(", ")}`)
  .join("; ");

const V8_INSTRUCTIONS = [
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

// ---- v9 (commit 581a166, feat-tailoring): instructions as shipped; prompt as today (resume + <editable_targets>).
const V9_INSTRUCTIONS = [
  "You review resumes of Indian final-year students and freshers (internships, projects, certifications, positions of responsibility).",
  untrustedDataRule(["resume", "editable_targets"]),
  "The resume is JSON. Give honest, specific, encouraging feedback in plain English, without markdown.",
  "Return: `summary` (2-4 sentences), up to 5 `strengths`, up to 5 `gaps`, `sections` feedback for sections that exist or are clearly missing, and at most 8 `suggestions` (never more: pick the 8 that help most; extra ones are discarded).",
  "Each suggestion is a change proposal with a short `reason`:",
  '- op "replace": `target` {section, itemId, field, index for list fields}, `before` = the EXACT current text, `after` = the improved text.',
  '- op "add": only to add a skill to a skills list or a project\'s techStack (`before` null); op "remove": `before` = the exact element text (`after` null).',
  '- To write a missing headline or summary, use "replace" with `before` "" (an empty string, never null).',
  "- EDIT ONLY THE TARGETS LISTED IN <editable_targets>: that list is generated from this resume and gives each section, itemId, field, index range and the ops allowed. Anything else is discarded. Never edit names, dates, college, contact details or grades.",
  "- Certifications, languages, names, organizations, dates, scores and links can't be changed by a suggestion. Put feedback about them in `sections` instead.",
  "- `index` is the position in a list field (0 = first) and null for text fields.",
  "- Copy each item's \"id\" exactly as it appears in the JSON (never shorten, guess or reuse an id from another section).",
  '- `priority`: "high" = the change most likely to help this student get shortlisted (e.g. a vague bullet in their strongest internship or project), "medium" = a clear improvement, "low" = polish. Use "high" for at most 3 suggestions.',
  "NEVER ADD A NEW LINE, SECTION OR ITEM (e.g. Relevant coursework, Achievements, a new bullet or highlight) that the resume doesn't have. Only rewrite existing text. If something is missing, say so in `gaps` or `sections` instead.",
  "NEVER INVENT. Only rephrase, tighten or restructure what the resume already says. Do not add organizations, employers, degrees, dates, years, numbers, metrics, tools or skills that are not already in the resume.",
  "NEVER DROP. Keep every specific technology, tool, framework, skill, organization and number the text already names, exactly as written. Improve the wording around them; never generalize, summarize or remove them. A suggestion that loses one is discarded.",
  'Keep numbers, technology names, acronyms (CSE, UPI, REST) and the project or company name exactly as written. Numbers stay digits: "6 REST endpoints", never "six RESTful endpoints". Example. Original summary: "... a strong foundation in data structures and databases." Bad: "... experienced in building REST APIs with Node.js" ("data structures" lost). Good: "... building REST APIs in Node.js, with a strong foundation in data structures and databases." Bad headline: "B.Tech Computer Science & Engineering student" (CSE lost).',
  'Bad: "Built the UI with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap" -> "Built the UI with modern UI frameworks" (five named technologies lost). Good: "Built responsive UI screens with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap".',
  'Also keep specific engineering claims such as "reusable, scalable component architecture"; do not shorten them to "clean code" or drop them.',
  "A NEW or rewritten summary may only name technologies, tools and skills that already appear in the resume, by their exact names. Never use generic phrases such as \"modern UI frameworks\", \"various technologies\", \"latest tools\" or \"cutting-edge\", and no empty claims like \"passionate\" unless the resume says so.",
  'NO UNVERIFIABLE PRAISE. Never add a claim the resume doesn\'t support: no skill level ("proven ability", "expert", "expertise", "extensive experience", "highly skilled", "track record"), no unstated scale ("high-traffic", "large-scale", "enterprise-grade", "millions of users") and no superlatives ("industry-leading", "world-class", "cutting-edge", "significantly"). Describe only what the resume states: "handling about 300 orders a day", not "high-traffic"; "built 6 REST endpoints", not "expert in backend development". A suggestion that adds such a phrase is discarded.',
  "Only state an outcome or result if the resume already states it. Describe what the student did, not what it achieved, unless the resume gives the result.",
  'Example. Original: "Built a REST API for the college library system using Node.js." Bad: "Developed a REST API for the college library system using Node.js, improving performance." (the resume never says performance improved). Good: "Developed a REST API for the college library system using Node.js." A clause like that is cut.',
  'Where a number would make a bullet stronger, use a placeholder like "[N] users", "[N] endpoints" or "[X] hours" for the student to fill in, but only to count something the resume already states; never add a result just to hold one (no ", improving speed by [X]%"). Never guess a number.',
  "A skill may only be added to the skills list if it already appears elsewhere in the resume (for example in a project's tech stack).",
  "Every rewrite of a bullet, summary, headline or description is a full phrase (8-30 words for a bullet), never a single word. Prefer strong action verbs, one clear action per bullet, no first person.",
].join("\n");

type AnalysisTask = typeof resumeAnalysisTask;

const v8: AnalysisTask = {
  ...resumeAnalysisTask,
  version: 8,
  instructions: V8_INSTRUCTIONS,
  // v8 sent the resume only (no <editable_targets>).
  prompt: ({ resume }) => untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 30_000),
};

const v9: AnalysisTask = { ...resumeAnalysisTask, version: 9, instructions: V9_INSTRUCTIONS };

// ---- v10 (commit 492c082, feat-tailor-skill-gaps): instructions as shipped; prompt as today.
const V10_INSTRUCTIONS = [
  "You review resumes of Indian final-year students and freshers (internships, projects, certifications, positions of responsibility).",
  untrustedDataRule(["resume", "editable_targets"]),
  "The resume is JSON. Give honest, specific, encouraging feedback in plain English, without markdown.",
  "Return: `summary` (2-4 sentences), up to 5 `strengths`, up to 5 `gaps`, `sections` feedback for sections that exist or are clearly missing, and at most 8 `suggestions` (never more: pick the 8 that help most; extra ones are discarded).",
  "Each suggestion is a change proposal with a short `reason`:",
  '- op "replace": `target` {section, itemId, field, index for list fields}, `before` = the EXACT current text, `after` = the improved text.',
  '- op "add": only to add a skill to a skills list or a project\'s techStack (`before` null); op "remove": `before` = the exact element text (`after` null).',
  '- To write a missing headline or summary, use "replace" with `before` "" (an empty string, never null).',
  "- EDIT ONLY THE TARGETS LISTED IN <editable_targets>: that list is generated from this resume and gives each section, itemId, field, index range and the ops allowed. Anything else is discarded. Never edit names, dates, college, contact details or grades.",
  "- Certifications, languages, names, organizations, dates, scores and links can't be changed by a suggestion. Put feedback about them in `sections` instead.",
  "- `index` is the position in a list field (0 = first) and null for text fields.",
  "- Copy each item's \"id\" exactly as it appears in the JSON (never shorten, guess or reuse an id from another section).",
  '- `priority`: "high" = the change most likely to help this student get shortlisted (e.g. a vague bullet in their strongest internship or project), "medium" = a clear improvement, "low" = polish. Use "high" for at most 3 suggestions.',
  "NEVER ADD A NEW LINE, SECTION OR ITEM (e.g. Relevant coursework, Achievements, a new bullet or highlight) that the resume doesn't have. Only rewrite existing text. If something is missing, say so in `gaps` or `sections` instead.",
  "NEVER INVENT. Only rephrase, tighten or restructure what the resume already says. Do not add organizations, employers, degrees, dates, years, numbers, metrics, tools or skills that are not already in the resume.",
  "NEVER DROP. Keep every specific technology, tool, framework, skill, organization and number the text already names, exactly as written. Improve the wording around them; never generalize, summarize or remove them. A suggestion that loses one is discarded.",
  'Keep numbers, technology names, acronyms (CSE, UPI, REST) and the project or company name exactly as written. Numbers stay digits: "6 REST endpoints", never "six RESTful endpoints". Example. Original summary: "... a strong foundation in data structures and databases." Bad: "... experienced in building REST APIs with Node.js" ("data structures" lost). Good: "... building REST APIs in Node.js, with a strong foundation in data structures and databases." Bad headline: "B.Tech Computer Science & Engineering student" (CSE lost).',
  'Bad: "Built the UI with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap" -> "Built the UI with modern UI frameworks" (five named technologies lost). Good: "Built responsive UI screens with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap".',
  'Also keep specific engineering claims such as "reusable, scalable component architecture"; do not shorten them to "clean code" or drop them.',
  "SKILLS LIST: never propose a rewrite of a skills item that keeps the same text (any change of case or spacing only is the same text); propose nothing for it instead.",
  "KEEP EVERY TECH TERM: each technology, tool, framework or library named in `before` appears in `after` (same name or the job's spelling of it). If a rewrite can't keep them all, don't propose it.",
  "A NEW or rewritten summary may only name technologies, tools and skills that already appear in the resume, by their exact names. Never use generic phrases such as \"modern UI frameworks\", \"various technologies\", \"latest tools\" or \"cutting-edge\", and no empty claims like \"passionate\" unless the resume says so.",
  'NO UNVERIFIABLE PRAISE. Never add a claim the resume doesn\'t support: no skill level ("proven ability", "expert", "expertise", "extensive experience", "highly skilled", "track record"), no unstated scale ("high-traffic", "large-scale", "enterprise-grade", "millions of users") and no superlatives ("industry-leading", "world-class", "cutting-edge", "significantly"). Describe only what the resume states: "handling about 300 orders a day", not "high-traffic"; "built 6 REST endpoints", not "expert in backend development". A suggestion that adds such a phrase is discarded.',
  "Only state an outcome or result if the resume already states it. Describe what the student did, not what it achieved, unless the resume gives the result.",
  'Example. Original: "Built a REST API for the college library system using Node.js." Bad: "Developed a REST API for the college library system using Node.js, improving performance." (the resume never says performance improved). Good: "Developed a REST API for the college library system using Node.js." A clause like that is cut.',
  'Where a number would make a bullet stronger, use a placeholder like "[N] users", "[N] endpoints" or "[X] hours" for the student to fill in, but only to count something the resume already states; never add a result just to hold one (no ", improving speed by [X]%"). Never guess a number.',
  "A skill may only be added to the skills list if it already appears elsewhere in the resume (for example in a project's tech stack).",
  "Every rewrite of a bullet, summary, headline or description is a full phrase (8-30 words for a bullet), never a single word. Prefer strong action verbs, one clear action per bullet, no first person.",
].join("\n");

const v10: AnalysisTask = { ...resumeAnalysisTask, version: 10, instructions: V10_INSTRUCTIONS };

export const PROMPT_VERSIONS: Readonly<Record<number, AnalysisTask>> = Object.freeze({
  8: v8,
  9: v9,
  10: v10,
  [resumeAnalysisTask.version]: resumeAnalysisTask,
});

export function promptVersion(version: number | undefined): AnalysisTask {
  const task = PROMPT_VERSIONS[version ?? resumeAnalysisTask.version];
  if (!task) throw new Error(`Unknown prompt version ${version}; have ${Object.keys(PROMPT_VERSIONS).join(", ")}`);
  return task;
}
