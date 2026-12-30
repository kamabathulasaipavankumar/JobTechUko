import type { Metadata } from "next";
import { FileQuestionIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "@/components/layout/page-container";
import { buttonVariants } from "@/components/ui/button-variants";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Friendly 404 for unknown URLs and notFound() (e.g. a resume that isn't yours). */
export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col items-center justify-center py-16 outline-none">
      <PageContainer size="narrow" className="flex flex-col items-center gap-8">
        <BrandLogo href="/" size="md" />
        <EmptyState
          icon={FileQuestionIcon}
          headingLevel="h2"
          title="We couldn't find that page"
          description="The link may be broken, or the page may have been moved or deleted."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href="/dashboard" className={buttonVariants()}>
                Go to your dashboard
              </Link>
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Back to home
              </Link>
            </div>
          }
          className="w-full"
        />
        <h1 className="sr-only">Page not found</h1>
      </PageContainer>
    </main>
  );
}
