"use client";

import {
  cleanUserLine,
  findPlaceholders,
  fitsSkillsList,
  hasPlaceholder,
  type JobExtraction,
  knowSuggestions,
  type Resume,
  termAlternatives,
  USER_LINE_MAX_CHARS,
  USER_SKILL_LEVEL_LABEL,
  USER_SKILL_LEVELS,
  type UserSkill,
} from "@jobtechuko/shared";
import { ChevronDownIcon, PlusIcon } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { SELECT_CLASS } from "@/components/editor/fields/field-utils";
import { Button } from "@/components/ui/button";
import { AlertDialogTitle, AlertDialogDescription, AppDialog, AppDialogBody, DialogDescription, AppDialogFooter, AppDialogHeader, DialogTitle } from "@/components/ui/app-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SKILLS_ONLY = "";
const LEVEL_HINT = Object.freeze({
  familiar: "You’ve tried it in a course or small project.",
  working: "You’ve used it in a job, internship or project.",
});

/** Where the student used it: Skills only, or one of their internships, jobs or projects. */
function entryOptions(resume: Resume): Array<{ value: string; label: string }> {
  return [
    ...resume.experience.map((e) => ({ value: `experience:${e.id}`, label: `${e.role} at ${e.organization}` })),
    ...resume.projects.map((p) => ({ value: `projects:${p.id}`, label: `Project: ${p.name}` })),
  ];
}

/**
 * "I know this" on a Missing skill (tailoring only). The student says how
 * well they know it and where they used it. A JD term with alternatives
 * ("React / Angular") asks which one: only that one is added, never the list.
 * The skill goes in the Skills group that fits it (`skillGroupFor`); "Mark as
 * basic knowledge" (on by default for Familiar) adds " (basic)" after it.
 * With an entry, a short line in
 * their own words is required. Their text is used as written (spacing, first
 * capital and final full stop only: cleanUserLine), never rewritten by the AI.
 * "Also add to my base resume" (off by default) writes it to the base too,
 * through the editor's normal edit pipeline (one undo step).
 *
 * With an entry, "Start from a draft" offers 2-3 lines made from templates
 * (`knowSuggestions`: the skill, that entry and the level; recomputed when
 * either changes). A draft only fills the textarea, with its one
 * "[which feature]" selected; over the student's own words it asks first
 * ("Replace what you wrote?": Replace / Keep mine). Add stays disabled until
 * no [ … ] is left.
 */
export function KnowSkillDialog({
  term,
  resume,
  extraction,
  onClose,
  onAdd,
}: {
  /** The JD term, or null when closed. */
  term: string | null;
  resume: Resume;
  /** The matched job: its other terms and duties never appear in a draft. */
  extraction?: JobExtraction | null;
  onClose: () => void;
  onAdd: (skill: UserSkill, alsoBase: boolean) => void;
}) {
  return (
    <AppDialog size="lg" open={term !== null} onOpenChange={(open) => !open && onClose()}>
      {term !== null ? (
        <KnowSkillForm
          key={term}
          term={term}
          resume={resume}
          extraction={extraction ?? null}
          onClose={onClose}
          onAdd={onAdd}
        />
      ) : null}
    </AppDialog>
  );
}

