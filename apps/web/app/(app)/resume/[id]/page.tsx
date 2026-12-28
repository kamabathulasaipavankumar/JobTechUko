import { StoredAnalysisSchema, nextMonthlyReset, parseStoredResume } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { FileWarningIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ResumeEditor } from "@/components/editor/resume-editor";
import { parseEditorSection, parseEditorView } from "@/components/editor/sections";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { consentGateState } from "@/lib/consent";
import { ConsentGate } from "@/components/consent/consent-gate";
import { getResume } from "@/lib/resumes";
import { loadTailoringContext } from "@/lib/tailoring/context";
import { getMyUsage } from "@/lib/usage";

export const metadata: Metadata = { title: "Edit resume" };

export default function ResumePage(props: PageProps<"/resume/[id]">) {
  return (
    // params, searchParams and the session are request-time data, so the editor streams in.
    <Suspense fallback={<EditorSkeleton />}>
      <EditorLoader params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function EditorLoader({ params, searchParams }: PageProps<"/resume/[id]">) {
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { user } = gate;
  const [row, usage] = await Promise.all([getResume(id), getMyUsage()]); // getResume 404s if missing, invalid or not yours
  // Upgrades older stored versions (e.g. v1) before validating.
  const parsed = parseStoredResume(row.data);
  const tailoring = await loadTailoringContext(user.id, row, {
    tracked: query.tracked,
    jobId: query.job,
    usage: usage ? { ...usage.monthly.tailoring, credits: usage.credits, nextReset: usage.nextMonthlyReset } : null,
    emailUsage: usage ? { ...usage.monthly.cover_letter, credits: usage.credits, nextReset: usage.nextMonthlyReset } : null,
    ownEmail: parsed.success ? parsed.data.personal.email : null,
  });

  if (!parsed.success) {
    console.error("Resume data failed validation", row.id, parsed.error.issues.slice(0, 5));
    return (
      <PageContainer size="narrow" className="flex flex-col gap-6">
        <h1 className="font-heading text-2xl font-bold">{row.title}</h1>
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
      </PageContainer>
    );
  }

  return (
    <ResumeEditor
      key={tailoring.kind === "base" ? tailoring.tracked?.id ?? row.id : row.id}
      id={row.id}
      userId={user.id}
      title={row.title}
      initialData={parsed.data}
      initialSection={parseEditorSection(query.section)}
      initialView={parseEditorView(query.view)}
      // The latest stored AI analysis (reopening never uses quota); ignored if it doesn't parse.
      initialAnalysis={StoredAnalysisSchema.safeParse(row.analysis).data ?? null}
      analysisUsage={usage ? usage.monthly.analysis : null}
      nextReset={usage?.nextMonthlyReset ?? nextMonthlyReset(new Date())}
      initialPageBreaks={row.page_breaks}
      fill={query.fill === "1"}
      tailoring={tailoring}
    />
  );
}

/** Shaped like the workspace: top bar, rail, panel and preview (no layout jump when it streams in). */
function EditorSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading editor" className="-mt-8 -mb-8 flex flex-col sm:-mt-10 sm:-mb-10 md:h-[calc(100dvh-4rem)]">
      <div className="flex min-h-15 items-center gap-3 border-b px-4">
        <Skeleton className="size-9" />
        <Skeleton className="h-6 w-48 flex-1 sm:flex-none" />
        <Skeleton className="ml-auto hidden h-9 w-32 md:block" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-16 flex-col gap-2 border-r p-1.5 md:flex lg:w-20">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
        <div className="grid min-w-0 flex-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(20rem,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(24rem,34rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(40rem,48rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5 p-4 sm:p-6 md:border-r">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-8 w-40" />
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
          <div className="hidden bg-muted/40 p-6 md:block">
            <Skeleton className="mx-auto aspect-[210/297] w-full max-w-[52rem]" />
          </div>
        </div>
      </div>
    </div>
  );
}
