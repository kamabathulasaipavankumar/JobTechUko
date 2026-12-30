import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "./page-container";

/** Public header. Static on purpose (no session read) so marketing pages prerender. */
export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75">
      <PageContainer className="flex h-16 items-center justify-between gap-4">
        <BrandLogo href="/" size="header" />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link prefetch={false} href="/login" className={buttonVariants({ variant: "ghost" })}>
            Log in
          </Link>
          <Link prefetch={false} href="/signup" className={buttonVariants()}>
            Get started
          </Link>
        </nav>
      </PageContainer>
    </header>
  );
}
