"use client";

import type { Resume, ResumeStyle, TemplateId } from "@resumora/shared";
import { LayoutTemplateIcon, PaletteIcon } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { TemplatePicker } from "../template-picker";
import { StylePanel, type StyleField } from "./style-panel";

export type SheetTab = "templates" | "style";

/** "Templates & settings": Templates (the picker and page notes) | Style (font, sizes, spacing, margins, accent, dates). */
export function TemplatesSheet({
  open,
  onOpenChange,
  tab,
  onTabChange,
  resume,
  pageCount,
  onTemplateChange,
  onStyleChange,
  onStyleReset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: SheetTab;
  onTabChange: (tab: SheetTab) => void;
  resume: Resume;
  pageCount: number;
  onTemplateChange: (templateId: TemplateId) => void;
  onStyleChange: (field: StyleField, value: ResumeStyle[StyleField]) => void;
  onStyleReset: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Templates &amp; settings</SheetTitle>
          <SheetDescription>
            Every template is single-column and ATS-friendly. Changes show in the preview at once, save automatically, and Undo
            brings the previous look back.
          </SheetDescription>
        </SheetHeader>
        <Tabs value={tab} onValueChange={(value) => onTabChange(value as SheetTab)}>
          <TabsList aria-label="Settings">
            <TabsTab value="templates">
              <LayoutTemplateIcon aria-hidden />
              Templates
            </TabsTab>
            <TabsTab value="style">
              <PaletteIcon aria-hidden />
              Style
            </TabsTab>
          </TabsList>
          <TabsPanel value="templates">
            <TemplatePicker resume={resume} value={resume.meta.templateId} onChange={onTemplateChange} />
            <section aria-labelledby="sheet-page-heading" className="flex flex-col gap-1 border-t pt-4">
              <h3 id="sheet-page-heading" className="font-heading text-sm font-semibold">
                Page
              </h3>
              <p className="text-sm text-muted-foreground">
                A4. The preview shows each page exactly as it downloads. One page suits most freshers; two is fine when you have
                more to show.
              </p>
            </section>
          </TabsPanel>
          <TabsPanel value="style">
            <StylePanel resume={resume} pageCount={pageCount} onChange={onStyleChange} onReset={onStyleReset} />
          </TabsPanel>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
