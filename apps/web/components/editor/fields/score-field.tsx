"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { SelectField } from "./select-field";
import { TextField } from "./text-field";

const SCORE_TYPES = [
  { value: "cgpa", label: "CGPA" },
  { value: "percentage", label: "Percentage" },
  { value: "grade", label: "Grade" },
] as const;

/**
 * CGPA / percentage / grade (ScoreSchema's discriminated union). Values are
 * typed as text and converted to numbers by cleanObject() before validation.
 */
export function ScoreField({ name }: { name: string }) {
  const { control } = useFormContext();
  const type = useWatch({ control, name: `${name}.type` }) as string | undefined;

  return (
    <div className="col-span-full grid grid-cols-1 gap-5 sm:grid-cols-3">
      <SelectField name={`${name}.type`} label="Score" placeholder="Not shown" options={SCORE_TYPES} />
      {type === "cgpa" ? (
        <>
          <TextField name={`${name}.value`} label="CGPA" inputMode="decimal" placeholder="8.6" autoComplete="off" />
          <TextField name={`${name}.outOf`} label="Out of" inputMode="decimal" placeholder="10" autoComplete="off" />
        </>
      ) : null}
      {type === "percentage" ? (
        <TextField
          name={`${name}.value`}
          label="Percentage"
          inputMode="decimal"
          placeholder="92.4"
          hint="0–100"
          autoComplete="off"
        />
      ) : null}
      {type === "grade" ? (
        <TextField name={`${name}.value`} label="Grade" placeholder="A1" maxLength={10} autoComplete="off" />
      ) : null}
    </div>
  );
}
