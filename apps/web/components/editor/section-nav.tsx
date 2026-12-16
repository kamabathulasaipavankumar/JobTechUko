"use client";

import type { Resume, SectionKey } from "@jobtechuko/shared";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUpDownIcon,
  GripVerticalIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { getEditorSection, moveSection, type EditorSectionKey } from "./sections";

function StatusBadge({ value }: { value: number | boolean }) {
  if (value === true) {
    return (
      <span className="ml-auto inline-flex size-5 items-center justify-center text-success">
        <CheckIcon className="size-4" aria-hidden />
        <span className="sr-only">(complete)</span>
      </span>
    );
  }
  if (typeof value === "number" && value > 0) {
    return (
      <span className="ml-auto min-w-5 rounded-md bg-muted px-1 py-0.5 text-center text-xs font-medium text-muted-foreground tabular-nums">
        {value}
        <span className="sr-only"> {value === 1 ? "entry" : "entries"}</span>
      </span>
    );
  }
  return null;
}

function optionLabel(label: string, value: number | boolean, hasErrors: boolean) {
  if (hasErrors) return `${label} (needs fixing)`;
  if (value === true) return `${label} ✓`;
  if (typeof value === "number" && value > 0) return `${label} (${value})`;
  return label;
}

export function SectionNav({
  resume,
  active,
  invalid,
  onSelect,
  order,
  onReorder,
}: {
  resume: Resume;
  order: SectionKey[];
  onReorder: (order: SectionKey[]) => void;
  active: EditorSectionKey;
  invalid: ReadonlySet<EditorSectionKey>;
  onSelect: (key: EditorSectionKey) => void;
}) {
  const selectId = useId();
  const [reordering, setReordering] = useState(false);
  const [open, setOpen] = useState(false);
  const [announcement, announce] = useState("");
  const [dragging, setDragging] = useState<SectionKey | null>(null);
  const [over, setOver] = useState<SectionKey | null>(null);
  const sections = [getEditorSection("personal"), ...order.map(getEditorSection)];

  function move(key: SectionKey, to: number) {
    if (order[to] === key || !order[to]) return;
    onReorder(moveSection(order, key, to));
    announce(`${getEditorSection(key).label} moved to position ${to + 1} of ${order.length} below Basics.`);
  }

  function controls(key: SectionKey, phone = false) {
    const index = order.indexOf(key);
    return (
      <div className="flex shrink-0">
        {([-1, 1] as const).map((delta) => {
          const Icon = delta < 0 ? ArrowUpIcon : ArrowDownIcon;
          const target = index + delta;
          const disabled = !order[target];
          return (
            <button
              key={delta}
              type="button"
              aria-label={`Move ${getEditorSection(key).label} ${delta < 0 ? "up" : "down"}`}
              aria-disabled={disabled}
              onClick={(event) => {
                if (disabled) return;
                const button = event.currentTarget;
                move(key, target);
                requestAnimationFrame(() => {
                  if (button.isConnected) button.focus({ preventScroll: false });
                });
              }}
              className={cn(
                "grid place-items-center rounded-md text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                phone ? "size-11" : "h-11 w-7",
                disabled ? "opacity-30" : "cursor-pointer hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <span role="status" className="sr-only">
        {open ? "" : announcement}
      </span>
      <div className="flex flex-col gap-2 @min-[38rem]/editor:hidden">
        <label htmlFor={selectId} className="text-sm font-medium">
          Section
        </label>
        <div className="relative">
          <select
            id={selectId}
            value={active}
            onChange={(e) => onSelect(e.target.value as EditorSectionKey)}
            className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
          >
            {sections.map((s) => (
              <option key={s.key} value={s.key}>
                {optionLabel(s.label, s.status(resume), invalid.has(s.key))}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            announce("");
            setOpen(true);
          }}
        >
          <ArrowUpDownIcon aria-hidden /> Reorder sections
        </Button>
      </div>
      <AppDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          announce("");
        }}
        size="lg"
      >
        <AppDialogHeader>
          <DialogTitle>Reorder sections</DialogTitle>
          <DialogDescription>Basics stays first. Changes appear in your preview immediately.</DialogDescription>
        </AppDialogHeader>
        <AppDialogBody className="gap-0">
          <span role="status" className="sr-only">
            {announcement}
          </span>
          <ol className="divide-y">
            {order.map((key) => (
              <li key={key} className="flex min-h-12 items-center justify-between gap-2 font-medium">
                {getEditorSection(key).label}
                {controls(key, true)}
              </li>
            ))}
          </ol>
        </AppDialogBody>
        <AppDialogFooter>
          <Button
            className="min-h-11"
            onClick={() => {
              setOpen(false);
              announce("");
            }}
          >
            Done
          </Button>
        </AppDialogFooter>
      </AppDialog>

      <nav
        aria-label="Resume sections"
        className="hidden rounded-xl border bg-card p-2 shadow-xs @min-[38rem]/editor:block"
      >
        <div className="mb-1 flex items-center justify-between border-b px-2 pb-1">
          <h2 className="text-sm font-semibold">Sections</h2>
          <button
            type="button"
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-md px-1 text-xs font-semibold text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            aria-pressed={reordering}
            onClick={() => setReordering(!reordering)}
          >
            {reordering ? <CheckIcon aria-hidden className="size-3.5" /> : <ArrowUpDownIcon aria-hidden className="size-3.5" />}
            {reordering ? "Done" : "Reorder"}
          </button>
        </div>
        <ul>
          {sections.map((s) => {
            const key = s.key;
            const isActive = s.key === active;
            return (
              <li
                key={key}
                className={cn(
                  "group/row flex items-center rounded-lg px-1 transition-colors",
                  isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  over === key && "ring-2 ring-inset ring-primary",
                  dragging === key && "opacity-50",
                )}
                onDragOver={(event) => {
                  if (!dragging || key === "personal") return;
                  event.preventDefault();
                  setOver(key);
                }}
                onDrop={(event) => {
                  if (!dragging || key === "personal") return;
                  event.preventDefault();
                  move(dragging, order.indexOf(key));
                  setDragging(null);
                  setOver(null);
                }}
              >
                {key === "personal" ? (
                  <s.icon aria-hidden className="mx-1.5 size-4 shrink-0" />
                ) : (
                  <span
                    draggable
                    aria-hidden
                    title={`Drag ${s.label} to reorder`}
                    className="grid h-11 w-7 shrink-0 cursor-grab place-items-center active:cursor-grabbing"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", key);
                      setDragging(key);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                  >
                    {!reordering && <s.icon className="size-4 group-hover/row:hidden" />}
                    <GripVerticalIcon className={cn("size-4", !reordering && "hidden group-hover/row:block")} />
                  </span>
                )}
                <a
                  href={s.key === "personal" ? "?" : `?section=${s.key}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // allow new tab
                    e.preventDefault();
                    onSelect(s.key);
                  }}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-1 py-1 text-sm leading-[1.125rem] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring font-medium transition-colors duration-150",
                    isActive && "font-semibold text-primary",
                  )}
                >
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{s.label}</span>
                  {invalid.has(s.key) ? (
                    <span className="ml-auto inline-flex items-center text-destructive">
                      <CircleAlertIcon className="size-4" aria-hidden />
                      <span className="sr-only">(needs fixing)</span>
                    </span>
                  ) : (
                    (!reordering || key === "personal") && <StatusBadge value={s.status(resume)} />
                  )}
                </a>
                {reordering && key !== "personal" && controls(key)}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
