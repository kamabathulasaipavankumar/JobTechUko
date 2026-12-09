import { CURRENT_CONSENT_VERSION, PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { InterimLegalPage } from "@/components/layout/interim-legal-page";

// Interim text: not indexed until the full, reviewed policy is published.
export const metadata: Metadata = { title: "Privacy policy", robots: { index: false, follow: true } };

export default function Page() {
  return (
    <InterimLegalPage
      title="Privacy policy"
      description={`How ${PRODUCT_NAME} collects, uses and protects your personal data.`}
      version={CURRENT_CONSENT_VERSION}
      sections={[
        {
          heading: "What we collect",
          body: (
            <ul>
              <li>Your account details: name, email address and password (stored securely by our login provider).</li>
              <li>The resume details you enter, such as education, projects, internships and skills.</li>
              <li>A record of how many AI features you use, so we can apply your plan&apos;s limits.</li>
            </ul>
          ),
        },
        {
          heading: "How we use it",
          body: (
            <ul>
              <li>To build, save, preview and export your resumes.</li>
              <li>To provide AI features when you choose to use them.</li>
              <li>We don&apos;t sell your personal data, and we don&apos;t show ads.</li>
            </ul>
          ),
        },
        {
          heading: "AI features",
          body: (
            <p>
              When you use an AI feature, the text needed for that task (for example parts of your resume or a job
              description you paste) is sent to our AI provider, Groq, to produce the result. We store the result in
              your account only when you save it. We keep usage counts, not the text you sent.
            </p>
          ),
        },
        {
          heading: "Where your data is stored",
          body: <p>Your account and resumes are stored with our database provider, Supabase, in India (Mumbai).</p>,
        },
        {
          heading: "Your rights",
          body: (
            <p>
              You can ask to see, correct or delete your data, or withdraw your consent, at any time. Withdrawing
              consent means you can no longer use the service. To make a request, use our{" "}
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
