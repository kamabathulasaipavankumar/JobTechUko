"use client";

import {
  CertificationSchema,
  HighlightSchema,
  LanguageSchema,
  ResumeSchema,
  SkillGroupSchema,
  type Certification,
  type Highlight,
  type SkillGroup,
} from "@jobtechuko/shared";
import {
  AwardIcon,
  BadgeCheckIcon,
  LanguagesIcon,
  MedalIcon,
  UsersRoundIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { cleanObject } from "../clean";
import { cleanedResolver } from "../cleaned-resolver";
import { FieldIdPrefix } from "../fields/field-utils";
import { SelectField } from "../fields/select-field";
import { StringListField } from "../fields/string-list-field";
import { TextField } from "../fields/text-field";
import { TextareaField } from "../fields/textarea-field";
import { ListSection } from "../list-section";
import { normalizeUrl } from "../normalize";
import { focusWithin, useRegisterSection, useValidateOnMount } from "../section-registry";

type Language = z.output<typeof LanguageSchema>;
type Handlers<T> = {
  defaultItems: T[];
  onValidChange: (items: T[]) => void;
  onValidityChange: (valid: boolean) => void;
};

const text = (v: unknown) => (v ? String(v) : "");

/* ------------------------------------------------------------------ Skills */

const SKILL_CATEGORIES = ["Languages", "Frameworks", "Databases", "Tools", "Cloud", "Soft skills"];

function SkillFields({ index, listId }: { index: number; listId: string }) {
  const base = `items.${index}`;
  return (
    <>
      <TextField
        name={`${base}.category`}
        label="Category"
        required
        aria-required="true"
        maxLength={50}
        list={listId}
        placeholder="Languages"
      />
      <div className="col-span-full">
        <StringListField
          name={`${base}.skills`}
          label="Skills"
          noun="skill"
          max={25}
          itemMaxLength={40}
          placeholder="Java"
          hint="Paste a comma-separated list (e.g. Java, Python, SQL) to add them all."
          splitCommas
        />
      </div>
    </>
  );
}

export function SkillsForm(props: Handlers<SkillGroup>) {
  const listId = useId();
  return (
    <>
      <datalist id={listId}>
        {SKILL_CATEGORIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <ListSection
        section="skills"
        itemSchema={SkillGroupSchema}
        newItem={() => ({ id: crypto.randomUUID(), category: "", skills: [""] })}
        summary={(item) => {
          const skills = Array.isArray(item.skills) ? item.skills.filter(Boolean) : [];
          return [text(item.category), skills.slice(0, 4).join(", ") + (skills.length > 4 ? "…" : "")]
            .filter(Boolean)
            .join(" · ");
        }}
        noun="skill group"
        icon={WrenchIcon}
        emptyText="Group your skills, e.g. Languages, Frameworks, Tools. Keep them relevant to the roles you want."
        renderFields={(index) => <SkillFields index={index} listId={listId} />}
        {...props}
      />
    </>
  );
}

/* ---------------------------------------------------------- Certifications */

const ISSUERS = ["NPTEL", "Coursera", "Udemy", "AWS", "Google", "Microsoft", "Cisco", "HackerRank", "Infosys Springboard"];

function CertificationFields({ index, listId }: { index: number; listId: string }) {
  const base = `items.${index}`;
  return (
    <>
      <TextField
        name={`${base}.name`}
        label="Certificate name"
        required
        aria-required="true"
        maxLength={150}
        placeholder="Programming in Java"
      />
      <TextField name={`${base}.issuer`} label="Issued by" optional maxLength={100} list={listId} placeholder="NPTEL" />
      <TextField name={`${base}.date`} label="Date" type="month" optional hint="Month and year" />
      <TextField
        name={`${base}.credentialUrl`}
        label="Credential link"
        type="url"
        inputMode="url"
        optional
        normalize={normalizeUrl}
        placeholder="nptel.ac.in/noc/…"
      />
    </>
  );
}

export function CertificationsForm(props: Handlers<Certification>) {
  const listId = useId();
  return (
    <>
      <datalist id={listId}>
        {ISSUERS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <ListSection
        section="certifications"
        itemSchema={CertificationSchema}
        newItem={() => ({ id: crypto.randomUUID(), name: "" })}
        summary={(item) => [text(item.name), text(item.issuer)].filter(Boolean).join(" · ")}
        noun="certification"
        icon={BadgeCheckIcon}
        emptyText="Add NPTEL, Coursera or industry certifications that support the roles you're applying for."
        renderFields={(index) => <CertificationFields index={index} listId={listId} />}
        {...props}
      />
    </>
  );
}

/* --------------------------------- Achievements / Positions / Extracurriculars */

export type HighlightKind = "achievements" | "positionsOfResponsibility" | "extracurriculars";

const HIGHLIGHT_COPY: Record<
  HighlightKind,
  { noun: string; icon: LucideIcon; title: string; titlePlaceholder: string; orgPlaceholder: string; empty: string }
> = {
  achievements: {
    noun: "achievement",
    icon: AwardIcon,
    title: "Achievement",
    titlePlaceholder: "Winner, Smart India Hackathon 2025",
    orgPlaceholder: "Ministry of Education",
    empty: "Hackathons, coding contests, scholarships, ranks and awards.",
  },
  positionsOfResponsibility: {
    noun: "position",
    icon: UsersRoundIcon,
    title: "Position",
    titlePlaceholder: "Technical Lead",
    orgPlaceholder: "Coding Club",
    empty: "Team or club lead, event coordinator, class representative, community volunteer…",
  },
  extracurriculars: {
    noun: "activity",
    icon: MedalIcon,
    title: "Activity",
    titlePlaceholder: "NSS volunteer",
    orgPlaceholder: "National Service Scheme",
    empty: "Sports, NSS/NCC, cultural fests, volunteering and other activities.",
  },
};

function HighlightFields({ index, kind }: { index: number; kind: HighlightKind }) {
  const base = `items.${index}`;
  const copy = HIGHLIGHT_COPY[kind];
  return (
    <>
      <TextField
        name={`${base}.title`}
        label={copy.title}
        required
        aria-required="true"
        maxLength={150}
        placeholder={copy.titlePlaceholder}
      />
      <TextField
        name={`${base}.organization`}
        label="Organization / event"
        optional
        maxLength={150}
        placeholder={copy.orgPlaceholder}
      />
      <TextField name={`${base}.date`} label="Date" type="month" optional hint="Month and year" />
      <div className="col-span-full">
        <TextareaField name={`${base}.description`} label="Details (optional)" maxLength={300} rows={2} />
      </div>
    </>
  );
}

export function HighlightsForm({ kind, ...props }: Handlers<Highlight> & { kind: HighlightKind }) {
  const copy = HIGHLIGHT_COPY[kind];
  return (
    <ListSection
      section={kind}
      itemSchema={HighlightSchema}
      newItem={() => ({ id: crypto.randomUUID(), title: "" })}
      summary={(item) => [text(item.title), text(item.organization)].filter(Boolean).join(" · ")}
      noun={copy.noun}
      icon={copy.icon}
      emptyText={copy.empty}
      renderFields={(index) => <HighlightFields index={index} kind={kind} />}
      {...props}
    />
  );
}

/* --------------------------------------------------------------- Languages */

const PROFICIENCY = [
  { value: "native", label: "Native" },
  { value: "fluent", label: "Fluent" },
  { value: "professional", label: "Professional" },
  { value: "intermediate", label: "Intermediate" },
  { value: "basic", label: "Basic" },
] as const;

export function LanguagesForm(props: Handlers<Language>) {
  return (
    <ListSection
      section="languages"
      itemSchema={LanguageSchema}
      newItem={() => ({ id: crypto.randomUUID(), name: "" })}
      summary={(item) => {
        const level = PROFICIENCY.find((p) => p.value === item.proficiency)?.label;
        return [text(item.name), level].filter(Boolean).join(" · ");
      }}
      noun="language"
      icon={LanguagesIcon}
      emptyText="English, Hindi, your regional language… Multilingual candidates stand out."
      renderFields={(index) => (
        <>
          <TextField
            name={`items.${index}.name`}
            label="Language"
            required
            aria-required="true"
            maxLength={40}
            placeholder="Tamil"
          />
          <SelectField
            name={`items.${index}.proficiency`}
            label="Proficiency"
            placeholder="Not specified"
            options={PROFICIENCY}
          />
        </>
      )}
      {...props}
    />
  );
}

/* ----------------------------------------------------------------- Summary */

const SummaryFormSchema = z.object({ summary: ResumeSchema.shape.summary });
type SummaryValues = { summary?: string };

export function SummaryForm({
  defaultValue,
  onValidChange,
  onValidityChange,
}: {
  defaultValue: string | undefined;
  onValidChange: (summary: string | undefined) => void;
  onValidityChange: (valid: boolean) => void;
}) {
  const form = useForm<SummaryValues>({
    resolver: cleanedResolver<SummaryValues>(SummaryFormSchema, (v) => cleanObject(v)),
    defaultValues: { summary: defaultValue },
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const { subscribe } = form;
  const formRef = useRef<HTMLFormElement>(null);

  // Document -> form path (B1).
  useRegisterSection("summary", {
    raw: () => form.getValues(),
    writeText: (field, value) => {
      if (field === "summary") form.setValue(field, value, { shouldDirty: true, shouldValidate: true });
    },
    read: () => {
      const result = SummaryFormSchema.safeParse(cleanObject(form.getValues()));
      return result.success ? { valid: true, value: result.data.summary } : { valid: false };
    },
    reset: (value) => form.reset({ summary: (value as string | undefined) ?? "" }),
    reveal: () => focusWithin(formRef.current, "summary-"),
  });

  const report = useCallback(
    (values: SummaryValues) => {
      const result = SummaryFormSchema.safeParse(cleanObject(values));
      onValidityChange(result.success);
      if (result.success) onValidChange(result.data.summary);
    },
    [onValidChange, onValidityChange],
  );
  useEffect(
    () => subscribe({ formState: { values: true }, callback: ({ values }) => report(values as SummaryValues) }),
    [subscribe, report],
  );
  useValidateOnMount(form.trigger, () => report(form.getValues()));

  return (
    <FormProvider {...form}>
      <FieldIdPrefix.Provider value="summary-">
        <form ref={formRef} noValidate onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-4">
          <TextareaField
            name="summary"
            label="Professional summary"
            maxLength={600}
            rows={5}
            placeholder="Backend developer with 3 years building payment APIs in Node.js… or: Final-year B.Tech CSE student who…"
            hint="2–3 lines: who you are, your strongest skills, and the role you want. Skip clichés like “hardworking”."
          />
        </form>
      </FieldIdPrefix.Provider>
    </FormProvider>
  );
}
