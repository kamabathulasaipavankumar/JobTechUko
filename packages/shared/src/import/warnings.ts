import { SECTION_TITLE } from "../format/resume-format";
import type { Resume } from "../schemas/resume";
import type { ImportSection, ImportStats } from "./map";

/** A plain-language note shown at the top of the import review screen. */
export type ImportWarning = { id: string; section: ImportSection | null; message: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sectionLabel = (s: ImportSection) => (s === "personal" ? "Basics" : SECTION_TITLE[s]);

/** Warnings for the review screen, computed in code (not by the AI) so they are always accurate. */
export function importWarnings(
  resume: Resume,
  { stats, dropped, truncated }: { stats: ImportStats; dropped: number; truncated: boolean },
): ImportWarning[] {
  const out: ImportWarning[] = [];
  const add = (id: string, section: ImportSection | null, message: string) => out.push({ id, section, message });

  if (!resume.personal.fullName) add("no-name", "personal", "Your name wasn't found. Add it in Basics.");
  if (!resume.personal.email) add("no-email", "personal", "No email address was found. Add it in Basics.");
  if (resume.education.length === 0) {
    add("no-education", "education", "No education was found. Add your Class X, Class XII and degree.");
  }

  const missing: Array<[ImportSection, number]> = [
    ["education", resume.education.filter((e) => !e.institution).length],
    ["experience", resume.experience.filter((e) => !e.role || !e.organization).length],
    ["projects", resume.projects.filter((p) => !p.name).length],
  ];
  const incomplete = missing.reduce((n, [, c]) => n + c, 0);
  if (incomplete > 0) {
    const first = missing.find(([, c]) => c > 0)![0];
    add(
      "incomplete",
      first,
      `${plural(incomplete, "entry is", "entries are")} missing a name, role or organization. They're highlighted below.`,
    );
  }
  // Map leaves a type the file didn't give unset (never a guessed internship).
  const untyped = resume.experience.filter((e) => !e.type).length;
  if (untyped > 0) {
    add("untyped", "experience", `Choose the type of work for ${plural(untyped, "experience entry", "experience entries")}: full-time, internship or another.`);
  }
  if (stats.undated > 0) {
    add("undated", stats.undatedSection ?? null, `Couldn't find dates for ${plural(stats.undated, "entry", "entries")}.`);
  }
  if (stats.unreadableDates > 0) {
    add("unreadable-dates", null, `${plural(stats.unreadableDates, "date", "dates")} couldn't be read and ${stats.unreadableDates === 1 ? "was" : "were"} left empty.`);
  }
  if (dropped > 0) {
    add("dropped", null, `${plural(dropped, "detail wasn't", "details weren't")} found in your file, so we left ${dropped === 1 ? "it" : "them"} out.`);
  }
  if (stats.clipped.length > 0) {
    add(
      "clipped",
      stats.clipped[0]!,
      `Some lists were longer than the editor allows, so only the first items were kept: ${stats.clipped.map(sectionLabel).join(", ")}.`,
    );
  }
  if (truncated) add("truncated", null, "Your resume was very long, so only the first part was read.");
  return out;
}
