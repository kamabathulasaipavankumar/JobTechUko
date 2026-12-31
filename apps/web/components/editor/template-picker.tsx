"use client";

import { ORIGINAL_TEMPLATE, TEMPLATE_GROUPS, chooseTemplate, templateSectionOrder, type Resume, type SectionKey, type TemplateChoice, type TemplateId } from "@jobtechuko/shared";
import { ResumeTemplate, getResumeSpec, getTemplateSpec } from "@jobtechuko/templates";
import { CheckIcon } from "lucide-react";
import Image from "next/image";
import { useId, useMemo, type ReactNode } from "react";
import { useResumeFont } from "@/components/resume/resume-font";
import { ScaledPage } from "@/components/resume/scaled-page";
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

/** What a group's presets put first after the summary, read from the presets themselves. */
const FIRST: Partial<Record<SectionKey, string>> = Object.freeze({ education: "Education first", skills: "Skills first", experience: "Work first" });
const groupNote = (ids: readonly TemplateId[]) => FIRST[templateSectionOrder(ids[0]!)[1]!];

// The static thumbnails are 480×340 crops of the top of the page: the same 24:17 crop in page px.
const CROP_HEIGHT = Math.round((794 * 17) / 24);

/**
 * The template picker: one native radio group. Static crops from the synthetic
 * sample PDFs for the templates (the fictional experienced resume for the
 * Experienced group, the student sample for the rest; scripts/build-template-thumbs.mjs) (a gallery of live previews would fetch every
 * font and repeat the student's content fifteen times). When the resume came
 * from a PDF whose layout was detected (`resume.meta.style.originalLayout`),
 * "Your original layout" comes first in its own group, "From your PDF", with a
 * live thumbnail of the student's own resume in that layout.
 */
export function TemplatePicker({ value, onChange, resume }: {
  value: TemplateChoice;
  onChange: (choice: TemplateChoice) => void;
  /** The resume, to offer "Your original layout" when it has a detected profile. */
  resume?: Resume;
}) {
  const name = useId();
  const option = (choice: TemplateChoice, label: string, caption: string, thumb: ReactNode, title?: string) => (
    <label
      key={choice}
      title={title}
      className={cn(
        "relative flex min-w-0 scroll-my-2 cursor-pointer items-center gap-3 rounded-xl border bg-card p-1.5 shadow-xs transition-colors",
        "hover:border-primary has-checked:border-primary has-checked:bg-accent has-checked:ring-1 has-checked:ring-primary",
        "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
      )}
    >
      <input
        type="radio"
        aria-label={label}
        aria-describedby={`${name}-${choice}`}
        name={name}
        value={choice}
        checked={value === choice}
        onChange={() => onChange(choice)}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
      {thumb}
      {value === choice && (
        <span className="pointer-events-none absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
          <CheckIcon className="size-3.5" aria-hidden />
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-semibold">{label}</span>
        <span id={`${name}-${choice}`} className="text-xs text-muted-foreground">{caption}</span>
      </span>
    </label>
  );
  const groups: [string, ReactNode[], string?][] = [
    ...(resume?.meta.style?.originalLayout
      ? [["From your PDF", [option(ORIGINAL_TEMPLATE, "Your original layout", "Detected from your PDF", <OriginalThumb key="thumb" resume={resume} />)]] as [string, ReactNode[]]]
      : []),
    ...TEMPLATE_GROUPS.map(([group, ids]): [string, ReactNode[], string?] => [group, ids.map((id) => {
      const spec = getTemplateSpec(id);
      return option(id, spec.label, captions[id], (
        <Image
          src={`/templates/${id}.webp`}
          width={480}
          height={340}
          alt=""
          unoptimized
          className="pointer-events-none aspect-[24/17] w-2/5 shrink-0 rounded-md border"
        />
      ), spec.description);
    }), groupNote(ids)]),
  ];
  return (
    <fieldset className="@container/picker flex min-w-0 flex-col gap-5">
      <legend className="sr-only">Template</legend>
      {groups.map(([group, options, note]) => (
        <div key={group} role="group" aria-label={group} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">{group}</span>
            {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid gap-2 @min-[38rem]/picker:grid-cols-3">{options}</div>
        </div>
      ))}
    </fieldset>
  );
}

/** The student's own resume in their original layout, cropped like the static thumbnails. */
function OriginalThumb({ resume }: { resume: Resume }) {
  const shown = useMemo(() => ({ ...resume, meta: chooseTemplate(resume.meta, ORIGINAL_TEMPLATE) }), [resume]);
  const spec = getResumeSpec(shown);
  useResumeFont(spec.font.family);
  return (
    <div aria-hidden inert className="pointer-events-none aspect-[24/17] w-2/5 shrink-0 overflow-hidden rounded-md border bg-card">
      <ScaledPage cropHeight={CROP_HEIGHT} fadeColor={spec.paper.paper}>
        <ResumeTemplate resume={shown} embedded />
      </ScaledPage>
    </div>
  );
}
