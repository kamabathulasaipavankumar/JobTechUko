"use client";

import {
  pruneImportDisplay,
  chooseTemplate,
  layoutMessage,
  ORIGINAL_TEMPLATE,
  RESUME_TITLE_MAX,
  isSectionEmpty,
  type ImportResult,
  type ImportWarning,
  type Resume,
  type TemplateChoice,
} from "@jobtechuko/shared";
import { getResumeSpec, ResumeTemplate } from "@jobtechuko/templates";
import { useResumeFont } from "@/components/resume/resume-font";
import { ScaledPage } from "@/components/resume/scaled-page";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, LoaderCircleIcon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useId, useMemo, useRef, useState, useTransition } from "react";
import { createImportedResume } from "@/app/(app)/resume/import/actions";
import { SectionForms, useSectionHandlers } from "@/components/editor/section-forms/section-forms";
import {
  SectionRegistryProvider,
  ValidateOnMountProvider,
  createSectionRegistry,
} from "@/components/editor/section-registry";
import { EDITOR_SECTIONS, SECTION_INTRO, getEditorSection, type EditorSectionKey } from "@/components/editor/sections";
import { TemplatePicker } from "@/components/editor/template-picker";
import { PageHeader } from "@/components/layout/page-header";
import {
  AppDialog, AppDialogBody,
  AlertDialogCancel,
  AlertDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const defaultTitle = (resume: Resume) => {
  const first = resume.personal.fullName.trim().split(/\s+/)[0];
  return first ? `${first}'s resume`.slice(0, RESUME_TITLE_MAX) : "Imported resume";
};

/**
 * The import review screen. Every section is shown with the editor's own forms
 * (seeded from the parsed result), with every invalid field highlighted at once
 * (ValidateOnMountProvider). The student fixes, removes or adds entries, picks a
 * title and template, and "Create resume" saves it as a NEW resume. Nothing is
 * saved before that; Cancel discards it (the import already counted).
 */
export function ImportReview({
  result,
  onDone,
  onRestore,
}: {
  result: ImportResult;
  /** Clear the kept draft (created or discarded). */
  onDone: (reason: "create" | "discard") => void;
  /** Keep the draft again (creating failed). */
  onRestore: () => void;
}) {
  const router = useRouter();
  const initial = result.resume;
  const docRef = useRef<Resume>(initial);
  const [doc, setDoc] = useState<Resume>(initial);
  const [invalid, setInvalid] = useState<ReadonlySet<EditorSectionKey>>(new Set());
  const registry = useMemo(() => createSectionRegistry(), []);
  const [title, setTitle] = useState(() => defaultTitle(initial));
  // An import with a detected layout starts on "Your original layout".
  const [template, setTemplate] = useState<TemplateChoice>(
    initial.meta.style?.originalLayout ? ORIGINAL_TEMPLATE : initial.meta.templateId,
  );
  const layoutNote = layoutMessage({ hasProfile: !!initial.meta.style?.originalLayout, reason: result.layoutSkipReason });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const titleId = useId();
  const statusId = useId();

  const update = useCallback((patch: Partial<Resume>) => {
    const next = pruneImportDisplay({ ...docRef.current, ...patch });
    docRef.current = next;
    setDoc(next);
  }, []);
  const setValidity = useCallback((key: EditorSectionKey, valid: boolean) => {
    setInvalid((prev) => {
      if (valid === !prev.has(key)) return prev;
      const next = new Set(prev);
      if (valid) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);
  const handlers = useSectionHandlers(update, setValidity);

  const invalidLabels = EDITOR_SECTIONS.filter((s) => invalid.has(s.key)).map((s) => s.label);
  const titleError = title.trim().length === 0 ? "Give your resume a title." : null;
  const canCreate = invalid.size === 0 && !titleError && !pending;

  function goToSection(key: EditorSectionKey) {
    const heading = document.getElementById(`review-${key}-heading`);
    const details = heading?.closest("details");
    if (details) details.open = true;
    heading?.scrollIntoView({ block: "start", behavior: "auto" });
    heading?.focus({ preventScroll: true });
  }

  function create() {
    if (!canCreate) return;
    // Read every form's latest values (no keystroke is lost), as the editor does.
    let data = docRef.current;
    for (const section of EDITOR_SECTIONS) {
      const latest = registry.get(section.key)?.read();
      if (latest && !latest.valid) {
        setError(`Fix the highlighted fields in ${section.label} first.`);
        return goToSection(section.key);
      }
      if (latest?.valid) data = { ...data, [section.key]: latest.value } as Resume;
    }
    setError(null);
    onDone("create");
    startTransition(async () => {
      const outcome = await createImportedResume({ usageId: result.usageId, title: title.trim(), template, data: pruneImportDisplay(data) }, new URLSearchParams(window.location.search).get("tracked") ?? undefined);
      // Success redirects to the editor; we only get here on failure.
      if (outcome && !outcome.ok) {
        onRestore();
        setError(outcome.error);
      }
    });
  }

  const preview = useMemo(() => ({ ...doc, meta: chooseTemplate(doc.meta, template) }), [doc, template]);
  useResumeFont(getResumeSpec(preview).font.family);

  const card = (key: EditorSectionKey, form: React.ReactNode) => {
    const section = getEditorSection(key);
    const Icon = section.icon;
    const bad = invalid.has(key);
    const empty = key !== "personal" && isSectionEmpty(initial, key);
    const heading = (
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <Icon className="size-5 shrink-0 text-primary" aria-hidden />
        <h2
          id={`review-${key}-heading`}
          tabIndex={-1}
          className="min-w-0 truncate font-heading text-lg font-semibold outline-none"
        >
          {section.label}
        </h2>
        {bad ? (
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-sm font-medium text-destructive">
            <CircleAlertIcon className="size-4" aria-hidden />
            Needs fixing
          </span>
        ) : empty ? (
          <span className="ml-auto shrink-0 text-sm text-muted-foreground">Nothing found</span>
        ) : null}
      </span>
    );
    const body = (
      <div className="flex flex-col gap-4 pt-4">
        <p className="text-sm text-muted-foreground">
          {empty ? "Nothing was found for this section. Add it now, or later in the editor." : SECTION_INTRO[key]}
        </p>
        {form}
      </div>
    );
    return (
      <section
        key={key}
        aria-labelledby={`review-${key}-heading`}
        className={cn("rounded-xl border bg-card p-4 shadow-xs sm:p-6", bad && "border-destructive")}
      >
        {empty && !bad ? (
          // Empty sections fold away, but the form stays mounted.
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {heading}
            </summary>
            {body}
          </details>
        ) : (
          <>
            <div className="flex min-h-11 items-center">{heading}</div>
            {body}
          </>
        )}
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Check your imported resume"
        description="Compare the preview with your original and fix any highlighted fields. Nothing is saved until you create your resume."
      />

      {result.warnings.length > 0 ? <Warnings warnings={result.warnings} onGo={goToSection} /> : null}

      <SectionRegistryProvider value={registry}>
        <ValidateOnMountProvider value>
          <SectionForms initialData={initial} handlers={handlers} wrap={card} />
        </ValidateOnMountProvider>
      </SectionRegistryProvider>

      <section
        aria-labelledby="review-details-heading"
        className="flex flex-col gap-5 rounded-xl border bg-card p-4 shadow-xs sm:p-6"
      >
        <h2 id="review-details-heading" className="font-heading text-lg font-semibold">
          Title and template
        </h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor={titleId}>Resume title</Label>
          <Input
            id={titleId}
            value={title}
            maxLength={RESUME_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${titleId}-error` : undefined}
          />
          {titleError ? (
            <p id={`${titleId}-error`} className="text-sm font-medium text-destructive">
              {titleError}
            </p>
          ) : null}
        </div>
        {layoutNote ? (
          <div
            className={cn(
              "flex gap-3 rounded-lg border p-3 text-sm",
              layoutNote.tone === "detected" ? "border-success/40" : "bg-muted/50",
            )}
          >
            {layoutNote.tone === "detected" ? (
              <CircleCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            )}
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{layoutNote.title}</p>
              <p className="text-muted-foreground">{layoutNote.body}</p>
            </div>
          </div>
        ) : null}
        <div className="grid min-w-0 gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="min-w-0 max-md:max-h-80 max-md:overflow-y-auto p-1">
            <TemplatePicker value={template} onChange={setTemplate} resume={doc} />
          </div>
          <div className="min-w-0 self-start md:sticky md:top-4">
            <h3 className="mb-2 text-sm font-semibold">Your preview</h3>
            <ScaledPage pageClassName="rounded-lg border">
              <ResumeTemplate resume={preview} embedded />
            </ScaledPage>
          </div>
        </div>
      </section>

      {/* Sticky action bar: the one primary action, with the reason it's disabled. */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur supports-backdrop-filter:bg-background/80 sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p id={statusId} className="text-sm" role="status" aria-live="polite">
            {error ? (
              <span className="font-medium text-destructive">{error}</span>
            ) : invalidLabels.length ? (
              <span className="font-medium text-destructive">Fix the highlighted fields in {invalidLabels.join(", ")}.</span>
            ) : (
              <span className="text-muted-foreground">Looks good. You can change anything later in the editor.</span>
            )}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="ghost" onClick={() => setConfirmCancel(true)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={create} disabled={!canCreate} aria-describedby={statusId}>
              {pending ? (
                <LoaderCircleIcon data-icon="inline-start" className="animate-spin motion-reduce:animate-none" aria-hidden />
              ) : null}
              {pending ? "Creating…" : "Create resume"}
            </Button>
          </div>
        </div>
      </div>

      <AppDialog alert size="sm" open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AppDialogHeader>
          <AlertDialogTitle>Discard this import?</AlertDialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <AlertDialogDescription>
            Nothing will be saved. This import still counts toward this month&apos;s imports.
          </AlertDialogDescription>
        </AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              onDone("discard");
              router.push("/dashboard");
            }}
          >
            Discard
          </Button>
        </AppDialogFooter>
      </AppDialog>
    </div>
  );
}

function Warnings({ warnings, onGo }: { warnings: ImportWarning[]; onGo: (key: EditorSectionKey) => void }) {
  return (
    <section
      aria-labelledby="review-warnings-heading"
      className="flex flex-col gap-3 rounded-xl border border-input bg-muted p-4"
    >
      <h2 id="review-warnings-heading" className="flex items-center gap-2 font-heading text-base font-semibold">
        <TriangleAlertIcon className="size-5 shrink-0" aria-hidden />
        Please check
      </h2>
      <ul className="flex flex-col gap-2 text-sm">
        {warnings.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{w.message}</span>
            {w.section ? (
              <Button variant="link" className="h-auto min-h-11 px-0 sm:min-h-0" onClick={() => onGo(w.section!)}>
                Go to {getEditorSection(w.section).label}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
