import { editorHref } from "./editor-href";

/**
 * Where "Tailor" goes: the editor's Tailoring mode on a base resume, with
 * `job` when that job was already matched (Re-tailor, View job), so its
 * match shows without an AI call. A tailored copy is tailored again from its
 * base. Plain module: client and server code both use it.
 */
export function tailorHref(baseId: string, jobId?: string | null): string {
  return editorHref(baseId, { view: "tailoring", job: jobId });
}
