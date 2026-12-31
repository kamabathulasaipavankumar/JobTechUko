import { ImportDraftSchema, isOrganizationLine, untrusted, untrustedDataRule, type ImportDraft } from "@jobtechuko/shared";
import { defineTask } from "../task";

/**
 * Resume import: map the (redacted) text of a resume into ImportDraftSchema.
 * Contacts arrive as placeholders and are restored by the server in code; the
 * server then grounds every value against the original text (never invent) and
 * adds ids (finishImport in @jobtechuko/shared).
 */

export const RESUME_IMPORT_INSTRUCTIONS = [
  "You convert the text of a resume into JSON. The resumes belong to Indian final-year students and freshers.",
  untrustedDataRule(["resume_text"]),
  "COPY, DON'T WRITE. Use the student's own words exactly: do not rewrite, summarise, translate, correct or improve anything. That is done later, with the student's approval.",
  "NEVER INVENT. If something is not in the text, leave the field null or the list empty. Never guess names, organizations, dates, scores, skills or links.",
  "Contact details have been replaced by placeholders like [EMAIL_1], [PHONE_1] and [LINK_1]. Copy the placeholders exactly where they belong (email, phone, links, a project's links, a certificate's credentialUrl). Never make up a placeholder.",
  "Copy the headline directly below the name verbatim, including punctuation. Keep it separate from the summary. Never generate a headline.",
  "Keep parenthesized subjects and abbreviations in the degree verbatim. Do not repeat them in fieldOfStudy. Never repeat the institution in boardOrUniversity. Keep the complete location including country in personal.city or experience.location. Do not repeat any part of city in state.",
  "Education: one entry per qualification. Class X / SSC / SSLC / Matriculation is level class_10; Class XII / HSC / Intermediate / PUC is class_12; B.Tech, B.E., B.Sc, B.Com, BCA, BBA and similar are undergraduate; M.Tech, MBA, M.Sc, MCA are postgraduate. The school board (CBSE, ICSE, State Board) or affiliating university goes in boardOrUniversity. Use score type cgpa (with outOf if written, e.g. 8.6/10) or percentage or grade, exactly as written.",
  "Experience: internships are type internship; jobs are full_time or part_time. Put each bullet point in bullets, word for word.",
  "Projects, skills (keep the student's grouping; use the heading they used as the category), certifications (NPTEL, Coursera, etc.), achievements, positions of responsibility, extracurriculars and languages go in their own lists.",
  "Projects: a line under a project's name that is only a company, lab, club or client name (e.g. \"Bluefern\", \"Example Systems Pvt Ltd\") is where it was done: put it in the project's organization, never in its description. The description is only a sentence about the project.",
  'Dates: copy them as written ("Aug 2022", "2022", "06/2023"); copy the exact end label for ongoing items and set current to true.',
  "PDF text from two-column layouts can be interleaved: group lines by meaning, not by order.",
].join("\n");

/* ---------------------------------------------------- fake provider fixture */

type Section =
  | "summary"
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications"
  | "achievements"
  | "positionsOfResponsibility"
  | "extracurriculars"
  | "languages";

const HEADINGS: ReadonlyArray<readonly [RegExp, Section]> = [
  [/^(summary|profile|objective|career objective|about me)$/i, "summary"],
  [/^(education|academics?|academic details|academic qualifications?|qualifications?)$/i, "education"],
  [/^(experience|work experience|internships?|professional experience)$/i, "experience"],
  [/^(projects?|academic projects|personal projects)$/i, "projects"],
  [/^(skills|technical skills|key skills)$/i, "skills"],
  [/^(certifications?|certificates|courses)$/i, "certifications"],
  [/^(achievements|awards|honou?rs)$/i, "achievements"],
  [/^(positions? of responsibility|leadership)$/i, "positionsOfResponsibility"],
  [/^(extra[- ]?curriculars?|extra[- ]?curricular activities|activities)$/i, "extracurriculars"],
  [/^languages$/i, "languages"],
];

const BULLET_RE = /^[•▪●◦\-*]\s*/;
const DATE_RANGE_RE =
  /((?:[A-Za-z]{3,9}\.?\s+)?\d{4})\s*(?:–|—|-|to)\s*((?:[A-Za-z]{3,9}\.?\s+)?\d{4}|present|current|now)/i;
const INSTITUTION_RE = /college|university|institute|school|vidyalaya|academy|polytechnic|iit|nit\b/i;

const splitParts = (line: string) => line.split(/\s*[,|·]\s*/).map((p) => p.trim()).filter(Boolean);

function dateRange(line: string): { start: string; end: string | null } | null {
  const m = DATE_RANGE_RE.exec(line);
  if (m) return { start: m[1]!, end: m[2]! };
  const year = /\b(19|20)\d{2}\b/.exec(line);
  return year ? { start: year[0], end: null } : null;
}

function score(line: string): NonNullable<NonNullable<ImportDraft["education"]>[number]["score"]> | null {
  const cgpa = /cgpa\s*:?\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/i.exec(line);
  if (cgpa) return { type: "cgpa", value: Number(cgpa[1]), outOf: cgpa[2] ? Number(cgpa[2]) : null };
  const pct = /(\d+(?:\.\d+)?)\s*%/.exec(line);
  return pct ? { type: "percentage", value: Number(pct[1]) } : null;
}

/**
 * Deterministic line parser of resume text for the fake provider (CI, e2e), so
 * the review screen really shows what was in the uploaded file. It copies text
 * only. It deliberately leaves the first experience's `role` empty, so tests
 * always have a highlighted field to fix on the review screen.
 */
