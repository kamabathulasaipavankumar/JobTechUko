import { scoreResume } from "../ats/score";
import { findResumePlaceholders } from "../edits/placeholders";
import type { Education, Resume, SectionKey } from "../schemas/resume";

/**
 * Resume strength (0-100): how complete and convincing a fresher's resume is,
 * shown on the dashboard cards. Rule-based and explainable: every point comes
 * from one part below, and the hints say how to earn the missing ones. It never
 * asks for something the student may not have (an internship is worth points,
 * but the hints suggest certifications and achievements instead).
 *
 * | Part        | Points | Full marks when                                                     |
 * |-------------|--------|---------------------------------------------------------------------|
 * | Contact     | 10     | email 3, phone 4, profile link 3                                    |
 * | Education   | 20     | degree/diploma 8, with a score 6; Class XII 3, Class X 3            |
 * | Projects    | 15     | at least 1: 8; at least 2: 4; every one has bullets or description 3 |
 * | Skills      | 10     | a group 5; 6 or more skills 5                                       |
 * | Proof       | 15     | internship/job 15, OR certification 10 + achievement/POR/extra 5    |
 * | Summary     | 10     | summary of 20+ words 7; headline 3                                  |
 * | ATS quality | 20     | the rule-based ATS score × 0.2                                      |
 *
 * Class X/XII: a diploma (with marks) counts as Class XII, and a PG together
 * with a UG degree earns both without them (postgraduates often drop school marks).
 * Placeholders ("[X]%"): −5 each, at most −15, and any placeholder caps the
 * band at Good (the resume isn't finished).
 */

export type StrengthBand = "strong" | "good" | "needs_work";
export type StrengthPart = "contact" | "education" | "projects" | "skills" | "proof" | "summary" | "ats";
/** Where a hint sends the student: an editor section, or the Analysis mode. */
export type StrengthHintTarget = "personal" | SectionKey | "analysis";
export type StrengthHint = { id: string; text: string; target: StrengthHintTarget; points: number };
export type StrengthResult = {
  score: number;
  band: StrengthBand;
  parts: Record<StrengthPart, { score: number; max: number }>;
  placeholders: number;
  /** Points lost to placeholders (0 to 15). */
  penalty: number;
  /** Every way to gain points, most points first. */
  hints: StrengthHint[];
};

export const STRENGTH_MAX: Readonly<Record<StrengthPart, number>> = Object.freeze({
  contact: 10,
  education: 20,
  projects: 15,
  skills: 10,
  proof: 15,
  summary: 10,
  ats: 20,
});

export const STRENGTH_BAND_LABEL: Readonly<Record<StrengthBand, string>> = Object.freeze({
  strong: "Strong",
  good: "Good",
  needs_work: "Needs work",
});

export const PLACEHOLDER_PENALTY = 5;
export const PLACEHOLDER_PENALTY_MAX = 15;
/** Hints shown on a card. */
export const STRENGTH_HINTS_SHOWN = 2;
/** The ATS hint only appears when at least this many points are missing there… */
const ATS_HINT_MIN = 4;
/** …and the content parts already have this many of their 80 points (until then, adding content is the better advice). */
const ATS_HINT_CONTENT_MIN = 40;

export function strengthBand(score: number): StrengthBand {
  return score >= 80 ? "strong" : score >= 60 ? "good" : "needs_work";
}

const DEGREE_LEVELS: ReadonlySet<Education["level"]> = new Set(["diploma", "undergraduate", "postgraduate", "doctorate"]);
const words = (s: string | undefined) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;
const filled = (s: string | undefined) => !!s && s.trim().length > 0;

