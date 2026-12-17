/**
 * The editor's URL (`/resume/<id>?view=…&section=…&job=…`): one builder for
 * every mode switch (the rail, the top bar, the bottom tabs, "Fix" links) and
 * every link into the editor (Tailor, the old /tailor redirect). Each param
 * belongs to one mode and is dropped in the others:
 * - `view`: the mode; absent for Edit
 * - `section`: Edit's open section (also kept for the phone's Preview tab,
 *   which previews Edit); absent for Basics
 * - `job`: Tailoring's matched job
 * Plain module: client and server code both use it.
 */
export type EditorUrlState = {
  view?: string;
  section?: string | null;
  job?: string | null;
};

const SECTION_VIEWS: ReadonlySet<string> = new Set(["edit", "preview"]);

/** "?view=tailoring&job=…", or "" for Edit on Basics. */
export function editorQuery({ view = "edit", section, job }: EditorUrlState): string {
  const params = new URLSearchParams();
  if (view !== "edit") params.set("view", view);
  if (section && section !== "personal" && SECTION_VIEWS.has(view)) params.set("section", section);
  if (job && view === "tailoring") params.set("job", job);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function editorHref(resumeId: string, state: EditorUrlState = {}): string {
  return `/resume/${resumeId}${editorQuery(state)}`;
}

/** The tailored copy's "Application drafts" card (Tailoring mode). */
export const APPLICATION_DRAFTS_ID = "application-drafts";

/** "Next: draft an application email" after a tailored save. */
export function applicationDraftsHref(copyId: string): string {
  return `${editorHref(copyId, { view: "tailoring" })}#${APPLICATION_DRAFTS_ID}`;
}
