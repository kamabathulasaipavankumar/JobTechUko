"use client";

import { PersonalInfoSchema, type PersonalInfo } from "@jobtechuko/shared";
import { useCallback, useEffect, useRef } from "react";
import { FormProvider, useForm } from "react-hook-form";
import type { z } from "zod";
import { cleanObject } from "./clean";
import { cleanedResolver } from "./cleaned-resolver";
import { FieldIdPrefix } from "./fields/field-utils";
import { LinksField } from "./fields/links-field";
import { TextField } from "./fields/text-field";
import { normalizePhone } from "./normalize";
import { focusWithin, useRegisterSection, useValidateOnMount } from "./section-registry";

type FormInput = z.input<typeof PersonalInfoSchema>;

/**
 * Basics (resume.personal). Validated with the shared PersonalInfoSchema;
 * every change reports validity, and valid values are autosaved by the editor.
 */
export function BasicsForm({
  defaultValues,
  originalPhone,
  onValidChange,
  onValidityChange,
}: {
  defaultValues: PersonalInfo;
  originalPhone?: string;
  onValidChange: (personal: PersonalInfo) => void;
  onValidityChange: (valid: boolean) => void;
}) {
  // Keep the imported spelling in the input, but only submit canonical phone values.
  const clean = useCallback((values: FormInput) => {
    const result = cleanObject(values);
    if (originalPhone && result.phone === originalPhone) result.phone = normalizePhone(originalPhone);
    return result;
  }, [originalPhone]);
  const forDisplay = (value: PersonalInfo) =>
    originalPhone && normalizePhone(originalPhone) === value.phone ? { ...value, phone: originalPhone } : value;
  const form = useForm<FormInput>({
    resolver: cleanedResolver<FormInput>(PersonalInfoSchema, clean),
    defaultValues: forDisplay(defaultValues),
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const { subscribe } = form;
  const formRef = useRef<HTMLFormElement>(null);

  // Document -> form path (B1): the editor reads, resets and reveals this form.
  useRegisterSection("personal", {
    raw: () => form.getValues(),
    writeText: (field, value) => {
      if (field !== "summary") form.setValue(field, value, { shouldDirty: true, shouldValidate: true });
    },
    read: () => {
      const result = PersonalInfoSchema.safeParse(clean(form.getValues()));
      return result.success ? { valid: true, value: result.data } : { valid: false };
    },
    reset: (value) => form.reset(forDisplay(value as PersonalInfo)),
    reveal: ({ field, index }) => focusWithin(formRef.current, field === "links" && index !== undefined ? `basics-links-${index}-url` : field ? `basics-${field}` : "basics-"),
  });

  const report = useCallback(
    (values: FormInput) => {
      const result = PersonalInfoSchema.safeParse(clean(values));
      onValidityChange(result.success);
      if (result.success) onValidChange(result.data);
    },
    [clean, onValidChange, onValidityChange],
  );
  useEffect(
    () => subscribe({ formState: { values: true }, callback: ({ values }) => report(values as FormInput) }),
    [subscribe, report],
  );
  // Import review: highlight what's missing at once.
  useValidateOnMount(form.trigger, () => report(form.getValues()));

  return (
    <FormProvider {...form}>
      <FieldIdPrefix.Provider value="basics-">
        <form ref={formRef} className="flex flex-col gap-8" noValidate onSubmit={(e) => e.preventDefault()}>
          <fieldset className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <legend className="sr-only">Name and headline</legend>
            <TextField name="fullName" label="Full name" autoComplete="name" required aria-required="true" maxLength={100} />
            <TextField
              name="headline"
              label="Headline"
              optional
              maxLength={120}
              hint="One line about you, e.g. “Final-year B.Tech CSE student · Backend developer”."
            />
          </fieldset>

          <fieldset className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <legend className="mb-3 font-heading text-base font-semibold">Contact</legend>
            <TextField
              name="email"
              label="Email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              aria-required="true"
            />
            <TextField
              name="phone"
              label="Phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              optional
              normalize={(value) => value === originalPhone ? value : normalizePhone(value)}
              hint="We'll add +91 for Indian mobile numbers."
            />
            <TextField name="city" label="City" autoComplete="address-level2" optional maxLength={60} />
            <TextField name="state" label="State" autoComplete="address-level1" optional maxLength={60} />
          </fieldset>

          <LinksField
            name="links"
            max={6}
            description="LinkedIn, GitHub, portfolio or coding profiles recruiters should see."
          />
        </form>
      </FieldIdPrefix.Provider>
    </FormProvider>
  );
}
