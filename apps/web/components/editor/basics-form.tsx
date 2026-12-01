"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PersonalInfoSchema, type PersonalInfo } from "@resumora/shared";
import { LinkIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useId } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import type { z } from "zod";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { emptyToUndefined, normalizePhone, normalizeUrl } from "./normalize";

type FormInput = z.input<typeof PersonalInfoSchema>;

const MAX_LINKS = 6;
const LINK_SUGGESTIONS = ["LinkedIn", "GitHub", "Portfolio", "LeetCode", "Behance", "Kaggle"];

/** Drop link rows the user hasn't started filling in, so they don't block saving. */
function prepare(values: FormInput): FormInput {
  return {
    ...values,
    links: (values.links ?? []).filter((l) => l && (l.label?.trim() || l.url?.trim())),
  };
}

/**
 * Basics (resume.personal). Validated with the shared PersonalInfoSchema;
 * every valid change is reported to the editor, which autosaves it.
 */
export function BasicsForm({
  defaultValues,
  onValidChange,
  onInvalid,
}: {
  defaultValues: PersonalInfo;
  onValidChange: (personal: PersonalInfo) => void;
  onInvalid: () => void;
}) {
  const datalistId = useId();
  const form = useForm<FormInput, unknown, PersonalInfo>({
    resolver: zodResolver(PersonalInfoSchema),
    defaultValues,
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const { register, control, formState, setValue } = form;
  const { errors } = formState;
  const links = useFieldArray({ control, name: "links" });

  // Report every change: valid → save, invalid → pause autosave.
  const { subscribe } = form;
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values }) => {
          const result = PersonalInfoSchema.safeParse(prepare(values));
          if (result.success) onValidChange(result.data);
          else onInvalid();
        },
      }),
    [subscribe, onValidChange, onInvalid],
  );

  const err = (message: string | undefined) => (message ? [message] : undefined);
  const optional = { setValueAs: emptyToUndefined };

  const phone = register("phone", optional);

  return (
    <form className="flex flex-col gap-8" noValidate onSubmit={(e) => e.preventDefault()}>
      <fieldset className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <legend className="sr-only">Name and headline</legend>
        <Field
          label="Full name"
          autoComplete="name"
          required
          aria-required="true"
          errors={err(errors.fullName?.message)}
          {...register("fullName")}
        />
        <Field
          label="Headline"
          hint="One line about you, e.g. “Final-year B.Tech CSE student · Backend developer”."
          maxLength={120}
          errors={err(errors.headline?.message)}
          {...register("headline", optional)}
        />
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <legend className="mb-3 font-heading text-base font-semibold">Contact</legend>
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          aria-required="true"
          errors={err(errors.email?.message)}
          {...register("email")}
        />
        <Field
          label="Phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint="We'll add +91 for Indian mobile numbers."
          errors={err(errors.phone?.message)}
          {...phone}
          onBlur={(e) => {
            const normalized = normalizePhone(e.target.value);
            if (normalized !== e.target.value) {
              setValue("phone", normalized || undefined, { shouldDirty: true, shouldValidate: true });
            }
            return phone.onBlur(e);
          }}
        />
        <Field
          label="City"
          autoComplete="address-level2"
          maxLength={60}
          errors={err(errors.city?.message)}
          {...register("city", optional)}
        />
        <Field
          label="State"
          autoComplete="address-level1"
          maxLength={60}
          errors={err(errors.state?.message)}
          {...register("state", optional)}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 flex w-full items-center justify-between gap-2 font-heading text-base font-semibold">
          <span>
            Links <span className="font-normal text-muted-foreground">({links.fields.length}/{MAX_LINKS})</span>
          </span>
        </legend>
        <p className="-mt-2 text-sm text-muted-foreground">
          LinkedIn, GitHub, portfolio or coding profiles recruiters should see.
        </p>
        <datalist id={datalistId}>
          {LINK_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        {links.fields.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {links.fields.map((item, index) => {
              const url = register(`links.${index}.url`);
              return (
                <li
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border bg-card p-4 shadow-xs sm:grid-cols-[12rem_minmax(0,1fr)_auto]"
                >
                  <div className="col-span-2 sm:col-span-1">
                    <Field
                      label="Label"
                      list={datalistId}
                      placeholder="LinkedIn"
                      maxLength={40}
                      errors={err(errors.links?.[index]?.label?.message)}
                      {...register(`links.${index}.label`)}
                    />
                  </div>
                  <Field
                    label="URL"
                    type="url"
                    inputMode="url"
                    placeholder="linkedin.com/in/your-name"
                    errors={err(errors.links?.[index]?.url?.message)}
                    {...url}
                    onBlur={(e) => {
                      const normalized = normalizeUrl(e.target.value);
                      if (normalized !== e.target.value) {
                        setValue(`links.${index}.url`, normalized, { shouldDirty: true, shouldValidate: true });
                      }
                      return url.onBlur(e);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="mt-7 text-muted-foreground hover:text-destructive"
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() => links.remove(index)}
                  >
                    <Trash2Icon aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="flex items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
            <LinkIcon className="size-4 shrink-0" aria-hidden />
            No links yet.
          </p>
        )}

        <div>
          <Button
            type="button"
            variant="outline"
            disabled={links.fields.length >= MAX_LINKS}
            onClick={() => links.append({ label: "", url: "" }, { shouldFocus: true })}
          >
            <PlusIcon data-icon="inline-start" aria-hidden />
            Add link
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
