import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportFlow } from "@/components/import/import-flow";
import { PageContainer } from "@/components/layout/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { consentGateState } from "@/lib/consent";
import { ConsentGate } from "@/components/consent/consent-gate";
import { getMyUsage } from "@/lib/usage";

export const metadata: Metadata = { title: "Import resume" };

export default function ImportPage(props: PageProps<"/resume/import">) {
  return (
    <PageContainer size="narrow" className="pb-16">
      {/* Reads the session and usage, so it streams in. */}
      <Suspense fallback={<ImportSkeleton />}>
        <ImportLoader searchParams={props.searchParams} />
      </Suspense>
    </PageContainer>
  );
}

async function ImportLoader({ searchParams }: Pick<PageProps<"/resume/import">, "searchParams">) {
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const { user } = gate;
  const [usage, params] = await Promise.all([getMyUsage(), searchParams]);
  return (
    <ImportFlow
      userId={user.id}
      usage={usage ? { ...usage.monthly.import, credits: usage.credits, nextReset: usage.nextMonthlyReset } : null}
      initialSource={params.source === "paste" ? "paste" : "upload"}
    />
  );
}

function ImportSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-11 w-48" />
    </div>
  );
}
