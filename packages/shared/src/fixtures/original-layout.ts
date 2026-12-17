import { ORIGINAL_LAYOUT_KEYS, OriginalLayoutSchema, type OriginalLayout, type OriginalLayoutOptions } from "../schemas/style";

/**
 * A synthetic detected-layout profile for tests: every given option at full
 * confidence, every other one omitted as "missing" (as the detector reports).
 */
export function originalLayoutFixture(options: OriginalLayoutOptions): OriginalLayout {
  const evidence = Object.fromEntries(ORIGINAL_LAYOUT_KEYS.map((key) =>
    [key, options[key] === undefined ? { confidence: 0, reason: "missing" as const } : { confidence: 1 }]));
  return OriginalLayoutSchema.parse({ v: 1, overall: 0.9, options, evidence });
}

/** A profile unlike First Step: centred header, dots, Title Case, black titles, no rules, Tinos, company first, … */
export const ORIGINAL_LAYOUT_SAMPLE: OriginalLayout = Object.freeze(originalLayoutFixture({
  headerAlign: "center",
  contactSeparator: "dot",
  contactOrder: ["phone", "email", "location", "links"],
  headingCase: "title",
  headingColor: "black",
  headingRule: false,
  sectionTitles: { skills: "Technical Skills", experience: "Work Experience" },
  sectionOrder: ["summary", "skills", "experience", "projects", "education"],
  font: "tinos",
  entryLayout: "company-first",
  projectTech: "inline",
  datePosition: "inline",
  dateFormat: "numeric",
}));
