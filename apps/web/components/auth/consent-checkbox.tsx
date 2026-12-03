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
      <div className="flex items-start gap-3">
        <input
          id="consent"
          name="consent"
          type="checkbox"
          required
          defaultChecked={defaultChecked}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? "consent-error" : "consent-hint"}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded border-input accent-primary"
        />
        <label htmlFor="consent" className="text-sm leading-6">
          I agree to the{" "}
          <Link href="/privacy" target="_blank" className="font-medium text-primary underline underline-offset-4">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" target="_blank" className="font-medium text-primary underline underline-offset-4">
            Terms
          </Link>
          .
        </label>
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
