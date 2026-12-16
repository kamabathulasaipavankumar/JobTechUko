"use client";

import type { TemplateId } from "@jobtechuko/shared";
import { getTemplateSpec } from "@jobtechuko/templates";
import { CheckIcon } from "lucide-react";
import Image from "next/image";
import { useId } from "react";
import { cn } from "@/lib/utils";

const groups = [
  ["Simple/ATS", ["classic", "plain", "serif-standard"]],
  ["Tech", ["modern", "stack", "builder"]],
  ["Non-tech", ["commerce", "campus-serif", "ledger"]],
  ["Fresher", ["first-step", "graduate", "intern-ready"]],
  ["Experienced", ["professional", "clean", "compact"]],
] as const satisfies readonly (readonly [string, readonly TemplateId[]])[];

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
      {groups.map(([group, ids]) => (
        <div key={group} role="group" aria-label={group} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">{group}</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-3 gap-2 @min-[22rem]/picker:gap-3">
            {ids.map(id => {
              const spec = getTemplateSpec(id);
              return (
                <label
                  key={id}
                  title={spec.description}
                  className={cn(
                    "relative flex min-w-0 scroll-my-2 cursor-pointer flex-col rounded-lg border bg-card p-1 shadow-xs transition-colors",
                    "hover:border-primary has-checked:border-primary has-checked:bg-accent has-checked:ring-1 has-checked:ring-primary",
                    "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    value={id}
                    checked={value === id}
                    onChange={() => onChange(id)}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <Image
                    src={`/templates/${id}.webp`}
                    width={400}
                    height={400}
                    alt=""
                    unoptimized
                    className="pointer-events-none aspect-square w-full rounded-sm border"
                  />
                  {value === id && (
                    <span className="pointer-events-none absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
                      <CheckIcon className="size-3.5" aria-hidden />
                    </span>
                  )}
                  <span className="flex min-h-8 flex-1 items-center justify-center text-center text-xs leading-tight font-semibold [overflow-wrap:anywhere]">
                    {spec.label}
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
