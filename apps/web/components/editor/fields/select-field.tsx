"use client";

import { ChevronDownIcon } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { Label } from "@/components/ui/label";
import { SELECT_CLASS, useFieldError, useFieldId, useRevalidateWhileInvalid } from "./field-utils";

/** Native <select> (best on phones) styled like inputs, ≥44px on mobile. */
export function SelectField({
  name,
  label,
  options,
  hint,
  placeholder,
  required,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  hint?: string;
  /** Adds an empty first option: for optional selects, or a required one with no default. */
  placeholder?: string;
  /** Marks the select required (`aria-required`); the schema still decides validity. */
  required?: boolean;
}) {
  const { register } = useFormContext();
  const revalidate = useRevalidateWhileInvalid(name);
  const registration = register(name, { setValueAs: (v) => (v === "" ? undefined : v) });
  const errors = useFieldError(name);
  const id = useFieldId(name);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && !errors ? hintId : null, errors ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <select
          id={id}
          className={SELECT_CLASS}
          aria-invalid={errors ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy || undefined}
          {...registration}
          onChange={revalidate(registration.onChange)}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>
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
