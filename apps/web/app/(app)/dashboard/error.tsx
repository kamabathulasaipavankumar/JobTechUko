"use client"; // Error boundaries must be Client Components.

import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";

/**
 * The dashboard couldn't load (a database or network error): the header stays,
 * and Retry renders the page again. No technical details; the digest is in the logs.
 */
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  useEffect(() => {
    console.error("Dashboard failed to load", digest ?? error);
  }, [error, digest]);

  return (
    <PageContainer className="flex flex-col gap-6">
      <h1 className="sr-only">Your dashboard</h1>
      <EmptyState
        icon={TriangleAlertIcon}
        title="We couldn't load your resumes"
        description={
          <>
            Your resumes are safe. Check your connection and try again.
            {digest ? <span className="mt-2 block text-xs">Reference: {digest}</span> : null}
          </>
        }
        action={
          <Button onClick={() => retry()}>
            <RotateCwIcon data-icon="inline-start" aria-hidden />
            Retry
          </Button>
        }
      />
    </PageContainer>
  );
}
