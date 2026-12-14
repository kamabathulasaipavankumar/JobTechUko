import type { DropReason, ProposalsDebug } from "@jobtechuko/shared";

const REASON: Record<DropReason, string> = {
  neverInventNumber: "never-invent: number",
  neverInventTerm: "never-invent: term",
  unverifiedClaim: "unverified praise",
  unverifiedOutcome: "unverified outcome",
  neverDrop: "never-drop",
  invalidTarget: "invalid target",
  addedItem: "added item",
  badRewrite: "one-word rewrite",
  toolNotInEntry: "tool not in this entry",
  ownershipInflated: "ownership inflated",
  tenseChanged: "tense changed",
  activityChanged: "activity changed",
  jdSkillNotInResume: "JD skill not in resume",
  jdStuffing: "JD keyword stuffing",
  jdResponsibility: "JD responsibility, not in resume",
  duplicate: "duplicate",
  overLimit: "over the limit",
};

/**
 * DEV SERVER ONLY: the proposals the tailoring filter removed, with EVERY
 * check that fails on each (the first is the one counted) and its terms, to
 * spot false rejections. The route sends the list only when NODE_ENV isn't
 * "production", so this never renders for students.
 */
export function FilteredDebug({ debug }: { debug: ProposalsDebug | null }) {
  if (!debug || (debug.rejected.length === 0 && debug.wireDropped === 0)) return null;
  return (
    <details className="rounded-xl border border-dashed p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        Filtered proposals (dev only): {debug.rejected.length}
        {debug.wireDropped > 0 ? ` + ${debug.wireDropped} unusable as returned` : ""}
      </summary>
      <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5">
        {debug.rejected.map((r, i) => (
          <li key={i} className="break-words">
            {r.round === 2 ? <p className="text-muted-foreground">Repair round, rejected again</p> : null}
            {(r.checks.length > 0 ? r.checks : [{ reason: r.reason, terms: r.terms }]).map((c) => (
              <p key={c.reason}>
                <span className="font-semibold">{REASON[c.reason]}</span>
                {c.terms.length > 0 ? <> · {c.terms.join(", ")}</> : null}
              </p>
            ))}
            <p className="text-muted-foreground">
              {r.op} {r.target.section}
              {r.target.itemId ? `:${r.target.itemId}` : ""}.{r.target.field}
              {r.target.index !== undefined ? `[${r.target.index}]` : ""}
            </p>
            {r.before ? <p className="text-muted-foreground">Before: {r.before}</p> : null}
            {r.after ? <p>After: {r.after}</p> : null}
          </li>
        ))}
      </ol>
    </details>
  );
}
