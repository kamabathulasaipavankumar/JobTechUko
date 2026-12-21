import { CoverLetterSchema, jobRole, parseStoredResume, ResumeIdSchema } from "@jobtechuko/shared";
import { LETTER_OVERFLOW, letterFilename, letterForResume } from "@jobtechuko/templates";
import { renderCoverLetterPdf } from "@jobtechuko/templates/cover-letter-pdf";
import { routeConsent } from "@/lib/consent";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadJob } from "@/lib/tailoring/run";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });

export async function downloadLetter(request: Request, ctx: { params: Promise<{ id: string }> }, format: "pdf" | "docx") {
  const user = await getApiUser();
  if (!user) return fail(401, "Please sign in again.");
  const denial = await routeConsent(user.id);
  if (denial) return denial;
  const id = ResumeIdSchema.safeParse((await ctx.params).id).data;
  if (!id) return fail(404, "Letter not found.");
  const db = await createClient();
  const { data: row, error } = await db.from("resumes").select("data, cover_letter, job_id")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) return fail(500, "Couldn't read the letter.");
  if (!row?.cover_letter) return fail(404, "Letter not found.");
  const doc = parseStoredResume(row.data);
  const letter = CoverLetterSchema.safeParse(row.cover_letter);
  if (!doc.success || !letter.success) return fail(422, "Check the resume and letter before downloading.");
  const version = new URL(request.url).searchParams.get("version");
  if (version && version !== (letter.data.editedAt ?? letter.data.createdAt)) {
    return fail(409, "This letter changed in another tab. Reload before downloading.");
  }
  const job = row.job_id ? await loadJob(user.id, row.job_id) : null;
  if (job && !job.ok && job.status !== 404) return fail(500, "Couldn't load the job details.");
  const company = job?.ok ? job.extraction.company ?? job.job.company : null;
  const role = job?.ok ? job.extraction.role ?? jobRole(job.job) : null;
  try {
    const now = new Date();
    const result = await renderCoverLetterPdf(doc.data, letter.data, company, now, role);
    const name = letterFilename(doc.data.personal.fullName, company, role);
    if (format === "docx") {
      const { renderWord } = await import("@/lib/cover-letter/docx");
      const data = await renderWord(result?.letter ?? letterForResume(doc.data, letter.data, company, now, role), result?.size);
      return new Response(new Uint8Array(data), { headers: {
        ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${name.replace(/\.pdf$/, ".docx")}"`,
      } });
    }
    if (!result) return fail(422, LETTER_OVERFLOW);
    return new Response(new Uint8Array(result.pdf), { headers: {
      ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`,
    } });
  } catch {
    return fail(500, "Couldn't create the document. Please try again.");
  }
}
