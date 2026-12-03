"use client";

import { LinkIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useId } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { normalizeUrl } from "../normalize";
import { TextField } from "./text-field";

const LINK_SUGGESTIONS = ["LinkedIn", "GitHub", "Portfolio", "LeetCode", "Live demo", "Source code", "Behance", "Kaggle"];

/** Label + URL rows (LinkSchema), shared by Basics (max 6) and Projects (max 3). */
export function LinksField({
  name,
  max,
  legend = "Links",
  description,
}: {
  name: string;
  max: number;
  legend?: string;
  description?: string;
}) {
  const { control } = useFormContext();
  const links = useFieldArray({ control, name });
  const datalistId = useId();

  return (
    <fieldset className="col-span-full flex flex-col gap-4">
      <legend className="mb-1 font-heading text-base font-semibold">
        {legend}{" "}
        <span className="font-normal text-muted-foreground">
          ({links.fields.length}/{max})
        </span>
      </legend>
      {description ? <p className="-mt-2 text-sm text-muted-foreground">{description}</p> : null}
      <datalist id={datalistId}>
        {LINK_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {links.fields.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {links.fields.map((item, index) => (
            <li
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border bg-card p-4 shadow-xs sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
            >
              <div className="col-span-2 sm:col-span-1">
                <TextField name={`${name}.${index}.label`} label="Label" list={datalistId} placeholder="LinkedIn" maxLength={40} />
              </div>
              <TextField
                name={`${name}.${index}.url`}
                label="URL"
                type="url"
                inputMode="url"
                placeholder="linkedin.com/in/your-name"
                normalize={normalizeUrl}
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
          ))}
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
          disabled={links.fields.length >= max}
          onClick={() => links.append({ id: crypto.randomUUID(), label: "", url: "" }, { shouldFocus: true })}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          Add link
        </Button>
      </div>
    </fieldset>
  );
}
