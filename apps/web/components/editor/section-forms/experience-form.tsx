"use client";

import { ExperienceSchema, type Experience } from "@jobtechuko/shared";
import { BriefcaseIcon } from "lucide-react";
import { CheckboxField } from "../fields/checkbox-field";
import { DateRangeField } from "../fields/date-range-field";
import { SelectField } from "../fields/select-field";
import { StringListField } from "../fields/string-list-field";
import { TextField } from "../fields/text-field";
import { ListSection } from "../list-section";

/** Paid work first. A new entry has no type until the student picks one (never a silent "Internship"). */
const TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "internship", label: "Internship" },
  { value: "freelance", label: "Freelance" },
  { value: "apprenticeship", label: "Apprenticeship" },
  { value: "volunteer", label: "Volunteer" },
] as const;

function summary(item: Record<string, unknown>) {
  const role = item.role ? String(item.role) : "";
  const org = item.organization ? String(item.organization) : "";
  return role && org ? `${role} · ${org}` : role || org;
}

function ExperienceFields({ index }: { index: number }) {
  const base = `items.${index}`;
  return (
    <>
      <SelectField name={`${base}.type`} label="Type of work" options={TYPES} placeholder="Choose…" required />
      <TextField
        name={`${base}.role`}
        label="Role"
        required
        aria-required="true"
        maxLength={100}
        placeholder="Backend Developer"
      />
      <TextField
        name={`${base}.organization`}
        label="Organization"
        required
        aria-required="true"
        maxLength={150}
        placeholder="Example Fintech Pvt. Ltd."
      />
      <div className="flex flex-col gap-2">
        <TextField name={`${base}.location`} label="Location" optional maxLength={100} placeholder="Bengaluru" />
        <CheckboxField name={`${base}.remote`} label="Remote" />
      </div>
      <DateRangeField name={`${base}.dates`} currentLabel="I currently work here" />
      <div className="col-span-full">
        <StringListField
          name={`${base}.bullets`}
          label="What you did"
          noun="bullet"
          max={8}
          itemMaxLength={300}
          placeholder="Built 6 REST endpoints in Node.js for a UPI reconciliation dashboard"
          hint="Up to 8 bullets per role: keep the most relevant. Start with an action verb and add a number where you can. Paste several lines to add them all."
        />
      </div>
    </>
  );
}

export function ExperienceForm({
  defaultItems,
  onValidChange,
  onValidityChange,
}: {
  defaultItems: Experience[];
  onValidChange: (items: Experience[]) => void;
  onValidityChange: (valid: boolean) => void;
}) {
  return (
    <ListSection
      section="experience"
      itemSchema={ExperienceSchema}
      defaultItems={defaultItems}
      newItem={() => ({
        id: crypto.randomUUID(),
        // No default type: paid work saved as "Internship" by accident would count half in the job match.
        type: undefined,
        role: "",
        organization: "",
        remote: false,
        bullets: [],
      })}
      summary={summary}
      noun="experience"
      icon={BriefcaseIcon}
      emptyText="Add jobs, internships, part-time, freelance or volunteer work. Internships count too."
      renderFields={(index) => <ExperienceFields index={index} />}
      onValidChange={onValidChange}
      onValidityChange={onValidityChange}
    />
  );
}
