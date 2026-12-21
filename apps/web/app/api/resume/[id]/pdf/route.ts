import { currentPageBreaks, findResumePlaceholders, parseStoredResume, resumePdfFileName } from "@jobtechuko/shared";
import { layoutKey, parsePageBreaks } from "@jobtechuko/templates";
import { renderResumePdfChecked } from "@jobtechuko/templates/pdf";
import { routeConsent } from "@/lib/consent";
import { getCurrentUser } from "@/lib/auth";
import { getResume } from "@/lib/resumes";
import { loadJobLabel } from "@/lib/tailoring/run";

/**
 * GET /api/resume/:id/pdf: the signed-in user's resume as an A4 PDF, in the
 * template stored in `data.meta.templateId`. Downloads are free (no credits).
 *
 * `?breaks=14,31`: the editor preview's page breaks (block indexes), so each
 * PDF page holds what the preview showed. Malformed or out-of-range breaks are
 * ignored, and so are breaks whose pages don't fit in react-pdf (measured in
 * another browser, say): react-pdf then breaks the pages itself, with the same
 * rules (`renderResumePdfChecked`).
 *
 * Without `?breaks` (the dashboard's download): the breaks the editor stored
 * with the last save (`resumes.page_breaks`), when they were measured on this
 * exact layout (same `layoutKey`). The same overflow guard applies to them.
 *
 * `X-Resume-Placeholders`: how many "[X]"-style blanks are still in the
 * resume, so a download from outside the editor (the dashboard) can warn.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/resume/[id]/pdf">) {
  // Redirects to /login without a valid session (proxy.ts is not the security boundary).
  const user = await getCurrentUser();
  const denial = await routeConsent(user.id);
  if (denial) return denial;
  const { id } = await ctx.params;
  // Validates the id and filters by user_id on top of RLS; 404 for a missing or foreign resume.
  const row = await getResume(id);

  // Upgrades older stored versions (e.g. v1) before validating.
  const parsed = parseStoredResume(row.data);
  if (!parsed.success) {
    console.error("resume pdf: stored data failed ResumeSchema", { id, issues: parsed.error.issues.slice(0, 5) });
    return new Response("This resume has details that need fixing in the editor before it can be downloaded.", {
      status: 422,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  const resume = parsed.data;
  let pdf: Buffer;
  try {
    const sent = new URL(request.url).searchParams.get("breaks");
    const breaks = sent !== null ? parsePageBreaks(sent) : storedBreaks(row.page_breaks, layoutKey(resume));
    const rendered = await renderResumePdfChecked(resume, { breaks });
    // Counts only: how often a browser's breaks didn't fit react-pdf.
    if (rendered.overflowed) console.info("resume pdf: sent breaks overflowed, used natural breaks", { pages: rendered.pages });
    pdf = rendered.pdf;
  } catch (error) {
    console.error("resume pdf: render failed", { id, error });
    return new Response("Couldn't create the PDF. Please try again.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  // A tailored copy: "<Name>_Resume_<Company>_<Role>.pdf".
  const job = row.job_id ? await loadJobLabel(user.id, row.job_id) : undefined;
  const fileName = resumePdfFileName(resume.personal.fullName, job);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.byteLength),
      "Content-Disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Resume-Placeholders": String(findResumePlaceholders(resume).length),
    },
  });
}

/** Stored breaks for this layout; none for a 1-page resume (react-pdf's single page is the same). */
function storedBreaks(raw: unknown, key: string): number[] | undefined {
  const breaks = currentPageBreaks(raw, key);
  return breaks && breaks.length > 0 ? breaks : undefined;
}
