import type { Resume, SectionKey } from "../schemas/resume";
import { ACTION_VERBS, CLICHES } from "./action-verbs";

/**
 * Rule-based ATS / quality score, 0–100. Free (no AI, no quota), pure and
 * deterministic, so the editor updates it live and the mobile app can reuse it.
 * Each suggestion points at the exact place to fix (section, item, field, index).
 */

export type AtsCategoryKey = "contact" | "sections" | "bullets" | "length" | "consistency";
export type AtsTarget = { section: "personal" | SectionKey; itemId?: string; field?: string; index?: number };
export type AtsSeverity = "high" | "medium" | "low";
/**
 * Stable id of the rule behind a tip (unlike `id`, which is numbered per run):
 * keys "Fixed" tracking and the "Why and how to fix" text (ATS_RULE_HELP).
 */
export const ATS_RULES = [
  "contact-phone", "contact-city", "contact-links",
  "education-score", "education-missing", "skills-few", "skills-missing",
  "entries-few", "entries-missing", "summary-buzzwords", "summary-missing", "headline-missing",
  "experience-bullets-few", "project-bullets-few", "bullets-missing",
  "bullet-verb", "bullet-number", "bullet-length", "bullet-first-person", "bullet-duplicate",
  "length-over", "length-room", "length-short",
  "dates-missing", "education-year", "dates-order",
] as const;
export type AtsRule = (typeof ATS_RULES)[number];

export type AtsSuggestion = {
  id: string;
  rule: AtsRule;
  category: AtsCategoryKey;
  severity: AtsSeverity;
  message: string;
  target: AtsTarget;
};
export type AtsCategory = { key: AtsCategoryKey; label: string; score: number; max: number };
export type AtsBand = "needs_work" | "good" | "strong";
export type AtsResult = { score: number; band: AtsBand; categories: AtsCategory[]; suggestions: AtsSuggestion[] };

export const ATS_WEIGHTS: Readonly<Record<AtsCategoryKey, number>> = Object.freeze({
  contact: 15,
  sections: 25,
  bullets: 30,
  length: 15,
  consistency: 15,
});

export const ATS_CATEGORY_LABEL: Readonly<Record<AtsCategoryKey, string>> = Object.freeze({
  contact: "Contact info",
  sections: "Key sections",
  bullets: "Bullet quality",
  length: "Length",
  consistency: "Consistency",
});

export const ATS_BAND_LABEL: Readonly<Record<AtsBand, string>> = Object.freeze({
  needs_work: "Needs work",
  good: "Good",
  strong: "Strong",
});

export function atsBand(score: number): AtsBand {
  return score >= 80 ? "strong" : score >= 60 ? "good" : "needs_work";
}

