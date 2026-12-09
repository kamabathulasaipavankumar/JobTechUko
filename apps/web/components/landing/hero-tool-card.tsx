"use client";

import {
  landingChoiceQuery,
  type LandingIntent,
  type LandingSource,
} from "@jobtechuko/shared";
import { ArrowRightIcon, ClipboardPasteIcon, LockIcon, UploadIcon } from "lucide-react";
import { useId, useState } from "react";
import { MotionLink } from "@/components/motion/motion-link";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FileDropZone } from "@/components/import/file-drop-zone";
import { SegmentedControl } from "./segmented-control";

const INTENTS = [
  { value: "optimize", label: "Optimize for a job" },
  { value: "edit", label: "Edit my resume" },
  { value: "build", label: "Build my first resume" },
] as const satisfies readonly { value: LandingIntent; label: string }[];

const SOURCES = [
  { value: "upload", label: "Upload file", icon: <UploadIcon className="size-4" aria-hidden /> },
  { value: "paste", label: "Paste text", icon: <ClipboardPasteIcon className="size-4" aria-hidden /> },
] as const satisfies readonly { value: LandingSource; label: string; icon: React.ReactNode }[];

// Our own example text (not from any real posting).
const SAMPLE_JD = `Graduate Software Engineer (2026 batch)
We're hiring freshers to join our backend team in Bengaluru.
• Build and maintain REST APIs in Java or Node.js
• Write clean, tested code and take part in code reviews
• Work with SQL databases and Git
Requirements: B.E./B.Tech in CS/IT (2026), CGPA 7.0+, strong DSA fundamentals, a project or internship you can talk about.`;

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3">
      <p className="flex items-center gap-2 font-heading text-sm font-semibold">
        <span
          className="inline-flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground"
          aria-hidden
        >
          {n}
        </span>
        <span>
          <span className="sr-only">Step {n}: </span>
          {title}
        </span>
      </p>
      {children}
    </li>
  );
}

/**
 * Hero "try it" card. Inputs are checked in the browser and then discarded:
 * only the choices (intent, source) are carried in the URL to /signup, which
 * forwards signed-in users to /dashboard (see lib/supabase/proxy.ts).
 */
export function HeroToolCard() {
  const [intent, setIntent] = useState<LandingIntent>("optimize");
  const [source, setSource] = useState<LandingSource>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [jd, setJd] = useState("");
  const pasteId = useId();
  const jdId = useId();
  const jdHintId = useId();

  const needsResume = intent !== "build";
  const href = `/signup?${landingChoiceQuery({ intent, source: needsResume ? source : undefined })}`;
  const cta =
    intent === "optimize" ? "Optimize my resume" : intent === "edit" ? "Improve my resume" : "Start building";

  return (
    <div className="relative rounded-2xl border bg-card p-4 shadow-lg sm:p-6">
      <ol className="flex flex-col gap-6">
        <Step n={1} title="What do you want to do?">
          <SegmentedControl
            name="intent"
            legend="What do you want to do?"
            options={INTENTS}
            value={intent}
            onChange={setIntent}
            stackOnMobile
          />
        </Step>

        <Step n={2} title={needsResume ? "Add your current resume" : "Start from scratch"}>
          {needsResume ? (
            <div className="flex flex-col gap-3">
              <SegmentedControl
                name="source"
                legend="How do you want to add your resume?"
                options={SOURCES}
                value={source}
                onChange={setSource}
              />
              {source === "upload" ? (
                <FileDropZone file={file} onFileChange={setFile} />
              ) : (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={pasteId} className="sr-only">
                    Paste your resume text
                  </Label>
                  <Textarea
                    id={pasteId}
                    value={pasted}
                    onChange={(e) => setPasted(e.target.value)}
                    placeholder="Paste the text of your resume here…"
                    rows={5}
                    maxLength={20000}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
              No resume needed. We&apos;ll guide you section by section: education, projects,
              internships and skills.
            </p>
          )}
        </Step>

        <Step n={3} title={intent === "optimize" ? "Paste the job description" : "Job description (optional)"}>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={jdId} className="text-sm text-muted-foreground">
                Role you&apos;re applying for
              </Label>
              <button
                type="button"
                onClick={() => setJd(SAMPLE_JD)}
                className="min-h-11 cursor-pointer rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline sm:min-h-8"
              >
                Use sample
              </button>
            </div>
            <Textarea
              id={jdId}
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              placeholder="Paste the job description…"
              rows={4}
              maxLength={20000}
              aria-describedby={jdHintId}
            />
            <p id={jdHintId} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LockIcon className="size-3.5 shrink-0" aria-hidden />
              Nothing you add here is uploaded. You&apos;ll continue after a free sign-up.
            </p>
          </div>
        </Step>
      </ol>

      <MotionLink href={href} className={buttonVariants({ size: "lg", className: "mt-6 w-full" })}>
        {cta}
        <ArrowRightIcon data-icon="inline-end" aria-hidden />
      </MotionLink>
    </div>
  );
}
