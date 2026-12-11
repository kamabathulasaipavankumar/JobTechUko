"use client";

import {
  jobLine,
  jobRole,
  matchGains,
  matchJob,
  type Resume,
} from "@jobtechuko/shared";
import { ChevronRightIcon, InfoIcon, RefreshCwIcon, TargetIcon } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { MatchResult } from "@/components/tailor/match-result";
import { Button } from "@/components/ui/button";
import type { TailoringContext } from "@/lib/tailoring/context";
import type { TailorPreview } from "./tailor-preview";

/**
 * The editor's Tailoring mode (?view=tailoring).
 * - A base resume: what tailoring does, "Tailor to a job" and its tailored copies.
 * - A tailored copy: its job and the match, live as the student edits (with
 *   the base's match as "before"), "Base updated since tailoring" when the
 *   base changed after this copy was made, and Re-tailor (from the base, for
 *   the same job: no new match needed).
 */
export function TailoringMode({
  context,
  doc,
  onTailor,
  onAddSkill,
}: {
  context: TailoringContext;
  doc: Resume;
  onTailor: () => void;
  onAddSkill: () => void;
  /** The tailored copy to show in the preview (Tailoring on a base resume), or null. */
  onPreview?: (preview: TailorPreview | null) => void;
}) {
  if (context.kind === "base") {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-4 sm:p-6">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted" aria-hidden>
            <TargetIcon className="size-5" />
          </span>
          <h2 className="font-heading text-lg font-bold">Tailor this resume to a job</h2>
          <p className="text-sm text-muted-foreground">
            Paste a job description to see how well you match, then review changes that use only what&apos;s already in your resume.
            You get a new copy for that job; this resume stays as it is.
          </p>
          <Button variant="outline" onClick={onTailor}>
            Tailor to a job
          </Button>
        </div>
        {context.copies.length > 0 ? (
          <section aria-labelledby="tailored-copies-heading" className="flex flex-col gap-3">
            <h3 id="tailored-copies-heading" className="font-heading text-base font-semibold">
              Tailored copies ({context.copies.length})
            </h3>
            <ul className="flex flex-col gap-2">
              {context.copies.map((copy) => (
                <li key={copy.id}>
                  <Link
                    href={`/resume/${copy.id}`}
                    className="flex min-h-11 items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium break-words">{copy.job ? (jobRole(copy.job) ?? copy.title) : copy.title}</span>
                      <span className="text-muted-foreground">
                        {copy.job?.company ? `${copy.job.company} · ` : ""}
                        {copy.matchAfter !== null ? `Job match ${copy.matchAfter}` : "Not scored"}
                      </span>
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  }

  return <CopyTailoring context={context} doc={doc} onTailor={onTailor} onAddSkill={onAddSkill} />;
}

function CopyTailoring({
  context,
  doc,
  onTailor,
  onAddSkill,
}: {
  context: Extract<TailoringContext, { kind: "copy" }>;
  doc: Resume;
  onTailor: () => void;
  onAddSkill: () => void;
}) {
  const { job, base } = context;
  const extraction = job?.extraction ?? null;
  const match = useMemo(() => (extraction ? matchJob(doc, extraction) : null), [doc, extraction]);
  const before = useMemo(() => (extraction && base?.resume ? matchJob(base.resume, extraction) : undefined), [extraction, base]);
  const gains = useMemo(() => (match && before ? matchGains(before, match) : []), [match, before]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-bold">
          {job ? `Tailored for ${jobLine(job.job)}` : "Tailored resume"}
        </h2>
        {base ? (
          <p className="text-sm text-muted-foreground">
            Made from{" "}
            <Link href={`/resume/${base.id}`} className="font-medium text-foreground underline underline-offset-4">
              {base.title}
            </Link>
            , which tailoring never changes.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Its base resume was deleted. This copy works on its own.</p>
        )}
      </div>

      {base?.updatedSince ? (
        <div className="flex items-start gap-3 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="flex flex-col gap-2">
            <p>
              <span className="font-semibold">Base updated since tailoring.</span> Your base resume changed after this copy was made.
              Re-tailor to start from the latest version.
            </p>
          </div>
        </div>
      ) : null}

      {match && job ? (
        <MatchResult match={match} before={before} gains={gains} job={job.job} headingLevel={3} onAdd={onAddSkill} />
      ) : (
        <p className="rounded-xl border bg-card p-4 text-sm">This copy&apos;s job description is no longer stored, so its match can&apos;t be shown.</p>
      )}

      <Button variant="outline" className="self-start" onClick={onTailor}>
        <RefreshCwIcon data-icon="inline-start" aria-hidden />
        Re-tailor for this job
      </Button>
    </div>
  );
}
