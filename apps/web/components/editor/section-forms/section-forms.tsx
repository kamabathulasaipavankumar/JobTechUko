"use client";

import { importedPhone, type Resume } from "@jobtechuko/shared";
import { useMemo, type ReactNode } from "react";
import { BasicsForm } from "../basics-form";
import type { EditorSectionKey } from "../sections";
import { EducationForm } from "./education-form";
import { ExperienceForm } from "./experience-form";
import { ProjectsForm } from "./projects-form";
import { CertificationsForm, HighlightsForm, LanguagesForm, SkillsForm, SummaryForm } from "./simple-forms";

type Handler<K extends keyof Resume> = {
  onValidChange: (value: Resume[K]) => void;
  onValidityChange: (valid: boolean) => void;
};
export type SectionHandlers = { [K in EditorSectionKey]: Handler<K> };

/**
 * Stable per-section callbacks (so each form's subscription isn't torn down on
 * every render): valid values go to `update`, validity to `setValidity`.
 */
export function useSectionHandlers(
  update: (patch: Partial<Resume>) => void,
  setValidity: (key: EditorSectionKey, valid: boolean) => void,
): SectionHandlers {
  return useMemo(() => {
    const make = <K extends EditorSectionKey>(key: K): Handler<K> => ({
      onValidChange: (value) => update({ [key]: value } as Partial<Resume>),
      onValidityChange: (valid) => setValidity(key, valid),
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
}

/**
 * Every section form, seeded once from `initialData`. Used by the editor
 * (one visible section at a time) and the import review screen (all sections
 * as cards); `wrap` decides how each form is shown. Forms register with the
 * nearest SectionRegistryProvider.
 */
export function SectionForms({
  initialData,
  handlers,
  wrap,
}: {
  initialData: Resume;
  handlers: SectionHandlers;
  wrap: (key: EditorSectionKey, form: ReactNode) => ReactNode;
}) {
  const d = initialData;
  return (
    <>
      {wrap("personal", <BasicsForm originalPhone={importedPhone(d)} defaultValues={d.personal} {...handlers.personal} />)}
      {wrap("summary", <SummaryForm defaultValue={d.summary} {...handlers.summary} />)}
      {wrap("education", <EducationForm defaultItems={d.education} {...handlers.education} />)}
      {wrap("experience", <ExperienceForm defaultItems={d.experience} {...handlers.experience} />)}
      {wrap("projects", <ProjectsForm defaultItems={d.projects} {...handlers.projects} />)}
      {wrap("skills", <SkillsForm defaultItems={d.skills} {...handlers.skills} />)}
      {wrap("certifications", <CertificationsForm defaultItems={d.certifications} {...handlers.certifications} />)}
      {wrap(
        "achievements",
        <HighlightsForm kind="achievements" defaultItems={d.achievements} {...handlers.achievements} />,
      )}
      {wrap(
        "positionsOfResponsibility",
        <HighlightsForm
          kind="positionsOfResponsibility"
          defaultItems={d.positionsOfResponsibility}
          {...handlers.positionsOfResponsibility}
        />,
      )}
      {wrap(
        "extracurriculars",
        <HighlightsForm kind="extracurriculars" defaultItems={d.extracurriculars} {...handlers.extracurriculars} />,
      )}
      {wrap("languages", <LanguagesForm defaultItems={d.languages} {...handlers.languages} />)}
    </>
  );
}
