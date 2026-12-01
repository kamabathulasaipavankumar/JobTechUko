import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

// Placeholder: not indexed until real content is published.
export const metadata: Metadata = { title: "Privacy policy", robots: { index: false, follow: true } };

export default function Page() {
  return <PlaceholderPage title="Privacy policy" description="How Resumora collects, uses and protects your personal data." />;
}
