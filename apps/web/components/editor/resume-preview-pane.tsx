"use client";

import type { Resume } from "@jobtechuko/shared";
import { ResumeTemplate, getResumeSpec, measureBlocks, pageCapacity, paginate } from "@jobtechuko/templates";
import { CheckIcon, FileTextIcon, PencilIcon, TriangleAlertIcon } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useSyncExternalStore, useRef, useState, type ReactNode } from "react";
import { useResumeFont } from "@/components/resume/resume-font";
import { ScaledPage } from "@/components/resume/scaled-page";
import { useMediaQuery } from "@/lib/use-media-query";
import { isBullet, printedLines } from "./inline-bullets";
import { InlineEditor } from "./inline-editor";
import { inlineField, describe, inlineValue, type InlineField, type InlineBridge } from "./inline-text";
import { fieldLabel } from "./find-field";
import { cn } from "@/lib/utils";

const preference = "jobtechuko:edit-on-page";
let memoryPreference: boolean | undefined;
function readPreference() {
  if (memoryPreference !== undefined) return memoryPreference;
  try { return localStorage.getItem(preference) === "true"; }
  catch { return false; }
}
function subscribePreference(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(preference, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(preference, notify);
  };
}
function writePreference(enabled: boolean) {
  try {
    localStorage.setItem(preference, String(enabled));
    memoryPreference = undefined;
  } catch { memoryPreference = enabled; }
  window.dispatchEvent(new Event(preference));
}

/**
 * The page breaks the preview shows, and the resume they were measured for.
 * The editor sends them with a download only when they are `final` (measured
 * with the chosen font loaded) and `resume` has the same layout key as the
 * document being downloaded (`layoutKey`: content, template, style), so the
 * PDF's pages hold exactly what the preview showed.
 */
export type PreviewPagination = { resume: Resume; breaks: readonly number[]; final: boolean };

/**
 * Live A4 preview: renders the resume template at its true page size
 * (794×1123 px per page) and scales it to the column width. Pages break
 * exactly where the PDF does: the template's blocks are measured and split by
 * `paginate()`, the same rule react-pdf applies, and the download sends these
 * breaks so the PDF follows them.
 */