function KnowSkillForm({
  term,
  resume,
  extraction,
  onClose,
  onAdd,
}: {
  term: string;
  resume: Resume;
  extraction: JobExtraction | null;
  onClose: () => void;
  onAdd: (skill: UserSkill, alsoBase: boolean) => void;
}) {
  const ids = useId();
  const entries = entryOptions(resume);
  const alternatives = termAlternatives(term).map((a) => a.trim());
  const choose = alternatives.length > 1;
  const [pick, setPick] = useState<string | null>(choose ? null : term.trim());
  const [pickError, setPickError] = useState(false);
  const [level, setLevel] = useState<UserSkill["level"]>("familiar");
  const [basic, setBasic] = useState(true);
  const [whereChoice, setWhere] = useState(SKILLS_ONLY);
  const [line, setLine] = useState("");
  const [alsoBase, setAlsoBase] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Too long for a Skills item (with " (basic)"): it can only go where they used it.
  const longTerm = pick !== null && !fitsSkillsList(pick, basic);
  const where = longTerm && whereChoice === SKILLS_ONLY ? (entries[0]?.value ?? SKILLS_ONLY) : whereChoice;
  const needsLine = where !== SKILLS_ONLY;
  const lineId = `${ids}-line`;
  const errorId = `${ids}-line-error`;
  const pickName = `${ids}-pick`;
  const blankId = `${lineId}-blank`;
  const blank = needsLine ? findPlaceholders(line)[0] : undefined;

  // Cached per (entry, skill, level) inside knowSuggestions.
  const [draftSection, draftItem] = where.split(":") as ["experience" | "projects", string];
  const drafts =
    needsLine && pick !== null
      ? knowSuggestions({ resume, entry: { section: draftSection, itemId: draftItem }, skill: pick, jobTerm: choose ? term.trim() : undefined, level, extraction })
      : [];

  // After a draft fills the textarea: focus it with the placeholder selected, so typing replaces it.
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [selectAfterFill, setSelectAfterFill] = useState(0);
  useLayoutEffect(() => {
    if (!selectAfterFill) return;
    const el = textareaRef.current;
    const slot = el ? findPlaceholders(el.value)[0] : undefined;
    if (!el) return;
    el.focus();
    if (slot) el.setSelectionRange(slot.start, slot.end);
  }, [selectAfterFill]);

  const applyDraft = (text: string) => {
    setLine(text);
    setError(null);
    setAskReplace(null);
    setSelectAfterFill((n) => n + 1);
  };

  // A draft over the student's own words asks first ("Replace what you wrote?"); an empty box,
  // or one still holding an untouched draft, is filled at once. Dropped when the drafts change.
  const [askReplace, setAskReplace] = useState<string | null>(null);
  const confirming = askReplace !== null && drafts.some((d) => d.text === askReplace) ? askReplace : null;
  const keepMineRef = useRef<HTMLButtonElement>(null);
  const chooseDraft = (text: string) => {
    if (line.trim() === "" || drafts.some((d) => d.text === line)) applyDraft(text);
    else setAskReplace(text);
  };
  const keepMine = () => {
    setAskReplace(null);
    textareaRef.current?.focus();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pick === null) {
      setPickError(true);
      document.querySelector<HTMLInputElement>(`input[name="${CSS.escape(pickName)}"]`)?.focus();
      return;
    }
    if (needsLine) {
      if (hasPlaceholder(line)) {
        setError(`Replace ${findPlaceholders(line)[0]!.token} with what you did.`);
        document.getElementById(lineId)?.focus();
        return;
      }
      const clean = cleanUserLine(line);
      if (clean.length < 4) {
        setError("Say in a few words what you did with it.");
        document.getElementById(lineId)?.focus();
        return;
      }
      if (clean.length > USER_LINE_MAX_CHARS) {
        setError(`Keep it under ${USER_LINE_MAX_CHARS} characters.`);
        document.getElementById(lineId)?.focus();
        return;
      }
    }
    const [section, itemId] = where.split(":") as ["experience" | "projects", string];
    onAdd(
      {
        id: `u${Date.now().toString(36)}`.slice(0, 20),
        term: pick,
        level,
        basic,
        ...(choose ? { jobTerm: term.trim() } : {}),
        entry: needsLine ? { section, itemId, line: line.trim() } : null,
      },
      alsoBase,
    );
  };

  return (
    <form onSubmit={submit} noValidate className="contents">
      <AppDialogHeader className="gap-1 border-b pb-3 sm:px-2 sm:pt-1 sm:pb-4">
        <DialogTitle className="text-xl leading-7 font-bold tracking-tight">I know {term}</DialogTitle>
        <DialogDescription>Only add skills you can answer interview questions about.</DialogDescription>
      </AppDialogHeader>
      <AppDialogBody className="-mx-1 gap-3 px-1 py-1 [scrollbar-gutter:auto] sm:mx-0 sm:gap-4 sm:px-2">
        {choose ? (
          <fieldset className="flex flex-col gap-2" aria-describedby={pickError ? `${ids}-pick-error` : undefined}>
            <legend className="mb-2 text-sm font-semibold">Which one do you know?</legend>
            <div className="flex flex-wrap gap-2">
              {alternatives.map((alt) => (
                <label key={alt} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-checked:border-primary">
                  <input
                    type="radio"
                    name={pickName}
                    value={alt}
                    checked={pick === alt}
                    onChange={() => {
                      setPick(alt);
                      setPickError(false);
                    }}
                    className="size-4 accent-primary"
                  />
                  {alt}
                </label>
              ))}
            </div>
            {pickError ? (
              <p id={`${ids}-pick-error`} className="text-sm text-destructive" role="alert">
                Pick the one you know. Only that one is added.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Only the one you pick is added. Add another one separately if you know it too.</p>
            )}
          </fieldset>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">How well do you know it?</legend>
          {USER_SKILL_LEVELS.map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors hover:bg-muted/50 has-checked:border-primary has-checked:bg-primary/5">
              <input
                type="radio"
                name={`${ids}-level`}
                value={value}
                checked={level === value}
                onChange={() => {
                  setLevel(value);
                  setBasic(value === "familiar");
                }}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">{USER_SKILL_LEVEL_LABEL[value]}</span>
                <span className="text-xs leading-[1.125rem] text-muted-foreground">{LEVEL_HINT[value]}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 text-sm">
          <input type="checkbox" checked={basic} onChange={(e) => setBasic(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
          <span className="flex flex-col">
            Mark as basic knowledge
            <span className="text-xs text-muted-foreground">
              {basic ? "Appears" : "Would appear"} as “{pick ?? "it"} (basic)” in Skills.
            </span>
          </span>
        </label>

        <div className="flex flex-col gap-2">
          <Label className="font-semibold" htmlFor={`${ids}-where`}>Where did you use it?</Label>
          <div className="relative">
            <select
              id={`${ids}-where`}
              className={`${SELECT_CLASS} min-h-11`}
              value={where}
              onChange={(e) => {
                setWhere(e.target.value);
                setError(null);
              }}
            >
              {longTerm ? null : <option value={SKILLS_ONLY}>Skills only</option>}
              {entries.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          </div>
          {longTerm ? <p className="text-xs text-muted-foreground">This name is too long for the Skills list, so it goes where you used it.</p> : null}
        </div>

        {needsLine ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={lineId}>What did you do with it?</Label>
            {drafts.length > 0 ? (
              <div role="group" aria-labelledby={`${ids}-drafts`} className="flex flex-col gap-2">
                <p id={`${ids}-drafts`} className="text-xs text-muted-foreground">
                  Start from a draft, then replace the part in [brackets] with what you did:
                </p>
                {drafts.map((d) => (
                  <Button
                    key={d.text}
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 justify-start py-2 text-left text-sm font-normal whitespace-normal"
                    onClick={() => chooseDraft(d.text)}
                  >
                    {d.text}
                  </Button>
                ))}
              </div>
            ) : null}
            <Textarea
              ref={textareaRef}
              id={lineId}
              value={line}
              maxLength={USER_LINE_MAX_CHARS}
              rows={2}
              className="min-h-16"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : blank ? blankId : `${lineId}-hint`}
              onChange={(e) => {
                setLine(e.target.value);
                if (error) setError(null);
              }}
            />
            {error ? (
              <p id={errorId} className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : blank ? (
              <p id={blankId} className="text-xs text-muted-foreground">
                Replace {blank.token} with what you did to add it.
              </p>
            ) : (
              <p id={`${lineId}-hint`} className="text-xs text-muted-foreground">
                Your own words, added as a new line there. We only tidy spacing, the first capital and the full stop.
              </p>
            )}
          </div>
        ) : null}
      </AppDialogBody>
      <AppDialogFooter className="flex-row flex-wrap items-center pt-2 sm:flex-nowrap sm:px-6 sm:pt-4 [&_button]:flex-1 sm:[&_button]:flex-none sm:[&_button]:px-4">
        <label className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-sm sm:mr-auto sm:w-auto">
          <input type="checkbox" checked={alsoBase} onChange={(e) => setAlsoBase(e.target.checked)} className="size-4 shrink-0 accent-primary" />
          Also add to my base resume
        </label>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={(longTerm && entries.length === 0) || blank !== undefined}>
          <PlusIcon aria-hidden />
          Add {pick ?? "it"}
        </Button>
      </AppDialogFooter>
      {confirming && (
        <AppDialog alert size="sm" open onOpenChange={(open) => !open && keepMine()} initialFocus={keepMineRef} finalFocus={textareaRef}>
          <AppDialogHeader>
            <AlertDialogTitle>Replace what you wrote?</AlertDialogTitle>
          </AppDialogHeader>
          <AppDialogBody>
            <AlertDialogDescription>This draft will replace your current text.</AlertDialogDescription>
            <p>{confirming}</p>
          </AppDialogBody>
          <AppDialogFooter>
            <Button ref={keepMineRef} type="button" variant="outline" onClick={keepMine}>
              Keep mine
            </Button>
            <Button type="button" onClick={() => applyDraft(confirming)}>
              Replace
            </Button>
          </AppDialogFooter>
        </AppDialog>
      )}
    </form>
  );
}
