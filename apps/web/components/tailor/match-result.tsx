import {
  experienceLine,
  jobLine,
  type JobMatch,
  MATCH_BAND_LABEL,
  matchBand,
  type MatchedTerm,
  type TermGain,
} from "@jobtechuko/shared";
import { CircleCheckIcon, CircleDashedIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { ScoreRing } from "@/components/editor/analysis/score-ring";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GROUP_LABEL: Record<MatchedTerm["group"], string> = { mustHave: "Must-have", keyword: "Keyword", niceToHave: "Nice to have" };
const VIA_LABEL: Record<TermGain["via"], string> = {
  headline: "Added to headline",
  summary: "Added to summary",
  skills: "Added to skills",
  elsewhere: "Added",
};

/** "Skills, Project: Library API and 2 more" */
function where(term: MatchedTerm): string {
  const labels = [...new Set(term.places.map((p) => p.label))];
  return labels.length <= 2 ? labels.join(", ") : `${labels.slice(0, 2).join(", ")} and ${labels.length - 2} more`;
}

/**
 * The match between a resume and a job, computed in code (matchJob): the
 * score (or why there is none), what the resume already shows ("You have"),
 * what it doesn't ("Missing", must-haves first), nice-to-haves and soft skills
 * (never scored). Icons and words carry every state, never colour alone. The
 * score line is a polite live region, so a change is announced once.
 *
 * Used in the editor's Tailoring mode (a base resume's tailoring and a
 * tailored copy's view). Nothing here adds a skill: "Add it yourself" opens the
 * editor where the student can add one they really have.
 */
export function MatchResult({
  match,
  before,
  gains = [],
  job,
  headingLevel = 2,
  addHref,
  onAdd,
  hideScore = false,
  onKnow,
  addedByYou,
  className,
  children,
}: {
  match: JobMatch;
  /** The base's match, when this is a tailored version (shows "Up from 54"). */
  before?: JobMatch;
  /** Terms that gained credit from accepted changes ("Added to summary"). */
  gains?: readonly TermGain[];
  job: { title: string; company: string | null };
  headingLevel?: 2 | 3;
  /** Where "Add it yourself" goes (the editor's Skills section); hidden when absent. */
  addHref?: string;
  /** Instead of a link: opens the Skills section in place (the editor's Tailoring mode). */
  onAdd?: () => void;
  /** The lists only, under a heading: the Tailoring mode's own card shows the score. */
  hideScore?: boolean;
  /** "I know this" on each missing term (a base resume's tailoring): the student adds it in their own words. */
  onKnow?: (term: string) => void;
  /** Keys of terms the student added ("Added by you"). */
  addedByYou?: ReadonlySet<string>;
  className?: string;
  /** Actions under the result. */
  children?: ReactNode;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const Sub = headingLevel === 2 ? "h3" : "h4";
  const main = match.terms.filter((t) => t.group !== "niceToHave");
  const have = main.filter((t) => t.credit > 0);
  const missing = main.filter((t) => t.credit === 0);
  const nice = match.terms.filter((t) => t.group === "niceToHave");
  const gainOf = new Map(gains.map((g) => [g.key, g]));
  const headingId = useId();
  const alsoId = useId();

  return (
    <section aria-labelledby={headingId} className={cn("flex flex-col gap-5 rounded-xl border bg-card p-4 shadow-sm sm:p-6", className)}>
      {hideScore ? (
        <Heading id={headingId} className="sr-only">
          What this job asks for
        </Heading>
      ) : (
      <div className="flex items-center gap-4">
        {match.score !== null ? (
          <ScoreRing
            score={match.score}
            band={matchBand(match.score)}
            label={MATCH_BAND_LABEL[matchBand(match.score)]}
            labelBelow
            className="size-20 sm:size-24"
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <Heading id={headingId} className="font-heading text-lg font-bold">
            Match score
          </Heading>
          <p className="text-sm break-words text-muted-foreground">
            {jobLine(job)}
          </p>
          <p className="text-sm" aria-live="polite" aria-atomic="true">
            {match.score === null ? (
              <>
                <span className="font-semibold">Not enough technical terms to score.</span> This job names fewer than 3 skills or tools,
                so a score wouldn&apos;t mean much. The lists below still help.
              </>
            ) : before && before.score !== null && before.score !== match.score ? (
              <>
                <span className="sr-only">Match score {match.score} out of 100, </span>
                {match.score > before.score ? "up" : "down"} from {before.score} in your base resume.
              </>
            ) : (
              <>
                <span className="sr-only">Match score {match.score} out of 100. </span>
                How much of what this job asks for your resume already shows.
              </>
            )}
          </p>
        </div>
      </div>
      )}

      <div className={cn("grid gap-5", hideScore ? "xl:grid-cols-2" : "sm:grid-cols-2")}>
        <TermList Sub={Sub} title="You have" count={have.length} empty="None of this job's skills appear in your resume yet.">
          {have.map((t) => (
            <TermRow
              key={t.key}
              state="have"
              term={t.term}
              badge={addedByYou?.has(t.key) ? "Added by you" : gainOf.has(t.key) ? VIA_LABEL[gainOf.get(t.key)!.via] : null}
            >
              {where(t)}
              {t.credit < 1 ? " (not in Skills, headline or summary yet)" : ""}
            </TermRow>
          ))}
        </TermList>
        <TermList
          Sub={Sub}
          title="Missing"
          count={missing.length}
          empty="Your resume shows every skill this job asks for."
          note={
            missing.length > 0 ? (
              <>
                <p>
                  We never add a skill for you.{" "}
                  {onKnow ? "If you really have one, choose I know this and say where you used it." : "If you really have one of these, add it yourself where you used it."}
                </p>
                {onKnow ? null : onAdd ? (
                  <div className="mt-2">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={onAdd}>
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      Add it yourself
                    </Button>
                  </div>
                ) : addHref ? (
                  <div className="mt-2">
                    <Link href={addHref} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full sm:w-auto")}>
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      Add it yourself
                    </Link>
                  </div>
                ) : null}
              </>
            ) : null
          }
        >
          {missing.map((t) => (
            <TermRow key={t.key} state="missing" term={t.term} action={onKnow ? <KnowButton term={t.term} onKnow={onKnow} /> : null}>
              {GROUP_LABEL[t.group]}
            </TermRow>
          ))}
        </TermList>
      </div>

      {nice.length > 0 ? (
        <TermList Sub={Sub} title="Nice to have" count={nice.length}>
          {nice.map((t) => (
            <TermRow
              key={t.key}
              state={t.credit > 0 ? "have" : "missing"}
              term={t.term}
              badge={t.credit > 0 && addedByYou?.has(t.key) ? "Added by you" : null}
              action={t.credit === 0 && onKnow ? <KnowButton term={t.term} onKnow={onKnow} /> : null}
            >
              {t.credit > 0 ? where(t) : "Not in your resume"}
            </TermRow>
          ))}
        </TermList>
      ) : null}

      {match.duties?.length > 0 && (
        <div className="flex flex-col gap-2">
          <Sub className="text-sm font-semibold">Experience the job asks for</Sub>
          <p className="text-sm text-muted-foreground">If you’ve done this work, describe it in a bullet. These hints don’t affect your score.</p>
          <ul className="list-disc space-y-1 pl-5 text-sm break-words">
            {match.duties.map((duty) => <li key={duty}>{duty}</li>)}
          </ul>
        </div>
      )}

      {match.education && (
        <div className="text-sm">
          <Sub className="font-semibold">Education (not scored)</Sub>
          <p>{match.education.term} · {match.education.met ? "Met" : "Not found in Education"}</p>
        </div>
      )}

      {match.experience?.length > 0 || match.experienceHints?.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Sub className="text-sm font-semibold">Experience (not scored)</Sub>
          <ul className="flex flex-col gap-1.5">
            {match.experienceHints?.map((term) => <li key={term}>{term} · No minimum stated</li>)}
            {match.experience.map((e) => (
              <li key={`${e.minYears}-${e.area ?? ""}`} className="flex items-start gap-2 text-sm">
                {e.met ? (
                  <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                ) : (
                  <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className="min-w-0 break-words">{experienceLine(e)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">From the dates of your work entries. Internships and apprenticeships count half: check each entry’s Type of work in Experience.</p>
        </div>
      ) : null}

      {match.soft.length + (match.generic?.length ?? 0) > 0 ? (
        <div className="flex flex-col gap-2">
          <Sub id={alsoId} className="text-sm font-semibold">
            Also mentioned (not scored)
          </Sub>
          <p className="text-sm text-muted-foreground">
            Other job terms and ways of working. These don’t affect your skill match.
          </p>
          <ul aria-labelledby={alsoId} className="flex flex-col gap-1.5">
            {[...match.soft, ...(match.generic ?? [])].map((s) => {
              const labels = [...new Set(s.places.map((p) => p.label))];
              return (
                <li key={s.term} className="flex items-start gap-2 text-sm">
                  {labels.length > 0 ? (
                    <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  ) : (
                    <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className="min-w-0 break-words">
                    <span className="font-medium">{s.term}</span>
                    <span className="sr-only">: </span>
                    <span className="block text-xs text-muted-foreground">
                      {labels.length === 0
                        ? "Not in your resume"
                        : `In ${labels.length <= 2 ? labels.join(", ") : `${labels.slice(0, 2).join(", ")} and ${labels.length - 2} more`}`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {children}
    </section>
  );
}

function TermList({
  Sub,
  title,
  count,
  empty,
  note,
  children,
}: {
  Sub: "h3" | "h4";
  title: string;
  count: number;
  empty?: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      {/* The list is named by its title only ("Nice to have"), never the count run into it ("Nice to have2"). */}
      <Sub className="flex items-center gap-2 text-sm font-semibold">
        <span id={id}>{title}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{count}</span>
      </Sub>
      {count === 0 && empty ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul aria-labelledby={id} className="flex flex-col gap-1.5">{children}</ul>}
      {note ? <div className="text-sm text-muted-foreground">{note}</div> : null}
    </div>
  );
}

function KnowButton({ term, onKnow }: { term: string; onKnow: (term: string) => void }) {
  return (
    // An explicit name: a visually hidden span is laid out as its own block, so Chrome named the button "I know this : Jest".
    <Button variant="outline" size="sm" className="shrink-0" aria-label={`I know this: ${term}`} onClick={() => onKnow(term)}>
      I know this
    </Button>
  );
}

function TermRow({
  state,
  term,
  badge,
  action,
  children,
}: {
  state: "have" | "missing";
  term: string;
  badge?: string | null;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {state === "have" ? (
        <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      ) : (
        <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="min-w-0 flex-1 break-words">
        <span className="sr-only">{state === "have" ? "You have: " : "Missing: "}</span>
        <span className="font-medium">{term}</span>
        {badge ? (
          <>
            <span className="sr-only">, </span>
            <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{badge}</span>
          </>
        ) : null}
        <span className="sr-only">: </span>
        <span className="block text-xs text-muted-foreground">{children}</span>
      </span>
      {action ? <span className="ml-auto">{action}</span> : null}
    </li>
  );
}
