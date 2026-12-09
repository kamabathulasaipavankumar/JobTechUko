"use client";

import { EducationSchema, type Education } from "@jobtechuko/shared";
import { GraduationCapIcon } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { DateRangeField } from "../fields/date-range-field";
import { ScoreField } from "../fields/score-field";
import { SelectField } from "../fields/select-field";
import { StringListField } from "../fields/string-list-field";
import { TextField } from "../fields/text-field";
import { ListSection } from "../list-section";

const LEVELS = [
  { value: "class_10", label: "Class X" },
  { value: "class_12", label: "Class XII" },
  { value: "diploma", label: "Diploma" },
  { value: "undergraduate", label: "Undergraduate (UG)" },
  { value: "postgraduate", label: "Postgraduate (PG)" },
  { value: "doctorate", label: "Doctorate (PhD)" },
  { value: "other", label: "Other" },
] as const;

const LEVEL_LABEL = Object.fromEntries(LEVELS.map((l) => [l.value, l.label.replace(/ \(.*\)$/, "")]));
const SCHOOL = new Set(["class_10", "class_12"]);

function scoreText(score: unknown) {
  if (!score || typeof score !== "object") return "";
  const s = score as { type?: string; value?: unknown; outOf?: unknown };
  if (s.value === undefined || s.value === "") return "";
  if (s.type === "cgpa") return `CGPA ${s.value}`;
  if (s.type === "percentage") return `${s.value}%`;
  if (s.type === "grade") return `Grade ${s.value}`;
  return "";
}

function summary(item: Record<string, unknown>) {
  const level = String(item.level ?? "");
  const title = SCHOOL.has(level)
    ? LEVEL_LABEL[level]
    : [item.degree, item.fieldOfStudy].filter(Boolean).join(", ") || LEVEL_LABEL[level];
  return [title, item.institution, scoreText(item.score)].filter(Boolean).join(" · ");
}

function EducationFields({ index }: { index: number }) {
  const base = `items.${index}`;
  const { control } = useFormContext();
  const level = useWatch({ control, name: `${base}.level` }) as string | undefined;
  const school = SCHOOL.has(level ?? "");

  return (
    <>
      <SelectField name={`${base}.level`} label="Level" options={LEVELS} />
      <TextField
        name={`${base}.institution`}
        label={school ? "School" : "College / institution"}
        required
        aria-required="true"
        maxLength={150}
        placeholder={school ? "Kendriya Vidyalaya, Coimbatore" : "PSG College of Technology"}
      />
      {school ? null : (
        <>
          <TextField name={`${base}.degree`} label="Degree" optional maxLength={100} placeholder="B.Tech" />
          <TextField
            name={`${base}.fieldOfStudy`}
            label="Field of study"
            optional
            maxLength={100}
            placeholder="Computer Science and Engineering"
          />
        </>
      )}
      <TextField
        name={`${base}.boardOrUniversity`}
        label={school ? "Board" : "University"}
        optional
        maxLength={150}
        placeholder={school ? "CBSE / State Board" : "Anna University"}
      />
      {school ? (
        <DateRangeField name={`${base}.dates`} mode="year" />
      ) : (
        <DateRangeField name={`${base}.dates`} currentLabel="I'm currently studying here" />
      )}
      <ScoreField name={`${base}.score`} />
      <div className="col-span-full">
        <StringListField
          name={`${base}.highlights`}
          label="Highlights (optional)"
          noun="highlight"
          max={5}
          itemMaxLength={300}
          placeholder="Ranked 3rd in the department"
        />
      </div>
    </>
  );
}

export function EducationForm({
  defaultItems,
  onValidChange,
  onValidityChange,
}: {
  defaultItems: Education[];
  onValidChange: (items: Education[]) => void;
  onValidityChange: (valid: boolean) => void;
}) {
  return (
    <ListSection
      section="education"
      itemSchema={EducationSchema}
      defaultItems={defaultItems}
      newItem={() => ({ id: crypto.randomUUID(), level: "undergraduate", institution: "", highlights: [] })}
      summary={summary}
      noun="education"
      icon={GraduationCapIcon}
      emptyText="Add your degree first, then Class XII and Class X. Recruiters in India usually expect all three."
      renderFields={(index) => <EducationFields index={index} />}
      onValidChange={onValidChange}
      onValidityChange={onValidityChange}
    />
  );
}
