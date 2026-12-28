import { CURRENT_CONSENT_VERSION, PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { InterimLegalPage } from "@/components/layout/interim-legal-page";
import { SupportEmail } from "../support-email";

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
          heading: "Signing in with Google",
          body: (
            <p>
              If you choose Continue with Google, Google sends us, through our sign-in provider Supabase, your email address,
              your Google account ID, your name and a link to your profile picture. We use these only to sign you in and to
              fill in your profile name. We don&apos;t show or download your profile picture, and we don&apos;t send these details to our AI
              provider. We ask Google only for basic sign-in information — never access to your Gmail, Google Drive or contacts.
              Deleting your {PRODUCT_NAME} account removes them from our sign-in records; your Google account is not affected.
            </p>
          ),
        },
        {
          heading: "Jobs you save.",
          body: <p>We store the job details you enter or save, including any description, private notes, status history, dates and link to a tailored resume. We use these to show your tracker and to open a job in tailoring when you choose. Your notes stay out of AI requests. Deleting a tracker entry removes its tracker details and history. A job description already saved for tailoring, your resumes and their drafts remain separate. Deleting your account removes your tracker records.</p>,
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
            <>
              <p>
                When you use AI features, we send the text needed for that task to our AI provider (Groq).
                We process uploaded resumes in memory and do not keep the original file. A draft may stay in
                this browser tab while you review it. We add the imported resume to your account when you save it.
              </p>
              <p>
                We automatically save your latest AI feedback with your resume. When you check a job match,
                we save the job description and the requirements we identify in your account. These records can
                remain even if you decline every suggestion. Accepting edits changes your resume. Saving a
                tailored version creates a separate copy.
              </p>
              <p>
                The contact header in your cover letter comes from your resume. If you choose Draft with AI,
                we send resume content and selected job details to our AI provider to draft the letter.
                Your letter is saved with your tailored resume until you delete the letter or that resume.
              </p>
              <p>
                We record AI usage to manage limits and diagnose errors. The usage log does not contain
                prompt or response text.
              </p>
            </>
          ),
        },
        {
          heading: "Where your data is stored",
          body: <p>We store your account and resumes with our database provider (Supabase, Mumbai region).</p>,
        },
        {
          heading: "Your rights",
          body: (
            <>
              <p>You can delete any resume or tailored copy at any time. To delete your whole account, open the account menu, select Delete account and type “delete my account” to confirm. This permanently deletes your login, profile, resumes, tailored copies, saved jobs, analyses, usage records and feedback.</p>
              <p>
                You can ask to see, correct or delete your data, or withdraw your consent, at any time.
                Withdrawing consent means you can no longer use the service.
              </p>
              <p>For privacy requests, email <SupportEmail /></p>
            </>
          ),
        },
      ]}
    />
  );
}
