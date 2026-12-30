"use client"; // Error boundaries must be Client Components.

import { TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { buttonVariants } from "@/components/ui/button-variants";

/**
 * Friendly error page for unexpected errors below the root layout.
 * No technical details are shown; the digest identifies the error in server logs.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  useEffect(() => {
    console.error("Unhandled error", digest ?? error);
  }, [error, digest]);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col items-center justify-center py-16 outline-none">
      <PageContainer size="narrow" className="flex flex-col items-center gap-6">
        <BrandLogo href="/" size="md" />
        <h1 className="sr-only">Something went wrong</h1>
        <EmptyState
          icon={TriangleAlertIcon}
          title="Something went wrong"
          description={
            <>
              Your saved work is safe. Please try again; if it keeps happening, come back in a few minutes.
              {digest ? <span className="mt-2 block text-xs">Reference: {digest}</span> : null}
            </>
          }
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" data-slot="button" className={buttonVariants()} onClick={() => retry()}>Try again</button>
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Back to home
              </Link>
            </div>
          }
          className="w-full"
        />
      </PageContainer>
    </main>
  );
}
