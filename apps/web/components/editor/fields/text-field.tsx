"use client";

import { useFormContext } from "react-hook-form";
import { Field } from "@/components/forms/field";
import { emptyToUndefined } from "../normalize";
import { useFieldError, useFieldId, useRevalidateWhileInvalid } from "./field-utils";

type Props = Omit<React.ComponentProps<typeof Field>, "name" | "errors"> & {
  name: string;
  /** Optional fields store `undefined` instead of "" (so patterns don't fail on empty). */
  optional?: boolean;
  /** Transform applied on blur (e.g. add https://). */
  normalize?: (value: string) => string;
};

/** Field bound to the surrounding react-hook-form context, with errors wired in. */
export function TextField({ name, optional = false, normalize, ...props }: Props) {
  const { register, setValue } = useFormContext();
  const errors = useFieldError(name);
  const id = useFieldId(name);
  const registration = register(name, optional ? { setValueAs: emptyToUndefined } : undefined);
  const revalidate = useRevalidateWhileInvalid(name);

  return (
    <Field
      id={id}
      errors={errors}
      {...props}
      {...registration}
      onChange={revalidate(registration.onChange)}
      onBlur={(e) => {
        if (normalize) {
          const next = normalize(e.target.value);
          if (next !== e.target.value) {
            setValue(name, optional && next === "" ? undefined : next, { shouldDirty: true, shouldValidate: true });
          }
        }
        return registration.onBlur(e);
      }}
    />
  );
}
