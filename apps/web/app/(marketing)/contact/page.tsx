import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

// Placeholder: not indexed until real content is published.
export const metadata: Metadata = { title: "Contact us", robots: { index: false, follow: true } };

export default function Page() {
  return <PlaceholderPage title="Contact us" description={`How to reach the ${PRODUCT_NAME} team.`} />;
}
