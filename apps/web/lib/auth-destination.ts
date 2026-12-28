import { landingChoiceQuery, parseLandingChoice, ResumeIdSchema } from "@jobtechuko/shared";
import { parseEditorSection, parseEditorView } from "@/components/editor/sections";
import { editorHref } from "./editor-href";
import { safeNextPath } from "./redirect";

type Params = Record<string, string | string[] | undefined>;

function dashboard(source: Params | URLSearchParams) {
  const query = landingChoiceQuery(parseLandingChoice(source));
  return query ? `/dashboard?${query}` : "/dashboard";
}

/** Reconstruct only destinations with known routes and typed navigation state. */
export function authDestination(params: Params): string {
  const path = safeNextPath(typeof params.next === "string" ? params.next : null, "");
  if (!path) return dashboard(params);
  const { pathname, searchParams } = new URL(path, "https://app.invalid");
  if (pathname === "/dashboard") return dashboard(searchParams);
  if (pathname === "/jobs") return pathname;
  if (pathname === "/account/ai-health") return pathname;
  if (pathname === "/resume/import") {
    const source = searchParams.get("source");
    return source === "upload" || source === "paste" ? pathname + "?source=" + source : pathname;
  }
  const match = /^\/resume\/([^/]+)(\/tailor)?$/.exec(pathname);
  const id = ResumeIdSchema.safeParse(match?.[1]).data;
  if (!id) return dashboard(params);
  const job = ResumeIdSchema.safeParse(searchParams.get("job")).data;
  if (match?.[2]) return pathname + (job ? "?job=" + job : "");
  return editorHref(id, {
    view: parseEditorView(searchParams.get("view")),
    section: parseEditorSection(searchParams.get("section")),
    job,
  });
}

export function authLink(screen: "login" | "signup", destination: string) {
  return "/" + screen + (destination === "/dashboard" ? "" : "?next=" + encodeURIComponent(destination));
}
