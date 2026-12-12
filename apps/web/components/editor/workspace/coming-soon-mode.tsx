import { MessagesSquareIcon } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";

/** Chat (Step 2.6) until it's built. No fake UI. */
export function ComingSoonMode() {
  return (
    <EmptyState
      icon={MessagesSquareIcon}
      title="Chat is coming soon"
      description="Ask for help in plain words, like “make it one page” or “strengthen my summary”, and review each suggested change before it's applied."
    />
  );
}
