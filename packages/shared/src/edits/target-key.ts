/**
 * One string per place in a resume, shared by the HTML preview (each element's
 * `data-target`, rendered by @jobtechuko/templates) and the editor (highlighting
 * what a suggestion or draft change points at).
 *
 *   section                        "projects"
 *   section:itemId                 "projects:proj-1"
 *   section:itemId:field           "projects:proj-1:bullets"
 *   section:itemId:field:index     "projects:proj-1:bullets:0"
 *   single-value sections skip the item: "personal::headline", "summary::summary"
 *
 * Accepts both EditTarget and AtsTarget (field and index optional).
 */
export type TargetLike = { section: string; itemId?: string; field?: string; index?: number };

export function targetKey({ section, itemId, field, index }: TargetLike): string {
  const parts = [section, itemId ?? "", field ?? "", index === undefined ? "" : String(index)];
  while (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  return parts.join(":");
}

/**
 * Keys to look for, most specific first: the exact place, then the field, the
 * item and the section. The preview highlights the first one it finds (e.g. a
 * tip about an entry's dates highlights the whole entry).
 */
export function targetFallbacks(target: TargetLike): string[] {
  const keys = [
    targetKey(target),
    targetKey({ ...target, index: undefined }),
    targetKey({ section: target.section, itemId: target.itemId }),
    targetKey({ section: target.section }),
  ];
  return [...new Set(keys)];
}
