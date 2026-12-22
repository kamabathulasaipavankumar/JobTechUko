"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  PlusIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  FormProvider,
  get,
  useFieldArray,
  useForm,
  useFormState,
  useWatch,
  type FieldValues,
} from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cleanItems } from "./clean";
import { cleanedResolver } from "./cleaned-resolver";
import { FieldIdPrefix } from "./fields/field-utils";
import { editLines, isBullet } from "./inline-bullets";
import { entryIndex } from "./inline-text";
import { focusWithin, useRegisterSection, useValidateOnMount } from "./section-registry";
import type { EditorSectionKey } from "./sections";

type Item = Record<string, unknown>;
type FormShape = { items: Item[] } & FieldValues;

export type ListSectionProps<T extends Item> = {
  /** Section key; also prefixes DOM ids (all section forms are mounted at once). */
  section: string;
  /** Shared item schema, e.g. EducationSchema. */
  itemSchema: z.ZodType<T>;
  defaultItems: readonly T[];
  /** A fresh, empty item (give it a new id where the schema has one). */
  newItem: () => Item;
  /** One-line summary for the card header, from the (raw) item values. */
  summary: (item: Item) => string;
  /** Singular, lower-case noun: "education", "internship", "project". */
  noun: string;
  icon: LucideIcon;
  /** UI cap so long lists stay manageable. */
  max?: number;
  emptyText: string;
  renderFields: (index: number) => React.ReactNode;
  onValidChange: (items: T[]) => void;
  onValidityChange: (valid: boolean) => void;
};

/**
 * Generic editor for list sections: collapsible item cards with move up/down,
 * delete with an Undo toast, add with focus on the new item. Validates the whole
 * list with the shared schema and reports only valid lists for autosave.
 */
