"use client";

import {
  applyResumeEdits,
  scoreResume,
  type AtsTarget,
  type Resume,
  type ResumeEdit,
  type StoredAnalysis,
  type TemplateId,
} from "@resumora/shared";
import { ArrowLeftIcon, DownloadIcon, GaugeIcon, LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { saveResumeData } from "@/app/(app)/resume/[id]/actions";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { downloadResumePdf } from "@/components/resume/download-pdf";
import { Button, buttonVariants } from "@/components/ui/button";
import { AnalysisPanel, type ApplyOutcome } from "./analysis/analysis-panel";
import { BasicsForm } from "./basics-form";
import { ResumePreviewPane } from "./resume-preview-pane";
import { SaveStatus } from "./save-status";
import { SectionNav } from "./section-nav";
import { createSectionRegistry, SectionRegistryProvider } from "./section-registry";
import { TemplatePicker } from "./template-picker";
import { EducationForm } from "./section-forms/education-form";
import { ExperienceForm } from "./section-forms/experience-form";
import { ProjectsForm } from "./section-forms/projects-form";
import {
  CertificationsForm,
  HighlightsForm,
  LanguagesForm,
  SkillsForm,
  SummaryForm,
} from "./section-forms/simple-forms";
import { EDITOR_SECTIONS, getEditorSection, type EditorSectionKey, type EditorView } from "./sections";
import { useAutosave } from "./use-autosave";

const SECTION_INTRO: Record<EditorSectionKey, string> = {
  personal: "Your name, contact details and links. This is the top of your resume.",
  summary: "A short pitch recruiters read first.",
  education: "Most recent first. Include your degree, Class XII and Class X.",
  experience: "Internships, part-time work, freelance and volunteering.",
  projects: "Your strongest proof of skill as a fresher.",
  skills: "Group related skills so they're quick to scan.",
  certifications: "Courses and certifications that support your target role.",
  achievements: "Wins, ranks, scholarships and awards.",
  positionsOfResponsibility: "Leadership roles in clubs, events and college bodies.",
  extracurriculars: "Sports, NSS/NCC, cultural and volunteering activities.",
  languages: "Languages you can work in.",
};

/**
 * Editor shell: holds the full resume document, merges each section's valid
 * changes into it and autosaves the whole document (validated again on the server).
 * All section forms stay mounted (hidden when inactive) so their state survives.
 */
export function ResumeEditor({
  id,
  title,
  initialData,
  initialSection,
  initialView = "edit",
  initialAnalysis = null,
  analysisUsage = null,
  nextReset,
}: {
  id: string;
  title: string;
  initialData: Resume;
  initialSection: EditorSectionKey;
  /** Below xl: Edit / Preview / Analysis tabs. At xl: the form plus Preview or Analysis on the right. */
  initialView?: EditorView;
  /** Latest stored AI analysis (reopening shows it without using quota). */
  initialAnalysis?: StoredAnalysis | null;
  analysisUsage?: { used: number; limit: number } | null;
  /** "YYYY-MM-DD" of the next monthly quota reset (India time). */
  nextReset: string;
}) {
  const [doc, setDoc] = useState<Resume>(initialData);
  const docRef = useRef<Resume>(initialData);
  const [section, setSection] = useState<EditorSectionKey>(initialSection);
  const [view, setView] = useState<EditorView>(initialView);
  // C5: at xl there are no tabs (both panes visible), so no tab/tabpanel roles.
  const isXl = useMediaQuery("(min-width: 80rem)");
  const [invalid, setInvalid] = useState<ReadonlySet<EditorSectionKey>>(new Set());
  const invalidRef = useRef(invalid);
  useEffect(() => {
    invalidRef.current = invalid;
  }, [invalid]);
  // Document -> form path (B1): section forms register read/reset/reveal handles here.
  const registry = useMemo(() => createSectionRegistry(), []);

  const save = useCallback((data: Resume) => saveResumeData(id, data), [id]);
  const autosave = useAutosave(save);
  const { schedule, flush, flushAndWait } = autosave;

  const update = useCallback(
    (patch: Partial<Resume>) => {
      const current = docRef.current;
      const next = { ...current, ...patch };
      // Skip no-op updates (re-validation, normalizers that changed nothing).
      if (JSON.stringify(next) === JSON.stringify(current)) return;
      docRef.current = next;
      setDoc(next);
      schedule(next);
    },
    [schedule],
  );

  const setValidity = useCallback((key: EditorSectionKey, valid: boolean) => {
    setInvalid((prev) => {
      if (valid === !prev.has(key)) return prev;
      const next = new Set(prev);
      if (valid) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Stable per-section callbacks so each form's subscription isn't torn down every render.
  const handlers = useMemo(() => {
    const make = <K extends keyof Resume>(key: K & EditorSectionKey) => ({
      onValidChange: (value: Resume[K]) => update({ [key]: value } as Partial<Resume>),
      onValidityChange: (valid: boolean) => setValidity(key, valid),
    });
    return {
      personal: make("personal"),
      summary: make("summary"),
      education: make("education"),
      experience: make("experience"),
      projects: make("projects"),
      skills: make("skills"),
      certifications: make("certifications"),
      achievements: make("achievements"),
      positionsOfResponsibility: make("positionsOfResponsibility"),
      extracurriculars: make("extracurriculars"),
      languages: make("languages"),
    };
  }, [update, setValidity]);

  const selectSection = useCallback(
    (key: EditorSectionKey) => {
      flush();
      setSection(key);
      syncUrl(key, view);
      document.getElementById("editor-section-heading")?.focus();
    },
    [flush, view],
  );

  const selectView = useCallback(
    (next: EditorView) => {
      setView(next);
      syncUrl(section, next);
    },
    [section],
  );

  /**
   * Applies accepted change proposals (AI analysis now; tailoring and chat later).
   * B1/B8: the change goes through the editor and autosave, never the server.
   * 1. Refuse if a target section has unsaved invalid edits (say which).
   * 2. Flush each target form's latest values into the document, so keystrokes
   *    not yet merged can't be lost.
   * 3. Apply all-or-nothing (stale text, unknown targets and invalid results fail).
   * 4. Update the document (autosave), reset the affected forms, and put focus
   *    back where it was if it was inside one of them.
   */
  const applyEdits = useCallback(
    (edits: ResumeEdit[]): ApplyOutcome => {
      if (edits.length === 0) return { ok: true };
      const keys = [...new Set(edits.map((e) => e.target.section as EditorSectionKey))];
      const blocked = keys.filter((k) => invalidRef.current.has(k));
      if (blocked.length) return { ok: false, kind: "blocked", sections: blocked.map((k) => getEditorSection(k).label) };

      let base = docRef.current;
      for (const key of keys) {
        const latest = registry.get(key)?.read();
        if (latest && !latest.valid) return { ok: false, kind: "blocked", sections: [getEditorSection(key).label] };
        if (latest?.valid) base = { ...base, [key]: latest.value } as Resume;
      }

      const result = applyResumeEdits(base, edits);
      if (!result.ok) {
        const stale = result.failures.some((f) => f.reason === "stale" || f.reason === "not_found");
        return {
          ok: false,
          kind: "failed",
          message: stale ? "This part changed since the suggestion, so it wasn't applied." : "This change couldn't be applied.",
        };
      }

      const activeId = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
      update(Object.fromEntries(keys.map((k) => [k, result.resume[k as keyof Resume]])) as Partial<Resume>);
      for (const key of keys) registry.get(key)?.reset(result.resume[key as keyof Resume]);
      if (activeId) {
        requestAnimationFrame(() => {
          const el = document.getElementById(activeId);
          if (el && el !== document.activeElement) el.focus({ preventScroll: true });
        });
      }
      return { ok: true };
    },
    [registry, update],
  );

  /** "Fix" links from the ATS score: open the section (and Edit below xl), then focus the exact field. */
  const goTo = useCallback(
    (target: AtsTarget) => {
      const key = target.section as EditorSectionKey;
      const nextView: EditorView = isXl ? view : "edit";
      flush();
      flushSync(() => {
        setSection(key);
        setView(nextView);
      });
      syncUrl(key, nextView);
      registry.get(key)?.reveal(target);
    },
    [flush, isXl, registry, view],
  );

  const deferredDoc = useDeferredValue(doc);
  const atsScore = useMemo(() => scoreResume(deferredDoc).score, [deferredDoc]);

  const setTemplate = useCallback(
    (templateId: TemplateId) => update({ meta: { ...docRef.current.meta, templateId } }),
    [update],
  );

  const [downloading, setDownloading] = useState(false);
  const downloadPdf = useCallback(async () => {
    setDownloading(true);
    try {
      // The server renders the saved row, so save the newest changes first.
      if (!(await flushAndWait())) {
        toast.error("Couldn't save your latest changes, so the PDF can't include them. Check your connection and try again.");
        return;
      }
      await downloadResumePdf(id);
      if (invalid.size > 0) {
        toast.info("Downloaded. Sections that need fixing use their last valid version.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't download the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  }, [flushAndWait, id, invalid]);

  const current = getEditorSection(section);
  const invalidLabels = EDITOR_SECTIONS.filter((s) => invalid.has(s.key)).map((s) => s.label);
  const panel = (key: EditorSectionKey, children: React.ReactNode) => (
    <div key={key} hidden={section !== key}>
      {children}
    </div>
  );

  return (
    <>
      {/* Sticky editor bar: keeps the save status visible while scrolling. */}
      <div className="sticky top-16 z-30 -mt-8 mb-6 border-b bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75 sm:-mt-10">
        <PageContainer size="wide" className="flex items-center justify-between gap-3 py-2">
          <Link href="/dashboard" className={buttonVariants({ variant: "ghost", className: "-ml-3 shrink-0" })}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            <span className="hidden sm:inline">Dashboard</span>
            <span className="sr-only sm:hidden">Back to dashboard</span>
          </Link>
          <h1
            className="min-w-0 flex-1 truncate text-center font-heading text-base font-semibold sm:text-left sm:text-lg"
            title={title}
          >
            {title}
          </h1>
          <SaveStatus status={autosave.status} invalidSections={invalidLabels} onRetry={autosave.retry} />
          <Button
            variant="ghost"
            className="shrink-0 px-2.5 tabular-nums"
            aria-label={`ATS score ${atsScore} out of 100. Open analysis`}
            onClick={() => selectView("analysis")}
          >
            <GaugeIcon data-icon="inline-start" aria-hidden />
            <span aria-hidden>
              <span className="hidden sm:inline">ATS </span>
              {atsScore}
            </span>
          </Button>
          <Button
            variant="outline"
            className="shrink-0"
            onClick={downloadPdf}
            disabled={downloading}
          >
            {downloading ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin motion-reduce:animate-none" aria-hidden />
            ) : (
              <DownloadIcon data-icon="inline-start" aria-hidden />
            )}
            <span className="sr-only md:not-sr-only">{downloading ? "Preparing PDF…" : "Download PDF"}</span>
          </Button>
        </PageContainer>
        <PageContainer size="wide" className="pb-2 xl:hidden">
          <ViewTabs view={view} onChange={selectView} />
        </PageContainer>
      </div>

      <PageContainer
        size="wide"
        className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[14rem_minmax(0,1fr)_minmax(22rem,30rem)] xl:gap-8"
      >
        <aside className={cn("lg:sticky lg:top-48 lg:self-start xl:top-36", view !== "edit" && "max-xl:hidden")}>
          <SectionNav resume={doc} active={section} invalid={invalid} onSelect={selectSection} />
        </aside>

        <section
          id="editor-panel-edit"
          role={isXl ? undefined : "tabpanel"}
          aria-labelledby={isXl ? "editor-section-heading" : "editor-tab-edit"}
          className={cn("flex min-w-0 flex-col gap-6 pb-16", view !== "edit" && "max-xl:hidden")}
        >
          <SectionRegistryProvider value={registry}>
          <div className="flex flex-col gap-1">
            <h2
              id="editor-section-heading"
              tabIndex={-1}
              className="font-heading text-2xl font-bold tracking-tight outline-none"
            >
              {current.label}
            </h2>
            <p className="text-muted-foreground">{SECTION_INTRO[section]}</p>
          </div>

          {panel("personal", <BasicsForm defaultValues={initialData.personal} {...handlers.personal} />)}
          {panel("summary", <SummaryForm defaultValue={initialData.summary} {...handlers.summary} />)}
          {panel("education", <EducationForm defaultItems={initialData.education} {...handlers.education} />)}
          {panel("experience", <ExperienceForm defaultItems={initialData.experience} {...handlers.experience} />)}
          {panel("projects", <ProjectsForm defaultItems={initialData.projects} {...handlers.projects} />)}
          {panel("skills", <SkillsForm defaultItems={initialData.skills} {...handlers.skills} />)}
          {panel(
            "certifications",
            <CertificationsForm defaultItems={initialData.certifications} {...handlers.certifications} />,
          )}
          {panel(
            "achievements",
            <HighlightsForm kind="achievements" defaultItems={initialData.achievements} {...handlers.achievements} />,
          )}
          {panel(
            "positionsOfResponsibility",
            <HighlightsForm
              kind="positionsOfResponsibility"
              defaultItems={initialData.positionsOfResponsibility}
              {...handlers.positionsOfResponsibility}
            />,
          )}
          {panel(
            "extracurriculars",
            <HighlightsForm
              kind="extracurriculars"
              defaultItems={initialData.extracurriculars}
              {...handlers.extracurriculars}
            />,
          )}
          {panel("languages", <LanguagesForm defaultItems={initialData.languages} {...handlers.languages} />)}

          {!current.ready ? (
            <EmptyState icon={current.icon} title={`${current.label} editing is coming soon`} />
          ) : null}
          </SectionRegistryProvider>
        </section>

        {/* One preview instance: the right column at xl (unless Analysis is open), the "Preview" tab below xl. */}
        <div
          id="editor-panel-preview"
          role="tabpanel"
          aria-labelledby={isXl ? "editor-side-tab-preview" : "editor-tab-preview"}
          className={cn(
            "min-w-0 pb-16 xl:sticky xl:top-36 xl:max-h-[calc(100dvh-10rem)] xl:self-start xl:overflow-y-auto xl:pb-4 xl:[scrollbar-gutter:stable]",
            view === "preview" ? "block lg:col-span-2 xl:col-span-1" : "hidden",
            view === "analysis" ? "xl:hidden" : "xl:block",
          )}
        >
          {isXl ? <SideTabs view={view} onChange={selectView} /> : null}
          <ResumePreviewPane
            resume={doc}
            className="mx-auto w-full max-w-[40rem] xl:max-w-none"
            actions={<TemplatePicker resume={doc} value={doc.meta.templateId} onChange={setTemplate} />}
          />
        </div>

        {/* Analysis: the "Analysis" tab below xl; replaces the preview in the right column at xl. */}
        <div
          id="editor-panel-analysis"
          role="tabpanel"
          aria-labelledby={isXl ? "editor-side-tab-analysis" : "editor-tab-analysis"}
          className={cn(
            "min-w-0 pb-16 xl:sticky xl:top-36 xl:max-h-[calc(100dvh-10rem)] xl:self-start xl:overflow-y-auto xl:pb-4 xl:[scrollbar-gutter:stable]",
            view === "analysis" ? "block lg:col-span-2 xl:col-span-1" : "hidden",
          )}
        >
          {isXl ? <SideTabs view={view} onChange={selectView} /> : null}
          <div className="mx-auto w-full max-w-[40rem] xl:max-w-none">
            <AnalysisPanel
              resumeId={id}
              doc={doc}
              invalid={invalid}
              initialAnalysis={initialAnalysis}
              analysisUsage={analysisUsage}
              nextReset={nextReset}
              flushAndWait={flushAndWait}
              applyEdits={applyEdits}
              goTo={goTo}
            />
          </div>
        </div>
      </PageContainer>
    </>
  );
}

/** Shallow URL update (?section=…&view=…): deep-linkable, no server round trip, form state kept. */
function syncUrl(section: EditorSectionKey, view: EditorView) {
  const params = new URLSearchParams();
  if (section !== "personal") params.set("section", section);
  if (view !== "edit") params.set("view", view);
  const query = params.toString();
  window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
}

/** Edit / Preview / Analysis switch shown below xl (at xl the form is always visible). */
function ViewTabs({ view, onChange }: { view: EditorView; onChange: (view: EditorView) => void }) {
  return (
    <TabList
      label="Editor view"
      idPrefix="editor-tab-"
      value={view}
      onChange={onChange}
      tabs={[
        { value: "edit", label: "Edit", panel: "editor-panel-edit" },
        { value: "preview", label: "Preview", panel: "editor-panel-preview" },
        { value: "analysis", label: "Analysis", panel: "editor-panel-analysis" },
      ]}
    />
  );
}

/** Preview / Analysis switch for the right column at xl. */
function SideTabs({ view, onChange }: { view: EditorView; onChange: (view: EditorView) => void }) {
  return (
    <div className="mb-3">
      <TabList
        label="Right panel"
        idPrefix="editor-side-tab-"
        value={view === "analysis" ? "analysis" : "preview"}
        onChange={onChange}
        tabs={[
          { value: "preview", label: "Preview", panel: "editor-panel-preview" },
          { value: "analysis", label: "Analysis", panel: "editor-panel-analysis" },
        ]}
      />
    </div>
  );
}

/** Accessible tab list: arrow keys move between tabs (roving tabindex). */
function TabList({
  label,
  idPrefix,
  value,
  onChange,
  tabs,
}: {
  label: string;
  idPrefix: string;
  value: EditorView;
  onChange: (view: EditorView) => void;
  tabs: { value: EditorView; label: string; panel: string }[];
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("grid gap-1 rounded-xl bg-muted p-1", tabs.length === 3 ? "grid-cols-3" : "grid-cols-2")}
    >
      {tabs.map((tab, index) => {
        const selected = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`${idPrefix}${tab.value}`}
            aria-selected={selected}
            aria-controls={tab.panel}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                const step = e.key === "ArrowRight" ? 1 : -1;
                const next = tabs[(index + step + tabs.length) % tabs.length]!.value;
                onChange(next);
                document.getElementById(`${idPrefix}${next}`)?.focus();
              }
            }}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg px-3 text-sm font-medium",
              selected ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** Media query as state (false on the server and before hydration). */
function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
