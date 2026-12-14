import type { Resume, StoredSuggestion } from "@jobtechuko/shared";
import { cn } from "@/lib/utils";

type Reorder = Extract<StoredSuggestion, { op: "reorder" }>;

/** Names for a reorder's elements: skills and bullets are text already; projects and skill groups are ids; every group's skills read one line per group. */
export function reorderLabels(resume: Resume, edit: Reorder, ids: readonly string[]): string[] {
  if (edit.target.section === "skills" && edit.target.field === "skills" && !edit.target.itemId) {
    // Every group's skills in one list: one line per group ("Languages: TypeScript, JavaScript").
    let at = 0;
    return resume.skills.map((g) => {
      const part = ids.slice(at, at + g.skills.length);
      at += g.skills.length;
      return `${g.category}: ${part.join(", ")}`;
    });
  }
  if (edit.target.field !== "items") return [...ids];
  const name = (id: string) =>
    edit.target.section === "projects"
      ? (resume.projects.find((p) => p.id === id)?.name ?? id)
      : (resume.skills.find((g) => g.id === id)?.category ?? id);
  return ids.map(name);
}

/**
 * A reorder proposal's "What to improve" (computed in code, never by the AI):
 * the current order and the new one as numbered lists, moved items in bold.
 * Nothing is reworded, added or removed by a reorder.
 */
export function ReorderLists({ now, after }: { now: readonly string[]; after: readonly string[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {[
        { title: "Now", list: now },
        { title: "After", list: after },
      ].map(({ title, list }) => (
        <div key={title} className="rounded-lg bg-muted px-3 py-2">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{title}</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {list.map((item, i) => (
              <li key={`${i}-${item}`} className={cn("break-words", title === "After" && item !== now[i] && "font-semibold")}>
                {item}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/**
 * A "Use the job's wording" card's "What to improve" (code-made): each skill
 * as the resume writes it and as the job does. Same skills, new spelling.
 */
export function RenameList({ before, after }: { before: readonly string[]; after: readonly string[] }) {
  return (
    <ul className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2">
      {before.map((from, i) => (
        <li key={`${i}-${from}`} className="break-words">
          {from} <span aria-hidden>→</span>
          <span className="sr-only">becomes</span> <span className="font-semibold">{after[i]}</span>
        </li>
      ))}
    </ul>
  );
}