export function ListSection<T extends Item>({
  section,
  itemSchema,
  defaultItems,
  newItem,
  summary,
  noun,
  icon: Icon,
  max = 10,
  emptyText,
  renderFields,
  onValidChange,
  onValidityChange,
}: ListSectionProps<T>) {
  const listSchema = z.object({ items: z.array(itemSchema) });
  const form = useForm<FormShape>({
    resolver: cleanedResolver<FormShape>(listSchema, (values) => ({ items: cleanItems(values.items) })),
    defaultValues: { items: defaultItems.map((i) => ({ ...i })) },
    // "onBlur", not "onTouched": with any other mode react-hook-form validates the
    // WHOLE field array after append/move/remove, so a just-added empty item shows
    // "required" errors before the user types. That stale error vanished on blur
    // and shifted the layout between mousedown and mouseup, swallowing the click
    // on the next button (found by e2e). Fields re-validate while typing once they
    // show an error (see useRevalidateWhileInvalid).
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const { control, getValues, subscribe } = form;
  // keyName keeps RHF's own row keys separate from the data's `id` field.
  const fields = useFieldArray({ control, name: "items", keyName: "rowKey" });
  const items = (useWatch({ control, name: "items" }) as Item[] | undefined) ?? [];
  const { errors } = useFormState({ control });

  // Undo regenerates RHF row keys. Keep collapse state by persisted identity.
  // Track *collapsed* rows: new rows are open by default; with 3+ saved items they start collapsed.
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(defaultItems.length > 2 ? defaultItems.map((item) => String(item.id)) : []),
  );
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef<{ key: string | "last"; target: "up" | "down" | "first-field" | "toggle" } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  // Document -> form path (B1): read the latest values, reset to a new list, reveal an item.
  useRegisterSection(section as EditorSectionKey, {
    raw: () => getValues("items"),
    writeEntry: (target, value) => {
      const at = entryIndex(getValues("items"), target);
      if (section !== target.section || at < 0) return false;
      const path = `items.${at}.${target.field}` as const;
      if (isBullet(target)) {
        const current = getValues(path);
        if (!Array.isArray(current)) return false;
        const next = editLines(target, current, value);
        if (!next) return false;
        form.setValue(path, next, { shouldDirty: true });
        return true;
      }
      if (value === null) return false;
      form.setValue(path, value, { shouldDirty: true, shouldValidate: true });
      return true;
    },
    read: () => {
      const result = z.array(itemSchema).safeParse(cleanItems(getValues("items") as Item[]));
      return result.success ? { valid: true, value: result.data } : { valid: false };
    },
    reset: (value) => form.reset({ items: (value as Item[]).map((i) => ({ ...i })) }),
    reveal: ({ itemId, field, index }) => {
      const rows = getValues("items");
      const parsed = z.array(itemSchema).safeParse(cleanItems(rows));
      const path = parsed.error?.issues[0]?.path;
      if (path && typeof path[0] === "number") {
        itemId = String(rows[path[0]]?.id);
        field = typeof path[1] === "string" ? path[1] : undefined;
        index = typeof path[2] === "number" ? path[2] : undefined;
        void form.trigger();
      }
      const at = (getValues("items") as Item[]).findIndex((item) => item.id === itemId);
      const row = at >= 0 ? fields.fields[at] : undefined;
      if (row) {
        // Open the card synchronously so the field is focusable right away.
        flushSync(() =>
          setCollapsed((prev) => {
            if (!prev.has(String(itemId))) return prev;
            const next = new Set(prev);
            next.delete(String(itemId));
            return next;
          }),
        );
      }
      const prefix =
        at < 0
          ? `${section}-items-`
          : `${section}-items-${at}-${field ?? ""}${field && index !== undefined ? `-${index}` : ""}`;
      const control = field === "links" && index !== undefined ? prefix + "-url" : prefix;
      if (at >= 0) focusWithin(listRef.current, control, `${section}-items-${at}-`);
      if (at < 0) addRef.current?.focus();
    },
  });

  // Report every change: valid → autosave, invalid → mark the section.
  const report = useCallback(
    (values: FormShape) => {
      const result = z.array(itemSchema).safeParse(cleanItems(values.items));
      onValidityChange(result.success);
      if (result.success) onValidChange(result.data);
    },
    [itemSchema, onValidChange, onValidityChange],
  );
  useEffect(
    () => subscribe({ formState: { values: true }, callback: ({ values }) => report(values as FormShape) }),
    [subscribe, report],
  );
  // Import review: highlight what's missing at once (rows with errors open).
  useValidateOnMount(form.trigger, () => report(getValues()));

  // Move focus after add / move / remove (once the DOM has updated).
  useEffect(() => {
    const focus = pendingFocus.current;
    if (!focus || !listRef.current) return;
    pendingFocus.current = null;
    // RHF generates fresh keys on each mount. Resolve them in memory so
    // server and browser never expose different keys in the HTML.
    const index = focus.key === "last"
      ? fields.fields.length - 1
      : fields.fields.findIndex(row => row.rowKey === focus.key);
    const card = listRef.current.children.item(index);
    if (!card) return addRef.current?.focus();
    if (focus.target === "first-field") {
      card.querySelector<HTMLElement>("input:not([type=checkbox]), select, textarea")?.focus();
      return;
    }
    const button = card.querySelector<HTMLButtonElement>(`[data-action="${focus.target}"]`);
    if (button && !button.disabled) button.focus();
    else card.querySelector<HTMLButtonElement>('[data-action="toggle"]')?.focus();
  });

  const label = (index: number) => summary(items[index] ?? {}) || `${capitalize(noun)} ${index + 1}`;

  function add() {
    fields.append(newItem(), { shouldFocus: false });
    // New rows are open by default; focus its first field after render.
    pendingFocus.current = { key: "last", target: "first-field" };
  }

  function move(from: number, to: number) {
    const key = fields.fields[from]!.rowKey;
    fields.move(from, to);
    pendingFocus.current = { key, target: to < from ? "up" : "down" };
    setAnnouncement(`${label(from)} moved to position ${to + 1} of ${fields.fields.length}.`);
  }

  function remove(index: number) {
    const removed = getValues(`items.${index}`) as Item;
    const name = label(index);
    const nextKey = fields.fields[index + 1]?.rowKey ?? fields.fields[index - 1]?.rowKey;
    fields.remove(index);
    pendingFocus.current = nextKey ? { key: nextKey, target: "toggle" } : null;
    if (!nextKey) requestAnimationFrame(() => addRef.current?.focus());
    toast(`Removed "${name}"`, {
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          const at = Math.min(index, getValues("items").length);
          fields.insert(at, removed, { shouldFocus: false });
          setAnnouncement(`Restored ${name}.`);
        },
      },
    });
  }

  function toggle(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const count = fields.fields.length;

  return (
    <FormProvider {...form}>
      <FieldIdPrefix.Provider value={`${section}-`}>
        <form className="flex flex-col gap-4" noValidate onSubmit={(e) => e.preventDefault()} aria-labelledby={headingId}>
          <p id={headingId} className="sr-only">
            {capitalize(noun)} entries
          </p>
          <p className="sr-only" role="status" aria-live="polite">
            {announcement}
          </p>

          {count === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-8 text-center">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <p className="max-w-sm text-sm text-muted-foreground">{emptyText}</p>
            </div>
          ) : (
            <ol ref={listRef} className="flex flex-col gap-3">
              {fields.fields.map((field, index) => {
                const hasError = Boolean(get(errors, `items.${index}`));
                // Rows with errors are always shown, so problems never hide in a collapsed card.
                const id = String(items[index]?.id);
                const isOpen = hasError || !collapsed.has(id);
                const panelId = `${headingId}-item-${index}`;
                const title = label(index);
                return (
                  <li
                    key={field.rowKey}
                    className={cn(
                      "rounded-xl border bg-card shadow-xs transition-shadow duration-150",
                      hasError && "border-destructive",
                    )}
                  >
                    <div className="flex items-center gap-1 p-1.5 pl-2">
                      <button
                        type="button"
                        data-action="toggle"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggle(id)}
                        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 text-left hover:bg-muted"
                      >
                        <ChevronRightIcon
                          className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-150", isOpen && "rotate-90")}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{title}</span>
                        </span>
                        {hasError ? (
                          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-destructive">
                            <CircleAlertIcon className="size-4" aria-hidden />
                            <span className="hidden sm:inline">Needs fixing</span>
                            <span className="sr-only sm:hidden">Needs fixing</span>
                          </span>
                        ) : null}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        data-action="up"
                        disabled={index === 0}
                        aria-label={`Move ${title} up`}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUpIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        data-action="down"
                        disabled={index === count - 1}
                        aria-label={`Move ${title} down`}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDownIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${title}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2Icon aria-hidden />
                      </Button>
                    </div>
                    <div id={panelId} hidden={!isOpen} className="border-t px-4 pt-4 pb-5 sm:px-5">
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{renderFields(index)}</div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="flex items-center gap-3">
            <Button ref={addRef} type="button" variant="outline" disabled={count >= max} onClick={add}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add {noun}
            </Button>
            {count >= max ? <span className="text-sm text-muted-foreground">Limit of {max} reached</span> : null}
          </div>
        </form>
      </FieldIdPrefix.Provider>
    </FormProvider>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
