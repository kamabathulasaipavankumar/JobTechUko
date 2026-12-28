import Link from "next/link";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { headers } from "next/headers";
import { googleEnabled } from "@/lib/google-auth";
import { PRODUCT_NAME } from "@jobtechuko/shared";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, getProfile } from "@/lib/auth";
import { getMyUsage } from "@/lib/usage";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "./page-container";
import { ResumeSearch } from "./resume-search";
import { UsageMenu } from "./usage-menu";
import { UserMenu } from "./user-menu";

/**
 * Sticky header for signed-in pages: the logo (links to the dashboard), resume
 * search (from lg; the dashboard toolbar has it below lg), the AI usage pill
 * and the account menu. The account part reads the session, so it streams.
 */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-backdrop-filter:bg-card/90">
      <PageContainer className="flex h-16 items-center gap-3">
        <BrandLogo href="/dashboard" size="header" label={`${PRODUCT_NAME} — Dashboard`} />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {/* useSearchParams: renders on the client, so it needs its own boundary. */}
          <Suspense fallback={<Skeleton className="hidden h-9 w-56 rounded-lg lg:block xl:w-64" />}>
            <ResumeSearch className="hidden lg:block" inputClassName="w-56 xl:w-64" />
          </Suspense>
          <Suspense
            fallback={
              <div className="flex items-center gap-3" aria-hidden>
                <Skeleton className="h-9 w-24 rounded-full sm:w-44" />
                <Skeleton className="size-9 rounded-full sm:w-24" />
              </div>
            }
          >
            <HeaderAccount />
          </Suspense>
        </div>
      </PageContainer>
    </header>
  );
}

async function HeaderAccount() {
  const [user, profile, usage] = await Promise.all([getCurrentUser(), getProfile(), getMyUsage()]);
  const name = profile.fullName?.trim() || user.email?.split("@")[0] || "You";
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {jobsEnabled() && <nav aria-label="Workspace" className="hidden lg:block">
        <Link className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-muted" href="/jobs">Jobs</Link>
      </nav>}
      <UsageMenu usage={usage} />
      <UserMenu showJobs={jobsEnabled()} showGoogle={googleEnabled((await headers()).get("host"))} userId={user.id} name={name} email={user.email} />
    </div>
  );
}
