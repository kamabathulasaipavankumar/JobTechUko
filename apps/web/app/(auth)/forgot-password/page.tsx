import { headers } from "next/headers";
import { googleEnabled } from "@/lib/google-auth";
import { connection } from "next/server";
import { Suspense } from "react";
import { resetWait } from "@/lib/recovery-cooldown";
import { RequestResetForm } from "@/components/auth/recovery-form";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const metadata = { title: "Forgot password?", robots: { index: false } };

export default function Page() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl"><h1>Forgot password?</h1></CardTitle>
        <CardDescription>Enter the email address you use to log in.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<p role="status">Loading form…</p>}>
          <RecoveryRequest />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function RecoveryRequest() {
  // The cooldown reads the current time, which must not run during route prefetch.
  await connection();
  const enabled = googleEnabled((await headers()).get("host"));
  return (
    <>
      <RequestResetForm initialWait={await resetWait()} />
      {enabled && (
        <p className="mt-3 text-sm text-muted-foreground">
          Signed up with Google? Use Continue with Google on the log in page.
        </p>
      )}
    </>
  );
}
