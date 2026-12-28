"use client";

import { templateChoice, type Resume, type ResumeLayout, type ResumeStyle, type TemplateChoice } from "@jobtechuko/shared";
import { CheckIcon, LayoutTemplateIcon, PaletteIcon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { TemplatePicker } from "../template-picker";
import type { LayoutField } from "./advanced-layout";
import { StylePanel, type StyleField } from "./style-panel";
import { panelId } from "./workspace-nav";

export type DesignTab = "templates" | "style";

/**
 * Design mode (`?view=design`): "Templates & settings" beside the live
 * preview. Not a modal: nothing covers or dims the preview, every change shows
 * there at once, and the student keeps scrolling and zooming the real pages.
 * From md it's the left column (the rail and modes are hidden); on phones it's
 * a panel fixed to the bottom half of the screen, the preview scrolling above it.
 * "Done" (or Esc) returns to the previous view and focus to the opener.
 */
export function DesignPanel({
  headingRef,
  tab,
  onTabChange,
  resume,
  pageCount,
  onTemplateChange,
  onStyleChange,
  onLayoutChange,
  onStyleReset,
  onFitToOnePage,
  onDone,
  className,
}: {
  headingRef: Ref<HTMLHeadingElement>;
  tab: DesignTab;
  onTabChange: (tab: DesignTab) => void;
  resume: Resume;
  pageCount: number;
  onTemplateChange: (choice: TemplateChoice) => void;
  onStyleChange: (field: StyleField, value: ResumeStyle[StyleField]) => void;
  onLayoutChange: <K extends LayoutField>(key: K, value: ResumeLayout[K]) => void;
  onStyleReset: () => void;
  onFitToOnePage: () => Promise<string>;
  onDone: () => void;
  className?: string;
}) {
  return (
    <section
      id={panelId("design")}
      aria-labelledby="design-heading"
      className={cn(
        "flex min-w-0 flex-col gap-4 bg-card p-4 sm:p-6",
        // Phones: the bottom half of the screen, above nothing (the bottom tabs are hidden in design mode).
        "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:max-h-[50dvh] max-md:overflow-y-auto max-md:rounded-t-xl max-md:border-t max-md:pb-[max(1rem,env(safe-area-inset-bottom))] max-md:shadow-lg",
        "md:overflow-y-auto md:border-r",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="design-heading" ref={headingRef} tabIndex={-1} className="font-heading text-lg font-bold outline-none">
            Templates &amp; settings
          </h2>
          <p className="text-sm text-muted-foreground max-md:sr-only max-md:overflow-clip">
            Every template is single-column and ATS-friendly. Changes show in the preview at once and save automatically.
          </p>
        </div>
        <Button variant="outline" className="shrink-0" onClick={onDone} aria-keyshortcuts="Escape">
          <CheckIcon aria-hidden data-icon="inline-start" />
          Done
        </Button>
      </div>
      <Tabs className={tab === "templates" ? "min-h-0" : undefined} value={tab} onValueChange={(value) => onTabChange(value as DesignTab)}>
        <TabsList className="shrink-0" aria-label="Settings">
          <TabsTab value="templates">
            <LayoutTemplateIcon aria-hidden />
            Templates
          </TabsTab>
          <TabsTab value="style">
            <PaletteIcon aria-hidden />
            Style
          </TabsTab>
        </TabsList>
        <TabsPanel value="templates" className="-mx-1 min-h-0 overflow-y-auto overscroll-contain px-1 py-1">
          <TemplatePicker value={templateChoice(resume.meta)} onChange={onTemplateChange} resume={resume} />
          <section aria-labelledby="design-page-heading" className="flex flex-col gap-1 border-t pt-4">
            <h3 id="design-page-heading" className="font-heading text-sm font-semibold">
              Page
            </h3>
            <p className="text-sm text-muted-foreground">
              A4. The preview shows each page exactly as it downloads. One page suits most freshers; two is fine when you have more
              to show.
            </p>
          </section>
        </TabsPanel>
        <TabsPanel value="style">
          <StylePanel
            resume={resume}
            pageCount={pageCount}
            onChange={onStyleChange}
            onLayoutChange={onLayoutChange}
            onReset={onStyleReset}
            onFitToOnePage={onFitToOnePage}
          />
        </TabsPanel>
      </Tabs>
    </section>
  );
}
