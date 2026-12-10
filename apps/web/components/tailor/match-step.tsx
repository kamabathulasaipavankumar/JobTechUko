"use client";

import { JD_MAX_CHARS, JD_MIN_CHARS, JobInputSchema, formatResetDate, type JobMatch } from "@jobtechuko/shared";
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { useId, useState, type FormEvent, type RefObject } from "react";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MatchResult } from "./match-result";
import { TailorProgress } from "./tailor-progress";
import type { TailorSession } from "./tailor-session";
import type { RequestRun } from "./use-tailor-request";

export type TailorUsage = { used: number; limit: number; credits: number; nextReset: string };

const MATCH_ROWS = [
  { label: "Reading the job description", done: ["answered", "checked", "stored"], active: ["started"] },
  { label: "Finding the skills it asks for", done: ["checked", "stored"], active: ["answered"] },
  { label: "Comparing it with your resume", done: ["stored"], active: ["checked"] },
] as const;

const PROPOSAL_ROWS = [
  { label: "Sending your resume and the job", done: ["answered", "checked", "stored"], active: ["started"] },
  { label: "Checking every change against your resume", done: ["checked", "stored"], active: ["answered"] },
] as const;

type FieldErrors = Partial<Record<"description" | "title" | "company", string>>;

/** First error per field from JobInputSchema (the route checks the same; a short JD never reaches the AI). */
function validate(input: TailorSession["input"]): FieldErrors {
  const parsed = JobInputSchema.safeParse(input);
  if (parsed.success) return {};
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof FieldErrors;
    errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Step 1: paste the JD (optional title and company), "Check my match" (free:
 * job matches have no monthly quota), then the match computed in code. From
 * the result, "Tailor my resume" asks the AI for changes (1 tailoring), or
 * goes straight to the changes already made for this job.
 */
export function MatchStep({
  session,
  baseMatch,
  headingRef,
  matchRun,
  proposalsRun,
  canCancelMatch,
  canCancelProposals,
  usage,
  addHref,
  onInput,
  onCheck,
  onCancelMatch,
  onTailor,
  onCancelProposals,
}: {
  session: TailorSession;
  baseMatch: JobMatch | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  matchRun: RequestRun;
  proposalsRun: RequestRun;
  canCancelMatch: boolean;
  canCancelProposals: boolean;
  usage: TailorUsage | null;
  addHref: string;
  onInput: (input: Partial<TailorSession["input"]>) => void;
  onCheck: () => void;
  onCancelMatch: () => void;
  onTailor: () => void;
  onCancelProposals: () => void;
}) {
  const ids = useId();
  const [errors, setErrors] = useState<FieldErrors>({});
  const { input, match, proposals } = session;
  const busy = matchRun.phase === "running" || proposalsRun.phase === "running";
  const length = input.description.trim().length;
  const descriptionError = errors.description;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = validate(input);
    setErrors(next);
    if (Object.keys(next).length > 0) {
      document.getElementById(next.description ? `${ids}-jd` : next.title ? `${ids}-title` : `${ids}-company`)?.focus();
      return;
    }
    onCheck();
  };

  const change = (field: keyof FieldErrors, value: string) => {
    onInput({ [field]: value });
    // Re-check only a field that shows an error (never before the student is done with it).
    if (errors[field]) setErrors((current) => ({ ...current, [field]: validate({ ...input, [field]: value })[field] }));
  };

  return (
    <section aria-labelledby={`${ids}-heading`} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id={`${ids}-heading`} ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold outline-none">
          Check your match
        </h2>
        <p className="text-sm text-muted-foreground">
          Paste the job post. We compare the skills it asks for with what your resume already shows.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-xl border bg-card p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${ids}-jd`}>Job description</Label>
          <Textarea
            id={`${ids}-jd`}
            value={input.description}
            onChange={(e) => change("description", e.target.value)}
            onBlur={() => length > 0 && setErrors((current) => ({ ...current, description: validate(input).description }))}
            rows={10}
            maxLength={JD_MAX_CHARS}
            disabled={busy}
            placeholder="Paste the whole post: what you'll do, the requirements and the nice-to-haves."
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={`${ids}-jd-hint${descriptionError ? ` ${ids}-jd-error` : ""}`}
            className="max-h-[50dvh] min-h-48"
          />
          <p id={`${ids}-jd-hint`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>At least {JD_MIN_CHARS} characters.</span>
            <span className="tabular-nums">
              {length.toLocaleString("en-IN")} / {JD_MAX_CHARS.toLocaleString("en-IN")}
            </span>
          </p>
          {descriptionError ? (
            <p id={`${ids}-jd-error`} className="text-sm font-medium text-destructive">
              {descriptionError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            name="title"
            id={`${ids}-title`}
            label="Job title (optional)"
            hint="e.g. Frontend Developer"
            value={input.title}
            onChange={(e) => change("title", e.target.value)}
            maxLength={200}
            disabled={busy}
            autoComplete="off"
            errors={errors.title ? [errors.title] : undefined}
          />
          <Field
            name="company"
            id={`${ids}-company`}
            label="Company (optional)"
            hint="Used in the new resume's name"
            value={input.company}
            onChange={(e) => change("company", e.target.value)}
            maxLength={150}
            disabled={busy}
            autoComplete="off"
            errors={errors.company ? [errors.company] : undefined}
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Button type="submit" variant={match ? "outline" : "default"} disabled={busy} className="sm:self-start">
            {match ? "Check again" : "Check my match"}
          </Button>
          <p className="text-sm text-muted-foreground">Free: doesn&apos;t use your tailorings.</p>
        </div>
      </form>

      {matchRun.phase === "running" ? (
        <TailorProgress
          run={matchRun}
          rows={MATCH_ROWS}
          hint="Usually 5–15 seconds."
          canCancel={canCancelMatch}
          onCancel={onCancelMatch}
        />
      ) : null}
      {matchRun.phase === "error" ? <ErrorNote message={matchRun.error} /> : null}

      {match && baseMatch && matchRun.phase !== "running" ? (
        <MatchResult match={baseMatch} job={match.job} addHref={addHref}>
          <TailorAction
            hasProposals={proposals?.jobId === match.job.id}
            run={proposalsRun}
            canCancel={canCancelProposals}
            usage={usage}
            disabled={busy}
            onTailor={onTailor}
            onCancel={onCancelProposals}
          />
        </MatchResult>
      ) : null}
    </section>
  );
}

function TailorAction({
  hasProposals,
  run,
  canCancel,
  usage,
  disabled,
  onTailor,
  onCancel,
}: {
  hasProposals: boolean;
  run: RequestRun;
  canCancel: boolean;
  usage: TailorUsage | null;
  disabled: boolean;
  onTailor: () => void;
  onCancel: () => void;
}) {
  if (run.phase === "running") {
    return <TailorProgress run={run} rows={PROPOSAL_ROWS} hint="Usually 20–40 seconds." canCancel={canCancel} onCancel={onCancel} />;
  }
  if (hasProposals) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button onClick={onTailor} disabled={disabled}>
          Review your changes
        </Button>
        <p className="text-sm text-muted-foreground">Already made for this job: no extra cost.</p>
      </div>
    );
  }
  const left = usage ? Math.max(0, usage.limit - usage.used) : null;
  const none = usage !== null && left === 0 && usage.credits === 0;
  return (
    <div className="flex flex-col gap-3">
      {run.phase === "error" ? <ErrorNote message={run.error} /> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button onClick={onTailor} disabled={disabled || none} className="sm:self-start">
          Tailor my resume
        </Button>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {usage === null || left === null
              ? "Uses 1 of your tailorings this month."
              : left > 0
                ? `Uses 1 of your tailorings (${left} left this month).`
                : usage.credits > 0
                  ? "You've used this month's tailorings, so this uses 1 top-up credit."
                  : `You've used this month's tailorings. They reset on ${formatResetDate(usage.nextReset)}.`}{" "}
            Your base resume never changes.
          </span>
        </p>
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

