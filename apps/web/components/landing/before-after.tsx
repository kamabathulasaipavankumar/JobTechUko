"use client";

import type { Resume, TemplateId } from "@jobtechuko/shared";
import { ResumeTemplate, TEMPLATES, getTemplatePaper } from "@jobtechuko/templates";
import { useState } from "react";
import { ScaledPage } from "@/components/resume/scaled-page";
import { ComparisonSlider } from "./comparison-slider";
import { SegmentedControl } from "./segmented-control";

/** Top of the page shown in the slider (page px); the rest fades out. */
const CROP_HEIGHT = 820;

/**
 * Interactive part of the before/after section: slider + template switcher.
 * Renders the REAL templates from @jobtechuko/templates (the same spec the
 * editor preview and the PDF use), so it always shows exactly what users get.
 */
export function BeforeAfter({ before, after }: { before: Resume; after: Resume }) {
  const [template, setTemplate] = useState<TemplateId>("classic");
  const fade = getTemplatePaper(template).paper;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <ComparisonSlider
        before={
          <ScaledPage cropHeight={CROP_HEIGHT} fadeColor={fade}>
            <ResumeTemplate resume={before} templateId={template} embedded />
          </ScaledPage>
        }
        after={
          <ScaledPage cropHeight={CROP_HEIGHT} fadeColor={fade}>
            <ResumeTemplate resume={after} templateId={template} embedded />
          </ScaledPage>
        }
      />
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm font-medium text-muted-foreground" id="template-switcher-label">
          Preview templates
        </p>
        <SegmentedControl
          name="template"
          legend="Preview template"
          options={TEMPLATES.slice(0, 3).map((t) => ({ value: t.id, label: t.label }))}
          value={template}
          onChange={setTemplate}
          className="w-full max-w-sm"
        />
      </div>
    </div>
  );
}
