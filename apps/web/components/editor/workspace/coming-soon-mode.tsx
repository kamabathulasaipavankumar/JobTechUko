import { MessagesSquareIcon, TargetIcon } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";

/** Tailoring (Step 2.5) and Chat (Step 2.6) until they're built. No fake UI. */
export function ComingSoonMode({ mode }: { mode: "tailoring" | "chat" }) {
  if (mode === "tailoring") {
    return (
      <EmptyState
        icon={TargetIcon}
        title="Tailoring is coming soon"
        description="Paste a job description and get suggested changes that match it, using only what's already in your resume. You'll review every change before it's applied."
      />
    );
  }
  return (
    <EmptyState
      icon={MessagesSquareIcon}
      title="Chat is coming soon"
      description="Ask for help in plain words, like “make it one page” or “strengthen my summary”, and review each suggested change before it's applied."
    />
  );
}
