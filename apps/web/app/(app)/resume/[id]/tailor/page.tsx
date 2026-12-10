import { parseStoredResume, tailoringReadiness } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { FileWarningIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { TailorFlow, type InitialJob } from "@/components/tailor/tailor-flow";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getResume } from "@/lib/resumes";
import { loadJob } from "@/lib/tailoring/run";
import { getMyUsage } from "@/lib/usage";

export const metadata: Metadata = { title: "Tailor to a job" };

export default function TailorPage(props: PageProps<"/resume/[id]/tailor">) {
  return (
    <PageContainer className="pb-16">
      {/* The session, the resume and the query are request-time data, so the page streams in. */}
      <Suspense fallback={<TailorSkeleton />}>
        <TailorLoader params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </PageContainer>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function TailorLoader({ params, searchParams }: PageProps<"/resume/[id]/tailor">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [user, row, usage] = await Promise.all([getCurrentUser(), getResume(id), getMyUsage()]); // getResume 404s if missing or not yours

  // A tailored copy is tailored again from its base (one base, many copies), for the same job by default.
  if (row.base_resume_id) {
    const job = typeof query.job === "string" && UUID.test(query.job) ? query.job : row.job_id;
    redirect(`/resume/${row.base_resume_id}/tailor${job ? `?job=${job}` : ""}`);
  }

  const parsed = parseStoredResume(row.data);
  if (!parsed.success) {
    console.error("Resume data failed validation", row.id, parsed.error.issues.slice(0, 5));
    return (
      <EmptyState
        icon={FileWarningIcon}
        title="This resume couldn't be opened"
        description="Its saved data doesn't match the expected format. Your data hasn't been changed. Please contact support."
        action={
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
            Back to your resumes
          </Link>
        }
      />
    );
  }

  // An empty base has nothing to tailor: say so before any AI call.
  const ready = tailoringReadiness(parsed.data);
  if (!ready.ok) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title="Nothing to tailor yet"
        description={ready.message}
        action={
          <Link href={`/resume/${row.id}?view=edit`} className={buttonVariants()}>
            Open the editor
          </Link>
        }
      />
    );
  }

  let initialJob: InitialJob | null = null;
  if (typeof query.job === "string" && UUID.test(query.job)) {
    const job = await loadJob(user.id, query.job);
    if (job.ok) initialJob = { job: job.job, extraction: job.extraction, description: job.description };
  }

  return (
    <TailorFlow
      userId={user.id}
      resumeId={row.id}
      resumeTitle={row.title}
      resume={parsed.data}
      usage={usage ? { ...usage.monthly.tailoring, credits: usage.credits, nextReset: usage.nextMonthlyReset } : null}
      initialJob={initialJob}
    />
  );
}

/** Shaped like the Match step: back link, header, stepper and the form. */
function TailorSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-11 w-44" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-11 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}
