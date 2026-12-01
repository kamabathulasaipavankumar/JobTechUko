import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

// Placeholder: not indexed until real content is published.
export const metadata: Metadata = { title: "Refund policy", robots: { index: false, follow: true } };

export default function Page() {
  return <PlaceholderPage title="Refund policy" description="How refunds and cancellations work for paid plans." />;
}
