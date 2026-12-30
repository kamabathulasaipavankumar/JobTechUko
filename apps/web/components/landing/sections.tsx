import { Suspense } from "react";
import { connection } from "next/server";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { ClipboardList, FileCheck, Files, Mail, Plus, ShieldCheck, Target } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { BeforeAfter } from "./before-after";
import { CreateResume } from "./hero";
import { HeroToolCard } from "./hero-tool-card";

const steps = [
  ["Start with what you have", "Import a resume or add your education, projects and skills from scratch."],
  ["Make it relevant", "Paste a job description to compare skills. Choose which suggestions to keep."],
  ["Download your PDF", "Check the preview, pick a template and download the version you want to send."],
];

const features = [
  { icon: FileCheck, title: "ATS check", body: "Get a free, rule-based score and tips as you edit." },
  { icon: Target, title: "Job-description matching", body: "See which skills match the posting and save a tailored copy without changing your original." },
  { icon: Mail, title: "Application email and cover letter", body: "Start with a free template or an AI draft. Edit the wording before you send it yourself." },
  { icon: Files, title: "PDF download", body: "Choose from 15 templates and preview your page breaks before exporting." },
];

const trackerFeature = {
  icon: ClipboardList, title: "Job tracker", body: "Save postings, record applications and keep interview notes in one place.",
};

const questions = [
  ["Is it free?", "You can build, edit and download your resume for free. AI suggestions and drafts have a monthly allowance."],
  ["What if I have no work experience?", "Start with a college project. Describe what you built, what you did and which tools you used. You can put Education and Projects first."],
  ["Can I use my existing resume?", "Yes. Import a PDF or DOCX, or paste your resume text. Review the details before saving."],
  ["What does the match percentage mean?", "It compares your resume with the job description. Required skills count more than optional ones. It cannot predict whether you’ll get an interview."],
];

const heading = "text-3xl font-bold tracking-tight text-balance sm:text-4xl";
const split = "grid gap-8 py-14 sm:py-20 md:grid-cols-2 md:gap-12 lg:gap-24";

function Feature({ feature, stagger }: { feature: typeof trackerFeature; stagger?: boolean }) {
  const { icon: Icon, title, body } = feature;
  return (
    <div data-reveal={stagger ? "next" : ""} className="border-t pt-5">
      <Icon aria-hidden className="mb-4 size-6 text-primary" />
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

// The same build can serve both flag states. Keep the rest of the page static.
async function TrackerFeature() {
  await connection();
  return jobsEnabled() ? (
    <>
      <span hidden data-tracker-enabled="" />
      <Feature feature={trackerFeature} />
    </>
  ) : null;
}

export function LandingSections() {
  return (
    <>
      <section className="border-y bg-card" aria-labelledby="steps">
        <PageContainer className={split + " items-center"}>
          <div>
            <h2 id="steps" className={heading}>How it works</h2>
            <ol className="mt-8 space-y-7">
              {steps.map(([title, body], index) => (
                <li data-reveal key={title} className="flex gap-4">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{index + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <HeroToolCard />
        </PageContainer>
      </section>
      <section aria-labelledby="compare">
        <PageContainer className="grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div>
            <h2 id="compare" className={heading}>Same facts, clearer wording</h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-muted-foreground">
              Whether it’s your first internship or your current job, see how the same work reads when it’s written clearly.
            </p>
          </div>
          <BeforeAfter />
        </PageContainer>
      </section>
      <section className="border-t" aria-labelledby="tools">
        <PageContainer className="grid gap-8 py-14 sm:grid-cols-2 sm:py-20 lg:grid-cols-3">
          <h2 id="tools" className={heading}>From first draft to application</h2>
          {features.map((feature, i) => (
            <Feature key={feature.title} feature={feature} stagger={i % 2 === 1} />
          ))}
          {/* Without scripts React cannot move the streamed result into the grid.
              The server marker keeps this fallback conditional on the same flag. */}
          <Suspense fallback={
            <noscript className="landing-tracker"><Feature feature={trackerFeature} /></noscript>
          }>
            <TrackerFeature />
          </Suspense>
        </PageContainer>
      </section>
      <section className="bg-accent" aria-labelledby="privacy">
        <PageContainer className="grid gap-5 py-10 sm:grid-cols-2 sm:py-14">
          <h2 id="privacy" className={heading}><ShieldCheck aria-hidden className="mb-3 size-8 text-primary" />Your experience, your words</h2>
          <div>
            <p className="leading-relaxed">AI can help you rephrase your work. Check every suggestion and keep only what you can explain in an interview.</p>
            <p className="mt-3 leading-relaxed">When you request an AI draft, we share resume content and selected job details with our AI provider.</p>
            <Link prefetch={false} className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/privacy">Read the Privacy Policy</Link>
          </div>
        </PageContainer>
      </section>
      <section aria-labelledby="questions">
        <PageContainer className={split}>
          <h2 id="questions" className={heading}>Frequently asked questions</h2>
          <div className="divide-y border-y">
            {questions.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {question}<Plus aria-hidden className="size-5 shrink-0 text-primary group-open:rotate-45" />
                </summary>
                <p className="pb-5 leading-relaxed text-muted-foreground">{answer}</p>
              </details>
            ))}
          </div>
        </PageContainer>
      </section>
      <section className="border-t bg-card py-14 text-center sm:py-20">
        <PageContainer>
          <h2 className={heading + " mb-6"}>Ready to build your resume?</h2>
          <CreateResume />
        </PageContainer>
      </section>
    </>
  );
}
