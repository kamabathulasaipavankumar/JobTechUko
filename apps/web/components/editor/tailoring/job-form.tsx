"use client";

import { JD_MAX_CHARS, JD_MIN_CHARS, JobInputSchema } from "@jobtechuko/shared";
import { useId, useState, type FormEvent } from "react";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TailorSession } from "@/components/tailor/tailor-session";

type Input = TailorSession["input"];
type FieldErrors = Partial<Record<keyof Input, string>>;

/** First error per field from JobInputSchema (the route checks the same; a short JD never reaches the AI). */
function validate(input: Input): FieldErrors {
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
 * The job: its description (required), title and company (optional), and
 * "Check my match" (free: job matches have no monthly quota). Errors show
 * after a check, then re-check as you type only while shown. Never on blur:
 * a message appearing between mouse-down and mouse-up moves the button and
 * swallows the click.
 */
export function JobForm({
  buttonRef,
  input,
  checked,
  busy,
  onInput,
  onCheck,
}: {
  buttonRef?: React.Ref<HTMLButtonElement>;
  input: Input;
  /** A match exists: the button reads "Check again" and isn't the primary action. */
  checked: boolean;
  busy: boolean;
  onInput: (input: Partial<Input>) => void;
  onCheck: () => void;
}) {
  const ids = useId();
  const [errors, setErrors] = useState<FieldErrors>({});
  const length = input.description.trim().length;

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

  const change = (field: keyof Input, value: string) => {
    onInput({ [field]: value });
    if (errors[field]) setErrors((current) => ({ ...current, [field]: validate({ ...input, [field]: value })[field] }));
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${ids}-jd`}>Job description</Label>
        <Textarea
          id={`${ids}-jd`}
          value={input.description}
          onChange={(e) => change("description", e.target.value)}
          rows={8}
          maxLength={JD_MAX_CHARS}
          disabled={busy}
          placeholder="Paste the whole post: what you'll do, the requirements and the nice-to-haves."
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={`${ids}-jd-hint${errors.description ? ` ${ids}-jd-error` : ""}`}
          className="max-h-[50dvh] min-h-40"
        />
        <p id={`${ids}-jd-hint`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>At least {JD_MIN_CHARS} characters.</span>
          <span className="tabular-nums">
            {length.toLocaleString("en-IN")} / {JD_MAX_CHARS.toLocaleString("en-IN")}
          </span>
        </p>
        {errors.description ? (
          <p id={`${ids}-jd-error`} className="text-sm font-medium text-destructive">
            {errors.description}
          </p>
        ) : null}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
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
        <Button ref={buttonRef} type="submit" variant={checked ? "outline" : "default"} disabled={busy} className="sm:self-start">
          {checked ? "Check again" : "Check my match"}
        </Button>
        <p className="text-sm text-muted-foreground">Free: doesn&apos;t use your tailorings.</p>
      </div>
    </form>
  );
}
