"use client";

import type { Resume, TemplateId } from "@jobtechuko/shared";
import { ResumeTemplate, TEMPLATES } from "@jobtechuko/templates";
import { ScaledPage } from "@/components/resume/scaled-page";
import { cn } from "@/lib/utils";

/**
 * Template choice as a native radio group (arrow keys switch templates). Each
 * option shows the user's own resume in that template; choosing one updates
 * the live preview at once and autosaves `meta.templateId`.
 */
export function TemplatePicker({
  resume,
  value,
  onChange,
  className,
}: {
  resume: Resume;
  value: TemplateId;
  onChange: (id: TemplateId) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-2", className)}>
      <legend className="mb-2 text-sm font-semibold">Template</legend>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {TEMPLATES.map((t) => (
          <label
            key={t.id}
            className={cn(
              "flex min-h-11 cursor-pointer flex-col gap-1.5 rounded-lg border bg-card p-1.5 transition-colors duration-150",
              "hover:border-primary has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
            )}
          >
            <input
              type="radio"
              name="resume-template"
              value={t.id}
              checked={value === t.id}
              onChange={() => onChange(t.id)}
              className="sr-only"
            />
            {/* Decorative miniature: the option is named by the visible label below. */}
            <div aria-hidden className="overflow-hidden rounded-sm ring-1 ring-foreground/10">
              <ScaledPage cropHeight={520} fadeColor={t.paper.paper}>
                <ResumeTemplate resume={resume} templateId={t.id} embedded />
              </ScaledPage>
            </div>
            <span className="px-0.5 text-center text-xs font-semibold sm:text-sm">{t.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
