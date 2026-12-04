"use client";

import { scoreResume, type AtsTarget, type Resume, type StoredAnalysis, type TemplateId } from "@resumora/shared";
import { useCallback, useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { renameResumeTitle, saveResumeData } from "@/app/(app)/resume/[id]/actions";
import { ReportBugDialog, ReportBugTab } from "@/components/feedback/report-bug-dialog";
import { downloadResumePdf } from "@/components/resume/download-pdf";
import { cn } from "@/lib/utils";
import { AnalysisPanel } from "./analysis/analysis-panel";
import { ResumePreviewPane } from "./resume-preview-pane";
import { SaveStatus } from "./save-status";
import { SectionNav } from "./section-nav";
import { SectionRegistryProvider } from "./section-registry";
import { SectionForms, useSectionHandlers } from "./section-forms/section-forms";
import {
  EDITOR_SECTIONS,
  SECTION_INTRO,
  getEditorSection,
  modeOfView,
  type EditorSectionKey,
  type EditorView,
} from "./sections";
import { useAutosave } from "./use-autosave";
import { useEditorDocument } from "./use-editor-document";
import { ComingSoonMode } from "./workspace/coming-soon-mode";
import { PreviewTools, usePreviewZoom } from "./workspace/preview-tools";
import { TemplatesSheet } from "./workspace/templates-sheet";
import { WorkspaceBottomTabs, WorkspaceRail, bottomTabId, panelId, railTabId } from "./workspace/workspace-nav";
import { WorkspaceTopBar, type RenameOutcome } from "./workspace/workspace-top-bar";

/**
 * The editor workspace (Step 2.4b):
 * - md and up: top bar, a rail of modes (Analysis · Tailoring · Edit · Chat),
 *   the active mode in the middle panel and the live preview on the right,
 *   always visible. Each column scrolls on its own.
 * - Phones: the same modes plus Preview as bottom tabs.
 *
 * The document lives in useEditorDocument: every section form merges its
 * valid changes into it, autosave saves the whole document (validated again on
 * the server), and undo/redo restores whole snapshots through the same path
 * as applied suggestions (B1). All section forms stay mounted (hidden when
 * inactive) so their state survives mode and section switches.
 */
export function ResumeEditor({
  id,
  title: initialTitle,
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
  initialView?: EditorView;
  /** Latest stored AI analysis (reopening shows it without using quota). */
  initialAnalysis?: StoredAnalysis | null;
  analysisUsage?: { used: number; limit: number } | null;
  /** "YYYY-MM-DD" of the next monthly quota reset (India time). */
  nextReset: string;
}) {
  const save = useCallback((data: Resume) => saveResumeData(id, data), [id]);
  const autosave = useAutosave(save);
  const { schedule, flush, flushAndWait } = autosave;
  const { doc, docRef, invalid, registry, update, setValidity, applyEdits, undo, redo, canUndo, canRedo } = useEditorDocument({
    initialData,
    schedule,
  });

  const [title, setTitle] = useState(initialTitle);
  const [section, setSection] = useState<EditorSectionKey>(initialSection);
  const [view, setView] = useState<EditorView>(initialView);
  const mode = modeOfView(view);
  // Tab roles only where tabs exist: the bottom tabs (phones) control the preview panel.
  const isMd = useMediaQuery("(min-width: 48rem)");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [zoom, setZoom] = usePreviewZoom();

  // Stable per-section callbacks so each form's subscription isn't torn down every render.
  const handlers = useSectionHandlers(update, setValidity);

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
      if (!isMd) window.scrollTo({ top: 0 });
    },
    [isMd, section],
  );

  /** "Fix" links: open Edit and the section, then focus the exact field. */
  const goTo = useCallback(
    (target: AtsTarget) => {
      const key = target.section as EditorSectionKey;
      flush();
      flushSync(() => {
        setSection(key);
        setView("edit");
      });
      syncUrl(key, "edit");
      registry.get(key)?.reveal(target);
    },
    [flush, registry],
  );

  const announce = useCallback((text: string) => {
    // Clear first so the same message is announced again.
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(text));
  }, []);

  const doUndo = useCallback(() => {
    const label = undo();
    if (label) announce(`Undid ${label}.`);
  }, [announce, undo]);
  const doRedo = useCallback(() => {
    const label = redo();
    if (label) announce(`Redid ${label}.`);
  }, [announce, redo]);

  // Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y: document undo/redo, except inside
  // text fields, where the browser's own undo for that field keeps working.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      const isUndo = key === "z" && !e.shiftKey;
      const isRedo = (key === "z" && e.shiftKey) || (key === "y" && e.ctrlKey && !e.metaKey);
      if (!isUndo && !isRedo) return;
      if (isTextEntry(e.target) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      if (isUndo) doUndo();
      else doRedo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doRedo, doUndo]);

  const deferredDoc = useDeferredValue(doc);
  const atsScore = useMemo(() => scoreResume(deferredDoc).score, [deferredDoc]);

  const setTemplate = useCallback(
    (templateId: TemplateId) => update({ meta: { ...docRef.current.meta, templateId } }, { label: "template change" }),
    [docRef, update],
  );

  const rename = useCallback(
    async (next: string): Promise<RenameOutcome> => {
      const result = await renameResumeTitle(id, next);
      if (result.ok) {
        setTitle(result.title);
        announce("Resume renamed.");
        return result;
      }
      return { ok: false, error: result.error ?? result.fieldErrors?.title?.[0] ?? "Couldn't rename. Please try again." };
    },
    [announce, id],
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
  const sectionIndex = EDITOR_SECTIONS.findIndex((s) => s.key === section);
  const prevSection = EDITOR_SECTIONS[sectionIndex - 1];
  const nextSection = EDITOR_SECTIONS[sectionIndex + 1];
  const formPanel = (key: EditorSectionKey, children: React.ReactNode) => (
    <div key={key} hidden={section !== key}>
      {children}
    </div>
  );

  return (
    // Cancel <main>'s vertical padding: from md the workspace fills the screen under the 4rem header.
    <div className="-mt-8 -mb-8 flex flex-col sm:-mt-10 sm:-mb-10 md:h-[calc(100dvh-4rem)]">
      <WorkspaceTopBar
        title={title}
        onRename={rename}
        saveStatus={<SaveStatus status={autosave.status} invalidSections={invalidLabels} onRetry={autosave.retry} />}
        atsScore={atsScore}
        onOpenAnalysis={() => selectView("analysis")}
        onTailor={() => selectView("tailoring")}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onDownloadPdf={downloadPdf}
        downloading={downloading}
        onReportBug={() => setReportOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <WorkspaceRail view={view} onChange={selectView} />

        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(20rem,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(24rem,34rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(40rem,48rem)_minmax(0,1fr)]">
          {/* Middle panel: the active mode. */}
          <div className={cn("min-w-0 pb-24 md:overflow-y-auto md:border-r md:pb-8", view === "preview" && "max-md:hidden")}>
            <section
              id={panelId("edit")}
              role="tabpanel"
              aria-labelledby={railTabId("edit")}
              hidden={mode !== "edit"}
              className="p-4 sm:p-6"
            >
              <SectionRegistryProvider value={registry}>
                <div className="grid gap-6 2xl:grid-cols-[12rem_minmax(0,1fr)]">
                  <div className="2xl:sticky 2xl:top-0 2xl:self-start">
                    <SectionNav resume={doc} active={section} invalid={invalid} onSelect={selectSection} />
                  </div>
                  <div className="flex min-w-0 flex-col gap-6">
                    <div className="flex flex-col gap-1">
                      <h2 id="editor-section-heading" tabIndex={-1} className="font-heading text-2xl font-bold tracking-tight outline-none">
                        {current.label}
                      </h2>
                      <p className="text-muted-foreground">{SECTION_INTRO[section]}</p>
                    </div>
                    <SectionForms initialData={initialData} handlers={handlers} wrap={formPanel} />
                    <nav aria-label="Section steps" className="flex items-center justify-between gap-3 border-t pt-4">
                      {prevSection ? (
                        <button
                          type="button"
                          className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          onClick={() => selectSection(prevSection.key)}
                        >
                          ← {prevSection.label}
                        </button>
                      ) : (
                        <span />
                      )}
                      {nextSection ? (
                        <button
                          type="button"
                          className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          onClick={() => selectSection(nextSection.key)}
                        >
                          Next: {nextSection.label} →
                        </button>
                      ) : null}
                    </nav>
                  </div>
                </div>
              </SectionRegistryProvider>
            </section>

            <section
              id={panelId("analysis")}
              role="tabpanel"
              aria-labelledby={railTabId("analysis")}
              hidden={mode !== "analysis"}
              className="p-4 sm:p-6"
            >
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
            </section>

            {(["tailoring", "chat"] as const).map((m) => (
              <section key={m} id={panelId(m)} role="tabpanel" aria-labelledby={railTabId(m)} hidden={mode !== m} className="p-4 sm:p-6">
                <ComingSoonMode mode={m} />
              </section>
            ))}
          </div>

          {/* The live preview: always visible from md; the Preview tab on phones. */}
          <div
            id={panelId("preview")}
            role={isMd ? undefined : "tabpanel"}
            aria-labelledby={isMd ? undefined : bottomTabId("preview")}
            className={cn("min-w-0 bg-muted/40 p-4 pb-24 sm:p-6 md:overflow-y-auto md:pr-14 md:pb-8", view !== "preview" && "max-md:hidden")}
          >
            <ResumePreviewPane
              resume={doc}
              zoom={zoom}
              className="mx-auto w-full max-w-[52rem]"
              tools={<PreviewTools canUndo={canUndo} canRedo={canRedo} onUndo={doUndo} onRedo={doRedo} zoom={zoom} onZoom={setZoom} />}
            />
          </div>
        </div>
      </div>

      <WorkspaceBottomTabs view={view} onChange={selectView} />
      <TemplatesSheet open={templatesOpen} onOpenChange={setTemplatesOpen} resume={doc} onTemplateChange={setTemplate} />
      <ReportBugTab onClick={() => setReportOpen(true)} />
      <ReportBugDialog open={reportOpen} onOpenChange={setReportOpen} />
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}

/** Inputs, textareas, selects and contenteditable keep the browser's own Ctrl+Z. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "submit", "reset", "range", "color", "file"].includes(target.type);
  }
  return false;
}

/** Shallow URL update (?section=…&view=…): deep-linkable, no server round trip, form state kept. */
function syncUrl(section: EditorSectionKey, view: EditorView) {
  const params = new URLSearchParams();
  if (section !== "personal") params.set("section", section);
  if (view !== "edit") params.set("view", view);
  const query = params.toString();
  window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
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
