import type { Resume } from "../schemas/resume";
import type { ImportDraft } from "./draft";
import type { ImportSection } from "./map";
import type { ImportWarning } from "./warnings";

const flat = (s: string) => s.trim().replace(/\s+/gu, " ");

/**
 * Grounding checks facts. Also require contiguous source wording for prose:
 * a sentence with the same words in another order can mean something else.
 * Rejoin wrapped PDF lines, retaining source case, punctuation and spelling.
 * Structured dates, scores, enum values and contact placeholders have their own parsers.
 */
export function copySourceFields(draft: ImportDraft, sourceText: string) {
  const source = flat(sourceText);
  const lower = source.toLowerCase();
  let dropped = 0;
  const sections = new Set<ImportSection>();
  function copy(value: string | null | undefined, section: ImportSection) {
    if (!value?.trim()) return value;
    const text = flat(value);
    if (source.includes(text)) return text;
    const needle = text.toLowerCase();
    const at = lower.indexOf(needle);
    if (at >= 0 && lower.indexOf(needle, at + 1) < 0) {
      const original = source.slice(at, at + text.length);
      if (original.toLowerCase() === needle) return original;
    }
    sections.add(section);
    dropped++;
    return null;
  }
  const bullets = sourceText.split("\n").filter(l => /^[•▪●◦*–-]\s+/.test(l)).map(l => l.slice(1).trim());
  function lines(values: string[] | null | undefined, section: ImportSection) {
    return values?.map(v => {
      const text = copy(v, section);
      if (!text || section === "skills") return text;
      // A model may omit a final period even when the rest is verbatim.
      const candidates = bullets.filter(b => b.replace(/[.!?]$/, "") === text);
      return candidates.length === 1 && !bullets.includes(text) ? candidates[0] : text;
    }).filter((v): v is string => !!v);
  }
  // groundDraft returns fresh objects. Only mutate this private copy.
  const p = draft.personal;
  if (p) {
    p.headline = copy(p.headline, "personal");
    p.fullName = copy(p.fullName, "personal");
    p.city = copy(p.city, "personal");
    p.state = copy(p.state, "personal");
  }
  draft.summary = copy(draft.summary, "summary");
  for (const e of draft.education ?? []) {
    e.institution = copy(e.institution, "education");
    e.degree = copy(e.degree, "education");
    e.fieldOfStudy = copy(e.fieldOfStudy, "education");
    e.boardOrUniversity = copy(e.boardOrUniversity, "education");
    e.highlights = lines(e.highlights, "education");
  }
  for (const e of draft.experience ?? []) {
    e.role = copy(e.role, "experience");
    e.organization = copy(e.organization, "experience");
    e.location = copy(e.location, "experience");
    e.bullets = lines(e.bullets, "experience");
  }
  for (const e of draft.projects ?? []) {
    e.name = copy(e.name, "projects");
    e.organization = copy(e.organization, "projects");
    e.role = copy(e.role, "projects");
    e.description = copy(e.description, "projects");
    e.techStack = e.techStack?.map(v => copy(v, "projects")).filter((v): v is string => !!v);
    e.bullets = lines(e.bullets, "projects");
  }
  for (const e of draft.skills ?? []) e.skills = lines(e.skills, "skills");
  for (const e of draft.certifications ?? []) {
    e.name = copy(e.name, "certifications");
    e.issuer = copy(e.issuer, "certifications");
  }
  for (const key of ["achievements", "positionsOfResponsibility", "extracurriculars"] as const) {
    for (const e of draft[key] ?? []) {
      e.title = copy(e.title, key);
      e.organization = copy(e.organization, key);
      e.description = copy(e.description, key);
    }
  }
  for (const e of draft.languages ?? []) e.name = copy(e.name, "languages");
  const warnings: ImportWarning[] = Array.from(sections, section => ({
    id: `wording-${section}`, section,
    message: "Some wording could not be matched exactly. Check this section against your original before saving.",
  }));
  return { dropped, warnings };
}

/** Flag possible omissions without retaining or logging the source document.
 * A line with several unaccounted-for words warrants review, even if the
 * model returned no corresponding field. This is a warning, never a rewrite.
 */
export function hasUnmappedText(resume: Resume, source: string): boolean {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const known = new Set<string>();
  function visit(value: unknown) {
    if (typeof value === "string" || typeof value === "number") {
      for (const word of words(String(value))) known.add(word);
    } else if (value && typeof value === "object") {
      for (const child of Object.values(value)) visit(child);
    }
  }
  visit(resume);
  return source.split("\n").some(line => {
    const missing = words(line).filter(word => !known.has(word));
    return missing.length >= 3 || (missing.length > 0 && /^[•▪●◦*–-]\s+/.test(line));
  });
}