export function ResumePreviewPane({
  resume,
  tools,
  banner,
  zoom,
  highlight,
  draftTargets,
  showDraft = true,
  inline,
  onFind,
  onDraftClick,
  onHighlightElement,
  onPagination,
  className,
}: {
  resume: Resume;
  /** Controls shown in the preview header (undo/redo, zoom). */
  tools?: ReactNode;
  /** Shown between the header and the page (the draft toolbar). */
  banner?: ReactNode;
  /** 1 = fit to the column width. */
  zoom?: number;
  /**
   * `data-target` keys of the place to highlight, most specific first (from
   * targetFallbacks): the first one found is marked and scrolled into view.
   */
  highlight?: readonly string[] | null;
  /** One fallback list per draft change: each found element is marked as changed. */
  draftTargets?: readonly (readonly string[])[];
  /** false: hide the draft marks ("Hide changes"), to see the clean result. */
  showDraft?: boolean;
  /** A click on a draft change in the page (its index in `draftTargets`): the editor opens its card's editor. */
  inline?: InlineBridge;
  onFind?: (key: string, printed: Resume) => void;
  onDraftClick?: (index: number) => void;
  /** The highlighted element (or null), for the connector line. */
  onHighlightElement?: (element: HTMLElement | null) => void;
  /** The page breaks shown, whenever they change (the editor sends them with a download). */
  onPagination?: (pagination: PreviewPagination) => void;
  className?: string;
}) {
  // Keeps typing smooth: the page re-renders at lower priority than the form.
  const wide = useMediaQuery("(min-width: 64rem)");
  const available = !!inline && !!onFind && wide;
  const enabled = useSyncExternalStore(subscribePreference, readPreference, () => false);
  const [active, setActive] = useState<InlineField | null>(null);
  const editing = available && enabled && active;
  const delayed = useDeferredValue(resume);
  // While typing on the paper, align the control and the printed block in
  // the same commit. An empty optional value needs a temporary line until
  // blur. Never publish that measurement as an exportable page break.
  const emptyEntry = editing && typeof editing !== "string" && "itemId" in editing && !inlineValue(editing, resume);
  const emptyLine = emptyEntry || (editing === "headline" && !resume.personal.headline) || (editing === "summary" && !resume.summary);
  const deferred = useMemo(() => {
    if (!editing) return delayed;
    if (!emptyLine) return resume;
    if (typeof editing !== "string" && "itemId" in editing) {
      const { section, itemId, field } = editing;
      if (isBullet(editing)) {
        const lines = printedLines(editing.snapshot);
        lines.splice(editing.index, 0, "\u200b");
        return { ...resume, [section]: resume[section].map(row => row.id === itemId ? { ...row, [field]: lines } : row) };
      }
      return { ...resume, [section]: resume[section].map(row => row.id === itemId ? { ...row, [field]: "\u200b" } : row) };
    }
    return editing === "headline"
      ? { ...resume, personal: { ...resume.personal, headline: "\u200b" } }
      : { ...resume, summary: "\u200b" };
  }, [editing, emptyLine, resume, delayed]);
  const spec = getResumeSpec(deferred);
  // The chosen font (lazily loaded); measurements before it loads aren't final.
  const { ready } = useResumeFont(spec.font.family);
  const fontReady = ready && !emptyLine;
  const capacity = pageCapacity(spec);
  const [pagination, setPagination] = useState<PreviewPagination>({ resume: deferred, breaks: [], final: false });
  const regionRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef<HTMLElement | null>(null);

  // Marks are DOM attributes on the template's own elements (so the template
  // stays pure). Re-applied after every render, because the page re-renders.
  useLayoutEffect(() => {
    const page = regionRef.current?.querySelector<HTMLElement>("[data-preview-page]");
    if (!page) return;
    // Every element of the first key found: an entry split across two pages
    // (or its head and later bullets) has the same target on each part.
    const find = (keys: readonly string[]): HTMLElement[] => {
      for (const key of keys) {
        const found = [...page.querySelectorAll<HTMLElement>(`[data-target="${CSS.escape(key)}"]`)];
        if (found.length > 0) return found;
      }
      return [];
    };
    page.querySelectorAll("[data-highlight]").forEach((el) => el.removeAttribute("data-highlight"));
    page.querySelectorAll("[data-draft]").forEach((el) => el.removeAttribute("data-draft"));
    page.querySelectorAll("[data-draft-index]").forEach((el) => {
      el.removeAttribute("data-draft-index");
      el.removeAttribute("title");
    });
    (draftTargets ?? []).forEach((keys, index) =>
      find(keys).forEach((el) => {
        el.setAttribute("data-draft", "");
        if (onDraftClick) {
          el.setAttribute("data-draft-index", String(index));
          el.setAttribute("title", "Edit this change");
        }
      }),
    );

    const marked = highlight?.length ? find(highlight) : [];
    marked.forEach((el) => el.setAttribute("data-highlight", ""));
    const target = marked[0] ?? null;
    onHighlightElement?.(target);
    if (target && target !== scrolledTo.current && target.offsetParent !== null) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
    scrolledTo.current = target;
  });

  // Pagination: measure the rendered blocks and split them into pages. Block
  // heights don't depend on where the pages break, so this settles after one
  // extra render; runs before paint, so the old split never flashes.
  const measure = useCallback(() => {
    const root = pagesRef.current;
    const sizes = root ? measureBlocks(root) : null;
    if (!sizes) return; // hidden (the phone's Edit tab) or not laid out yet
    const breaks = paginate(sizes, capacity);
    setPagination((prev) =>
      prev.resume === deferred && prev.final === fontReady && sameBreaks(prev.breaks, breaks)
        ? prev
        : { resume: deferred, breaks, final: fontReady },
    );
  }, [deferred, capacity, fontReady]);
  useLayoutEffect(measure);
  // Also when the pages are first scaled or become visible (the phone's Preview
  // tab), and once web fonts have loaded: none of these re-render this pane.
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    const root = pagesRef.current;
    const observer = root ? new ResizeObserver(() => measure()) : null;
    if (root) observer?.observe(root);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [measure]);

  const onPaginationRef = useRef(onPagination);
  useEffect(() => {
    onPaginationRef.current = onPagination;
  }, [onPagination]);
  useEffect(() => {
    onPaginationRef.current?.(pagination);
  }, [pagination]);

  // One keyboard stop for the entire paper. Only enumerate fields during
  // navigation, never on typing or a background pagination pass.
  const [announcement, setAnnouncement] = useState("");
  function pointTo(field?: HTMLElement) {
    const pages = pagesRef.current;
    pages?.querySelector("[data-find-current]")?.removeAttribute("data-find-current");
    if (!field) return;
    field.dataset.findCurrent = "";
    field.scrollIntoView({ block: "nearest", inline: "nearest" });
    const key = field.dataset.find!;
    const editable = available && enabled && inline ? inlineField(key, deferred, inline) : undefined;
    setAnnouncement(editable ? "Edit " + describe(editable).label + " on the page" : fieldLabel(key, deferred));
  }

  function activate(key: string) {
    const cleared = regionRef.current?.querySelector<HTMLTextAreaElement>("[data-empty-bullet]");
    if (cleared) {
      cleared.focus();
      return;
    }
    const field = available && enabled && inline ? inlineField(key, deferred, inline) : undefined;
    if (field) setActive(field);
    else onFind?.(key, deferred);
  }

  function finish(direction?: number) {
    setActive(null);
    const root = pagesRef.current;
    if (direction === undefined || !active || !root) return;
    const key = describe(active).key;
    const leaves = Array.from(root.querySelectorAll<HTMLElement>("[data-find]"));
    const index = leaves.findIndex(leaf => leaf.dataset.find === key);
    const next = leaves[index + direction];
    if (direction && next?.dataset.find) {
      activate(next.dataset.find);
    } else {
      root.focus({ preventScroll: true });
      pointTo(next ?? leaves[index]);
    }
  }

  useEffect(() => {
    if (isBullet(active) && inline) {
      const rows = inline.registry.get(active.section)?.raw?.();
      const row = Array.isArray(rows) && rows.find(r => r.id === active.itemId);
      if (!row || JSON.stringify(row[active.field]) !== JSON.stringify(active.snapshot)) {
        const frame = requestAnimationFrame(() => {
          setActive(null);
          onFind?.(active.key, resume);
        });
        return () => cancelAnimationFrame(frame);
      }
    }
    if (active && typeof active === "object" && "itemId" in active &&
        JSON.stringify(resume[active.section].map(row => row.id)) !== active.order) {
      const frame = requestAnimationFrame(() => {
        setActive(null);
        onFind?.(active.key, resume);
      });
      return () => cancelAnimationFrame(frame);
    }
    if (active && (!available || !enabled)) {
      const frame = requestAnimationFrame(() => {
        setActive(null);
        if (!wide && inline && onFind) onFind(describe(active).key, resume);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [available, enabled, active, inline, onFind, resume, wide]);

  const pageCount = pagination.breaks.length + 1;

  return (
    <div ref={regionRef} role="region" aria-label="Resume preview" data-tour="live-preview" className={cn("relative flex flex-col gap-3", className)}>
      {available && (
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => writePreference(!enabled)}
          className="flex min-h-11 w-fit items-center gap-2 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <PencilIcon aria-hidden className="size-4 text-muted-foreground" />
          Edit on the page
          <span aria-hidden className={cn("flex h-5 w-9 items-center rounded-full px-0.5", enabled ? "bg-primary" : "bg-muted-foreground")}>
            <span className={cn("size-4 rounded-full bg-white shadow-sm motion-safe:transition-transform", enabled && "translate-x-4")} />
          </span>
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="font-heading text-sm font-semibold">Live preview</p>
          <PageCountChip count={pageCount} />
        </div>
        {tools}
      </div>
      {banner}

      {onFind && <span className="sr-only" role="status">{announcement}</span>}
      {/* data-preview-page: the pages the highlight and draft marks apply to (thumbnails don't have it). */}
      <div
        ref={pagesRef}
        data-preview-page
        data-inline-enabled={available && enabled || undefined}
        role={onFind ? "group" : undefined}
        tabIndex={onFind ? 0 : undefined}
        aria-label={available && enabled ? "Edit on the page. Use arrows to choose a field and Enter to edit or find it." : onFind ? "Find in form. Use arrow keys to choose a field and Enter to find it." : undefined}
        onFocus={onFind ? e => e.currentTarget.matches(":focus-visible") && pointTo(e.currentTarget.querySelector<HTMLElement>("[data-find]") ?? undefined) : undefined}
        onBlur={onFind ? () => pointTo() : undefined}
        onKeyDown={onFind ? e => {
          if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
          const fields = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-find]"));
          const i = fields.findIndex(f => f.hasAttribute("data-find-current"));
          if (e.key === "Enter") {
            e.preventDefault();
            const key = fields[i]?.dataset.find;
            if (key) activate(key);
            return;
          }
          const step = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 0;
          if (!step || !fields.length) return;
          e.preventDefault();
          pointTo(fields[(i + step + fields.length) % fields.length]);
        } : undefined}
        data-show-draft={showDraft || undefined}
        data-page-count={pageCount}
        // Mouse shortcut only: each draft's card has the same "Edit" as a button.
        onClick={(e) => {
          if (onFind) {
            const key = (e.target as HTMLElement).closest<HTMLElement>("[data-find]")?.dataset.find;
            if (key && !window.getSelection()?.toString()) activate(key);
            return;
          }
          const mark = (e.target as HTMLElement).closest<HTMLElement>("[data-draft-index]");
          if (mark && showDraft && onDraftClick) onDraftClick(Number(mark.dataset.draftIndex));
        }}
        className="flex flex-col gap-6 pb-1"
      >
        <ResumeTemplate
          resume={deferred}
          embedded
          findFields={!!onFind}
          breaks={pagination.breaks}
          frame={(node, index, count) => (
            <div className="flex flex-col gap-2">
              <ScaledPage zoom={zoom} pageClassName="rounded-md shadow-lg ring-1 ring-foreground/10">
                {node}
              </ScaledPage>
              {count > 1 ? (
                <p className="text-center text-xs font-medium text-muted-foreground">
                  Page {index + 1} of {count}
                </p>
              ) : null}
            </div>
          )}
        />
      </div>
      {editing && inline && (
        <div className="pointer-events-none absolute inset-0 overflow-clip">
          <InlineEditor
            key={describe(editing).key}
            selectField={setActive}
            announce={setAnnouncement}
            focusAdd={key => {
              const parent = inlineField(key,resume,inline);
              if (!parent) { finish(); onFind?.(key,resume); return; }
              setActive(parent);
              requestAnimationFrame(() => regionRef.current?.querySelector<HTMLButtonElement>("[data-add-line]")?.focus());
            }}
            pages={pagesRef}
            bridge={inline}
            field={editing}
            value={inlineValue(editing, resume)}
            stale={() => { finish(); onFind?.(describe(editing).key, resume); }}
            finish={finish}
          />
        </div>
      )}
    </div>
  );
}

function sameBreaks(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Page count above the preview. One page is the goal for most freshers; two is fine; three or more gets a gentle note. */
function PageCountChip({ count }: { count: number }) {
  if (count === 1) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-success">
        <CheckIcon className="size-3.5" aria-hidden />
        Fits on one page
      </p>
    );
  }
  if (count === 2) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FileTextIcon className="size-3.5" aria-hidden />2 pages
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 rounded-full bg-highlight px-2.5 py-1 text-xs font-semibold text-highlight-foreground">
      <TriangleAlertIcon className="size-3.5" aria-hidden />
      {count} pages: most fresher resumes fit on one or two
    </p>
  );
}
