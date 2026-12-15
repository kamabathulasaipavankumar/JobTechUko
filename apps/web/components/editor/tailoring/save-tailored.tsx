"use client";

import {
  type JobMatch,
  jobRole,
  type Resume,
  tailoredTitle,
  tailoringChanges,
  termAlternatives,
  termKey,
  type TailorJob,
  type TermGain,
} from "@jobtechuko/shared";
import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { MatchDelta, matchDeltaText } from "@/components/tailor/match-delta";
import { ErrorNote } from "@/components/tailor/tailor-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const VIA = { headline: "headline", summary: "summary", skills: "skills", elsewhere: "resume" } as const;

/** Plain sentences for what changed between the base and the tailored copy. */
export function changeLines(base: Resume, tailored: Resume, gains: readonly TermGain[]) {
  const c = tailoringChanges(base, tailored);
  const lines: string[] = [];
  if (c.headline) lines.push("Headline rewritten for this job");
  if (c.summary) lines.push("Summary rewritten for this job");
  if (c.bulletsReworded > 0) lines.push(c.bulletsReworded === 1 ? "1 bullet reworded" : `${c.bulletsReworded} bullets reworded`);
  if (c.otherText > 0) lines.push(c.otherText === 1 ? "1 other line reworded" : `${c.otherText} other lines reworded`);
  if (c.reordered.projects) lines.push("Projects reordered: the most relevant first");
  if (c.reordered.skills) lines.push("Skills reordered: the most relevant first");
  if (c.reordered.bullets > 0) lines.push(c.reordered.bullets === 1 ? "Bullets reordered in 1 entry" : `Bullets reordered in ${c.reordered.bullets} entries`);
  if (c.skillsAdded.length) lines.push(`Skills added (${c.skillsAdded.length})`);
  if (c.skillsRenamed.length) lines.push(`Skills renamed (${c.skillsRenamed.length})`);
  const covered = new Set([...c.skillsAdded, ...c.skillsRenamed.map((r) => r.to)].map((t) => termKey(t.replace(/ \(basic\)$/i, ""))));
  const details = [
    ...c.skillsAdded,
    ...c.skillsRenamed.map((r) => `${r.from} → ${r.to}`),
    ...gains
      .filter((g) => !termAlternatives(g.term).some((part) => covered.has(termKey(part))))
      .map((g) => `“${g.term}” now in your ${VIA[g.via]}`),
  ];
  return { lines, details: [...new Set(details)] };
}

/**
 * The foot of the Tailoring panel once there are proposals: how many changes
 * are accepted, the match before → after, and "Save as new resume", which
 * asks first (the new resume's name and what changed). Saving creates a NEW
 * resume linked to the base and the job, then opens it; the base is never
 * changed.
 */
export function SaveTailored({
  base,
  tailored,
  applied,
  job,
  baseMatch,
  tailoredMatch,
  gains,
  saving,
  error,
  onSave,
}: {
  base: Resume;
  tailored: Resume;
  /** Accepted changes that apply (a stale one is left out). */
  applied: number;
  job: TailorJob;
  baseMatch: JobMatch;
  tailoredMatch: JobMatch;
  gains: readonly TermGain[];
  saving: boolean;
  error: string | null;
  onSave: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { lines, details } = useMemo(() => (open ? changeLines(base, tailored, gains) : { lines: [], details: [] }), [open, base, tailored, gains]);
  const title = tailoredTitle(tailored, { role: jobRole(job), company: job.company });
  const delta = matchDeltaText(baseMatch.score, tailoredMatch.score);
  const count = applied === 1 ? "1 change" : `${applied} changes`;
  const scored = baseMatch.score !== null && tailoredMatch.score !== null;

  return (
    <>
      {/* One line on phones too ("3 changes · 65→69" + Save), so with the bottom tabs it stays compact. */}
      <div
        data-save-bar=""
        className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 -mb-4 border-t bg-card/95 px-4 py-2 backdrop-blur supports-backdrop-filter:bg-card/85 sm:-mx-6 sm:-mb-6 sm:px-6 sm:py-3 md:bottom-0"
      >
        <div className="flex items-center justify-between gap-3 sm:gap-4">
          <p className="min-w-0 text-sm tabular-nums">
            {applied === 0 ? (
              <span className="text-muted-foreground">
                <span className="sm:hidden">Accept a change to save.</span>
                <span className="max-sm:hidden">Accept at least one change to save a tailored copy.</span>
              </span>
            ) : (
              <>
                <span aria-hidden className="whitespace-nowrap">
                  <span className="font-semibold">{count}</span>
                  {scored ? (
                    <>
                      <span className="sm:hidden">{` · ${baseMatch.score}→${tailoredMatch.score}`}</span>
                      <span className="max-sm:hidden">{` · match ${baseMatch.score} → ${tailoredMatch.score}`}</span>
                    </>
                  ) : null}
                </span>
                <span className="sr-only">
                  {count} accepted. {delta.spoken}
                </span>
              </>
            )}
          </p>
          <Button onClick={() => setOpen(true)} disabled={applied === 0 || saving} className="shrink-0" aria-label="Save as new resume">
            <span className="sm:hidden">Save</span>
            <span className="max-sm:hidden">Save as new resume</span>
          </Button>
        </div>
      </div>

      <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
        <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-md data-open:animate-none data-closed:animate-none" showCloseButton={!saving}>
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle>Save as a new resume?</DialogTitle>
            <DialogDescription>Your base resume stays exactly as it is.</DialogDescription>
          </DialogHeader>
          <div data-save-body="" className={`min-h-0 overflow-y-auto overscroll-contain [overflow-wrap:anywhere] [scrollbar-gutter:stable] ${details.length ? "h-72" : ""}`}>
            <div className="mb-4 flex flex-col gap-1 rounded-xl bg-muted p-3">
              <span className="text-muted-foreground">New resume name</span>
              <span className="font-medium">{title}</span>
              <span className="text-muted-foreground">You can rename it later.</span>
            </div>
            <p className="mb-2">
              <MatchDelta before={baseMatch.score} after={tailoredMatch.score} />
            </p>
            <ul className="flex flex-col gap-1.5" aria-label="What changes">
              {lines.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            {details.length > 0 && (
              <details className="group">
                <summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">
                  <span className="group-open:hidden">Show all</span>
                  <span className="hidden group-open:inline">Show less</span>
                </summary>
                <ul className="list-disc space-y-1 pl-5" aria-label="Change details">
                  {details.map((detail) => <li key={detail}>{detail}</li>)}
                </ul>
              </details>
            )}
            {error ? <ErrorNote message={error} /> : null}
          </div>
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Keep reviewing
            </Button>
            <Button onClick={onSave} disabled={saving}>
              {saving ? <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}
              {saving ? "Saving…" : "Save tailored resume"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