export function fakeResumeImport(text: string): ImportDraft {
  const lines = text.split("\n").map((l) => l.trim());
  const sections = new Map<Section, string[]>();
  const header: string[] = [];
  let current: Section | null = null;
  for (const line of lines) {
    const heading = HEADINGS.find(([re]) => re.test(line.replace(/:$/, "")))?.[1];
    if (heading) {
      current = heading;
      sections.set(heading, []);
    } else if (line) {
      (current ? sections.get(current)! : header).push(line);
    }
  }
  const get = (s: Section) => sections.get(s) ?? [];
  const placeholders = (kind: string) => [...header.join(" ").matchAll(new RegExp(`\\[${kind}_\\d+\\]`, "g"))].map((m) => m[0]);

  const headerRest = header.slice(1).filter((l) => !/\[(EMAIL|PHONE|LINK)_\d+\]/.test(l));
  const draft: ImportDraft = {
    personal: {
      fullName: header[0] ?? null,
      headline: headerRest[0] ?? null,
      email: placeholders("EMAIL")[0] ?? null,
      phone: placeholders("PHONE")[0] ?? null,
      links: placeholders("LINK").map((url) => ({ label: null, url })),
    },
    summary: get("summary").join(" ") || null,
  };

  // Education: a new entry starts at a line that names an institution.
  const education: NonNullable<ImportDraft["education"]> = [];
  for (const line of get("education")) {
    if (INSTITUTION_RE.test(line) && !/^(b\.|m\.|class|cbse|icse)/i.test(line)) {
      education.push({ institution: line, highlights: [] });
      continue;
    }
    const entry = education.at(-1);
    if (!entry) continue;
    const parts = splitParts(line);
    const range = dateRange(line);
    const s = score(line);
    if (!entry.degree && parts[0] && !DATE_RANGE_RE.test(parts[0]) && !/cgpa|%/i.test(parts[0])) {
      entry.degree = parts[0];
      const rest = parts.slice(1).filter((p) => !/\d/.test(p));
      if (rest.length >= 2) [entry.fieldOfStudy, entry.boardOrUniversity] = [rest[0], rest[1]];
      else if (rest.length === 1) entry.boardOrUniversity = rest[0];
    }
    if (range && !entry.dates) entry.dates = range;
    if (s && !entry.score) entry.score = s;
  }
  draft.education = education;

  // Experience: "Role, Organization, Location", a date line, then bullets.
  const experience: NonNullable<ImportDraft["experience"]> = [];
  for (const line of get("experience")) {
    if (BULLET_RE.test(line)) {
      experience.at(-1)?.bullets?.push(line.replace(BULLET_RE, ""));
    } else if (experience.length && !experience.at(-1)!.dates && dateRange(line)) {
      experience.at(-1)!.dates = dateRange(line);
    } else {
      const [, organization, location] = splitParts(line);
      // role left empty on purpose (see the doc comment). A type only when the line says
      // so: like a real answer without one, an untyped job reaches review unset.
      const type = /\bintern(ship)?\b/i.test(line) ? "internship" : null;
      experience.push({ type, role: null, organization: organization ?? null, location: location ?? null, bullets: [] });
    }
  }
  draft.experience = experience;

  // Projects: a short title line, an organization line, then description / "Tech:" / bullets.
  const knownOrgs = experience.map((e) => e.organization ?? "").filter(Boolean);
  const projects: NonNullable<ImportDraft["projects"]> = [];
  for (const line of get("projects")) {
    const last = projects.at(-1);
    if (BULLET_RE.test(line)) last?.bullets?.push(line.replace(BULLET_RE, ""));
    else if (last && !last.organization && !last.description && (last.bullets?.length ?? 0) === 0 && isOrganizationLine(line, knownOrgs)) {
      last.organization = line;
    }
    else if (/^(tech|tech stack|technologies|tools)\s*:/i.test(line) && last) {
      last.techStack = splitParts(line.replace(/^[^:]+:/, ""));
    } else if (last && !last.description && (last.bullets?.length ?? 0) === 0 && line.split(/\s+/).length > 5) {
      last.description = line;
    } else {
      projects.push({ name: line, techStack: [], bullets: [], links: [] });
    }
  }
  draft.projects = projects;

  draft.skills = get("skills").map((line) => {
    const [category, list] = line.includes(":") ? [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)] : [null, line];
    return { category, skills: splitParts(list ?? "") };
  });
  draft.certifications = get("certifications").map((line) => {
    const [name, issuer, date] = splitParts(line);
    return { name: name ?? null, issuer: issuer ?? null, date: date ?? null };
  });
  const highlights = (s: Section) =>
    get(s).map((line) => {
      const [title, organization, date] = splitParts(line);
      return { title: title ?? null, organization: organization ?? null, date: date ?? null };
    });
  draft.achievements = highlights("achievements");
  draft.positionsOfResponsibility = highlights("positionsOfResponsibility");
  draft.extracurriculars = highlights("extracurriculars");
  draft.languages = get("languages")
    .flatMap((line) => line.split(/\s*,\s*/))
    .filter(Boolean)
    .map((item) => {
      const m = /^(.+?)\s*\((native|fluent|professional|intermediate|basic)\)$/i.exec(item);
      return m
        ? { name: m[1]!, proficiency: m[2]!.toLowerCase() as "native" }
        : { name: item, proficiency: null };
    });
  return ImportDraftSchema.parse(draft);
}

export const resumeImportTask = defineTask<{ text: string }, ImportDraft>({
  name: "resume-import",
  // 3: preserve the headline and the exact label of a current date range.
  version: 4,
  feature: "import",
  schema: ImportDraftSchema,
  maxOutputTokens: 6_000,
  instructions: RESUME_IMPORT_INSTRUCTIONS,
  prompt: ({ text }) => untrusted("resume_text", text, 25_000),
  fake: ({ text }) => fakeResumeImport(text),
});
