"use client";

import type { TemplateId } from "@jobtechuko/shared";
import { useState, type ReactNode } from "react";
import { ScaledPage } from "@/components/resume/scaled-page";
import { ComparisonSlider } from "./comparison-slider";
import { ExampleTabs } from "./example-tabs";
import { SegmentedControl } from "./segmented-control";

/** Top of the page shown in the slider (page px); the rest fades out. */
const CROP_HEIGHT = 820;

export type ExampleSlides = {
  id: string;
  label: string;
  caption: string;
  /** What the comparison shows, for screen readers (the resumes are aria-hidden). */
  summary: string;
  slides: Partial<Record<TemplateId, { before: ReactNode; after: ReactNode }>>;
};

type TemplateOption = { value: TemplateId; label: string; fade: string };

export function BeforeAfterExamples({ examples, templates }: { examples: ExampleSlides[]; templates: TemplateOption[] }) {
  const [template, setTemplate] = useState<TemplateId>(templates[0]!.value);
  const fade = templates.find(t => t.value === template)?.fade;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <ExampleTabs label="Example resume" tabs={examples.map(example => {
        const slide = example.slides[template]!;
        return {
          id: example.id,
          label: example.label,
          panel: (
            <figure className="flex min-w-0 flex-col gap-3">
              <ComparisonSlider
                before={<ScaledPage cropHeight={CROP_HEIGHT} fadeColor={fade}>{slide.before}</ScaledPage>}
                after={<ScaledPage cropHeight={CROP_HEIGHT} fadeColor={fade}>{slide.after}</ScaledPage>} />
              <figcaption className="text-center text-sm text-muted-foreground">{example.caption}</figcaption>
              <p className="sr-only">{example.summary}</p>
            </figure>
          ),
        };
      })} />
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm font-medium text-muted-foreground">Preview templates</p>
        <SegmentedControl name="template" legend="Preview template" value={template} onChange={setTemplate}
          options={templates.map(({ value, label }) => ({ value, label }))} className="w-full max-w-sm" />
      </div>
    </div>
  );
}
