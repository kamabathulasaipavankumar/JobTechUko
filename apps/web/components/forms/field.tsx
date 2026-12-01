import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = React.ComponentProps<typeof Input> & {
  name: string;
  label: string;
  /** Persistent helper text shown under the input (e.g. constraints). */
  hint?: string;
  errors?: string[];
  /** Optional element rendered inside the input row (e.g. a show/hide toggle). */
  adornment?: React.ReactNode;
};

/**
 * Label + input + helper/error text, wired with aria-describedby.
 * `id` defaults to `name`; pass a unique id when the same name can appear twice on a page.
 */
export function Field({ name, id, label, hint, errors, adornment, className, ...props }: FieldProps) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const hasError = Boolean(errors?.length);
  const describedBy = [hint && !hasError ? hintId : null, hasError ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="relative">
        <Input
          id={inputId}
          name={name}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy || undefined}
          className={adornment ? `pr-12 ${className ?? ""}` : className}
          {...props}
        />
        {adornment ? (
          <div className="absolute inset-y-0 right-0 flex items-center">{adornment}</div>
        ) : null}
      </div>
      {hint && !hasError ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {errors![0]}
        </p>
      ) : null}
    </div>
  );
}
