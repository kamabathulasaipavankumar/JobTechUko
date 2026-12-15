import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { SupportEmail } from "../support-email";

export const metadata: Metadata = { title: "Contact us", robots: { index: false, follow: true } };

export default function Page() {
  return (
    <PageContainer size="narrow" className="flex flex-col items-start gap-4 py-12 sm:py-16">
      <PageHeader
        title="Contact us"
        description={`Email the ${PRODUCT_NAME} team for help with your account, privacy requests or questions about our terms.`}
      />
      <SupportEmail />
      <p className="text-sm text-muted-foreground">
        Please leave passwords, verification codes and password reset links out of your email.
      </p>
    </PageContainer>
  );
}