/** Max suggestions per rule, so one problem repeated 20 times doesn't flood the list. */
const PER_RULE = 3;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const firstWord = (s: string) => (words(s)[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
const hasNumber = (s: string) => /\d|\[[A-Za-z][A-Za-z ]{0,14}\]/.test(s);
const FIRST_PERSON = /\b(i|my|me|myself)\b/i;
const PROFILE_LINK = /linkedin|github|gitlab|behance|portfolio|leetcode|kaggle|dribbble/i;

type Bullet = { section: "experience" | "projects"; itemId: string; index: number; text: string };

export function scoreResume(resume: Resume): AtsResult {
  const suggestions: AtsSuggestion[] = [];
  let seq = 0;
  const suggest = (rule: AtsRule, category: AtsCategoryKey, severity: AtsSeverity, message: string, target: AtsTarget) =>
    suggestions.push({ id: `${category}-${++seq}`, rule, category, severity, message, target });

  /* ------------------------------------------------------------ Contact (15) */
  const p = resume.personal;
  let contact = 6; // name and email are required by the schema
  if (p.phone) contact += 3;
  else suggest("contact-phone", "contact", "high", "Add a phone number so recruiters can call you.", { section: "personal", field: "phone" });
  if (p.city) contact += 2;
  else suggest("contact-city", "contact", "low", "Add your city: many recruiters filter by location.", { section: "personal", field: "city" });
  if (p.links.some((l) => PROFILE_LINK.test(`${l.label} ${l.url}`))) contact += 4;
  else suggest("contact-links", "contact", "medium", "Add a LinkedIn or GitHub link.", { section: "personal", field: "links" });

  /* ----------------------------------------------------------- Sections (25) */
  let sections = 0;
  if (resume.education.length > 0) {
    sections += 5;
    const degree =
      resume.education.find((e) => ["postgraduate", "undergraduate", "diploma", "doctorate"].includes(e.level)) ??
      resume.education[0]!;
    if (degree.score) sections += 2;
    else
      suggest("education-score", "sections", "medium", "Add your CGPA or percentage.", { section: "education", itemId: degree.id, field: "score" });
  } else {
    suggest("education-missing", "sections", "high", "Add your education: it's the first thing fresher recruiters check.", { section: "education" });
  }
  const skillCount = resume.skills.reduce((n, g) => n + g.skills.length, 0);
  if (skillCount >= 6) sections += 6;
  else if (skillCount > 0) {
    sections += 3;
    suggest("skills-few", "sections", "medium", "List at least 6 relevant skills, grouped (Languages, Frameworks, Tools).", {
      section: "skills",
    });
  } else suggest("skills-missing", "sections", "high", "Add a Skills section.", { section: "skills" });
  const entries = resume.experience.length + resume.projects.length;
  if (entries >= 2) sections += 7;
  else if (entries === 1) {
    sections += 4;
    suggest("entries-few", "sections", "medium", "Add another project or internship: two or more make a stronger resume.", {
      section: "projects",
    });
  } else suggest("entries-missing", "sections", "high", "Add projects or internships: they carry a fresher resume.", { section: "projects" });
  const summaryCliches = CLICHES.filter((c) => (resume.summary ?? "").toLowerCase().includes(c));
  if (resume.summary && summaryCliches.length === 0) sections += 3;
  else if (resume.summary) {
    sections += 1;
    suggest("summary-buzzwords", "sections", "medium", `Replace buzzwords like "${summaryCliches[0]}" with a concrete skill or result.`, {
      section: "summary",
      field: "summary",
    });
  } else suggest("summary-missing", "sections", "low", "Add a 2–3 line summary of who you are and the role you want.", { section: "summary", field: "summary" });
  if (p.headline) sections += 2;
  else suggest("headline-missing", "sections", "low", "Add a one-line headline under your name.", { section: "personal", field: "headline" });

  /* ------------------------------------------------------------ Bullets (30) */
  const bullets: Bullet[] = [
    ...resume.experience.flatMap((e) => e.bullets.map((text, index) => ({ section: "experience" as const, itemId: e.id, index, text }))),
    ...resume.projects.flatMap((pr) => pr.bullets.map((text, index) => ({ section: "projects" as const, itemId: pr.id, index, text }))),
  ];
  let bulletScore = 0;
  // Coverage: each internship has 2+ bullets; each project has 2+ bullets, or 1 bullet plus a description.
  const covered = [
    ...resume.experience.map((e) => {
      const ok = e.bullets.length >= 2;
      if (!ok) suggest("experience-bullets-few", "bullets", "high", `Add at least 2 bullets to "${e.role}".`, { section: "experience", itemId: e.id, field: "bullets" });
      return ok;
    }),
    ...resume.projects.map((pr) => {
      const ok = pr.bullets.length >= 2 || (pr.bullets.length >= 1 && Boolean(pr.description));
      if (!ok) suggest("project-bullets-few", "bullets", "medium", `Describe "${pr.name}" in 2 bullets: what you built and the result.`, { section: "projects", itemId: pr.id, field: "bullets" });
      return ok;
    }),
  ];
  if (covered.length > 0) bulletScore += 6 * (covered.filter(Boolean).length / covered.length);

  if (bullets.length > 0) {
    const ratio = (pred: (b: Bullet) => boolean) => bullets.filter(pred).length / bullets.length;
    const report = (rule: AtsRule, pred: (b: Bullet) => boolean, severity: AtsSeverity, message: string) => {
      bullets.filter((b) => !pred(b)).slice(0, PER_RULE).forEach((b) =>
        suggest(rule, "bullets", severity, message, { section: b.section, itemId: b.itemId, field: "bullets", index: b.index }),
      );
    };
    const verb = (b: Bullet) => ACTION_VERBS.has(firstWord(b.text));
    const number = (b: Bullet) => hasNumber(b.text);
    const length = (b: Bullet) => {
      const n = words(b.text).length;
      return n >= 8 && n <= 30;
    };
    const noFirstPerson = (b: Bullet) => !FIRST_PERSON.test(b.text);

    bulletScore += 8 * ratio(verb);
    bulletScore += 8 * Math.min(1, ratio(number) / 0.5); // half the bullets with a number is full marks
    bulletScore += 5 * ratio(length);
    bulletScore += 3 * ratio(noFirstPerson);
    report("bullet-verb", verb, "medium", "Start with a strong action verb (Built, Led, Improved…).");
    report("bullet-number", number, "medium", "Add a number: users, time saved, % improvement (use [X] if you need to check).");
    report("bullet-length", length, "low", "Aim for 8–30 words: one clear action and its result.");
    report("bullet-first-person", noFirstPerson, "low", 'Drop "I" and "my": start with the verb.');
  } else if (entries > 0) {
    suggest("bullets-missing", "bullets", "high", "Add bullets to your projects or internships.", { section: resume.experience.length ? "experience" : "projects" });
  }

  /* ------------------------------------------------------------- Length (15) */
  const fill = estimatePageFill(resume);
  let length: number;
  if (fill > 1) {
    length = Math.max(0, 15 - Math.round((fill - 1) * 30));
    suggest("length-over", "length", "high", "Your resume is longer than one page: trim older or weaker points.", { section: "projects" });
  } else if (fill >= 0.6) length = 15;
  else if (fill >= 0.4) {
    length = 8;
    suggest("length-room", "length", "low", "There's room on the page: add a project, certification or achievement.", { section: "projects" });
  } else {
    length = 5;
    suggest("length-short", "length", "medium", "Your resume is quite short: add projects, skills and achievements.", { section: "projects" });
  }

  /* -------------------------------------------------------- Consistency (15) */
  let consistency = 0;
  const datedExp = resume.experience.filter((e) => e.dates?.start);
  consistency += resume.experience.length ? 5 * (datedExp.length / resume.experience.length) : 5;
  resume.experience
    .filter((e) => !e.dates?.start)
    .slice(0, PER_RULE)
    .forEach((e) => suggest("dates-missing", "consistency", "medium", `Add dates to "${e.role}".`, { section: "experience", itemId: e.id, field: "dates" }));
  const datedEdu = resume.education.filter((e) => e.dates?.end || e.dates?.start || e.dates?.current);
  consistency += resume.education.length ? 3 * (datedEdu.length / resume.education.length) : 3;
  resume.education
    .filter((e) => !(e.dates?.end || e.dates?.start || e.dates?.current))
    .slice(0, PER_RULE)
    .forEach((e) => suggest("education-year", "consistency", "low", `Add the year for "${e.institution}".`, { section: "education", itemId: e.id, field: "dates" }));

  const ranged = [
    ...resume.experience.map((e) => ({ section: "experience" as const, id: e.id, dates: e.dates })),
    ...resume.education.map((e) => ({ section: "education" as const, id: e.id, dates: e.dates })),
    ...resume.projects.map((e) => ({ section: "projects" as const, id: e.id, dates: e.dates })),
  ];
  const backwards = ranged.filter((r) => r.dates?.start && r.dates.end && r.dates.end < r.dates.start);
  consistency += backwards.length ? 0 : 3;
  backwards.slice(0, PER_RULE).forEach((r) =>
    suggest("dates-order", "consistency", "high", "The end date is before the start date.", { section: r.section, itemId: r.id, field: "dates" }),
  );

  const seen = new Map<string, Bullet>();
  const duplicates = bullets.filter((b) => {
    const key = b.text.trim().toLowerCase();
    if (seen.has(key)) return true;
    seen.set(key, b);
    return false;
  });
  consistency += duplicates.length ? 0 : 4;
  duplicates.slice(0, PER_RULE).forEach((b) =>
    suggest("bullet-duplicate", "consistency", "medium", "This bullet repeats another one.", { section: b.section, itemId: b.itemId, field: "bullets", index: b.index }),
  );

  // Nothing to be consistent about yet: no free points for an empty resume.
  if (resume.education.length + entries === 0) consistency = 0;

  const raw: AtsCategory[] = [
    { key: "contact", label: ATS_CATEGORY_LABEL.contact, score: contact, max: ATS_WEIGHTS.contact },
    { key: "sections", label: ATS_CATEGORY_LABEL.sections, score: sections, max: ATS_WEIGHTS.sections },
    { key: "bullets", label: ATS_CATEGORY_LABEL.bullets, score: bulletScore, max: ATS_WEIGHTS.bullets },
    { key: "length", label: ATS_CATEGORY_LABEL.length, score: length, max: ATS_WEIGHTS.length },
    { key: "consistency", label: ATS_CATEGORY_LABEL.consistency, score: consistency, max: ATS_WEIGHTS.consistency },
  ];
  const categories = raw.map((c) => ({ ...c, score: Math.round(Math.max(0, Math.min(c.max, c.score))) }));

  const score = Math.max(0, Math.min(100, categories.reduce((n, c) => n + c.score, 0)));
  const order: Record<AtsSeverity, number> = { high: 0, medium: 1, low: 2 };
  suggestions.sort((a, b) => order[a.severity] - order[b.severity]);
  return { score, band: atsBand(score), categories, suggestions };
}

/**
 * Rough share of one A4 page the resume fills (1 = full page), from text
 * length and line counts only: no DOM, so it works on the server and in the
 * mobile app. Calibrated against the Classic template (about 56 lines).
 */
export function estimatePageFill(resume: Resume): number {
  const CHARS_PER_LINE = 100;
  const lines = (text: string | undefined) => (text ? Math.max(1, Math.ceil(text.length / CHARS_PER_LINE)) : 0);
  let n = 4; // name, headline, contact line, spacing
  const section = (has: boolean) => (has ? 2 : 0); // title + gap
  n += section(Boolean(resume.summary)) + lines(resume.summary);
  n += section(resume.education.length > 0) + resume.education.reduce((t, e) => t + 1.5 + e.highlights.reduce((x, h) => x + lines(h), 0), 0);
  n += section(resume.experience.length > 0) + resume.experience.reduce((t, e) => t + 1.5 + e.bullets.reduce((x, b) => x + lines(b), 0), 0);
  n += section(resume.projects.length > 0) + resume.projects.reduce((t, e) => t + 1.5 + lines(e.description) + e.bullets.reduce((x, b) => x + lines(b), 0), 0);
  n += section(resume.skills.length > 0) + resume.skills.length;
  for (const key of ["certifications", "achievements", "positionsOfResponsibility", "extracurriculars"] as const) {
    const list = resume[key];
    n += section(list.length > 0) + list.length * 1.2;
  }
  n += section(resume.languages.length > 0) + (resume.languages.length ? 1 : 0);
  return n / 56;
}
