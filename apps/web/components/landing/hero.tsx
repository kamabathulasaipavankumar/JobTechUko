import { existsSync } from "node:fs";
import path from "node:path";
import { ArrowRight, Check, GraduationCap } from "lucide-react";
import Link from "next/link";
import { DemoVideo, type DemoVideoSources } from "./demo-video";

import { PageContainer } from "@/components/layout/page-container";
import { buttonVariants } from "@/components/ui/button-variants";

export function CreateResume() {
  return (
    <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "min-h-12 px-5 max-[360px]:px-3" })}>
      Create your free resume <ArrowRight aria-hidden />
    </Link>
  );
}

/** The demo video's files (CI artifact `demo-video`, added after review). */
const DEMO_VIDEO: DemoVideoSources = Object.freeze({
  webm: "/landing/demo.webm", mp4: "/landing/demo.mp4", poster: "/landing/demo-poster.webp",
});

/** The video only when all its files are in public/ (read at build: the page is static). Otherwise the hero is text only. */
function demoVideo(): DemoVideoSources | null {
  const root = path.join(/*turbopackIgnore: true*/ process.cwd(), "public");
  return Object.values(DEMO_VIDEO).every(file => existsSync(/*turbopackIgnore: true*/ path.join(root, file))) ? DEMO_VIDEO : null;
}

export function Hero() {
  const video = demoVideo();
  return (
    <section aria-labelledby="hero-heading">
      <PageContainer className={"grid items-center gap-8 py-10 sm:py-16 lg:py-24" + (video ? " lg:grid-cols-[5fr_7fr] lg:gap-10" : "")}>
        <div className="flex min-w-0 flex-col items-start gap-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-primary">
            <GraduationCap aria-hidden className="size-5" /> For students, freshers and job switchers in India
          </p>
          <h1 id="hero-heading" className="max-w-xl text-[clamp(2.5rem,5vw,3.625rem)] leading-[1.08] font-bold tracking-tight text-balance">
            Build a resume that <span className="text-primary">shows what you can do.</span>
          </h1>
          <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">
            Show how your projects, internships or recent work fit the role you want next.
          </p>
          <div className="flex flex-wrap gap-2">
            <CreateResume />
            <Link prefetch={false} href="/login" className={buttonVariants({ variant: "outline", className: "min-h-12 max-[360px]:px-2" })}>Log in</Link>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check aria-hidden className="size-4 text-success" /> Free PDF downloads · No card required
          </p>
        </div>
        {video && (
          <DemoVideo sources={video} label="Product demo: editing a resume and saving a job"
            summary="A 25-second demo: editing a bullet with the live preview, the ATS score, switching templates, downloading the PDF and adding a job to the tracker." />
        )}
      </PageContainer>
      <PageContainer>
        <ul aria-label="Who it’s for" className="grid gap-5 border-t py-8 text-sm sm:grid-cols-3">
          <li><strong className="block text-base">Student</strong>Start with coursework and projects.</li>
          <li><strong className="block text-base">Fresher</strong>Show what you did in an internship.</li>
          <li><strong className="block text-base">Switching jobs</strong>Put recent experience first and tailor a copy.</li>
        </ul>
      </PageContainer>
    </section>
  );
}
