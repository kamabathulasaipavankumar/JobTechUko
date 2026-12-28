import { jobsEnabled } from "@/lib/jobs-enabled";
import { createClient } from "@/lib/supabase/server";
import { formatRelativeTime, needsConsent, parseDashboardQuery, parseLandingChoice } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingTour } from "@/components/onboarding/onboarding-tour";
import { PageContainer } from "@/components/layout/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { consentGateState } from "@/lib/consent";
import { ConsentGate } from "@/components/consent/consent-gate";
import { formatUpdatedAt, getDashboardStats, listResumes } from "@/lib/resumes";
import { getMyUsage } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { IntentBanner } from "./intent-banner";
import { CreateFirstResume } from "./new-resume-button";
import { EmptyDashboard, GettingStarted, JobsTile, Recommendations, Tiles, Welcome } from "./overview";
import { SURFACE } from "./resume-card";
import { ResumeSection } from "./resume-section";
import type { DashboardItem } from "./types";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <div className="relative isolate flex-1">
      <Backdrop />
      <PageContainer>
        {/* Reads the session (cookies), so it streams in behind Suspense. */}
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent searchParams={props.searchParams} />
        </Suspense>
      </PageContainer>
    </div>
  );
}

async function DashboardContent({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const { user, profile } = gate;
  const params = await searchParams;
  const query = parseDashboardQuery(params);
  // The list first: it rebuilds missing or outdated cards, which the stats then count.
  const list = await listResumes(query);
  const [stats, usage, tracker] = await Promise.all([getDashboardStats(), getMyUsage(),
    jobsEnabled() ? (await createClient()).from("tracked_jobs").select("status").eq("user_id", user.id).limit(500) : null,
  ]);
  // Choice carried from the landing page (?intent=…&source=…), validated.
  const choice = parseLandingChoice(params);
  const firstName = profile.fullName?.trim().split(/\s+/)[0];
  const now = new Date();
  const items: DashboardItem[] = list.items.map((r) => ({
    id: r.id,
    title: r.title,
    updatedAt: r.updatedAt,
    updatedLabel: formatRelativeTime(r.updatedAt, now),
    atsScore: r.atsScore,
    updatedTitle: formatUpdatedAt(r.updatedAt),
    card: r.card,
    pages: r.pages,
    tailored: r.tailored,
  }));
  const sources = items.map(({ id, title }) => ({ id, title }));
  const defaultView = query.q === "" && query.filter === "all" && query.kind === "all" && query.sort === "updated";

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* The consent prompt (app layout) comes first; the tour never overlaps it. */}
      {needsConsent(profile.consentVersion) ? null : <OnboardingTour userId={user.id} />}
      {choice ? <IntentBanner choice={choice} /> : null}
      <Welcome firstName={firstName} stats={stats} sources={sources} />

      {tracker && <JobsTile counts={tracker.data && {
        total: tracker.data.length, applied: tracker.data.filter(j => j.status === "applied").length,
        interview: tracker.data.filter(j => j.status === "interview").length,
      }} />}
      {stats.total === 0 ? (
        <EmptyDashboard createAction={<CreateFirstResume />} />
      ) : (
        <>
          <Tiles stats={stats} usage={usage} />
          {profile.gettingStartedDismissedAt ? null : <GettingStarted stats={stats} />}
          <ResumeSection
            items={items}
            query={query}
            total={stats.total}
            hasMore={list.hasMore}
            latestId={defaultView ? (stats.latest?.id ?? null) : null}
            duplicateSources={sources}
          />
          <Recommendations items={items} />
        </>
      )}
    </div>
  );
}

/** Soft layered background from brand tokens (radial gradients, no blur filter: cheap on phones). */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-8 bottom-0 -z-10 overflow-hidden sm:-top-10">
      <div className="absolute -top-40 -left-32 size-[36rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_14%,transparent),transparent)]" />
      <div className="absolute top-24 -right-40 size-[40rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-accent)_12%,transparent),transparent)]" />
      <div className="absolute top-[60%] left-1/3 size-[32rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--success)_7%,transparent),transparent)]" />
    </div>
  );
}

/** Shaped like the dashboard (welcome, tiles, cards) so nothing jumps when it streams in. */
function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6 sm:gap-8" aria-busy="true" aria-label="Loading your dashboard">
      <div className={cn(SURFACE, "flex flex-col gap-3 p-5 sm:p-6")}>
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cn(SURFACE, "flex flex-col gap-3 p-4 sm:p-5")}>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-7 w-40" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(SURFACE, "flex gap-4 p-4")}>
            <Skeleton className="aspect-[794/1123] w-24 shrink-0 rounded-md sm:w-28" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
