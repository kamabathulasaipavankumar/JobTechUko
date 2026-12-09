import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, getProfile } from "@/lib/auth";
import { getMyUsage } from "@/lib/usage";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "./page-container";
import { UsageMenu } from "./usage-menu";
import { UserMenu } from "./user-menu";

/** Sticky header for signed-in pages. The account part reads the session, so it streams. */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur supports-backdrop-filter:bg-card/75">
      <PageContainer className="flex h-16 items-center justify-between gap-4">
        <BrandLogo href="/dashboard" size="header" />
        <Suspense
          fallback={
            <div className="flex items-center gap-3" aria-hidden>
              <Skeleton className="h-8 w-24 rounded-full" />
              <Skeleton className="size-9 rounded-full" />
            </div>
          }
        >
          <HeaderAccount />
        </Suspense>
      </PageContainer>
    </header>
  );
}

async function HeaderAccount() {
  const [user, profile, usage] = await Promise.all([getCurrentUser(), getProfile(), getMyUsage()]);
  const name = profile.fullName?.trim() || user.email?.split("@")[0] || "You";
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <UsageMenu usage={usage} />
      <UserMenu name={name} email={user.email} />
    </div>
  );
}
