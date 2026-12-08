"use client";

import type { Resume, TemplateId } from "@resumora/shared";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TemplatePicker } from "../template-picker";

/** "Templates & settings": the template picker (more page settings will live here). */
export function TemplatesSheet({
  open,
  onOpenChange,
  resume,
  onTemplateChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resume: Resume;
  onTemplateChange: (templateId: TemplateId) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Templates &amp; settings</SheetTitle>
          <SheetDescription>
            Every template is single-column and ATS-friendly. Your choice is saved automatically, and Undo brings the previous one
            back.
          </SheetDescription>
        </SheetHeader>
        <TemplatePicker resume={resume} value={resume.meta.templateId} onChange={onTemplateChange} />
        <section aria-labelledby="sheet-page-heading" className="flex flex-col gap-1 border-t pt-4">
          <h3 id="sheet-page-heading" className="font-heading text-sm font-semibold">
            Page
          </h3>
          <p className="text-muted-foreground">
            A4. The preview shows each page exactly as it downloads. One page suits most freshers; two is fine when you have more to show.
          </p>
        </section>
      </SheetContent>
    </Sheet>
  );
}
