"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useHydrated } from "@/lib/use-hydrated";

type Tab = { id: string; label: string; panel: ReactNode };

/**
 * WAI-ARIA tabs with automatic activation: arrows, Home and End move between
 * tabs, Tab moves into the visible panel. Only one panel is shown. All panels
 * share one grid cell (inactive ones invisible and inert), so the tallest sets
 * the height and switching never moves the page; each slider keeps its
 * position. Without scripts the tab list is hidden and every panel is shown
 * with its label (landing.css).
 */
export function ExampleTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const id = useId();
  const [active, setActive] = useState(0);
  // Inert only once scripts run: without them every panel is shown (landing.css).
  const hydrated = useHydrated();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent) {
    const last = tabs.length - 1;
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1,
      Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    refs.current[next]?.focus();
  }

  return (
    <div className="landing-examples min-w-0">
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="mb-4 flex gap-2 border-b">
        {tabs.map((tab, index) => (
          <button key={tab.id} ref={el => { refs.current[index] = el; }} type="button" role="tab"
            id={`${id}-tab-${tab.id}`} aria-controls={`${id}-panel-${tab.id}`}
            aria-selected={index === active} tabIndex={index === active ? 0 : -1} onClick={() => setActive(index)}
            className="-mb-px min-h-11 cursor-pointer border-b-2 border-transparent px-3 text-sm font-semibold text-muted-foreground hover:text-foreground aria-selected:border-primary aria-selected:text-primary">
            {tab.label}
          </button>
        ))}
      </div>
      <div className="landing-panels grid">
        {tabs.map((tab, index) => (
          <div key={tab.id} role="tabpanel" id={`${id}-panel-${tab.id}`} aria-labelledby={`${id}-tab-${tab.id}`}
            data-label={tab.label} inert={hydrated && index !== active} className="col-start-1 row-start-1 flex min-w-0 flex-col"
            style={index === active ? undefined : { visibility: "hidden" }}>
            {tab.panel}
          </div>
        ))}
      </div>
    </div>
  );
}
