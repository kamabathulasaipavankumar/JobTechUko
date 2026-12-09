"use client";

import {
  ACCENT_IDS,
  DATE_FORMATS,
  HEADER_ALIGNS,
  STYLE_LIMITS,
  type AccentId,
  type DateFormat,
  type HeaderAlign,
  type Resume,
  type ResumeFontId,
  type ResumeStyle,
} from "@jobtechuko/shared";
import { ACCENT_COLORS, HARD_TO_READ_PT, RESUME_FONTS, bodySizePt, getTemplateSpec } from "@jobtechuko/templates";
import { ChevronDownIcon, InfoIcon, MinimizeIcon, MinusIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { SELECT_CLASS } from "../fields/field-utils";

export type StyleField = keyof ResumeStyle;

const DATE_LABEL: Record<DateFormat, string> = { short: "Aug 2024", numeric: "08/2024", year: "2024" };
const ALIGN_LABEL: Record<HeaderAlign, string> = { left: "Left", center: "Center" };
const MM_PER_INCH = 25.4;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Style settings for the resume (`meta.style`): font, sizes, spacing, margins,
 * accent colour and date format. Every change shows in the live preview at
 * once and autosaves; each control is one undo step per burst of changes.
 * Missing values are the template's own; "Reset to template defaults" clears them all.
 */
export function StylePanel({
  resume,
  pageCount,
  onChange,
  onReset,
  onFitToOnePage,
}: {
  resume: Resume;
  /** Pages in the live preview, for "Now 2 pages (was 1)". */
  pageCount: number;
  onChange: (field: StyleField, value: ResumeStyle[StyleField]) => void;
  onReset: () => void;
  /** "Fit to one page": tightens the style (never the content); resolves with a message to show. */
  onFitToOnePage: () => Promise<string>;
}) {
  const style = resume.meta.style ?? {};
  const base = getTemplateSpec(resume.meta.templateId);
  const body = bodySizePt(base, style);
  const customized = Object.values(style).some((v) => v !== undefined);

  // "Now 2 pages (was 1)": compared with the page count when the student last
  // started changing the style (the panel opening, or a reset).
  const [baseline, setBaseline] = useState(pageCount);
  const [touched, setTouched] = useState(false);
  const change: typeof onChange = (field, value) => {
    if (!touched) {
      setTouched(true);
      setBaseline(pageCount);
    }
    onChange(field, value);
  };

  const [fitting, setFitting] = useState(false);
  const [fitMessage, setFitMessage] = useState("");
  const fitOnePage = async () => {
    setFitting(true);
    setFitMessage("");
    try {
      setTouched(true);
      setBaseline(pageCount);
      setFitMessage(await onFitToOnePage());
    } finally {
      setFitting(false);
    }
  };

  const fontId = useId();
  const marginX = style.marginX ?? round2(base.page.paddingX / 72);
  const marginY = style.marginY ?? round2(base.page.paddingY / 72);

  return (
    <div className="flex flex-col gap-6">
      <p aria-live="polite" className={cn("text-sm", touched && pageCount !== baseline ? "font-medium text-foreground" : "sr-only")}>
        {touched && pageCount !== baseline ? `Now ${pages(pageCount)} (was ${baseline})` : ""}
      </p>

      {pageCount > 1 || fitMessage ? (
        <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
          {pageCount > 1 ? (
            <>
              <p className="text-sm">
                Your resume is {pages(pageCount)}. Fit to one page tightens spacing, margins and (down to 9pt) text size, never
                your content.
              </p>
              <Button variant="outline" className="self-start" disabled={fitting} onClick={fitOnePage}>
                <MinimizeIcon aria-hidden data-icon="inline-start" />
                {fitting ? "Fitting…" : "Fit to one page"}
              </Button>
            </>
          ) : null}
          <p role="status" className={cn("text-sm", fitMessage ? "text-muted-foreground" : "sr-only")}>
            {fitMessage}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor={fontId}>Font</Label>
        <div className="relative">
          <select
            id={fontId}
            className={SELECT_CLASS}
            value={style.font ?? base.font.family}
            onChange={(e) => change("font", e.target.value as ResumeFontId)}
          >
            {RESUME_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({f.note})
              </option>
            ))}
          </select>
          <ChevronDownIcon aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
        <p className="text-xs text-muted-foreground">All fonts are embedded in your PDF, so it looks the same everywhere.</p>
      </div>

      <Segmented
        legend="Header alignment"
        hint="Your name, headline and contact line."
        name="resume-header-align"
        options={HEADER_ALIGNS.map((a) => ({ value: a, label: ALIGN_LABEL[a] }))}
        value={style.headerAlign ?? base.header.align}
        onChange={(a) => change("headerAlign", a)}
      />

      <StepperSlider
        label="Text size"
        value={style.bodySize ?? 100}
        limits={STYLE_LIMITS.bodySize}
        format={(v) => `${v}% · ${formatPt(bodySizePt(base, { bodySize: v }))}`}
        onChange={(v) => change("bodySize", v)}
        hint={
          // Only when the student made it smaller than the template's size, never on defaults.
          (style.bodySize ?? 100) < 100 && body < HARD_TO_READ_PT ? (
            <span className="flex items-center gap-1.5">
              <InfoIcon aria-hidden className="size-3.5 shrink-0" />
              {base.font.body * (style.bodySize ?? 100) < 800
                ? "8pt is the smallest size. Under 9pt may be hard to read."
                : "Under 9pt may be hard to read."}
            </span>
          ) : undefined
        }
      />
      <StepperSlider
        label="Heading size"
        value={style.headingSize ?? 100}
        limits={STYLE_LIMITS.headingSize}
        format={(v) => `${v}%`}
        onChange={(v) => change("headingSize", v)}
      />
      <StepperSlider
        label="Line spacing"
        value={style.lineSpacing ?? 100}
        limits={STYLE_LIMITS.lineSpacing}
        format={(v) => `${v}%`}
        onChange={(v) => change("lineSpacing", v)}
      />
      <StepperSlider
        label="Section spacing"
        value={style.sectionSpacing ?? 100}
        limits={STYLE_LIMITS.sectionSpacing}
        format={(v) => `${v}%`}
        onChange={(v) => change("sectionSpacing", v)}
      />
      <StepperSlider
        label="Top and bottom margins"
        value={marginY}
        limits={STYLE_LIMITS.margin}
        format={formatInches}
        onChange={(v) => change("marginY", round2(v))}
      />
      <StepperSlider
        label="Left and right margins"
        value={marginX}
        limits={STYLE_LIMITS.margin}
        format={formatInches}
        onChange={(v) => change("marginX", round2(v))}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Accent colour</legend>
        <p className="-mt-1 mb-1 text-xs text-muted-foreground">Used for section titles, lines and links. Your text stays dark, for printing and ATS.</p>
        <div className="flex flex-wrap gap-2">
          <Swatch name="resume-accent" checked={!style.accent} label="Template colour" color={base.paper.accent} onSelect={() => change("accent", undefined)} />
          {ACCENT_IDS.map((id: AccentId) => (
            <Swatch
              key={id}
              name="resume-accent"
              checked={style.accent === id}
              label={ACCENT_COLORS[id].label}
              color={ACCENT_COLORS[id].color}
              onSelect={() => change("accent", id)}
            />
          ))}
        </div>
      </fieldset>

      <Segmented
        legend="Dates"
        name="resume-date-format"
        options={DATE_FORMATS.map((f) => ({ value: f, label: DATE_LABEL[f] }))}
        value={style.dateFormat ?? base.dateFormat}
        onChange={(f) => change("dateFormat", f)}
      />

      <div className="border-t pt-4">
        <Button
          variant="outline"
          disabled={!customized}
          onClick={() => {
            setTouched(false);
            onReset();
          }}
        >
          <RotateCcwIcon aria-hidden data-icon="inline-start" />
          Reset to template defaults
        </Button>
      </div>
    </div>
  );
}

const pages = (n: number) => (n === 1 ? "1 page" : `${n} pages`);
const formatPt = (pt: number) => `${Number.isInteger(pt) ? pt : pt.toFixed(1).replace(/\.0$/, "")}pt`;
function formatInches(inches: number) {
  return `${inches.toFixed(2)} in (${Math.round(inches * MM_PER_INCH)} mm)`;
}

/** A slider with − / + buttons (44px on phones) and the current value as text. */
function StepperSlider({
  label,
  value,
  limits,
  format,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  limits: { min: number; max: number; step: number };
  format: (value: number) => string;
  onChange: (value: number) => void;
  hint?: ReactNode;
}) {
  const labelId = useId();
  const hintId = useId();
  const clamp = (v: number) => Math.min(limits.max, Math.max(limits.min, round2(v)));
  // −/+ land on the step grid (a template's own margin, 0.46 in, steps to 0.50, not 0.51).
  const stepTo = (direction: 1 | -1) => {
    const steps = (value - limits.min) / limits.step;
    const next = direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
    onChange(clamp(limits.min + next * limits.step));
  };
  return (
    <div role="group" aria-labelledby={labelId} aria-describedby={hint ? hintId : undefined} className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span id={labelId} className="text-sm font-medium">
          {label}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">{format(value)}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= limits.min}
          onClick={() => stepTo(-1)}
        >
          <MinusIcon aria-hidden />
        </Button>
        <Slider
          thumbLabel={label}
          min={limits.min}
          max={limits.max}
          step={limits.step}
          value={value}
          getAriaValueText={(_formatted, v) => format(v)}
          onValueChange={(v) => onChange(clamp(v))}
        />
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= limits.max}
          onClick={() => stepTo(1)}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** One accent option: a native radio (arrow keys work) drawn as a 44px swatch, named by its colour. */
function Swatch({ name, checked, label, color, onSelect }: { name: string; checked: boolean; label: string; color: string; onSelect: () => void }) {
  return (
    <label
      title={label}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-transparent transition-colors duration-150 hover:border-border has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background"
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" aria-label={label} />
      {/* Paper colour from the template palette (contrast-checked), not a UI token. */}
      <span aria-hidden className="size-7 rounded-full ring-1 ring-foreground/10" style={{ backgroundColor: color }} />
    </label>
  );
}

/** A row of choices (radio group styled as a segmented control; 44px tall on phones). */
function Segmented<T extends string>({
  legend,
  hint,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {hint ? <p className="-mt-1 mb-1 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border bg-card px-2 text-sm font-medium transition-colors duration-150 hover:border-primary has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background sm:min-h-9"
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
