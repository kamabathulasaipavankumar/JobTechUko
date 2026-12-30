import { PRODUCT_NAME } from "@jobtechuko/shared";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "./page-container";

const LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/refund-policy", label: "Refund policy" },
  { href: "/contact", label: "Contact" },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <PageContainer className="flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <BrandLogo href="/" size="header" className="self-start" />
          <p className="text-sm text-muted-foreground">Made in India for students, freshers and job switchers.</p>
        </div>
        <nav aria-label="Legal and contact">
          <ul className="flex flex-wrap gap-x-2 gap-y-1">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link prefetch={false}
                  href={link.href}
                  className="inline-flex min-h-11 items-center rounded-md px-2 text-sm text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </PageContainer>
      <PageContainer className="border-t py-4">
        <p className="text-xs text-muted-foreground">
          © <CopyrightYear /> {PRODUCT_NAME}
        </p>
      </PageContainer>
    </footer>
  );
}

/** Cached so the footer stays in the static shell (reading the clock isn't allowed while prerendering). */
async function CopyrightYear() {
  "use cache";
  cacheLife("weeks");
  return <>{new Date().getFullYear()}</>;
}