export function scoreStrength(resume: Resume): StrengthResult {
  const hints: StrengthHint[] = [];
  const hint = (id: string, text: string, target: StrengthHintTarget, points: number) => {
    if (points > 0) hints.push({ id, text, target, points });
  };

  // Contact
  const { personal } = resume;
  let contact = 0;
  if (filled(personal.email)) contact += 3;
  if (filled(personal.phone)) contact += 4;
  else hint("phone", "Add your phone number", "personal", 4);
  if (personal.links.length > 0) contact += 3;
  else hint("link", "Add a LinkedIn or GitHub link", "personal", 3);

  // Education
  const edu = resume.education;
  const degrees = edu.filter((e) => DEGREE_LEVELS.has(e.level));
  const hasLevel = (level: Education["level"]) => edu.some((e) => e.level === level);
  const hasMarks = (level: Education["level"]) => edu.some((e) => e.level === level && e.score);
  let education = 0;
  if (degrees.length > 0) {
    education += 8;
    if (degrees.some((e) => e.score)) education += 6;
    else hint("degree-score", "Add your CGPA or percentage", "education", 6);
  } else {
    hint("degree", "Add your degree or diploma, with your CGPA or percentage", "education", 14);
  }
  const pgWithUg = hasLevel("postgraduate") && hasLevel("undergraduate");
  if (pgWithUg || hasMarks("class_12") || hasMarks("diploma")) education += 3;
  else hint("class-12", "Add Class XII or diploma marks", "education", 3);
  if (pgWithUg || hasMarks("class_10")) education += 3;
  else hint("class-10", "Add Class X marks", "education", 3);

  // Projects
  const projects = resume.projects;
  let projectScore = 0;
  if (projects.length >= 1) projectScore += 8;
  else hint("project", "Add a project", "projects", 8);
  if (projects.length >= 2) projectScore += 4;
  else if (projects.length === 1) hint("project-2", "Add a second project", "projects", 4);
  if (projects.length > 0) {
    if (projects.every((p) => p.bullets.some(filled) || filled(p.description))) projectScore += 3;
    else hint("project-detail", "Describe each project in 2–3 bullets", "projects", 3);
  }

  // Skills
  const skillCount = resume.skills.reduce((n, g) => n + g.skills.length, 0);
  let skills = 0;
  if (resume.skills.length > 0) skills += 5;
  if (skillCount >= 6) skills += 5;
  if (resume.skills.length === 0) hint("skills", "Add your skills, grouped (e.g. Languages, Tools)", "skills", 10);
  else if (skillCount < 6) hint("skills-6", "List at least 6 skills", "skills", 5);

  // Proof: real work, or certifications plus something you did.
  let proof: number;
  if (resume.experience.length > 0) {
    proof = 15;
  } else {
    proof = 0;
    if (resume.certifications.length > 0) proof += 10;
    else hint("certification", "Add a certification (e.g. NPTEL or Coursera)", "certifications", 10);
    const did = [resume.achievements, resume.positionsOfResponsibility, resume.extracurriculars].some((l) => l.length > 0);
    if (did) proof += 5;
    else hint("highlight", "Add an achievement or a position of responsibility", "achievements", 5);
  }

  // Summary
  let summary = 0;
  if (words(resume.summary) >= 20) summary += 7;
  else hint("summary", filled(resume.summary) ? "Expand your summary to 2–3 lines" : "Write a 2–3 line summary", "summary", 7);
  if (filled(personal.headline)) summary += 3;
  else hint("headline", "Add a headline, e.g. your degree and the role you want", "personal", 3);

  // ATS quality
  const ats = Math.round(scoreResume(resume).score * 0.2);
  const content = contact + education + projectScore + skills + proof + summary;
  if (content >= ATS_HINT_CONTENT_MIN && STRENGTH_MAX.ats - ats >= ATS_HINT_MIN) {
    hint("ats", "Fix the ATS tips in Analysis", "analysis", STRENGTH_MAX.ats - ats);
  }

  const parts: StrengthResult["parts"] = {
    contact: { score: contact, max: STRENGTH_MAX.contact },
    education: { score: education, max: STRENGTH_MAX.education },
    projects: { score: projectScore, max: STRENGTH_MAX.projects },
    skills: { score: skills, max: STRENGTH_MAX.skills },
    proof: { score: proof, max: STRENGTH_MAX.proof },
    summary: { score: summary, max: STRENGTH_MAX.summary },
    ats: { score: ats, max: STRENGTH_MAX.ats },
  };
  const raw = Object.values(parts).reduce((n, p) => n + p.score, 0);
  const placeholders = findResumePlaceholders(resume).length;
  const penalty = Math.min(PLACEHOLDER_PENALTY_MAX, placeholders * PLACEHOLDER_PENALTY);
  const score = Math.max(0, Math.min(100, raw - penalty));
  const band = strengthBand(score);

  // Stable sort: most points first; equal points keep the order above.
  const sorted = hints.map((h, i) => [h, i] as const).sort((a, b) => b[0].points - a[0].points || a[1] - b[1]).map(([h]) => h);

  return {
    score,
    band: placeholders > 0 && band === "strong" ? "good" : band,
    parts,
    placeholders,
    penalty,
    hints: sorted,
  };
}
