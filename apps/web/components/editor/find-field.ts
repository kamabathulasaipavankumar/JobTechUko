import type { Resume } from "@jobtechuko/shared";
import { getEditorSection, type EditorSectionKey } from "./sections";

type Fields = {
  [K in EditorSectionKey]: readonly (K extends "summary" ? "summary" :
    K extends "personal" ? keyof Resume["personal"] :
    Resume[K] extends readonly (infer Row)[] ? keyof Row : never)[];
};
const highlight = ["title", "organization", "date", "description"] as const;
const fields = {
  personal: ["fullName", "headline", "email", "phone", "city", "state", "links"],
  summary: ["summary"],
  education: ["level", "institution", "degree", "fieldOfStudy", "boardOrUniversity", "dates", "score", "highlights"],
  experience: ["role", "organization", "location", "type", "remote", "dates", "bullets"],
  projects: ["name", "role", "organization", "dates", "description", "techStack", "links", "bullets"],
  skills: ["category", "skills"],
  certifications: ["name", "issuer", "date", "credentialUrl"],
  achievements: highlight,
  positionsOfResponsibility: highlight,
  extracurriculars: highlight,
  languages: ["name", "proficiency"],
} as const satisfies Fields;

type Target = { section: EditorSectionKey; itemId?: string; field?: string; index?: number };
const indexed = new Set(["skills", "techStack", "bullets", "highlights", "links"]);

export function parseField(key: string): Target | null {
  const [section, id, field, index, ...rest] = key.split(":");
  if (!section || !Object.hasOwn(fields, section) || id === undefined || !field || rest.length) return null;
  const k = section as EditorSectionKey;
  if (field === "heading" && !id && index === undefined) return { section: k };
  if (!(fields[k] as readonly string[]).includes(field)) return null;
  if (Boolean(id) !== (k !== "personal" && k !== "summary")) return null;
  if (indexed.has(field) !== (index !== undefined) || (index !== undefined && !/^\d+$/.test(index))) return null;
  try {
    return { section: k, itemId: id ? decodeURIComponent(id) : undefined, field, index: index === undefined ? undefined : Number(index) };
  } catch {
    return null;
  }
}

function entry(values: unknown, itemId?: string) {
  return Array.isArray(values) ? values.find(row => row.id === itemId) : values;
}

// The preview can lag a keystroke. Resolve IDs at activation, using raw form
// rows because the saved document drops blank bullet and link inputs.
export function resolveField(target: Target, printed: Resume, values: unknown): Target | null {
  const { section, field, itemId, index } = target;
  if (!field) {
    if (!Array.isArray(values)) return target;
    const first = printed[section];
    const id = Array.isArray(first) ? first[0]?.id : undefined;
    return id && entry(values, id) ? { section, itemId: id } : null;
  }
  const row = entry(values, itemId);
  if (itemId && !row) return null;
  if (index === undefined) return target;
  const source = entry(printed[section], itemId)?.[field]?.[index];
  const list: unknown[] = row?.[field];
  if (!Array.isArray(list) || !source) return null;
  const actual = field === "links"
    ? list.findIndex(link => (link as {id:string}).id === source.id)
    : list.map((value, i) => ({ value, i })).filter(({value}) => typeof value === "string" && value.trim())[index]?.i;
  if (actual === undefined || actual < 0 || (field !== "links" && list[actual] !== source)) return null;
  return { ...target, index: actual };
}

export function fieldLabel(key: string, resume: Resume) {
  const target = parseField(key);
  if (!target) return "Find in form";
  const { section, field, itemId, index } = target;
  const rows = resume[section];
  const position = Array.isArray(rows) ? rows.findIndex(row => row.id === itemId) + 1 : 0;
  const labels: Record<string, string> = { role: "job title", bullets: "bullet", skills: "skill", links: "link", highlights: "highlight" };
  const name = field && (labels[field] ?? field.replace(/[A-Z]/g, c => " " + c.toLowerCase()));
  const location = getEditorSection(section).label + (position ? " " + position : "");
  return "Find " + (name ? name + (index === undefined ? "" : " " + (index + 1)) + ", " : "") + location + " in the form";
}
