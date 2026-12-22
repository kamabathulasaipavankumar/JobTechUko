import { EducationSchema, ExperienceSchema, ProjectSchema, SectionTitleSchema, SECTION_TITLE, type SectionKey, PersonalInfoSchema, ResumeSchema, type Resume } from "@jobtechuko/shared";
import { getResumeSpec } from "@jobtechuko/templates";
import { bulletAt, isBullet, printedLines, bulletError } from "./inline-bullets";
import { parseField, resolveField } from "./find-field";
import type { SectionRegistry } from "./section-registry";
import type { EditorSectionKey } from "./sections";

export type InlineBridge = {
  registry: SectionRegistry;
  userInput: (section: EditorSectionKey) => void;
  reportInvalid?: (field: InlineField, invalid: boolean) => void;
  bulletAction?: (group: string, write: () => boolean) => boolean;
  title?: (section: SectionKey, value?: string) => void;
  undo: () => void;
  redo: () => void;
};

const inlineFields = {
  fullName: { section: "personal", label: "full name", max: PersonalInfoSchema.shape.fullName.maxLength! },
  headline: { section: "personal", label: "headline", max: PersonalInfoSchema.shape.headline.unwrap().maxLength! },
  summary: { section: "summary", label: "summary", max: ResumeSchema.shape.summary.unwrap().maxLength! },
} as const;
export type BasicField = keyof typeof inlineFields;
const exp = ExperienceSchema.shape;
const proj = ProjectSchema.shape;
const edu = EducationSchema.shape;
const entryFields = {
  experience: { role: exp.role, organization: exp.organization, location: exp.location.unwrap() },
  projects: { name: proj.name, organization: proj.organization.unwrap(), role: proj.role.unwrap(), description: proj.description.unwrap() },
  education: { institution: edu.institution, degree: edu.degree.unwrap(), fieldOfStudy: edu.fieldOfStudy.unwrap() },
};
type EntrySection = keyof typeof entryFields;
export type EntryField = {
  section: EntrySection;
  itemId: string;
  order: string;
  field: string;
  key: string;
  label: string;
  max: number;
  required: boolean;
};
export type InlineField = BasicField | EntryField | { section: SectionKey; field: "heading"; key: string; label: string };
export function describe(field: InlineField) {
  if (typeof field !== "string") return field;
  const info = inlineFields[field];
  return { ...info, key: info.section + "::" + field, field };
}

export function inlineValue(field: InlineField, resume: Resume) {
  if (typeof field === "string") return (field === "summary" ? resume.summary : resume.personal[field]) ?? "";
  if (!("itemId" in field)) return getResumeSpec(resume).titles?.[field.section] ?? SECTION_TITLE[field.section];
  const row: Record<string, unknown> | undefined = resume[field.section].find(item => item.id === field.itemId);
  if (isBullet(field)) return field.draft ? "" : (row?.[field.field] as string[] | undefined)?.[field.index] ?? "";
  return String(row?.[field.field] ?? "");
}

export function entryIndex(rows: Record<string, unknown>[], target: EntryField) {
  if (!Object.hasOwn(entryFields, target.section) || (!isBullet(target) && !Object.hasOwn(entryFields[target.section], target.field)) ||
      JSON.stringify(rows.map(row => row.id)) !== target.order) return -1;
  const index = rows.findIndex(row => row.id === target.itemId);
  if (rows.some((row, i) => i !== index && row.id === target.itemId)) return -1;
  return index;
}

export function inlineField(key: string, printed: Resume, bridge: InlineBridge) {
  const target = parseField(key);
  if (!target) return;
  const { section, itemId, field } = target;
  if (!field && section !== "personal" && bridge.title) {
    return { section, field: "heading", key, label: SECTION_TITLE[section] + " heading" } as const;
  }
  if (!field) return;
  if (itemId && (section === "experience" || section === "projects" || section === "education")) {
    const allowed: Record<string, typeof exp.role> = entryFields[section];
    const list = field === (section === "education" ? "highlights" : "bullets");
    if (!list && !Object.hasOwn(allowed, field)) return;
    const schema = allowed[field]!;
    const handle = bridge.registry.get(section);
    const rows = handle?.raw?.();
    if (!handle?.writeEntry || !Array.isArray(rows) || !handle.read().valid || !resolveField(target, printed, rows)) return;
    const entry: EntryField = {
      section, itemId, field, key,
      label: field.replace(/[A-Z]/g, c => " " + c.toLowerCase()),
      order: JSON.stringify(printed[section].map(row => row.id)),
      max: list ? 300 : schema.maxLength!,
      required: list || !!schema.minLength,
    };
    if (list && target.index !== undefined) {
      const lines = rows.find(row => row.id === itemId)?.[field];
      if (!Array.isArray(lines)) return;
      const bullet = bulletAt(entry, lines, target.index);
      const source: Record<string,unknown> | undefined = printed[section].find(row => row.id === itemId);
      if (entryIndex(rows,bullet) < 0 || JSON.stringify(printedLines(lines)) !== JSON.stringify(source?.[field])) return;
      return bullet;
    }
    const row = rows[entryIndex(rows, entry)];
    if (!row || row[field] !== inlineValue(entry, printed)) return;
    // Imported qualifications can preserve both subjects in one verbatim string.
    if (field === "degree" && !row.fieldOfStudy && /[(),|–—]|\bin\b/i.test(row.degree)) return;
    const position = rows.indexOf(row) + 1;
    return { ...entry, label: entry.label + ", " + SECTION_TITLE[section] + " " + position };
  }
  if (!Object.hasOwn(inlineFields, field)) return;
  const handle = bridge.registry.get(target.section);
  if (!handle?.writeText || !handle.read().valid || !resolveField(target, printed, handle.raw?.())) return;
  return target.field as BasicField;
}

export function inlineError(field: InlineField, value: string) {
  if (isBullet(field)) return bulletError(field,value);
  if (field === "fullName" && !value.trim()) return "Enter your full name.";
  if (describe(field).field !== "description" && field !== "summary" && /[\r\n]/.test(value)) return "Use one line for this field.";
  if (typeof field !== "string") {
    if (!("itemId" in field)) return SectionTitleSchema.safeParse(value).success ? "" : "Use 1–40 characters, including a letter and no brackets.";
    if (field.required && !value.trim()) return "Enter " + field.label + ".";
  }
  const { max } = typeof field === "string" ? inlineFields[field] : field;
  return value.length > max ? `Use at most ${max} characters (${value.length} entered).` : "";
}

export function insertPlainText(value: string, start: number, end: number, text: string) {
  const plain = text.replace(/\r\n?/g, "\n");
  return { value: value.slice(0, start) + plain + value.slice(end), caret: start + plain.length };
}
