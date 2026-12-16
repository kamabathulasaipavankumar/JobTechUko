import type { Resume } from "../schemas/resume";
import type { ImportDraft } from "./draft";
import type { ImportSection } from "./map";
import { redactContacts } from "./redact";
import type { ImportWarning } from "./warnings";

const flat = (s: string) => s.trim().replace(/\s+/gu, " ");

const escapePattern = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Compare complete location segments. Keep header and employment evidence separate
// so a job in a different country cannot supply the student's address.
function locationCandidates(lines: string[], city: string) {
  const suffix = new RegExp(String.raw`(?:^|\s)(${escapePattern(city)}(?:, *[\p{L}][\p{L} .'’-]*){0,2})$`, "iu");
  const choices = new Set<string>();
  for (const line of lines) {
    for (const part of line.split(/[|•·;]|\s+[–—]\s+/u)) {
      const match = suffix.exec(flat(part));
      if (match) choices.add(match[1]!);
    }
  }
  return choices;
}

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
  const rows = sourceText.split("\n").map(flat).filter(Boolean);
  // Extracted PDFs often separate contact fields with just a space.
  const header = rows.slice(0, 6).map(line =>
    redactContacts(line).text.replace(/\[(?:EMAIL|LINK|PHONE)_\d+\]/g, "|"),
  );
  const boundary = header.findIndex(line => /^(?:summary|education|skills|(?:professional |work )?experience|projects)\s*:?$/i.test(line));
  if (boundary >= 0) header.length = boundary;
  function location(value: string, context: string[], section: ImportSection) {
    const choices = locationCandidates(context, value);
    if (choices.size > 1) sections.add(section);
    return choices.size === 1 ? [...choices][0]! : value;
  }
  function qualification(degree: string, field?: string | null) {
    // A prefix such as "B.Sc." passes substring grounding even if the
    // provider split off the subject or dropped a parenthesized acronym.
    const base = degree.replace(/,\s*[^,]+$/, "").trim();
    if (!base) return undefined;
    const pattern = new RegExp(String.raw`(?<![\p{L}\d])${escapePattern(base)} *\(([^()]{1,150})\)`, "giu");
    const candidates = new Set<string>();
    for (const match of source.matchAll(pattern)) {
      const subject = match[1]!.trim().toLowerCase();
      if (!/\p{L}/u.test(subject) || /\b(?:19|20)\d{2}\b/.test(subject)) continue;
      const supplied = field?.replace(/^\((.*)\)$/, "$1").toLowerCase();
      if (supplied && supplied !== subject) continue;
      if (base !== degree && degree.slice(base.length + 1).trim().toLowerCase() !== subject) continue;
      candidates.add(match[0]);
    }
    if (candidates.size > 1) sections.add("education");
    return candidates.size === 1 ? [...candidates][0] : undefined;
  }
  // groundDraft returns fresh objects. Only mutate this private copy.
  const p = draft.personal;
  if (p) {
    p.headline = copy(p.headline, "personal");
    p.fullName = copy(p.fullName, "personal");
    p.city = copy(p.city, "personal");
    p.state = copy(p.state, "personal");
    if (p.city) {
      const original = location(p.city, header, "personal");
      if (p.state && p.city.endsWith(`, ${p.state}`)) p.state = null;
      if (p.state && original.startsWith(p.city + ", " + p.state + ", ")) {
        p.state = original.slice(p.city.length + 2);
      } else if (!p.state) p.city = original;
    }
  }
  draft.summary = copy(draft.summary, "summary");
  for (const e of draft.education ?? []) {
    e.institution = copy(e.institution, "education");
    const complete = e.degree && qualification(flat(e.degree), e.fieldOfStudy);
    if (complete) {
      e.degree = complete;
      e.fieldOfStudy = null;
    } else {
      e.degree = copy(e.degree, "education");
      e.fieldOfStudy = copy(e.fieldOfStudy, "education");
      if (e.fieldOfStudy && e.degree?.endsWith(`(${e.fieldOfStudy})`)) e.fieldOfStudy = null;
    }
    e.boardOrUniversity = copy(e.boardOrUniversity, "education");
    e.highlights = lines(e.highlights, "education");
  }
  for (const e of draft.experience ?? []) {
    e.role = copy(e.role, "experience");
    e.organization = copy(e.organization, "experience");
    e.location = copy(e.location, "experience");
    if (e.location) {
      const context = rows.filter(line => (e.organization && line.includes(e.organization)) || (e.role && line.includes(e.role)));
      e.location = location(e.location, context, "experience");
    }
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
