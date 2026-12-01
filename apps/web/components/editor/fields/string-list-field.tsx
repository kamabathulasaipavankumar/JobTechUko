"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { get, useFormContext, useFormState, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { errorMessage, useFieldId } from "./field-utils";

/**
 * A list of short text inputs (bullets, highlights, skills, tech stack).
 * Controlled via useWatch/setValue on a string[] path (RHF field arrays need objects).
 * Enter adds a line after the current one; Backspace on an empty line removes it;
 * pasting several lines (or comma-separated values with splitCommas) adds several items.
 */
export function StringListField({
  name,
  label,
  noun,
  max,
  itemMaxLength,
  placeholder,
  hint,
  splitCommas = false,
}: {
  name: string;
  label: string;
  /** Singular, lower-case: "bullet", "skill" (used in buttons and labels). */
  noun: string;
  max: number;
  itemMaxLength: number;
  placeholder?: string;
  hint?: string;
  splitCommas?: boolean;
}) {
  const { control, setValue, trigger } = useFormContext();
  const values = (useWatch({ control, name }) as string[] | undefined) ?? [];
  const { errors } = useFormState({ control, name });
  const id = useFieldId(name);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const focusNext = useRef<number | null>(null);

  useEffect(() => {
    if (focusNext.current !== null) {
      inputs.current[focusNext.current]?.focus();
      focusNext.current = null;
    }
  });

  const listError = errorMessage(errors, name);
  const hasErrors = Boolean(get(errors, name));

  function write(next: string[], focus?: number) {
    if (focus !== undefined) focusNext.current = focus;
    setValue(name, next, { shouldDirty: true, shouldValidate: hasErrors });
  }

  function insertAt(index: number, items: string[]) {
    const room = max - values.length;
    if (room <= 0) return;
    const added = items.slice(0, room);
    write([...values.slice(0, index), ...added, ...values.slice(index)], index + added.length - 1);
  }

  function split(text: string) {
    const parts = text.split(splitCommas ? /[\n,]/ : /\n/);
    return parts.map((p) => p.replace(/^\s*[•\-*–]\s*/, "").trim()).filter(Boolean);
  }

  const counterId = `${id}-count`;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 flex w-full items-baseline justify-between gap-2 text-sm font-medium">
        <span>{label}</span>
        <span id={counterId} className="text-xs font-normal text-muted-foreground tabular-nums">
          {values.length}/{max}
        </span>
      </legend>
      {hint ? <p className="-mt-1 text-sm text-muted-foreground">{hint}</p> : null}

      {values.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {values.map((value, index) => {
            const itemError = errorMessage(errors, `${name}.${index}`);
            const inputId = `${id}-${index}`;
            return (
              <li key={index} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
                  <label htmlFor={inputId} className="sr-only">
                    {`${noun[0]!.toUpperCase()}${noun.slice(1)} ${index + 1}`}
                  </label>
                  <Input
                    id={inputId}
                    ref={(el) => {
                      inputs.current[index] = el;
                    }}
                    value={value ?? ""}
                    placeholder={index === 0 ? placeholder : undefined}
                    maxLength={itemMaxLength + 50}
                    aria-invalid={itemError ? true : undefined}
                    aria-describedby={itemError ? `${inputId}-error` : undefined}
                    className={cn(value && value.length > itemMaxLength && "border-destructive")}
                    onChange={(e) => {
                      const next = [...values];
                      next[index] = e.target.value;
                      write(next);
                    }}
                    onBlur={() => void trigger(name)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        insertAt(index + 1, [""]);
                      } else if (e.key === "Backspace" && value === "" && values.length > 1) {
                        e.preventDefault();
                        write(values.filter((_, i) => i !== index), Math.max(0, index - 1));
                      }
                    }}
                    onPaste={(e) => {
                      const parts = split(e.clipboardData.getData("text"));
                      if (parts.length <= 1) return;
                      e.preventDefault();
                      const next = [...values];
                      const [first, ...rest] = parts;
                      next[index] = value ? `${value}${first}` : first!;
                      const room = max - next.length;
                      next.splice(index + 1, 0, ...rest.slice(0, Math.max(0, room)));
                      write(next, Math.min(index + rest.length, next.length - 1));
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={`Remove ${noun} ${index + 1}`}
                    onClick={() => write(values.filter((_, i) => i !== index), Math.max(0, index - 1))}
                  >
                    <XIcon aria-hidden />
                  </Button>
                </div>
                {itemError ? (
                  <p id={`${inputId}-error`} className="pl-3.5 text-sm font-medium text-destructive">
                    {itemError}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {listError ? <p className="text-sm font-medium text-destructive">{listError}</p> : null}

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={values.length >= max}
          aria-describedby={counterId}
          onClick={() => insertAt(values.length, [""])}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          Add {noun}
        </Button>
      </div>
    </fieldset>
  );
}
