import { diffWords } from "@jobtechuko/shared";

/**
 * Before/after word diff of one proposed change. Colour is never the only cue:
 * removed words are struck through and added words underlined. Each side's
 * sentence stays whole (no labels inside it, so it reads and copies as the
 * real text); a screen-reader note after it lists what was removed or added.
 */
export function ProposalDiff({ op, before, after }: { op: "replace" | "add" | "remove"; before: string; after: string }) {
  if (op === "add") {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        <span className="sr-only">Add: </span>
        <ins className="rounded-sm bg-highlight text-highlight-foreground underline decoration-2 underline-offset-2">{after}</ins>
      </p>
    );
  }
  if (op === "remove") {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        <span className="sr-only">Remove: </span>
        <del className="text-muted-foreground">{before}</del>
      </p>
    );
  }
  const segments = diffWords(before, after);
  const changed = (type: "removed" | "added") =>
    segments
      .filter((s) => s.type === type)
      .map((s) => `“${s.text.trim()}”`)
      .join(", ");
  const removed = changed("removed");
  const added = changed("added");
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <div className="rounded-lg bg-muted px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Before</p>
        <p>
          {segments
            .filter((s) => s.type !== "added")
            .map((s, i) =>
              s.type === "removed" ? (
                <del key={i} className="text-muted-foreground decoration-2">
                  {s.text}
                </del>
              ) : (
                <span key={i}>{s.beforeText ?? s.text}</span>
              ),
            )}
        </p>
        {removed && <p className="sr-only">Removed: {removed}</p>}
      </div>
      <div className="rounded-lg border border-input px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">After</p>
        <p>
          {segments
            .filter((s) => s.type !== "removed")
            .map((s, i) =>
              s.type === "added" ? (
                <ins key={i} className="rounded-sm bg-highlight text-highlight-foreground underline decoration-2 underline-offset-2">
                  {s.text}
                </ins>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
        </p>
        {added && <p className="sr-only">Added: {added}</p>}
      </div>
    </div>
  );
}
