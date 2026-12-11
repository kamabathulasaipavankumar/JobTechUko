"use client";

import {
  type JobMatch,
  jobRole,
  type Resume,
  tailoredTitle,
  tailoringChanges,
  type TailorJob,
  type TermGain,
} from "@jobtechuko/shared";
import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { useMemo, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { ErrorNote } from "./match-step";
import { MatchDelta } from "./match-delta";

const VIA = { headline: "headline", summary: "summary", skills: "skills", elsewhere: "resume" } as const;

/** Plain sentences for what changed between the base and the tailored copy. */
function changeLines(base: Resume, tailored: Resume, gains: readonly TermGain[]): string[] {
  const c = tailoringChanges(base, tailored);
  const lines: string[] = [];
  if (c.headline) lines.push("Headline rewritten for this job");
  if (c.summary) lines.push("Summary rewritten for this job");
  if (c.bulletsReworded > 0) lines.push(c.bulletsReworded === 1 ? "1 bullet reworded" : `${c.bulletsReworded} bullets reworded`);
  if (c.otherText > 0) lines.push(c.otherText === 1 ? "1 other line reworded" : `${c.otherText} other lines reworded`);
  if (c.reordered.projects) lines.push("Projects reordered: the most relevant first");
  if (c.reordered.skills) lines.push("Skills reordered: the most relevant first");
  if (c.reordered.bullets > 0) lines.push(c.reordered.bullets === 1 ? "Bullets reordered in 1 entry" : `Bullets reordered in ${c.reordered.bullets} entries`);
  for (const gain of gains) lines.push(`“${gain.term}” now in your ${VIA[gain.via]}`);
  return lines;
}

/**
 * Step 3: base vs tailored at a glance (match, what changed), the new
 * resume's name, and "Save tailored resume", which creates a NEW resume linked
 * to the base and the job. The base is never changed.
 */
export function SaveStep({
  base,
  tailored,
  job,
  baseMatch,
  tailoredMatch,
  gains,
  headingRef,
  saving,
  error,
  onBack,
  onSave,
}: {
  base: Resume;
  tailored: Resume;
  job: TailorJob;
  baseMatch: JobMatch;
  tailoredMatch: JobMatch;
  gains: readonly TermGain[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onSave: () => void;
}) {
  const lines = useMemo(() => changeLines(base, tailored, gains), [base, tailored, gains]);
  const title = tailoredTitle(tailored, { role: jobRole(job), company: job.company });

  return (
    <section aria-labelledby="save-step-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="save-step-heading" ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold outline-none">
          Save your tailored resume
        </h2>
        <p className="text-sm text-muted-foreground">It&apos;s saved as a new resume. Your base resume stays exactly as it is.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold">Base resume</h3>
          <p className="text-sm text-muted-foreground">Unchanged</p>
          <p className="text-sm">
            Match: <span className="font-semibold tabular-nums">{baseMatch.score ?? "not scored"}</span>
          </p>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-ring bg-card p-4">
          <h3 className="text-sm font-semibold">Tailored copy</h3>
          <p className="text-sm">
            <MatchDelta before={baseMatch.score} after={tailoredMatch.score} />
          </p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {lines.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-col gap-1 rounded-xl bg-muted p-4 text-sm">
        <span className="text-muted-foreground">New resume name</span>
        <span className="font-medium break-words">{title}</span>
        <span className="text-muted-foreground">You can rename it later.</span>
      </div>

      {error ? <ErrorNote message={error} /> : null}

      <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={onBack} disabled={saving}>
          Back to changes
        </Button>
        <Button onClick={onSave} disabled={saving}>
          {saving ? <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}
          {saving ? "Saving…" : "Save tailored resume"}
        </Button>
      </div>
    </section>
  );
}
