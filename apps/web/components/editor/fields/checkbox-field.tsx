"use client";

import { useFieldId } from "./field-utils";
import { useFormContext } from "react-hook-form";

/** Native checkbox with a ≥44px clickable row. */
export function CheckboxField({
  name,
  label,
  onCheckedChange,
}: {
  name: string;
  label: string;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const { register } = useFormContext();
  const id = useFieldId(name);
  const registration = register(name);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium select-none sm:min-h-9">
      <input
        id={id}
        type="checkbox"
        className="size-5 shrink-0 cursor-pointer rounded border-input accent-primary"
        {...registration}
        onChange={(e) => {
          onCheckedChange?.(e.target.checked);
          return registration.onChange(e);
        }}
      />
      {label}
    </label>
  );
}
