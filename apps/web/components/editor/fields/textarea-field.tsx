"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { emptyToUndefined } from "../normalize";
import { useFieldError, useFieldId, useRevalidateWhileInvalid } from "./field-utils";

/** Labelled textarea with a live character counter (counter turns red past the limit). */
export function TextareaField({
  name,
  label,
  maxLength,
  hint,
  placeholder,
  rows = 4,
}: {
  name: string;
  label: string;
  maxLength: number;
  hint?: string;
  placeholder?: string;
  rows?: number;
}) {
  const { register, control } = useFormContext();
  const revalidate = useRevalidateWhileInvalid(name);
  const registration = register(name, { setValueAs: emptyToUndefined });
  const value = useWatch({ control, name }) as string | undefined;
  const errors = useFieldError(name);
  const length = value?.length ?? 0;
  const id = useFieldId(name);
  const counterId = `${id}-count`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span
          id={counterId}
          className={cn("text-xs tabular-nums", length > maxLength ? "font-semibold text-destructive" : "text-muted-foreground")}
        >
          {length}/{maxLength}
        </span>
      </div>
      <Textarea
        id={id}
        rows={rows}
        placeholder={placeholder}
        aria-invalid={errors ? true : undefined}
        aria-describedby={[counterId, hint && !errors ? hintId : null, errors ? errorId : null].filter(Boolean).join(" ")}
        {...registration}
        onChange={revalidate(registration.onChange)}
      />
      {hint && !errors ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {errors ? (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
