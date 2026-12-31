"use client";

import {
  applyResumeEdits,
  currentPageBreaks,
  findResumePlaceholders,
  hasPlaceholder,
  scoreResume,
  chooseTemplate,
  resetOwnStyle,
  targetFallbacks,
  type AtsTarget,
  type Resume,
  type ResumeLayout,
  type ResumeStyle,
  type StoredAnalysis,
  type ResumeEdit,
  type StoredSuggestion,
  type TargetLike,
  type TemplateChoice,
} from "@jobtechuko/shared";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { withSectionTitle } from "./section-title";
import { describe, type InlineField } from "./inline-text";
import { parseField, resolveField } from "./find-field";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { layoutKey } from "@jobtechuko/templates";
import { renameResumeTitle, savePageBreaks, saveResumeData } from "@/app/(app)/resume/[id]/actions";
import { ReportBugDialog, ReportBugTab } from "@/components/feedback/report-bug-dialog";
import { WorkspaceTour, useWorkspaceTour } from "@/components/onboarding/workspace-tour";
import { downloadResumePdf } from "@/components/resume/download-pdf";
import { PlaceholderDownloadDialog } from "@/components/resume/placeholder-download-dialog";
import { Button } from "@/components/ui/button";
import { APPLICATION_DRAFTS_ID, editorQuery } from "@/lib/editor-href";
import { tailorHref } from "@/lib/tailor-href";
import { focusApplicationDrafts, OPEN_DRAFTS_EVENT, type OpenDraftsDetail } from "@/lib/application-email/open-drafts";
import type { TailoringContext } from "@/lib/tailoring/context";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { AnalysisMode } from "./analysis/analysis-mode";
import { DraftToolbar } from "./draft-toolbar";
import { TailoringMode } from "./tailoring/tailoring-mode";
import { EditingBaseBanner, TailoredPreviewBanner, type TailorPreview } from "./tailoring/tailor-preview";
import { PreviewConnector } from "./preview-connector";
import { ResumePreviewPane, type PreviewPagination } from "./resume-preview-pane";
import { SaveStatus } from "./save-status";
import { SectionNav } from "./section-nav";
import { SectionRegistryProvider } from "./section-registry";
import { SectionForms, useSectionHandlers } from "./section-forms/section-forms";
import {
  editorOrder,
  SECTION_INTRO,
  getEditorSection,
  modeOfView,
  parseEditorView,
  type WorkspaceMode,
  type EditorSectionKey,
  type EditorView,
} from "./sections";
import { useAutosave } from "./use-autosave";
import { useEditorDocument } from "./use-editor-document";
import { PreviewTools, usePreviewZoom } from "./workspace/preview-tools";
import type { LayoutField } from "./workspace/advanced-layout";
import type { StyleField } from "./workspace/style-panel";
import { DesignPanel, type DesignTab } from "./workspace/design-panel";
import { findOnePageStyle } from "./workspace/fit-to-page";
import { WorkspaceBottomTabs, WorkspaceRail, bottomTabId, panelId, railTabId } from "./workspace/workspace-nav";
import { WorkspaceTopBar, type RenameOutcome } from "./workspace/workspace-top-bar";
import { focusedField, holdFocus } from "./hold-focus";

