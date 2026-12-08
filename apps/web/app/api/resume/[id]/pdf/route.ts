import { parseStoredResume, pdfFileName } from "@resumora/shared";
import { parsePageBreaks } from "@resumora/templates";
import { renderResumePdfStream } from "@resumora/templates/pdf";
import { Readable } from "node:stream";
import { getCurrentUser } from "@/lib/auth";
import { getResume } from "@/lib/resumes";

/**
 * GET /api/resume/:id/pdf: the signed-in user's resume as an A4 PDF, in the
 * template stored in `data.meta.templateId`. Downloads are free (no credits).
 *
 * `?breaks=14,31`: the editor preview's page breaks (block indexes), so each
 * PDF page holds what the preview showed. Malformed or out-of-range breaks are
 * ignored and react-pdf breaks the pages itself, with the same rules.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/resume/[id]/pdf">) {
  // Redirects to /login without a valid session (proxy.ts is not the security boundary).
  await getCurrentUser();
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
  let stream: NodeJS.ReadableStream;
  try {
    const breaks = parsePageBreaks(new URL(request.url).searchParams.get("breaks"));
    stream = await renderResumePdfStream(resume, { breaks });
  } catch (error) {
    console.error("resume pdf: render failed", { id, error });
    return new Response("Couldn't create the PDF. Please try again.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  const fileName = pdfFileName(resume.personal.fullName);
  return new Response(Readable.toWeb(stream as Readable) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
