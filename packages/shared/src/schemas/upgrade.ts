import { RESUME_SCHEMA_VERSION, ResumeSchema } from "./resume";

/**
 * Upgrades a stored resume document to the current schema version, before
 * validation. Every database read goes through `parseStoredResume()`.
 *
 * Rules:
 * - Pure, idempotent, never invents content: only adds structure (ids).
 * - Ids added during an upgrade are DETERMINISTIC, so an unsaved upgraded
 *   resume gets the same ids on every load (stored AI analyses keep pointing
 *   at the right items). The editor saves the upgraded document on the next
 *   autosave; no SQL data migration is needed.
 * - Unknown or future versions are returned unchanged, so validation fails
 *   clearly instead of guessing.
 */

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);

function withIds(list: unknown, prefix: string): unknown {
  if (!Array.isArray(list)) return list;
  const used = new Set(list.filter(isPlain).map((item) => item.id).filter((id) => typeof id === "string"));
  return list.map((item, index) => {
    if (!isPlain(item) || (typeof item.id === "string" && item.id.length > 0)) return item;
    let candidate = `${prefix}${index}`;
    while (used.has(candidate)) candidate = `${candidate}-x`;
    used.add(candidate);
    return { id: candidate, ...item };
  });
}

/** v1 -> v2: ids for languages, personal links and project links. */
function v1ToV2(doc: Plain): Plain {
  const personal = isPlain(doc.personal) ? { ...doc.personal, links: withIds(doc.personal.links, "link-") } : doc.personal;
  const projects = Array.isArray(doc.projects)
    ? doc.projects.map((project, index) => {
        if (!isPlain(project)) return project;
        const owner = typeof project.id === "string" && project.id ? project.id : `proj-${index}`;
        return { ...project, links: withIds(project.links, `${owner}-link-`) };
      })
    : doc.projects;
  return { ...doc, schemaVersion: 2, personal, projects, languages: withIds(doc.languages, "lang-") };
}

const UPGRADES: Record<number, (doc: Plain) => Plain> = { 1: v1ToV2 };

export function upgradeResume(raw: unknown): unknown {
  if (!isPlain(raw)) return raw;
  let doc: Plain = raw;
  for (let guard = 0; guard < 20; guard++) {
    const version = doc.schemaVersion;
    if (typeof version !== "number" || version >= RESUME_SCHEMA_VERSION) return doc;
    const step = UPGRADES[version];
    if (!step) return doc;
    doc = step(doc);
  }
  return doc;
}

/** Upgrade, then validate. Use for EVERY resume read from the database. */
export function parseStoredResume(raw: unknown) {
  return ResumeSchema.safeParse(upgradeResume(raw));
}
