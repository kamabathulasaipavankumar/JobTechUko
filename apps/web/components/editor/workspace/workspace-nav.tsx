"use client";

import { EyeIcon, GaugeIcon, MessagesSquareIcon, PaletteIcon, PenLineIcon, TargetIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { WORKSPACE_MODES, modeOfView, type EditorView, type WorkspaceMode } from "../sections";

export const VIEW_META: Record<EditorView, { label: string; icon: LucideIcon }> = {
  analysis: { label: "Analysis", icon: GaugeIcon },
  tailoring: { label: "Tailoring", icon: TargetIcon },
  edit: { label: "Edit", icon: PenLineIcon },
  chat: { label: "Chat", icon: MessagesSquareIcon },
  preview: { label: "Preview", icon: EyeIcon },
  design: { label: "Design", icon: PaletteIcon },
};

/** The panel each view's tab controls. */
export const panelId = (view: EditorView) => `workspace-panel-${view}`;
/** The rail tab that labels each mode panel (it exists in the DOM at every width). */
export const railTabId = (mode: WorkspaceMode) => `workspace-rail-${mode}`;

/** Arrow keys move between tabs (roving tabindex), as in the WAI-ARIA tabs pattern. */
function onArrow<T extends string>(e: React.KeyboardEvent, items: readonly T[], index: number, keys: [string, string], go: (v: T) => string) {
  if (e.key !== keys[0] && e.key !== keys[1] && e.key !== "Home" && e.key !== "End") return;
  e.preventDefault();
  const next =
    e.key === "Home"
      ? items[0]!
      : e.key === "End"
        ? items[items.length - 1]!
        : items[(index + (e.key === keys[1] ? 1 : -1) + items.length) % items.length]!;
  document.getElementById(go(next))?.focus();
}

/**
 * Desktop (md and up): a vertical rail of modes. Labels show from lg; below
 * that only icons (with the label as the accessible name).
 */
export function WorkspaceRail({ view, onChange }: { view: EditorView; onChange: (view: EditorView) => void }) {
  const active = modeOfView(view);
  return (
    <div
      role="tablist"
      aria-label="Workspace mode"
      aria-orientation="vertical"
      className="hidden w-16 shrink-0 flex-col gap-1 border-r bg-card p-1.5 md:flex lg:w-20"
    >
      {WORKSPACE_MODES.map((mode, index) => {
        const { label, icon: Icon } = VIEW_META[mode];
        const selected = active === mode;
        return (
          <button
            key={mode}
            type="button"
            role="tab"
            id={railTabId(mode)}
            aria-selected={selected}
            aria-controls={panelId(mode)}
            aria-label={label}
            tabIndex={selected ? 0 : -1}
            data-tour={`mode-${mode}`}
            onClick={() => onChange(mode)}
            onKeyDown={(e) =>
              onArrow(e, WORKSPACE_MODES, index, ["ArrowUp", "ArrowDown"], (m) => {
                onChange(m);
                return railTabId(m);
              })
            }
            className={cn(
              "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium transition-colors duration-150",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-5" aria-hidden />
            <span className="hidden lg:block" aria-hidden>
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const BOTTOM_VIEWS: readonly EditorView[] = ["analysis", "tailoring", "edit", "chat", "preview"];
export const bottomTabId = (view: EditorView) => `workspace-tab-${view}`;

/** Phones (below md): the modes plus Preview as a fixed bottom tab bar. */
export function WorkspaceBottomTabs({ view, onChange }: { view: EditorView; onChange: (view: EditorView) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Workspace"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-card/85 md:hidden"
    >
      {BOTTOM_VIEWS.map((v, index) => {
        const { label, icon: Icon } = VIEW_META[v];
        const selected = view === v;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            id={bottomTabId(v)}
            aria-selected={selected}
            aria-controls={panelId(v)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(v)}
            onKeyDown={(e) =>
              onArrow(e, BOTTOM_VIEWS, index, ["ArrowLeft", "ArrowRight"], (next) => {
                onChange(next);
                return bottomTabId(next);
              })
            }
            className={cn(
              "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 text-xs font-medium",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
              selected ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}
