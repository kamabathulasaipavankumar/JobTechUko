import { FileClockIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { PageContainer } from "./page-container";
import { PageHeader } from "./page-header";

/**
 * Placeholder for legal/contact pages. Replace with real content before
 * launch; payment gateways (e.g. Razorpay) require Privacy, Terms, Refund
 * and Contact pages.
 */
export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <PageContainer size="narrow" className="flex flex-col gap-8 py-12 sm:py-16">
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={FileClockIcon}
        title="This page is being prepared"
        description="We're finalising this page and will publish it before launch."
        action={
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Back to home
          </Link>
        }
      />
    </PageContainer>
  );
}
