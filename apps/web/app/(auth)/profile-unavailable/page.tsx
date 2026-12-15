import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { signOutLocally } from "@/lib/supabase/sign-out";

export const metadata = { title: "Profile unavailable", robots: { index: false } };

// This must also work for a stale cookie without a valid Auth user.
async function leaveSession() {
  "use server";
  await signOutLocally(await createClient());
  redirect("/login");
}

export default function ProfileUnavailablePage() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl"><h1>We couldn’t load your profile</h1></CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p>Try again, or sign out on this browser and log back in.</p>
        <form action={leaveSession}>
          <Button type="submit" className="w-full" size="lg">Sign out and log in again</Button>
        </form>
        <Link href="/dashboard" prefetch={false} className={buttonVariants({ variant: "outline" })}>
          Try again
        </Link>
        <p className="text-sm text-muted-foreground">
          If this keeps happening,{" "}
          <Link className="inline-flex min-h-11 items-center text-primary underline" href="/contact">
            contact support
          </Link>.
        </p>
      </CardContent>
    </Card>
  );
}
