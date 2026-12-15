import Link from "next/link";

/**
 * DPDP consent at sign-up: an unticked, required checkbox with links to the
 * Privacy Policy and Terms (new tab, so the form keeps its values). The error
 * sits below and is linked with aria-describedby.
 */
export function ConsentCheckbox({ errors, defaultChecked }: { errors?: string[]; defaultChecked?: boolean }) {
  const hasError = Boolean(errors?.length);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            id="consent"
            name="consent"
            type="checkbox"
            required
            defaultChecked={defaultChecked}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError ? "consent-error" : "consent-hint"}
            className="size-5 shrink-0 cursor-pointer rounded border-input accent-primary"
          />
          I agree to the Privacy Policy and Terms.
        </label>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/privacy" target="_blank" className="inline-flex min-h-11 items-center px-2 font-medium text-primary underline underline-offset-4">
            Privacy Policy
          </Link>
          <Link href="/terms" target="_blank" className="inline-flex min-h-11 items-center px-2 font-medium text-primary underline underline-offset-4">
            Terms
          </Link>
        </div>
      </div>
      {hasError ? (
        <p id="consent-error" className="text-sm font-medium text-destructive">
          {errors![0]}
        </p>
      ) : (
        <p id="consent-hint" className="text-sm text-muted-foreground">
          We use your details to build your resume. AI features send the text you choose to our AI provider.
        </p>
      )}
    </div>
  );
}
