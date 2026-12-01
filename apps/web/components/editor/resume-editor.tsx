"use client";

import type { Resume } from "@resumora/shared";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { saveResumeData } from "@/app/(app)/resume/[id]/actions";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { buttonVariants } from "@/components/ui/button";
import { BasicsForm } from "./basics-form";
import { SaveStatus } from "./save-status";
import { SectionNav } from "./section-nav";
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
import { EDITOR_SECTIONS, getEditorSection, type EditorSectionKey } from "./sections";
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
}: {
  id: string;
  title: string;
  initialData: Resume;
  initialSection: EditorSectionKey;
}) {
  const [doc, setDoc] = useState<Resume>(initialData);
  const docRef = useRef<Resume>(initialData);
  const [section, setSection] = useState<EditorSectionKey>(initialSection);
  const [invalid, setInvalid] = useState<ReadonlySet<EditorSectionKey>>(new Set());

  const save = useCallback((data: Resume) => saveResumeData(id, data), [id]);
  const autosave = useAutosave(save);
  const { schedule, flush } = autosave;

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
      // Shallow URL update: deep-linkable, no server round trip, form state kept.
      const url = key === "personal" ? window.location.pathname : `${window.location.pathname}?section=${key}`;
      window.history.replaceState(null, "", url);
      document.getElementById("editor-section-heading")?.focus();
    },
    [flush],
  );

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
        <PageContainer className="flex items-center justify-between gap-3 py-2">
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
        </PageContainer>
      </div>

      <PageContainer className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <aside className="lg:sticky lg:top-36 lg:self-start">
          <SectionNav resume={doc} active={section} invalid={invalid} onSelect={selectSection} />
        </aside>

        <section aria-labelledby="editor-section-heading" className="flex min-w-0 flex-col gap-6 pb-16">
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
        </section>
      </PageContainer>
    </>
  );
}
