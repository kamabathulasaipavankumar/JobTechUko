import { needsConsent, parseLandingChoice } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { FileTextIcon, FileUpIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OnboardingTour } from "@/components/onboarding/onboarding-tour";
import { getCurrentUser, getProfile } from "@/lib/auth";
import { listResumes } from "@/lib/resumes";
import { IntentBanner } from "./intent-banner";
import { NewResumeButton } from "./new-resume-button";
import { ResumeGrid, ResumeGridSkeleton } from "./resume-list";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <PageContainer>
      {/* Reads the session (cookies), so it streams in behind Suspense. */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={props.searchParams} />
      </Suspense>
    </PageContainer>
  );
}

async function DashboardContent({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const [user, profile, resumes, params] = await Promise.all([
    getCurrentUser(),
    getProfile(),
    listResumes(),
    searchParams,
  ]);
  // Choice carried from the landing page (?intent=…&source=…), validated.
  const choice = parseLandingChoice(params);
  const firstName = profile.fullName?.trim().split(/\s+/)[0];
  const hasResumes = resumes.length > 0;

  return (
    <FadeIn className="flex flex-col gap-8">
      {/* The consent prompt (app layout) comes first; the tour never overlaps it. */}
      {needsConsent(profile.consentVersion) ? null : <OnboardingTour userId={user.id} />}
      {choice ? <IntentBanner choice={choice} /> : null}
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description={
          hasResumes
            ? "Pick up where you left off, or start a new resume."
            : "Let's build your first job-ready resume."
        }
        // One primary action per screen: the empty state carries its own CTA.
        actions={
          hasResumes ? (
            <>
              <ImportLink />
              <NewResumeButton />
            </>
          ) : null
        }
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
          action={
            <div className="flex flex-col items-center gap-3">
              <NewResumeButton label="Create your first resume" />
              <ImportLink />
            </div>
          }
        />
      )}
    </FadeIn>
  );
}

/** Secondary action: start from an existing PDF/DOCX (or pasted text). */
function ImportLink() {
  return (
    <Link href="/resume/import" className={buttonVariants({ variant: "outline" })}>
      <FileUpIcon data-icon="inline-start" aria-hidden />
      Import resume
    </Link>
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
