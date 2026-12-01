"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { CheckboxField } from "./checkbox-field";
import { TextField } from "./text-field";

/**
 * Start/end as `type="month"` ("YYYY-MM", accepted by PartialDateSchema) plus a
 * "current" checkbox that clears and disables End. `mode="year"` shows a single
 * "Year of passing" (used for Class X / XII).
 */
export function DateRangeField({
  name,
  currentLabel = "I currently work here",
  mode = "range",
}: {
  name: string;
  currentLabel?: string;
  mode?: "range" | "year";
}) {
  const { control, setValue } = useFormContext();
  const current = Boolean(useWatch({ control, name: `${name}.current` }));

  if (mode === "year") {
    return (
      <TextField
        name={`${name}.end`}
        label="Year of passing"
        optional
        inputMode="numeric"
        maxLength={4}
        placeholder="2022"
        autoComplete="off"
      />
    );
  }

  return (
    <fieldset className="col-span-full flex flex-col gap-3">
      <legend className="sr-only">Dates</legend>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <TextField name={`${name}.start`} label="Start" type="month" optional hint="Month and year" />
        <TextField
          name={`${name}.end`}
          label="End"
          type="month"
          optional
          disabled={current}
          hint={current ? "Present" : "Month and year"}
        />
      </div>
      <CheckboxField
        name={`${name}.current`}
        label={currentLabel}
        onCheckedChange={(checked) => {
          if (checked) setValue(`${name}.end`, undefined, { shouldDirty: true });
        }}
      />
    </fieldset>
  );
}
