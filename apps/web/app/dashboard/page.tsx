import { Suspense } from "react";
import { logout } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfile } from "@/lib/auth";
import { ResumeList, ResumeListSkeleton } from "./resume-list";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <form action={logout}>
          <Button type="submit" variant="outline">
            Log out
          </Button>
        </form>
      </div>
      {/* Both read the session (cookies), so they stream in behind Suspense. */}
      <Suspense fallback={<ProfileCardSkeleton />}>
        <ProfileCard />
      </Suspense>
      <Suspense fallback={<ResumeListSkeleton />}>
        <ResumeList />
      </Suspense>
    </main>
  );
}

async function ProfileCard() {
  const profile = await getProfile();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Welcome{profile.fullName ? `, ${profile.fullName}` : ""}</CardTitle>
        <CardDescription>
          You have <span className="font-medium text-foreground">{profile.credits}</span> AI{" "}
          {profile.credits === 1 ? "credit" : "credits"} left.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

function ProfileCardSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <div className="h-5 w-48 animate-pulse rounded bg-muted" />
        <div className="h-4 w-36 animate-pulse rounded bg-muted" />
      </CardHeader>
    </Card>
  );
}
