import { StoredAnalysisSchema, nextMonthlyReset, parseStoredResume } from "@resumora/shared";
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
import { getResume } from "@/lib/resumes";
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
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [row, usage] = await Promise.all([getResume(id), getMyUsage()]); // getResume 404s if missing, invalid or not yours
  // Upgrades older stored versions (e.g. v1) before validating.
  const parsed = parseStoredResume(row.data);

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
      id={row.id}
      title={row.title}
      initialData={parsed.data}
      initialSection={parseEditorSection(query.section)}
      initialView={parseEditorView(query.view)}
      // The latest stored AI analysis (reopening never uses quota); ignored if it doesn't parse.
      initialAnalysis={StoredAnalysisSchema.safeParse(row.analysis).data ?? null}
      analysisUsage={usage ? usage.monthly.analysis : null}
      nextReset={usage?.nextMonthlyReset ?? nextMonthlyReset(new Date())}
    />
  );
}

function EditorSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading editor">
      <div className="-mt-8 mb-6 border-b sm:-mt-10">
        <PageContainer size="wide" className="flex h-15 items-center justify-between gap-3">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-6 w-24" />
        </PageContainer>
      </div>
      <PageContainer
        size="wide"
        className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[14rem_minmax(0,1fr)_minmax(22rem,30rem)] xl:gap-8"
      >
        <div className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full lg:hidden" />
          <div className="hidden flex-col gap-2 lg:flex">
            {Array.from({ length: 11 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-8 w-40" />
          <div className="grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
