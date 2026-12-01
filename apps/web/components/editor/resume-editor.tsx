"use client";

import type { PersonalInfo, Resume } from "@resumora/shared";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { saveResumeData } from "@/app/(app)/resume/[id]/actions";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { FadeIn } from "@/components/motion/fade-in";
import { buttonVariants } from "@/components/ui/button";
import { BasicsForm } from "./basics-form";
import { SaveStatus } from "./save-status";
import { SectionNav } from "./section-nav";
import { getEditorSection, type EditorSectionKey } from "./sections";
import { useAutosave } from "./use-autosave";

const SECTION_INTRO: Partial<Record<EditorSectionKey, string>> = {
  personal: "Your name, contact details and links. This is the top of your resume.",
};

/**
 * Editor shell: holds the full resume document, routes each section's valid
 * changes into it and autosaves the whole document (validated again on the server).
 */
export function ResumeEditor({
  id,
  title,
  initialData,
  initialSection,
}: {
  id: string;
  title: string;
  initialData: Resume;
  initialSection: EditorSectionKey;
}) {
  const [doc, setDoc] = useState<Resume>(initialData);
  const docRef = useRef<Resume>(initialData);
  const [section, setSection] = useState<EditorSectionKey>(initialSection);

  const save = useCallback((data: Resume) => saveResumeData(id, data), [id]);
  const autosave = useAutosave(save);
  const { schedule, markInvalid, settle, flush } = autosave;

  const update = useCallback(
    (patch: Partial<Resume>) => {
      const current = docRef.current;
      const next = { ...current, ...patch };
      // Skip no-op updates (form re-validation, normalizers that changed nothing).
      if (JSON.stringify(next) === JSON.stringify(current)) {
        settle();
        return;
      }
      docRef.current = next;
      setDoc(next);
      schedule(next);
    },
    [schedule, settle],
  );

  const onBasicsChange = useCallback((personal: PersonalInfo) => update({ personal }), [update]);

  const selectSection = useCallback(
    (key: EditorSectionKey) => {
      flush();
      setSection(key);
      // Shallow URL update: deep-linkable, no server round trip, form state kept.
      const url = key === "personal" ? window.location.pathname : `${window.location.pathname}?section=${key}`;
      window.history.replaceState(null, "", url);
      document.getElementById("editor-section-heading")?.focus();
    },
    [flush],
  );

  const current = getEditorSection(section);
  const status = current.status(doc);
  const count = typeof status === "number" ? status : status ? 1 : 0;

  return (
    <>
      {/* Sticky editor bar: keeps the save status visible while scrolling. */}
      <div className="sticky top-16 z-30 -mt-8 mb-6 border-b bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75 sm:-mt-10">
        <PageContainer className="flex items-center justify-between gap-3 py-2">
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "ghost", className: "-ml-3 shrink-0" })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            <span className="hidden sm:inline">Dashboard</span>
            <span className="sr-only sm:hidden">Back to dashboard</span>
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-center font-heading text-base font-semibold sm:text-left sm:text-lg" title={title}>
            {title}
          </h1>
          <SaveStatus status={autosave.status} onRetry={autosave.retry} />
        </PageContainer>
      </div>

      <PageContainer className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <aside className="lg:sticky lg:top-36 lg:self-start">
          <SectionNav resume={doc} active={section} onSelect={selectSection} />
        </aside>

        <section aria-labelledby="editor-section-heading" className="flex min-w-0 flex-col gap-6 pb-16">
          <div className="flex flex-col gap-1">
            <h2 id="editor-section-heading" tabIndex={-1} className="font-heading text-2xl font-bold tracking-tight outline-none">
              {current.label}
            </h2>
            {SECTION_INTRO[section] ? <p className="text-muted-foreground">{SECTION_INTRO[section]}</p> : null}
          </div>

          {/* Basics stays mounted (hidden) so its form state survives section switches. */}
          <div hidden={section !== "personal"}>
            <BasicsForm defaultValues={initialData.personal} onValidChange={onBasicsChange} onInvalid={markInvalid} />
          </div>

          {section !== "personal" ? (
            <FadeIn key={section}>
              <EmptyState
                icon={current.icon}
                title={`${current.label} editing is coming next`}
                description={
                  count > 0
                    ? `${count} ${count === 1 ? "entry is" : "entries are"} already saved in this resume and will appear here.`
                    : "You'll be able to add and edit this section soon."
                }
              />
            </FadeIn>
          ) : null}
        </section>
      </PageContainer>
    </>
  );
}
