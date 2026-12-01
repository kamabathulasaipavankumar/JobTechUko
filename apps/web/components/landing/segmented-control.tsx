"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string; icon?: React.ReactNode };

/**
 * Accessible single-choice control built on native radio inputs (arrow keys,
 * screen readers and forms work out of the box). Each option is ≥44px tall.
 */
export function SegmentedControl<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
  stackOnMobile = false,
}: {
  name: string;
  legend: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** Stack options vertically below `sm` (for long labels). */
  stackOnMobile?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{legend}</legend>
      <div
        className={cn(
          "grid gap-1 rounded-xl bg-muted p-1",
          stackOnMobile ? "grid-cols-1 sm:auto-cols-fr sm:grid-flow-col" : "auto-cols-fr grid-flow-col",
        )}
      >
        {options.map((option) => {
          const optionId = `${id}-${option.value}`;
          const checked = option.value === value;
          return (
            <div key={option.value} className="relative">
              <input
                id={optionId}
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="peer sr-only"
              />
              <label
                htmlFor={optionId}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-center text-sm font-medium transition-[background-color,color,box-shadow] duration-150 select-none",
                  "text-muted-foreground hover:text-foreground",
                  "peer-checked:bg-card peer-checked:text-foreground peer-checked:shadow-sm",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-muted",
                )}
              >
                {option.icon}
                {option.label}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
