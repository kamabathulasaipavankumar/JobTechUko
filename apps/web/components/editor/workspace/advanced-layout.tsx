"use client";

import {
  CONTACT_ITEMS,
  SECTION_TITLE,
  SectionTitleSchema,
  orderedSections,
  type ContactItem,
  type Resume,
  type ResumeLayout,
  type SectionKey,
} from "@jobtechuko/shared";
import { getDefaultSpec } from "@jobtechuko/templates";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Segmented } from "./segmented";

export type LayoutField = keyof ResumeLayout;
export type LayoutChange = <K extends LayoutField>(key: K, value: ResumeLayout[K]) => void;

const CONTACT_LABEL: Record<ContactItem, string> = { email: "Email", phone: "Phone", location: "City", links: "Links" };

/**
 * "Advanced layout" (`meta.style.layout`), folded under the Style tab: how
 * the header, section titles, entries, projects, skills and dates are laid
 * out. Each control shows the template's own choice until the student picks
 * another; every change shows in the live preview at once and autosaves
 * (one undo step per option per burst). "Reset to template defaults" clears it.
 */
export function AdvancedLayout({ resume, onChange }: { resume: Resume; onChange: LayoutChange }) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const layout = resume.meta.style?.layout ?? {};
  // The template's own choices, or with "Your original layout" chosen, its detected ones.
  const base = getDefaultSpec(resume);

  const separator = layout.contactSeparator ?? (base.header.contact === "gap" ? "none" : base.header.separator === "·" ? "dot" : "pipe");
  const order = layout.contactOrder ?? base.header.contactOrder;
  const color = layout.headingColor ?? (base.heading.color === "accent" ? "accent" : base.heading.color === "ink" ? "black" : undefined);

  return (
    <section className="flex flex-col gap-4 border-t pt-4" aria-label="Advanced layout">
      <Button
        variant="ghost"
        className="-mx-2 justify-between px-2 text-base font-semibold"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((o) => !o)}
      >
        Advanced layout
        <ChevronDownIcon aria-hidden className={cn("transition-transform duration-150", open && "rotate-180")} />
      </Button>
      <div id={regionId} hidden={!open} className="flex flex-col gap-6">
        <p className="-mt-2 text-xs text-muted-foreground">
          How your header, section titles and entries are arranged. Your content and the one-column, ATS-friendly layout stay the same.
        </p>

        <Group title="Header">
          <Segmented
            legend="Between contact details"
            name="layout-contact-separator"
            options={[
              { value: "none", label: "Space" },
              { value: "dot", label: "· Dot" },
              { value: "pipe", label: "| Bar" },
            ]}
            value={separator}
            onChange={(v) => onChange("contactSeparator", v)}
          />
          <ContactOrder order={order} onChange={(next) => onChange("contactOrder", next)} />
        </Group>

        <Group title="Section titles">
          <Segmented
            legend="Letters"
            name="layout-heading-case"
            options={[
              { value: "upper", label: "UPPERCASE" },
              { value: "title", label: "Title Case" },
            ]}
            value={layout.headingCase ?? base.heading.case}
            onChange={(v) => onChange("headingCase", v)}
          />
          <Segmented
            legend="Weight"
            name="layout-heading-weight"
            options={[
              { value: "semibold", label: "Semibold" },
              { value: "bold", label: "Bold" },
            ]}
            value={layout.headingWeight ?? (base.heading.weight === 700 ? "bold" : "semibold")}
            onChange={(v) => onChange("headingWeight", v)}
          />
          <Segmented
            legend="Colour"
            hint={color === undefined ? "This template uses grey titles." : undefined}
            name="layout-heading-color"
            options={[
              { value: "accent", label: "Accent" },
              { value: "black", label: "Black" },
            ]}
            value={color}
            onChange={(v) => onChange("headingColor", v)}
          />
          <Segmented
            legend="Line under each title"
            name="layout-heading-rule"
            options={[
              { value: "on", label: "On" },
              { value: "off", label: "Off" },
            ]}
            value={(layout.headingRule ?? base.heading.variant === "rule") ? "on" : "off"}
            onChange={(v) => onChange("headingRule", v === "on")}
          />
          <SectionTitles resume={resume} titles={layout.sectionTitles ?? {}} onChange={(t) => onChange("sectionTitles", t)} />
        </Group>

        <Group title="Entries">
          <Segmented
            legend="Experience"
            hint="Role first: “Role — Company”. Company first: the company and city, then your role in italics."
            name="layout-entry"
            options={[
              { value: "role-first", label: "Role first" },
              { value: "company-first", label: "Company first" },
            ]}
            value={layout.entryLayout ?? base.entry.layout}
            onChange={(v) => onChange("entryLayout", v)}
          />
          <Segmented
            legend="Dates"
            name="layout-date-position"
            options={[
              { value: "right", label: "Right-aligned" },
              { value: "inline", label: "After the title" },
            ]}
            value={layout.datePosition ?? base.entry.date}
            onChange={(v) => onChange("datePosition", v)}
          />
          <Segmented
            legend="Project tech stack"
            name="layout-project-tech"
            options={[
              { value: "line", label: "Own line" },
              { value: "inline", label: "After the name" },
            ]}
            value={layout.projectTech ?? base.projects.tech}
            onChange={(v) => onChange("projectTech", v)}
          />
          <Segmented
            legend="Project organization"
            name="layout-project-org"
            options={[
              { value: "title", label: "In the title" },
              { value: "right", label: "Right-aligned" },
            ]}
            value={layout.projectOrg ?? base.projects.org}
            onChange={(v) => onChange("projectOrg", v)}
          />
          <Segmented
            legend="Skills"
            hint={base.skills === "inline" && !layout.skillsLayout ? "This template runs the groups together on one line." : undefined}
            name="layout-skills"
            options={[
              { value: "rows", label: "Labelled rows" },
              { value: "list", label: "One list" },
            ]}
            value={layout.skillsLayout ?? (base.skills === "list" ? "list" : base.skills === "lines" ? "rows" : undefined)}
            onChange={(v) => onChange("skillsLayout", v)}
          />
        </Group>
      </div>
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-4">
      <h3 id={id} className="font-heading text-sm font-bold">
        {title}
      </h3>
      {children}
    </div>
  );
}

