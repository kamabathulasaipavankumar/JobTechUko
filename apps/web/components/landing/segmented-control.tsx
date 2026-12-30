"use client";

import { useId } from "react";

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
  stacked = false,
}: {
  name: string;
  legend: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** Stack options vertically (for long labels). */
  stacked?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className={["min-w-0", className].filter(Boolean).join(" ")}>
      <legend className="sr-only">{legend}</legend>
      <div className={"grid gap-2 rounded-xl bg-muted p-1 " + (stacked ? "grid-cols-1" : "auto-cols-fr grid-flow-col")}>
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
                className={[
                  "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-center text-sm font-medium select-none",
                  "text-muted-foreground hover:text-foreground",
                  "peer-checked:bg-card peer-checked:text-foreground peer-checked:shadow-sm",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-muted",
                ].join(" ")}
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
