import { targetKey } from "../edits/target-key";
import type { AtsRule, AtsSuggestion } from "./score";

/**
 * "Why and how to fix" for each rule-based tip: short, practical, and making
 * no claims beyond the rule itself. Shown under the tip in the Analysis mode.
 * A Record, so a new rule without help text fails to compile.
 */
export const ATS_RULE_HELP: Readonly<Record<AtsRule, string>> = Object.freeze({
  "contact-phone": "Recruiters often call shortlisted candidates directly. Add the number you answer, with +91.",
  "contact-city": "Many job filters use location. Your city is enough; you don't need a full address.",
  "contact-links": "A LinkedIn or GitHub link lets recruiters see more of your work. Paste the full profile URL.",
  "education-score": "Fresher screenings often check CGPA or percentage first. Add it exactly as it appears on your marksheet. Once you have a few years of work, it's optional.",
  "education-missing": "Recruiters look for your highest qualification. Add your degree or diploma; Class XII and X help if you graduated recently.",
  "skills-few": "Applicant tracking systems match skills by name. List the skills you've actually used, grouped by type.",
  "skills-missing": "A Skills section is where tracking systems look for keywords. Add the tools and languages you've used.",
  "entries-few": "One entry gives a recruiter little to judge. A second role or project, even a small one, helps.",
  "entries-missing": "Jobs, internships and projects show what you can do. Add at least one.",
  "summary-buzzwords": "Words like this say little on their own. Replace it with a skill you've used or a result you got.",
  "summary-missing": "Two or three lines on who you are and the role you want help a recruiter place you quickly.",
  "headline-missing": "A one-line headline under your name (e.g. your degree and the role you want) frames the rest of the page.",
  "experience-bullets-few": "Two or more bullets show what you did and what came of it. Start each with what you did.",
  "project-bullets-few": "Say what you built and what it achieved, in two short bullets.",
  "bullets-missing": "Bullets are how recruiters skim your work. Add a few under each role or project.",
  "bullet-verb": "Starting with a verb (Built, Led, Improved) makes the bullet about what you did. Move the verb to the front.",
  "bullet-number": "A number makes a result concrete: users, hours saved, a % change. Use [X] until you've checked the real figure.",
  "bullet-length": "Very short bullets lack the result; very long ones get skimmed. Keep one action and its result.",
  "bullet-first-person": "Resumes leave out \"I\" and \"my\". Start with the verb instead.",
  "bullet-duplicate": "Two bullets saying the same thing waste space. Merge them or keep the stronger one.",
  "length-over": "Recruiters skim. Freshers usually fit one page; with more experience two is fine. Cut older or weaker points first.",
  "length-room": "There's space left on the page. A project, certification or achievement would use it well.",
  "length-short": "The page looks thin. Projects, skills and achievements are the quickest way to fill it honestly.",
  "dates-missing": "Dates show when and how long you worked. Add the start and end month.",
  "education-year": "Add the year you finished (or will finish), so recruiters can see your batch.",
  "dates-order": "The end date comes before the start date. Check both months.",
});

/**
 * Stable key for one tip across re-scores: its rule plus where it points
 * ("bullet-verb|projects:p1:bullets:0"). `AtsSuggestion.id` is numbered per
 * run, so it can't be used to notice that a tip went away (Fixed).
 */
export function atsTipKey(tip: Pick<AtsSuggestion, "rule" | "target">): string {
  return `${tip.rule}|${targetKey(tip.target)}`;
}
