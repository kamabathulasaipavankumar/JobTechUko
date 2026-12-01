import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

// Placeholder: not indexed until real content is published.
export const metadata: Metadata = { title: "Terms of service", robots: { index: false, follow: true } };

export default function Page() {
  return <PlaceholderPage title="Terms of service" description="The terms that apply when you use Resumora." />;
}
