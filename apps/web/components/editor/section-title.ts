import type { ResumeLayout, SectionKey } from "@jobtechuko/shared";

/** Both title editors remove only the chosen override, preserving other sections. */
export function withSectionTitle(titles: ResumeLayout["sectionTitles"], section: SectionKey, value?: string) {
  const next = { ...titles };
  if (value === undefined) delete next[section];
  else next[section] = value;
  return Object.keys(next).length ? next : undefined;
}