/**
 * The editor workspace (Step 2.4b):
 * - md and up: top bar, a rail of modes (Analysis · Tailoring · Edit),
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
  userId,
  title: initialTitle,
  initialData,
  initialSection,
  initialView = "edit",
  initialAnalysis = null,
  analysisUsage = null,
  nextReset,
  initialPageBreaks = null,
  fill = false,
  tailoring,
}: {
  id: string;
  /** For per-user browser state (the one-time workspace tour). */
  userId: string;
  title: string;
  initialData: Resume;
  initialSection: EditorSectionKey;
  initialView?: EditorView;
  /** Latest stored AI analysis (reopening shows it without using quota). */
  initialAnalysis?: StoredAnalysis | null;
  analysisUsage?: { used: number; limit: number } | null;
  /** "YYYY-MM-DD" of the next monthly quota reset (India time). */
  nextReset: string;
  /** The stored `page_breaks` (raw), to tell whether they still match this layout. */
  initialPageBreaks?: unknown;
  /** `?fill=1` (the dashboard's "Open to fill"): jump to the first placeholder on open. */
  fill?: boolean;
  /** The Tailoring mode: this resume's tailored copies, or (a copy) its job and base. */
  tailoring?: TailoringContext;
}) {
  // The preview's page breaks. Autosave sends them with the document when they
  // were measured on that exact document with its font loaded (final), so the
  // dashboard can show the page count and download the same pages.
  const paginationRef = useRef<PreviewPagination | null>(null);
  // The saved layout and the breaks stored for it (JSON, or null when none fit it).
  const [initialStored] = useState(() => {
    const key = layoutKey(initialData);
    const breaks = currentPageBreaks(initialPageBreaks, key);
    return { key, breaks: breaks ? JSON.stringify(breaks) : null };
  });
  const storedRef = useRef(initialStored);
  const save = useCallback(
    async (data: Resume) => {
      const p = paginationRef.current;
      const breaks = p?.final && (p.resume === data || layoutKey(p.resume) === layoutKey(data)) ? [...p.breaks] : undefined;
      const result = await saveResumeData(id, data, breaks);
      if (result.ok) storedRef.current = { key: layoutKey(data), breaks: breaks ? JSON.stringify(breaks) : null };
      return result;
    },
    [id],
  );
  const autosave = useAutosave(save);
  const { schedule, flush, flushAndWait } = autosave;
  // The copy's newest save, for the email draft's "Your resume changed after this draft was made".
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const savedAt = autosave.status.kind === "saved" ? autosave.status.at : null;
  if (savedAt && savedAt !== lastSavedAt) setLastSavedAt(savedAt); // kept while the next save is pending
  const { doc, docRef, invalid, registry, userInput, bulletAction, update, setValidity, applyEdits, undo, redo, canUndo, canRedo } = useEditorDocument({
    initialData,
    schedule,
  });

  const [title, setTitle] = useState(initialTitle);
  const [section, setSection] = useState<EditorSectionKey>(initialSection);
  const [view, setView] = useState<EditorView>(initialView);
  const mode = modeOfView(view);
  // The mode the phone's Preview tab was opened from: Tailoring previews its copy there.
  const [previewOf, setPreviewOf] = useState<WorkspaceMode>(mode);
  // Tab roles only where tabs exist: the bottom tabs (phones) control the preview panel.
  const isMd = useMediaQuery("(min-width: 48rem)");
  const [designTab, setDesignTab] = useState<DesignTab>("templates");
  const design = view === "design";
  const [reportOpen, setReportOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [zoom, setZoom] = usePreviewZoom();
  /** A highlight "pinned" by a card's location label; cleared when leaving the preview. */
  const [pinned, setPinned] = useState<TargetLike | null>(null);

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
      if (next !== "preview") setPinned(null);
      if (next !== "preview" && next !== "design") setPreviewOf(modeOfView(next));
      syncUrl(section, next);
      if (!isMd) window.scrollTo({ top: 0 });
    },
    [isMd, section],
  );

  // An old or unknown ?view= (e.g. ?view=chat or ?mode=chat, from before Chat left the
  // workspace) opened Edit: put the URL in step with what's shown.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const given = params.get("view");
    // Only an invalid value: a valid ?view= that differs (an early toast click) is handled below.
    if (params.has("mode") || (given !== null && parseEditorView(given) !== given)) syncUrl(section, view);
    // Once, on mount: later views keep the URL in step themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A toast can be clicked before this editor mounts. Consume that hash
  // here too: the card itself can't reveal a hidden workspace tab.
  const tailoringPanel = useRef<HTMLElement>(null);
  const [focusDrafts, setFocusDrafts] = useState(false);
  useEffect(() => {
    function open() {
      selectView("tailoring");
      setFocusDrafts(true);
    }
    const onOpenDrafts = (event: Event) => {
      if ((event as CustomEvent<OpenDraftsDetail>).detail?.id !== id) return;
      event.preventDefault();
      open();
    };
    window.addEventListener(OPEN_DRAFTS_EVENT, onOpenDrafts);
    if (window.location.pathname === `/resume/${id}` && window.location.hash === `#${APPLICATION_DRAFTS_ID}`) open();
    return () => window.removeEventListener(OPEN_DRAFTS_EVENT, onOpenDrafts);
  }, [id, selectView]);

  useLayoutEffect(() => {
    if (focusDrafts && view === "tailoring" && tailoringPanel.current) {
      focusApplicationDrafts(tailoringPanel.current);
      setFocusDrafts(false);
    }
  }, [focusDrafts, view]);

  // md+: only the workspace columns scroll, never the page (see globals.css).
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-workspace-lock", "");
    // Belt and braces: anything that still scrolls the document gets it back to the top.
    const onScroll = () => {
      if (window.matchMedia("(min-width: 48rem)").matches && window.scrollY !== 0) window.scrollTo(0, 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      html.removeAttribute("data-workspace-lock");
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Design mode (?view=design): Templates & settings beside the live preview.
  // Done or Esc returns to the view it was opened from, and focus to its opener.
  const designReturn = useRef<{ view: EditorView; opener: HTMLElement | null }>({ view: "edit", opener: null });
  const designHeadingRef = useRef<HTMLHeadingElement>(null);
  const openDesign = useCallback(() => {
    const active = document.activeElement;
    designReturn.current = {
      view: view === "design" ? designReturn.current.view : view,
      opener: active instanceof HTMLElement && active !== document.body ? active : null,
    };
    flushSync(() => selectView("design"));
    designHeadingRef.current?.focus();
  }, [selectView, view]);
  const closeDesign = useCallback(() => {
    const { view: back, opener } = designReturn.current;
    flushSync(() => selectView(back === "preview" && isMd ? "edit" : back));
    // The opener (the top bar button), or, when it's gone (the phone's menu item, a reload), the visible Templates / More button.
    const target =
      opener?.isConnected && opener.offsetParent !== null
        ? opener
        : ([...document.querySelectorAll<HTMLElement>("[data-design-opener]")].find((el) => el.offsetParent !== null) ?? null);
    target?.focus();
  }, [isMd, selectView]);
  useEffect(() => {
    if (!design) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // A dialog or menu on top handles its own Esc.
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      closeDesign();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDesign, design]);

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

  // ?fill=1 (the dashboard's "Open to fill"): straight to the first placeholder, once,
  // and keep focus there while the dashboard goes away (see holdFocus). The hold is
  // cancelled only on unmount, never by a re-render.
  const fillDone = useRef(false);
  const fillHold = useRef<(() => void) | null>(null);
  useEffect(() => () => fillHold.current?.(), []);
  useEffect(() => {
    if (!fill || fillDone.current) return;
    fillDone.current = true;
    const first = findResumePlaceholders(docRef.current)[0];
    if (!first) {
      syncUrl(initialSection, initialView);
      return;
    }
    goTo(first.target);
    const key = first.target.section as EditorSectionKey;
    let jumped = true; // goTo has just focused it
    fillHold.current = holdFocus(() => {
      if (!jumped) registry.get(key)?.reveal(first.target);
      jumped = false;
      return focusedField();
    });
  }, [docRef, fill, goTo, initialSection, initialView, registry]);

  const announce = useCallback((text: string) => {
    // Clear first so the same message is announced again.
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(text));
  }, []);

  function findInForm(key: string, printed: Resume) {
    const target = parseField(key);
    if (!target) return;
    const handle = registry.get(target.section);
    const resolved = resolveField(target, printed, handle?.raw?.());
    flushSync(() => {
      setView("edit");
      setSection(target.section);
      setPinned(null);
    });
    syncUrl(target.section, "edit");
    if (!resolved || !handle) {
      document.getElementById("editor-section-heading")?.focus();
      announce("This field has changed. Check the section in the form.");
      return;
    }
    handle.reveal(resolved);
    const control = document.activeElement;
    if (control instanceof HTMLElement && control.matches("input, textarea, select")) {
      control.getAnimations().filter(a => a.id === "find-field").forEach(a => a.cancel());
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      control.animate([{backgroundColor: "var(--accent)"}, {backgroundColor: "var(--accent)", offset: reduce ? 1 : 0.6}, {}],
        { id: "find-field", duration: 1400 });
    }
  }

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

  /* ---------------------------------------------------------------- Drafts
   * AI changes the student chose to try ("Fix with AI") are shown in the
   * preview first. Only "Accept changes" writes them (applyEdits: B1, one undo
   * step, autosave); "Decline changes" drops the draft: the document never changed.
   */
  const [draft, setDraft] = useState<StoredSuggestion[] | null>(null);
  const [showDraftChanges, setShowDraftChanges] = useState(true);
  const draftResult = useMemo(() => (draft ? applyResumeEdits(doc, draft) : null), [doc, draft]);
  const previewDoc = draftResult?.ok ? draftResult.resume : doc;
  const draftIds = useMemo(() => new Set((draft ?? []).map((e) => e.id)), [draft]);
  const draftTargets = useMemo(() => (draft ?? []).map((e) => targetFallbacks(e.target)), [draft]);

  const startDraft = useCallback(
    (edits: StoredSuggestion[]) => {
      const previous = draft;
      setDraft(edits);
      setShowDraftChanges(true);
      announce(`${edits.length === 1 ? "The change is" : `${edits.length} changes are`} shown in the preview. Accept or decline them there.`);
      if (previous?.length) {
        toast("Replaced the previous draft", { action: { label: "Undo", onClick: () => setDraft(previous) } });
      }
      // Phones: show the result straight away (the draft toolbar is on the Preview tab).
      if (!isMd) selectView("preview");
    },
    [announce, draft, isMd, selectView],
  );

  const acceptDraft = useCallback(() => {
    if (!draft) return;
    // Safety net: cards never draft a placeholder, but never write one unnoticed either.
    if (draft.some((e) => hasPlaceholder(e.after))) {
      toast.error("Fill in the [X]-style blanks on the suggestion card first.");
      return;
    }
    const outcome = applyEdits(draft, draft.length === 1 ? "AI change" : `${draft.length} AI changes`);
    if (!outcome.ok) {
      toast.error(outcome.kind === "blocked" ? `Fix the highlighted fields in ${outcome.sections.join(" and ")} first.` : outcome.message);
      return;
    }
    const count = draft.length;
    setDraft(null);
    announce(count === 1 ? "Change applied." : `${count} changes applied.`);
    toast.success(count === 1 ? "Change applied" : `${count} changes applied`, {
      duration: 8000,
      action: { label: "Undo", onClick: () => doUndo() },
    });
  }, [announce, applyEdits, doUndo, draft]);

  /** "Accept" on a card: apply one AI change with the student's text now (B1, one undo step). */
  const acceptSuggestion = useCallback(
    (edit: StoredSuggestion) => {
      if (hasPlaceholder(edit.after)) {
        toast.error("Fill in every blank first.");
        return false;
      }
      const outcome = applyEdits([edit], "AI change");
      if (!outcome.ok) {
        toast.error(outcome.kind === "blocked" ? `Fix the highlighted fields in ${outcome.sections.join(" and ")} first.` : outcome.message);
        return false;
      }
      // The same change shown as a draft is done now.
      setDraft((d) => {
        const rest = d?.filter((e) => e.id !== edit.id) ?? null;
        return rest?.length ? rest : null;
      });
      announce("Change applied. You can edit it any time in Edit mode.");
      toast.success("Change applied", { duration: 8000, action: { label: "Undo", onClick: () => doUndo() } });
      return true;
    },
    [announce, applyEdits, doUndo],
  );

  /** "I know this" with "Also add to my base resume": the student's own skill, written like any change (B1, one undo step). */
  const addToBase = useCallback(
    (edits: ResumeEdit[], label: string) => {
      const outcome = applyEdits(edits, label);
      if (!outcome.ok) {
        toast.error(
          outcome.kind === "blocked"
            ? `Fix the highlighted fields in ${outcome.sections.join(" and ")} first. It's in your tailored copy.`
            : "Couldn't add it to your base resume. It's in your tailored copy.",
        );
        return false;
      }
      toast.success("Added to your base resume", { duration: 8000, action: { label: "Undo", onClick: () => doUndo() } });
      return true;
    },
    [applyEdits, doUndo],
  );

  // A click on a draft in the preview opens that suggestion's editor (Analysis mode).
  const [editRequest, setEditRequest] = useState<{ id: string; n: number } | null>(null);
  const onDraftClick = useCallback(
    (index: number) => {
      const edit = draft?.[index];
      if (!edit || edit.op === "remove") return;
      setEditRequest((r) => ({ id: edit.id, n: (r?.n ?? 0) + 1 }));
      selectView("analysis");
    },
    [draft, selectView],
  );

  const declineDraft = useCallback(() => {
    setDraft(null);
    announce("Draft declined. Your resume is unchanged.");
  }, [announce]);

  /* ---------------------------------------------------------- Tailoring
   * The Tailoring mode reports its tailored copy; the preview shows it while
   * that mode is open (and on the phone's Preview tab opened from it). The
   * editor's document, autosave and undo never see it.
   */
  const [tailorPreview, setTailorPreview] = useState<TailorPreview | null>(null);
  const [showTailorMarks, setShowTailorMarks] = useState(true);
  const showTailored = tailorPreview !== null && (mode === "tailoring" || (view === "preview" && previewOf === "tailoring"));
  const tailorPending = tailorPreview?.pending ?? 0;

  /* ---------------------------------------------------------- Highlight
   * Hovering, focusing or tapping a suggestion highlights its exact target in
   * the preview (and draws a connector on desktop). The card's location label
   * "pins" the highlight (and opens the Preview tab on phones).
   */
  const [hover, setHover] = useState<{ target: TargetLike; from: HTMLElement | null } | null>(null);
  const [highlightEl, setHighlightEl] = useState<HTMLElement | null>(null);
  const highlightElRef = useRef<HTMLElement | null>(null);
  const highlightTarget = hover?.target ?? pinned;
  const highlightKeys = useMemo(() => (highlightTarget ? targetFallbacks(highlightTarget) : null), [highlightTarget]);
  const onHighlightElement = useCallback((el: HTMLElement | null) => {
    if (el === highlightElRef.current) return;
    highlightElRef.current = el;
    setHighlightEl(el);
  }, []);
  const onHighlight = useCallback((target: TargetLike | null, from: HTMLElement | null) => {
    setHover(target ? { target, from } : null);
  }, []);
  const showInPreview = useCallback(
    (target: TargetLike) => {
      setPinned(target);
      if (!isMd) selectView("preview");
    },
    [isMd, selectView],
  );

  /* The one-time workspace tour, after the user's first successful AI analysis. */
  const tour = useWorkspaceTour(userId);
  const { maybeStart } = tour;
  const onAnalysisDone = useCallback(() => {
    // Let the analyzing dialog finish closing (and focus settle) before the spotlight opens.
    window.setTimeout(maybeStart, 300);
  }, [maybeStart]);

  const deferredDoc = useDeferredValue(doc);
  const atsScore = useMemo(() => scoreResume(deferredDoc).score, [deferredDoc]);

  // A template, or "Your original layout" (an imported PDF's): one undo step.
  const setTemplate = useCallback(
    (choice: TemplateChoice) => update({ meta: chooseTemplate(docRef.current.meta, choice) }, { label: "template change" }),
    [docRef, update],
  );

  // Style settings (meta.style): one undo step per control per burst of changes
  // (a slider drag, repeated + clicks); a reset is one step.
  const setStyle = useCallback(
    (field: StyleField, value: ResumeStyle[StyleField]) => {
      const meta = docRef.current.meta;
      const style: ResumeStyle = { ...meta.style, [field]: value };
      if (value === undefined) delete style[field];
      update({ meta: { ...meta, style } }, { label: "style change", group: `style:${field}` });
    },
    [docRef, update],
  );
  // "Advanced layout" (meta.style.layout): the same, one undo step per option per burst.
  const setLayout = useCallback(
    <K extends LayoutField>(key: K, value: ResumeLayout[K], title?: string) => {
      const meta = docRef.current.meta;
      const layout: ResumeLayout = { ...meta.style?.layout, [key]: value };
      if (value === undefined) delete layout[key];
      const style: ResumeStyle = { ...meta.style, layout };
      if (Object.keys(layout).length === 0) delete style.layout;
      update({ meta: { ...meta, style } }, { label: title ?? "layout change", group: `style:layout:${title ?? key}` });
    },
    [docRef, update],
  );
  // Back to the template's own settings. Never deletes the detected profile, and keeps
  // "Your original layout" chosen (its options are then the defaults).
  const resetStyle = useCallback(() => {
    // Never deletes the detected layout (`resetOwnStyle`, shared).
    const { style, ...meta } = docRef.current.meta;
    const kept = resetOwnStyle(style);
    update({ meta: kept ? { ...meta, style: kept } : meta }, { label: "style reset" });
  }, [docRef, update]);

  // "Fit to one page": style only, one undo step; nothing changes when it can't fit.
  const fitOnePage = useCallback(async (): Promise<string> => {
    const result = await findOnePageStyle(docRef.current);
    switch (result.kind) {
      case "already":
        return "It already fits on one page.";
      case "too-long":
        return "Too much content for one page. Two pages is fine if your experience needs it.";
      case "font-unavailable":
        return "Couldn't load the font to measure the pages. Check your connection and try again.";
      case "fits":
        update({ meta: { ...docRef.current.meta, style: result.style } }, { label: "fit to one page" });
        return "Done: it fits on one page now. Undo brings the previous look back.";
    }
  }, [docRef, update]);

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

  // The preview's page breaks are also sent with a download when they were
  // measured on the document being saved (not a draft, not a deferred older version).
  const [pageCount, setPageCount] = useState(1);
  const onPagination = useCallback(
    (pagination: PreviewPagination) => {
      paginationRef.current = pagination;
      setPageCount(pagination.breaks.length + 1);
      // The font finished loading after the last save (or the stored breaks
      // are from an older layout): store the final breaks for the saved row.
      if (!pagination.final) return;
      const json = JSON.stringify(pagination.breaks);
      const stored = storedRef.current;
      if (stored.breaks === json) return;
      const key = layoutKey(pagination.resume);
      if (key !== stored.key) return; // unsaved changes or a draft: the next save carries them
      storedRef.current = { key, breaks: json };
      void savePageBreaks(id, key, [...pagination.breaks]).catch(() => undefined);
    },
    [id],
  );

  // Safety net: "[X]"-style placeholders left anywhere in the resume (the top
  // bar chip, and a warning before a download).
  const placeholders = useMemo(() => findResumePlaceholders(doc), [doc]);
  const [placeholderWarning, setPlaceholderWarning] = useState(false);
  const showPlaceholder = useCallback(() => {
    const first = placeholders[0];
    if (first) goTo(first.target);
  }, [goTo, placeholders]);

  const [downloading, setDownloading] = useState(false);
  const downloadPdf = useCallback(async () => {
    setDownloading(true);
    try {
      // The server renders the saved row, so save the newest changes first.
      if (!(await flushAndWait())) {
        toast.error("Couldn't save your latest changes, so the PDF can't include them. Check your connection and try again.");
        return;
      }
      // Only final breaks (chosen font loaded) measured on this same layout
      // (content, template, style): never a draft or an older render.
      const pagination = paginationRef.current;
      const current = pagination?.final && (pagination.resume === docRef.current || layoutKey(pagination.resume) === layoutKey(docRef.current));
      await downloadResumePdf(id, { breaks: current ? pagination.breaks : undefined });
      if (invalid.size > 0) {
        toast.info("Downloaded. Sections that need fixing use their last valid version.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't download the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  }, [docRef, flushAndWait, id, invalid]);
  // Tailor to job: the Tailoring mode. A tailored copy is tailored again from its base, for the same job.
  const router = useRouter();
  const copyOf = tailoring?.kind === "copy" ? tailoring : null;
  const openTailor = useCallback(() => {
    if (!copyOf) return selectView("tailoring");
    if (!copyOf.base) return selectView("tailoring");
    router.push(tailorHref(copyOf.base.id, copyOf.job?.job.id));
  }, [copyOf, router, selectView]);
  // A failed inline edit may be in a different section from the visible form.
  const invalidInline = useRef(new Set<InlineField>());
  const reportInvalid = useCallback((field: InlineField, failed: boolean) => {
    if (failed) invalidInline.current.add(field);
    else invalidInline.current.delete(field);
  }, []);
  const requestDownload = useCallback(() => {
    for (const field of invalidInline.current) {
      const { section, label } = describe(field);
      if (!registry.get(section)?.read().valid) {
        toast.error("Fix your " + label + " before downloading.");
        goTo(typeof field === "string" ? { section, field } : field);
        return;
      }
      invalidInline.current.delete(field);
    }
    if (findResumePlaceholders(docRef.current).length > 0) setPlaceholderWarning(true);
    else void downloadPdf();
  }, [docRef, downloadPdf, goTo, registry]);

  const current = getEditorSection(section);
  const order = editorOrder(doc.meta.sectionOrder);
  const sections = [getEditorSection("personal"), ...order.map(getEditorSection)];
  const invalidLabels = sections.filter((s) => invalid.has(s.key)).map((s) => s.label);
  const sectionIndex = sections.findIndex((s) => s.key === section);
  const prevSection = sections[sectionIndex - 1];
  const nextSection = sections[sectionIndex + 1];
  const formPanel = (key: EditorSectionKey, children: React.ReactNode) => (
    <div key={key} hidden={section !== key} onInputCapture={() => userInput(key)}>
      {children}
    </div>
  );

  return (
    // Cancel <main>'s vertical padding: from md the workspace fills the screen under the 4rem header.
    <div className="-mt-8 -mb-8 flex flex-col sm:-mt-10 sm:-mb-10 md:h-[calc(100dvh-4rem)]">
      <WorkspaceTopBar
        title={title}
        onRename={rename}
        saveStatus={
          <SaveStatus
            status={autosave.status}
            failure={autosave.failure}
            invalidSections={invalidLabels}
            onRetry={autosave.retry}
          />
        }
        atsScore={atsScore}
        placeholderCount={placeholders.length}
        onShowPlaceholder={showPlaceholder}
        onOpenAnalysis={() => selectView("analysis")}
        onTailor={openTailor}
        onOpenTemplates={openDesign}
        designOpen={design}
        onDownloadPdf={requestDownload}
        downloading={downloading}
        onReportBug={() => setReportOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        {design ? null : <WorkspaceRail view={view} onChange={selectView} />}

        <div
          className={cn(
            "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]",
            design
              ? "md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
              : mode === "edit"
                ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,58%)_minmax(0,1fr)] xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,48rem)_minmax(0,1fr)]"
                : "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(20rem,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(24rem,34rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(40rem,48rem)_minmax(0,1fr)]",
          )}
        >
          {design ? (
            <DesignPanel
              headingRef={designHeadingRef}
              tab={designTab}
              onTabChange={setDesignTab}
              resume={doc}
              pageCount={pageCount}
              onTemplateChange={setTemplate}
              onStyleChange={setStyle}
              onLayoutChange={setLayout}
              onStyleReset={resetStyle}
              onFitToOnePage={fitOnePage}
              onDone={closeDesign}
            />
          ) : null}
          {/* Middle panel: the active mode (hidden, still mounted, in design mode: forms keep their state). */}
          <div className={cn("min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom)+2.5rem)] md:overflow-y-auto md:border-r", mode === "edit" ? "md:pb-0" : "md:pb-8", view === "preview" && "max-md:hidden", design && "hidden")}>
            <section
              id={panelId("edit")}
              role="tabpanel"
              aria-labelledby={railTabId("edit")}
              hidden={mode !== "edit"}
              className="@container/editor p-4"
            >
              {tailorPending > 0 ? <EditingBaseBanner pending={tailorPending} onBack={() => selectView("tailoring")} /> : null}
              <SectionRegistryProvider value={registry}>
                <div className="grid min-w-0 gap-5 @min-[38rem]/editor:grid-cols-[14rem_minmax(0,1fr)]">
                  <div className="min-w-0 [@media(min-height:750px)]:@min-[38rem]/editor:sticky @min-[38rem]/editor:top-3 @min-[38rem]/editor:self-start">
                    <SectionNav
                      resume={doc}
                      order={order}
                      active={section}
                      invalid={invalid}
                      onSelect={selectSection}
                      onReorder={(sectionOrder) =>
                        update({ meta: { ...docRef.current.meta, sectionOrder, useTemplateOrder: false } }, { label: "section order" })
                      }
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-5 @min-[38rem]/editor:pt-2 @min-[38rem]/editor:pr-1">
                    <div className="flex flex-col gap-1">
                      <h2 id="editor-section-heading" tabIndex={-1} className="font-heading text-2xl font-bold tracking-tight outline-none">
                        {current.label}
                      </h2>
                      <p className="text-sm text-muted-foreground">{SECTION_INTRO[section]}</p>
                    </div>
                    <SectionForms initialData={initialData} handlers={handlers} wrap={formPanel} />
                    <nav aria-label="Section steps" className="grid grid-cols-2 items-center gap-2 border-t pt-3 max-md:scroll-mb-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:[&>button]:scroll-mb-[calc(4.5rem+env(safe-area-inset-bottom))]">
                      {prevSection && (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-auto min-h-11 min-w-0 justify-self-start gap-1.5 bg-card px-2 py-1.5 text-sm whitespace-normal sm:h-auto sm:min-h-9 sm:px-2"
                          onClick={() => selectSection(prevSection.key)}
                        >
                          <ArrowLeftIcon aria-hidden className="size-4 text-muted-foreground" />
                          <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                            <span className="sr-only">Previous </span>
                            {prevSection.label}
                          </span>
                        </Button>
                      )}
                      {nextSection && (
                        <Button
                          type="button"
                          className="col-start-2 h-auto min-h-11 min-w-0 justify-self-end gap-1.5 px-2 py-1.5 text-sm whitespace-normal sm:h-auto sm:min-h-9 sm:px-2"
                          onClick={() => selectSection(nextSection.key)}
                        >
                          <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                            <span className="sr-only">Next </span>
                            {nextSection.label}
                          </span>
                          <ArrowRightIcon aria-hidden className="size-4" />
                        </Button>
                      )}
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
              <AnalysisMode
                resumeId={id}
                doc={doc}
                invalid={invalid}
                initialAnalysis={initialAnalysis}
                analysisUsage={analysisUsage}
                nextReset={nextReset}
                flushAndWait={flushAndWait}
                goTo={goTo}
                draftIds={draftIds}
                onDraft={startDraft}
                onAccept={acceptSuggestion}
                editRequest={editRequest}
                onHighlight={onHighlight}
                onShowInPreview={showInPreview}
                onOpenTemplates={openDesign}
                pageCount={pageCount}
                onFitToOnePage={fitOnePage}
                onAnalysisDone={onAnalysisDone}
              />
            </section>

            <section
              ref={tailoringPanel}
              id={panelId("tailoring")}
              role="tabpanel"
              aria-labelledby={railTabId("tailoring")}
              hidden={mode !== "tailoring"}
              className="p-4 sm:p-6"
            >
              <TailoringMode
                context={tailoring ?? NO_COPIES}
                doc={doc}
                userId={userId}
                resumeId={id}
                flushAndWait={flushAndWait}
                onEdit={() => selectView("edit")}
                onAddSkill={() => goTo({ section: "skills" })}
                onPreview={setTailorPreview}
                onHighlight={onHighlight}
                onShowInPreview={showInPreview}
                onAddToBase={addToBase}
                resumeSavedAt={lastSavedAt}
                onDownloadPdf={requestDownload}
              />
            </section>
          </div>

          {/* The live preview: always visible from md; the Preview tab on phones. */}
          <div
            id={panelId("preview")}
            role={isMd ? undefined : "tabpanel"}
            aria-labelledby={isMd ? undefined : bottomTabId("preview")}
            className={cn(
              "min-w-0 bg-muted/40 p-4 pb-24 sm:p-6 md:overflow-y-auto md:pr-14 md:pb-8",
              view !== "preview" && !design && "max-md:hidden",
              // Phones in design mode: room to scroll the last page above the settings panel.
              design && "max-md:pb-[calc(50dvh+1.5rem)]",
            )}
          >
            <ResumePreviewPane
              inline={view === "edit" && !draft && !highlightKeys ? { registry, userInput, bulletAction, reportInvalid, undo: doUndo, redo: doRedo,
                title: (key, value) => {
                  const titles = withSectionTitle(docRef.current.meta.style?.layout?.sectionTitles, key, value);
                  setLayout("sectionTitles", titles,
                    (value === undefined ? "Reset " : "Edit ") + getEditorSection(key).label + " heading");
                },
              } : undefined}
              onFind={(view === "edit" || (view === "preview" && previewOf === "edit")) && !draft && !highlightKeys ? findInForm : undefined}
              resume={showTailored ? tailorPreview.resume : previewDoc}
              zoom={zoom}
              className="mx-auto w-full max-w-[52rem]"
              tools={<PreviewTools canUndo={canUndo} canRedo={canRedo} onUndo={doUndo} onRedo={doRedo} zoom={zoom} onZoom={setZoom} />}
              banner={
                showTailored ? (
                  <TailoredPreviewBanner preview={tailorPreview} showChanges={showTailorMarks} onToggleShow={() => setShowTailorMarks((v) => !v)} />
                ) : draft ? (
                  <DraftToolbar
                    count={draft.length}
                    stale={!draftResult?.ok}
                    showChanges={showDraftChanges}
                    onToggleShow={() => setShowDraftChanges((v) => !v)}
                    onAccept={acceptDraft}
                    onDecline={declineDraft}
                  />
                ) : null
              }
              highlight={highlightKeys}
              draftTargets={showTailored ? tailorPreview.marks : draftResult?.ok ? draftTargets : undefined}
              showDraft={showTailored ? showTailorMarks : showDraftChanges}
              onDraftClick={showTailored ? undefined : onDraftClick}
              onHighlightElement={onHighlightElement}
              onPagination={onPagination}
            />
          </div>
        </div>
      </div>

      {design ? null : <WorkspaceBottomTabs view={view} onChange={selectView} />}
      <ReportBugTab onClick={() => setReportOpen(true)} />
      <PlaceholderDownloadDialog
        open={placeholderWarning}
        onOpenChange={setPlaceholderWarning}
        count={placeholders.length}
        token={placeholders[0]?.token ?? null}
        fillLabel="Fill it in"
        onFill={showPlaceholder}
        onDownloadAnyway={() => void downloadPdf()}
      />
      <PreviewConnector from={hover?.from ?? null} to={hover ? highlightEl : null} />
      <WorkspaceTour
        steps={tour.steps}
        finished={tour.finished}
        onEndSpotlight={tour.endSpotlight}
        onSkip={tour.skip}
        onKeepEditing={tour.closeFinish}
        onTailor={() => {
          tour.closeFinish();
          void openTailor();
        }}
      />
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

/**
 * Shallow URL update (editorQuery: ?view=…, Edit's section, Tailoring's job):
 * deep-linkable, no server round trip, form state kept. A param of another
 * mode is dropped; Tailoring keeps the job it was opened with.
 */
function syncUrl(section: EditorSectionKey, view: EditorView) {
  const job = view === "tailoring" ? new URLSearchParams(window.location.search).get("job") : null;
  const params = new URLSearchParams(editorQuery({ view, section, job }));
  const tracked = new URLSearchParams(window.location.search).get("tracked");
  if (tracked && /^[a-f0-9-]{36}$/i.test(tracked)) params.set("tracked", tracked);
  window.history.replaceState(null, "", window.location.pathname + (params.size ? "?" + params : ""));
}

const NO_COPIES: TailoringContext = Object.freeze({ kind: "base", copies: [], initialJob: null, usage: null });
