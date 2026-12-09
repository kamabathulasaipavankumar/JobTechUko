import { CURRENT_CONSENT_VERSION, PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { InterimLegalPage } from "@/components/layout/interim-legal-page";

// Interim text: not indexed until the full, reviewed terms are published.
export const metadata: Metadata = { title: "Terms of service", robots: { index: false, follow: true } };

export default function Page() {
  return (
    <InterimLegalPage
      title="Terms of service"
      description={`The terms that apply when you use ${PRODUCT_NAME}.`}
      version={CURRENT_CONSENT_VERSION}
      sections={[
        {
          heading: "Your content",
          body: (
            <p>
              You own the resume content you create. You&apos;re responsible for making sure it&apos;s accurate and
              truthful. Our AI features only suggest changes based on what you give them; please review every
              suggestion before you use it.
            </p>
          ),
        },
        {
          heading: "Free plan and limits",
          body: (
            <p>
              The Free plan includes monthly limits for AI features and a daily limit for chat messages. Limits reset
              at midnight India time. We may switch AI features off temporarily, for example when a provider is
              unavailable.
            </p>
          ),
        },
        {
          heading: "Fair use",
          body: (
            <p>
              Don&apos;t misuse the service: no automated scraping, attempts to bypass limits, or content that is
              unlawful or infringes other people&apos;s rights.
            </p>
          ),
        },
        {
          heading: "Contact",
          body: (
            <p>
              Questions about these terms? Use our{" "}
              <Link href="/contact" className="font-medium text-primary underline underline-offset-4">
                contact page
              </Link>
              .
            </p>
          ),
        },
      ]}
    />
  );
}
