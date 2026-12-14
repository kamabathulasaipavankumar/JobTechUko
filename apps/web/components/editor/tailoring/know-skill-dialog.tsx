"use client";

import {
  cleanUserLine,
  fitsSkillsList,
  type Resume,
  USER_LINE_MAX_CHARS,
  USER_SKILL_LEVEL_LABEL,
  USER_SKILL_LEVELS,
  type UserSkill,
} from "@jobtechuko/shared";
import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { SELECT_CLASS } from "@/components/editor/fields/field-utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SKILLS_ONLY = "";
const LEVEL_HINT = Object.freeze({
  familiar: "You've used it a little. It goes in a “Familiar” group in Skills.",
  working: "You've used it for real work. It goes with your other skills.",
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
 * well they know it and where they used it; with an entry, a short line in
 * their own words is required. Their text is used as written (spacing, first
 * capital and final full stop only: cleanUserLine), never rewritten by the AI.
 * "Also add to my base resume" (off by default) writes it to the base too,
 * through the editor's normal edit pipeline (one undo step).
 */
export function KnowSkillDialog({
  term,
  resume,
  onClose,
  onAdd,
}: {
  /** The JD term, or null when closed. */
  term: string | null;
  resume: Resume;
  onClose: () => void;
  onAdd: (skill: UserSkill, alsoBase: boolean) => void;
}) {
  return (
    <Dialog open={term !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {term !== null ? <KnowSkillForm key={term} term={term} resume={resume} onClose={onClose} onAdd={onAdd} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function KnowSkillForm({
  term,
  resume,
  onClose,
  onAdd,
}: {
  term: string;
  resume: Resume;
  onClose: () => void;
  onAdd: (skill: UserSkill, alsoBase: boolean) => void;
}) {
  const ids = useId();
  const entries = entryOptions(resume);
  const longTerm = !fitsSkillsList(term);
  const [level, setLevel] = useState<UserSkill["level"]>("familiar");
  const [where, setWhere] = useState(longTerm && entries[0] ? entries[0].value : SKILLS_ONLY);
  const [line, setLine] = useState("");
  const [alsoBase, setAlsoBase] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsLine = where !== SKILLS_ONLY;
  const lineId = `${ids}-line`;
  const errorId = `${ids}-line-error`;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (needsLine) {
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
        term: term.trim(),
        level,
        entry: needsLine ? { section, itemId, line: line.trim() } : null,
      },
      alsoBase,
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>I know {term}</DialogTitle>
        <DialogDescription>Only add skills you can answer interview questions about.</DialogDescription>
      </DialogHeader>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">How well do you know it?</legend>
        {USER_SKILL_LEVELS.map((value) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 has-checked:border-primary">
            <input
              type="radio"
              name={`${ids}-level`}
              value={value}
              checked={level === value}
              onChange={() => setLevel(value)}
              className="mt-1 size-4 accent-primary"
            />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{USER_SKILL_LEVEL_LABEL[value]}</span>
              <span className="text-xs text-muted-foreground">{LEVEL_HINT[value]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${ids}-where`}>Where did you use it?</Label>
        <div className="relative">
          <select
            id={`${ids}-where`}
            className={SELECT_CLASS}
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
          <Textarea
            id={lineId}
            value={line}
            maxLength={USER_LINE_MAX_CHARS}
            rows={2}
            className="min-h-16"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : `${lineId}-hint`}
            onChange={(e) => {
              setLine(e.target.value);
              if (error) setError(null);
            }}
          />
          {error ? (
            <p id={errorId} className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : (
            <p id={`${lineId}-hint`} className="text-xs text-muted-foreground">
              Your own words, added as a new line there. We only tidy spacing, the first capital and the full stop.
            </p>
          )}
        </div>
      ) : null}

      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={alsoBase} onChange={(e) => setAlsoBase(e.target.checked)} className="size-4 accent-primary" />
        Also add to my base resume
      </label>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Add {term}</Button>
      </DialogFooter>
    </form>
  );
}
