"use client";

import { createContext, useContext } from "react";
import { get, useFormContext, useFormState } from "react-hook-form";

/**
 * All section forms stay mounted at once and share paths like "items.0.dates.start",
 * so DOM ids must be prefixed per section to keep labels pointing at the right input.
 */
export const FieldIdPrefix = createContext("");

export function useFieldId(name: string) {
  const prefix = useContext(FieldIdPrefix);
  return `${prefix}${name}`.replace(/\./g, "-");
}

/** Error message at a (possibly nested) path of RHF's errors object. */
export function errorMessage(errors: unknown, path: string): string | undefined {
  return (get(errors, path) as { message?: string } | undefined)?.message;
}

/** First error message at a (possibly nested) path, as the `errors` prop of Field. */
export function useFieldError(name: string): string[] | undefined {
  const { control } = useFormContext();
  const { errors } = useFormState({ control, name });
  const message = errorMessage(errors, name);
  return message ? [message] : undefined;
}

/**
 * Wraps a registered onChange so a field that currently shows an error is
 * re-validated as the user types ("reward early, punish late"): errors appear
 * on blur, then clear as soon as the value becomes valid.
 */
export function useRevalidateWhileInvalid(name: string) {
  const { trigger } = useFormContext();
  const hasError = Boolean(useFieldError(name));
  return <E,>(onChange: (event: E) => unknown) =>
    async (event: E) => {
      await onChange(event);
      if (hasError) await trigger(name);
    };
}

export const SELECT_CLASS =
  "h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-base shadow-xs outline-none transition-[border-color,box-shadow] duration-150 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 sm:h-9 sm:text-sm";
