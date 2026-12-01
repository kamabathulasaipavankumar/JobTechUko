"use client";

import type { Resume } from "@resumora/shared";
import { useState } from "react";
import { RESUME_TEMPLATES, ResumePreview, type ResumeTemplate } from "@/components/resume/resume-preview";
import { ComparisonSlider } from "./comparison-slider";
import { SegmentedControl } from "./segmented-control";

/** Interactive part of the before/after section: slider + template switcher. */
export function BeforeAfter({ before, after }: { before: Resume; after: Resume }) {
  const [template, setTemplate] = useState<ResumeTemplate>("classic");
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <ComparisonSlider
        before={<ResumePreview resume={before} template={template} className="h-full rounded-none border-0" />}
        after={<ResumePreview resume={after} template={template} className="h-full rounded-none border-0" />}
      />
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm font-medium text-muted-foreground" id="template-switcher-label">
          Preview templates
        </p>
        <SegmentedControl
          name="template"
          legend="Preview template"
          options={RESUME_TEMPLATES.map((t) => ({ value: t.id, label: t.label }))}
          value={template}
          onChange={setTemplate}
          className="w-full max-w-sm"
        />
      </div>
    </div>
  );
}
