"use client";

import { ProjectSchema, type Project } from "@jobtechuko/shared";
import { FolderGit2Icon } from "lucide-react";
import { DateRangeField } from "../fields/date-range-field";
import { LinksField } from "../fields/links-field";
import { StringListField } from "../fields/string-list-field";
import { TextField } from "../fields/text-field";
import { TextareaField } from "../fields/textarea-field";
import { ListSection } from "../list-section";

function summary(item: Record<string, unknown>) {
  const stack = Array.isArray(item.techStack) ? item.techStack.filter(Boolean).slice(0, 3).join(", ") : "";
  return [item.name, stack].filter(Boolean).join(" · ");
}

function ProjectFields({ index }: { index: number }) {
  const base = `items.${index}`;
  return (
    <>
      <TextField
        name={`${base}.name`}
        label="Project name"
        required
        aria-required="true"
        maxLength={100}
        placeholder="CampusConnect"
      />
      <TextField
        name={`${base}.organization`}
        label="Organization"
        optional
        maxLength={150}
        placeholder="Company, lab or club"
      />
      <TextField name={`${base}.role`} label="Your role" optional maxLength={100} placeholder="Team lead, backend" />
      <div className="col-span-full">
        <TextareaField
          name={`${base}.description`}
          label="Short description"
          maxLength={500}
          rows={3}
          placeholder="A placement-cell portal for tracking drives and student applications."
        />
      </div>
      <div className="col-span-full">
        <StringListField
          name={`${base}.techStack`}
          label="Tech stack"
          noun="technology"
          max={15}
          itemMaxLength={40}
          placeholder="Next.js"
          hint="Paste a comma-separated list to add several at once."
          splitCommas
        />
      </div>
      <DateRangeField name={`${base}.dates`} currentLabel="I'm still working on this" />
      <div className="col-span-full">
        <StringListField
          name={`${base}.bullets`}
          label="Highlights"
          noun="bullet"
          max={6}
          itemMaxLength={300}
          placeholder="Used by 400+ students across two batches"
          hint="What did it achieve? Users, speed, scale or awards."
        />
      </div>
      <LinksField name={`${base}.links`} max={3} description="GitHub repo, live demo or a write-up." />
    </>
  );
}

export function ProjectsForm({
  defaultItems,
  onValidChange,
  onValidityChange,
}: {
  defaultItems: Project[];
  onValidChange: (items: Project[]) => void;
  onValidityChange: (valid: boolean) => void;
}) {
  return (
    <ListSection
      section="projects"
      itemSchema={ProjectSchema}
      defaultItems={defaultItems}
      newItem={() => ({ id: crypto.randomUUID(), name: "", techStack: [], links: [], bullets: [] })}
      summary={summary}
      noun="project"
      icon={FolderGit2Icon}
      emptyText="Projects are a fresher's strongest proof of skill. Add academic, personal or hackathon projects."
      renderFields={(index) => <ProjectFields index={index} />}
      onValidChange={onValidChange}
      onValidityChange={onValidityChange}
    />
  );
}
