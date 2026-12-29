"use client";

import { LayoutTemplateIcon, MinimizeIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Analysis's quick actions: only things that work today. "Fit to one page" is
 * the Style tab's own action (same callback: style only, one undo step), shown
 * while the preview has more than one page; "Try another template" opens design mode.
 */
export function QuickActions({
  pageCount,
  onFitToOnePage,
  onOpenTemplates,
}: {
  /** Pages in the live preview. */
  pageCount: number;
  /** Resolves with the message to show ("Done: it fits on one page now…"). */
  onFitToOnePage: () => Promise<string>;
  onOpenTemplates: () => void;
}) {
  const [fitting, setFitting] = useState(false);
  const [message, setMessage] = useState("");
  const fit = async () => {
    setFitting(true);
    setMessage("");
    try {
      setMessage(await onFitToOnePage());
    } finally {
      setFitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Quick actions</h3>
      <div className="flex flex-wrap gap-2">
        {pageCount > 1 ? (
          <Button variant="outline" size="sm" className="rounded-full" disabled={fitting} onClick={fit}>
            <MinimizeIcon data-icon="inline-start" aria-hidden />
            {fitting ? "Fitting…" : "Fit to one page"}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" className="rounded-full" onClick={onOpenTemplates}>
          <LayoutTemplateIcon data-icon="inline-start" aria-hidden />
          Try another template
        </Button>
      </div>
      <p role="status" className={cn("text-sm", message ? "text-muted-foreground" : "sr-only")}>
        {message}
      </p>
    </div>
  );
}
