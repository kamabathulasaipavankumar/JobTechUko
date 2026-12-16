"use client";

import { TEMPLATE_GROUPS, type TemplateId } from "@jobtechuko/shared";
import { getTemplateSpec } from "@jobtechuko/templates";
import { CheckIcon } from "lucide-react";
import Image from "next/image";
import { useId } from "react";
import { cn } from "@/lib/utils";

const captions = Object.freeze({
  classic: "Blue ruled headings",
  plain: "Minimal, no rules",
  "serif-standard": "Traditional serif",
  modern: "Skills · Bold banner",
  stack: "Skills · Inline tools",
  builder: "Skills · Company first",
  commerce: "Centred business CV",
  "campus-serif": "Serif with fine rules",
  ledger: "Compact job history",
  "first-step": "Education · Bold titles",
  graduate: "Education · Serif",
  "intern-ready": "Education · Banner",
  professional: "Serif job history",
  clean: "Open spacing",
  compact: "Space-saving layout",
} satisfies Record<TemplateId, string>);

// Static crops from the synthetic sample PDF. A gallery of live previews
// would fetch every font and repeat the student's content fifteen times.
export function TemplatePicker({ value, onChange }: {
  value: TemplateId;
  onChange: (id: TemplateId) => void;
}) {
  const name = useId();
  return (
    <fieldset className="@container/picker flex min-w-0 flex-col gap-5">
      <legend className="sr-only">Template</legend>
      {TEMPLATE_GROUPS.map(([group, ids]) => (
        <div key={group} role="group" aria-label={group} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">{group}</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid gap-2 @min-[38rem]/picker:grid-cols-3">
            {ids.map(id => {
              const spec = getTemplateSpec(id);
              return (
                <label
                  key={id}
                  title={spec.description}
                  className={cn(
                    "relative flex min-w-0 scroll-my-2 cursor-pointer items-center gap-3 rounded-xl border bg-card p-1.5 shadow-xs transition-colors",
                    "hover:border-primary has-checked:border-primary has-checked:bg-accent has-checked:ring-1 has-checked:ring-primary",
                    "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
                  )}
                >
                  <input
                    type="radio"
                    aria-label={spec.label}
                    aria-describedby={`${name}-${id}`}
                    name={name}
                    value={id}
                    checked={value === id}
                    onChange={() => onChange(id)}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <Image
                    src={`/templates/${id}.webp`}
                    width={480}
                    height={340}
                    alt=""
                    unoptimized
                    className="pointer-events-none aspect-[24/17] w-2/5 shrink-0 rounded-md border"
                  />
                  {value === id && (
                    <span className="pointer-events-none absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
                      <CheckIcon className="size-3.5" aria-hidden />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm font-semibold">{spec.label}</span>
                    <span id={`${name}-${id}`} className="text-xs text-muted-foreground">{captions[id]}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