/** The contact items in order, each with 44px move up / down buttons; the move is announced. */
function ContactOrder({ order, onChange }: { order: readonly ContactItem[]; onChange: (order: ContactItem[]) => void }) {
  const labelId = useId();
  const [announce, setAnnounce] = useState("");
  const items = order.length === CONTACT_ITEMS.length ? order : CONTACT_ITEMS;
  const move = (from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
    setAnnounce(`${CONTACT_LABEL[item!]} moved to position ${to + 1} of ${next.length}.`);
    // Focus follows the moved item (the same button, if it still exists there).
    requestAnimationFrame(() => {
      const button = document.querySelector<HTMLButtonElement>(`[data-contact-move="${item}-${to > from ? "down" : "up"}"]:not(:disabled)`);
      (button ?? document.querySelector<HTMLButtonElement>(`[data-contact-move^="${item}-"]:not(:disabled)`))?.focus();
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-medium">
        Order of contact details
      </span>
      <ol aria-labelledby={labelId} className="flex flex-col gap-2">
        {items.map((item, i) => (
          <li key={item} className="flex items-center justify-between gap-2 rounded-lg border bg-card py-1 pr-1 pl-3 text-sm">
            <span>
              <span className="sr-only">{i + 1}. </span>
              {CONTACT_LABEL[item]}
            </span>
            <span className="flex gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                data-contact-move={`${item}-up`}
                aria-label={`Move ${CONTACT_LABEL[item]} up`}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUpIcon aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                data-contact-move={`${item}-down`}
                aria-label={`Move ${CONTACT_LABEL[item]} down`}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDownIcon aria-hidden />
              </Button>
            </span>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}

/**
 * A title per section the resume shows ("Technical Skills" for Skills). Empty
 * = the standard title. Saved only while valid (one line, letters, ≤ 40
 * characters, no brackets); the error shows under the field until then.
 */
function SectionTitles({
  resume,
  titles,
  onChange,
}: {
  resume: Resume;
  titles: NonNullable<ResumeLayout["sectionTitles"]>;
  onChange: (titles: ResumeLayout["sectionTitles"]) => void;
}) {
  const sections = orderedSections(resume);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">Rename sections</legend>
      <p className="-mt-1 text-xs text-muted-foreground">Leave a field empty for the template title. Standard titles are easiest for ATS to read.</p>
      {sections.map((key) => (
        <SectionTitleField
          key={key}
          section={key}
          defaultTitle={getDefaultSpec(resume).titles?.[key] ?? SECTION_TITLE[key]}
          saved={titles[key]}
          onCommit={(value) => {
            const next = { ...titles };
            if (value === undefined) delete next[key];
            else next[key] = value;
            onChange(Object.keys(next).length > 0 ? next : undefined);
          }}
        />
      ))}
    </fieldset>
  );
}

function SectionTitleField({ section, defaultTitle, saved, onCommit }: { defaultTitle: string; section: SectionKey; saved: string | undefined; onCommit: (value: string | undefined) => void }) {
  const id = useId();
  const [value, setValue] = useState(saved ?? "");
  const [error, setError] = useState<string | null>(null);
  // An undo or a reset changes the saved title: show it. The field's own save
  // (trimmed) matches what is being typed, so the typing is kept.
  const [prevSaved, setPrevSaved] = useState(saved);
  if (prevSaved !== saved) {
    setPrevSaved(saved);
    if ((saved ?? "") !== value.trim()) {
      setValue(saved ?? "");
      setError(null);
    }
  }
  const change = (next: string) => {
    setValue(next);
    if (next.trim() === "") {
      setError(null);
      if (saved !== undefined) onCommit(undefined);
      return;
    }
    const parsed = SectionTitleSchema.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Use letters, without brackets.");
      return;
    }
    setError(null);
    if (parsed.data !== saved) onCommit(parsed.data);
  };
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm">
        {SECTION_TITLE[section]}
      </label>
      <Input
        id={id}
        value={value}
        placeholder={defaultTitle}
        aria-label={`Title for ${SECTION_TITLE[section]}`}
        maxLength={60}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => change(e.target.value)}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
