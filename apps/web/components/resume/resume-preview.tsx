import type { Education, Resume, Score } from "@resumora/shared";
import { cn } from "@/lib/utils";

export const RESUME_TEMPLATES = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "compact", label: "Compact" },
] as const;
export type ResumeTemplate = (typeof RESUME_TEMPLATES)[number]["id"];

function formatScore(score: Score | undefined) {
  if (!score) return null;
  switch (score.type) {
    case "cgpa":
      return `CGPA ${score.value}/${score.outOf}`;
    case "percentage":
      return `${score.value}%`;
    case "grade":
      return `Grade ${score.value}`;
  }
}

const LEVEL: Record<Education["level"], string> = {
  class_10: "Class X",
  class_12: "Class XII",
  diploma: "Diploma",
  undergraduate: "Undergraduate",
  postgraduate: "Postgraduate",
  doctorate: "Doctorate",
  other: "Education",
};

function educationTitle(edu: Education) {
  return [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ") || LEVEL[edu.level];
}

const styles: Record<
  ResumeTemplate,
  { root: string; header: string; name: string; sectionTitle: string; gap: string }
> = {
  classic: {
    root: "p-5 sm:p-6 text-xs",
    header: "",
    name: "text-lg",
    sectionTitle: "border-b pb-1 text-primary",
    gap: "gap-3",
  },
  modern: {
    root: "p-0 text-xs",
    header: "-mx-px -mt-px rounded-t-xl bg-primary px-5 py-4 text-primary-foreground sm:px-6 [&_p]:text-primary-foreground",
    name: "text-lg",
    sectionTitle: "border-l-2 border-primary pl-2 text-foreground",
    gap: "gap-3",
  },
  compact: {
    root: "p-4 text-[0.7rem]",
    header: "border-b pb-2",
    name: "text-base",
    sectionTitle: "text-muted-foreground",
    gap: "gap-2",
  },
};

function Section({ title, className, children }: { title: string; className: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      {/* Not a heading element: this preview sits inside other pages' outlines. */}
      <p className={cn("text-[0.65rem] font-bold tracking-[0.12em] uppercase", className)}>{title}</p>
      {children}
    </section>
  );
}

/**
 * Compact, read-only rendering of a Resume (validated JSON) in one of the
 * preview templates. Used on the landing page; the editor's live preview can build on it.
 */
export function ResumePreview({
  resume,
  template = "classic",
  className,
}: {
  resume: Resume;
  template?: ResumeTemplate;
  className?: string;
}) {
  const s = styles[template];
  const { personal } = resume;
  const contact = [personal.email, personal.phone, [personal.city, personal.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");
  const body = template === "modern" ? "px-5 pb-5 sm:px-6" : "";

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card text-left leading-relaxed text-card-foreground",
        s.root,
        s.gap,
        className,
      )}
    >
      <header className={cn("flex flex-col gap-0.5", s.header)}>
        <p className={cn("font-heading font-bold tracking-tight", s.name)}>{personal.fullName}</p>
        {personal.headline ? <p className="text-muted-foreground">{personal.headline}</p> : null}
        {contact ? <p className="text-muted-foreground">{contact}</p> : null}
      </header>

      <div className={cn("flex flex-col", s.gap, body)}>
        {resume.summary ? (
          <Section title="Summary" className={s.sectionTitle}>
            <p className="text-muted-foreground">{resume.summary}</p>
          </Section>
        ) : null}

        {resume.education.length > 0 ? (
          <Section title="Education" className={s.sectionTitle}>
            <ul className="flex flex-col gap-1">
              {resume.education.map((edu) => (
                <li key={edu.id} className="flex flex-wrap justify-between gap-x-2">
                  <span>
                    <span className="font-semibold">{educationTitle(edu)}</span>
                    <span className="text-muted-foreground"> · {edu.institution}</span>
                  </span>
                  {formatScore(edu.score) ? (
                    <span className="font-medium tabular-nums">{formatScore(edu.score)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {resume.experience.length > 0 ? (
          <Section title="Experience" className={s.sectionTitle}>
            {resume.experience.map((exp) => (
              <div key={exp.id} className="flex flex-col gap-0.5">
                <p>
                  <span className="font-semibold">{exp.role}</span>
                  <span className="text-muted-foreground"> · {exp.organization}</span>
                </p>
                {exp.bullets.length > 0 ? (
                  <ul className="list-disc pl-4 text-muted-foreground">
                    {exp.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </Section>
        ) : null}

        {resume.projects.length > 0 ? (
          <Section title="Projects" className={s.sectionTitle}>
            {resume.projects.map((proj) => (
              <div key={proj.id} className="flex flex-col gap-0.5">
                <p>
                  <span className="font-semibold">{proj.name}</span>
                  {proj.techStack.length > 0 ? (
                    <span className="text-muted-foreground"> · {proj.techStack.join(", ")}</span>
                  ) : null}
                </p>
                {proj.description ? <p className="text-muted-foreground">{proj.description}</p> : null}
                {proj.bullets.length > 0 ? (
                  <ul className="list-disc pl-4 text-muted-foreground">
                    {proj.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </Section>
        ) : null}

        {resume.skills.length > 0 ? (
          <Section title="Skills" className={s.sectionTitle}>
            <ul className={cn("flex flex-col gap-0.5", template === "compact" && "flex-row flex-wrap gap-x-3")}>
              {resume.skills.map((group) => (
                <li key={group.id}>
                  <span className="font-semibold">{group.category}: </span>
                  <span className="text-muted-foreground">{group.skills.join(", ")}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </div>
  );
}
