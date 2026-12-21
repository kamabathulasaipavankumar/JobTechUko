import { redirect } from "next/navigation";
import { Suspense } from "react";
import { consentGateState } from "@/lib/consent";
import { ConsentGate } from "@/components/consent/consent-gate";
import { getResume } from "@/lib/resumes";
import { tailorHref } from "@/lib/tailor-href";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The old Tailor page (Match → Tailor → Save). Tailoring is now the editor's
 * Tailoring mode, so old links and bookmarks go there: a base resume opens
 * its own mode (keeping `?job=`), a tailored copy opens its base's, for the
 * same job.
 */
export default function TailorRedirect(props: PageProps<"/resume/[id]/tailor">) {
  return (
    // The resume and the query are request-time data.
    <Suspense fallback={null}>
      <Redirect {...props} />
    </Suspense>
  );
}

async function Redirect({ params, searchParams }: PageProps<"/resume/[id]/tailor">) {
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const row = await getResume(id); // 404s if missing or not yours
  const asked = typeof query.job === "string" && UUID.test(query.job) ? query.job : null;
  if (row.base_resume_id) redirect(tailorHref(row.base_resume_id, asked ?? row.job_id));
  return redirect(tailorHref(row.id, asked));
}
