import type { Metadata } from "next";
import { FileTextIcon } from "lucide-react";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { getProfile } from "@/lib/auth";
import { listResumes } from "@/lib/resumes";
import { NewResumeButton } from "./new-resume-button";
import { ResumeGrid, ResumeGridSkeleton } from "./resume-list";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageContainer>
      {/* Reads the session (cookies), so it streams in behind Suspense. */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </PageContainer>
  );
}

async function DashboardContent() {
  const [profile, resumes] = await Promise.all([getProfile(), listResumes()]);
  const firstName = profile.fullName?.trim().split(/\s+/)[0];
  const hasResumes = resumes.length > 0;

  return (
    <FadeIn className="flex flex-col gap-8">
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description={
          hasResumes
            ? "Pick up where you left off, or start a new resume."
            : "Let's build your first job-ready resume."
        }
        // One primary action per screen: the empty state carries its own CTA.
        actions={hasResumes ? <NewResumeButton /> : null}
      />

      {hasResumes ? (
        <section aria-labelledby="resumes-heading" className="flex flex-col gap-4">
          <h2 id="resumes-heading" className="font-heading text-lg font-semibold">
            Your resumes <span className="font-normal text-muted-foreground">({resumes.length})</span>
          </h2>
          <ResumeGrid resumes={resumes} />
        </section>
      ) : (
        <EmptyState
          icon={FileTextIcon}
          title="Create your first resume"
          description="Start with your details. We'll help you turn them into a clean, ATS-friendly resume."
          action={<NewResumeButton label="Create your first resume" />}
        />
      )}
    </FadeIn>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading your dashboard">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <ResumeGridSkeleton />
    </div>
  );
}
