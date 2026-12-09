import { ADD_ONLY_FIELDS, EDITABLE_FIELDS, isAddableField, type Resume } from "@jobtechuko/shared";

/**
 * The exact targets a suggestion may change in THIS resume, generated from it
 * (never hard-coded), one line per section or item, for the prompt:
 *   experience itemId "exp-1": bullets index 0-1 (replace or remove)
 * Only what exists is listed: an empty description or highlights list isn't
 * (filling one would add a line the resume doesn't have), except the headline
 * and summary, which may be written when empty. Skills and tech stacks also
 * take "add" (a skill already elsewhere in the resume). Ids and field names
 * only: no resume text.
 */
export function editableTargets(resume: Resume): string {
  const lines: string[] = [
    "personal (itemId null): headline (replace)",
    "summary (itemId null): summary (replace)",
  ];
  const doc = resume as unknown as Record<string, unknown>;
  for (const [section, fields] of Object.entries(EDITABLE_FIELDS)) {
    if (section === "personal" || section === "summary") continue;
    const items = (doc[section] ?? []) as ReadonlyArray<Record<string, unknown> & { id: string }>;
    for (const item of items) {
      const parts: string[] = [];
      for (const [field, kind] of Object.entries(fields as Record<string, "text" | "list">)) {
        const value = item[field];
        if (kind === "text") {
          if (typeof value === "string" && value.trim()) parts.push(`${field} (replace)`);
          continue;
        }
        const n = Array.isArray(value) ? value.length : 0;
        const addOnly = (ADD_ONLY_FIELDS[section] ?? []).includes(field);
        if (n > 0 && !addOnly) parts.push(`${field} index ${n === 1 ? "0" : `0-${n - 1}`} (replace or remove)`);
        if (isAddableField(section, field)) parts.push(`${field} (add a skill already elsewhere in the resume)`);
      }
      if (parts.length) lines.push(`${section} itemId ${JSON.stringify(item.id)}: ${parts.join("; ")}`);
    }
  }
  return lines.join("\n");
}
