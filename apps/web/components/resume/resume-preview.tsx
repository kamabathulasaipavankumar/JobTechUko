import type { Education, Resume, Score } from "@resumora/shared";
import { cn } from "@/lib/utils";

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

function educationTitle(edu: Education) {
  const level: Record<Education["level"], string> = {
    class_10: "Class X",
    class_12: "Class XII",
    diploma: "Diploma",
    undergraduate: "Undergraduate",
    postgraduate: "Postgraduate",
    doctorate: "Doctorate",
    other: "Education",
  };
  return [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ") || level[edu.level];
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      {/* Not a heading element: this preview sits inside other pages' outlines. */}
      <p className="border-b pb-1 text-[0.65rem] font-bold tracking-[0.12em] text-primary uppercase">
        {title}
      </p>
      {children}
    </section>
  );
}

/**
 * Compact, read-only rendering of a Resume (validated JSON). Used as the
 * landing-page demo; the editor's live preview can build on it.
 */
export function ResumePreview({ resume, className }: { resume: Resume; className?: string }) {
  const { personal } = resume;
  const contact = [personal.email, personal.phone, [personal.city, personal.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-5 text-left text-xs leading-relaxed text-card-foreground shadow-lg sm:p-6",
        className,
      )}
    >
      <header className="flex flex-col gap-0.5">
        <p className="font-heading text-lg font-bold tracking-tight">{personal.fullName}</p>
        {personal.headline ? <p className="text-muted-foreground">{personal.headline}</p> : null}
        {contact ? <p className="text-muted-foreground">{contact}</p> : null}
      </header>

      {resume.education.length > 0 ? (
        <Section title="Education">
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
        <Section title="Experience">
          {resume.experience.map((exp) => (
            <div key={exp.id} className="flex flex-col gap-0.5">
              <p>
                <span className="font-semibold">{exp.role}</span>
                <span className="text-muted-foreground"> · {exp.organization}</span>
              </p>
              <ul className="list-disc pl-4 text-muted-foreground">
                {exp.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      ) : null}

      {resume.skills.length > 0 ? (
        <Section title="Skills">
          <ul className="flex flex-col gap-0.5">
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
  );
}
