import {
  EXPERIENCE_TYPE_LABEL,
  SECTION_TITLE,
  displayUrl,
  educationTitle,
  formatDateRange,
  formatPartialDate,
  formatScore,
  orderedSections,
  type Highlight,
  type Resume,
  type SectionKey,
} from "@resumora/shared";
import type { CSSProperties, ReactNode } from "react";
import { A4 } from "../page";

/**
 * Paper colors for this template. Deliberately NOT the app's theme tokens:
 * the page must look identical in dark mode and in the exported PDF.
 * Contrast is checked in scripts/check-contrast.py (resume-* pairs).
 */
// Object.freeze is load-bearing: as a plain object literal, the production
// minifier split this into separate variables (props read one by one) and then
// inlined getTemplatePaper() as a bare `CLASSIC_PAPER` reference to the removed
// object → "ReferenceError: CLASSIC_PAPER is not defined" in the browser only.
// A frozen object can't be split. See CLAUDE.md ("Production-only bugs").
export const CLASSIC_PAPER = Object.freeze({
  paper: "#ffffff",
  ink: "#0f172a",
  muted: "#475569",
  accent: "#0369a1",
  rule: "#cbd5e1",
} as const);

export type TemplateProps = {
  /** Must be a schema-valid resume (parse with ResumeSchema first). */
  resume: Resume;
  /**
   * Inside another page (editor preview): name is a <p> and section titles are
   * <h3>, so the host page keeps its own h1/h2 outline. Standalone/PDF: h1/h2.
   */
  embedded?: boolean;
};

/**
 * "Classic": single-column, ATS-friendly A4 resume. Pure and server-safe
 * (no hooks, no client code) so it can be rendered to HTML for the PDF export.
 * Renders at a fixed 794×1123 px page; the host scales it.
 */
export function ClassicTemplate({ resume, embedded = false }: TemplateProps) {
  const Name = embedded ? "p" : "h1";
  const Heading = embedded ? "h3" : "h2";
  const vars = {
    "--resume-paper": CLASSIC_PAPER.paper,
    "--resume-ink": CLASSIC_PAPER.ink,
    "--resume-muted": CLASSIC_PAPER.muted,
    "--resume-accent": CLASSIC_PAPER.accent,
    "--resume-rule": CLASSIC_PAPER.rule,
    width: A4.widthPx,
    minHeight: A4.heightPx,
    fontFamily: "var(--resume-font, var(--font-sans, ui-sans-serif, system-ui, sans-serif))",
  } as CSSProperties;

  const { personal } = resume;
  const location = [personal.city, personal.state].filter(Boolean).join(", ");

  return (
    <article
      className="box-border flex flex-col gap-[14px] bg-(--resume-paper) px-[48px] py-[44px] text-[11px] leading-[1.45] text-(--resume-ink) antialiased"
      style={vars}
    >
      <header className="flex flex-col gap-[3px] border-b border-(--resume-rule) pb-[12px]">
        <Name className="m-0 text-[22px] leading-[1.15] font-bold tracking-[-0.01em]">{personal.fullName}</Name>
        {personal.headline ? <p className="m-0 text-[12px] text-(--resume-muted)">{personal.headline}</p> : null}
        <p className="m-0 flex flex-wrap gap-x-[10px] gap-y-[2px] text-(--resume-muted)">
          <TextLink href={`mailto:${personal.email}`} embedded={embedded}>
            {personal.email}
          </TextLink>
          {personal.phone ? (
            <TextLink href={`tel:${personal.phone}`} embedded={embedded}>
              {formatPhone(personal.phone)}
            </TextLink>
          ) : null}
          {location ? <span>{location}</span> : null}
          {personal.links.map((link, i) => (
            <TextLink key={`${i}-${link.url}`} href={link.url} embedded={embedded} accent>
              {displayUrl(link.url)}
            </TextLink>
          ))}
        </p>
      </header>

      {orderedSections(resume).map((key) => (
        <section key={key} className="flex flex-col gap-[6px]">
          <Heading className="m-0 border-b border-(--resume-rule) pb-[2px] text-[11px] font-bold tracking-[0.08em] text-(--resume-accent) uppercase">
            {SECTION_TITLE[key]}
          </Heading>
          <SectionBody resume={resume} section={key} embedded={embedded} />
        </section>
      ))}
    </article>
  );
}

/** "+919876543210" → "+91 98765 43210"; other numbers unchanged. */
function formatPhone(phone: string) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}

/**
 * Real <a> in standalone/PDF output. In the embedded editor preview it's plain
 * text, so a click can't navigate away from the editor (review C2).
 */
function TextLink({
  href,
  embedded,
  accent = false,
  children,
}: {
  href: string;
  embedded: boolean;
  accent?: boolean;
  children: ReactNode;
}) {
  const className = accent ? "text-(--resume-accent) no-underline" : "text-inherit no-underline";
  return embedded ? <span className={className}>{children}</span> : <a href={href} className={className}>{children}</a>;
}

function Entry({
  title,
  date,
  details,
  children,
}: {
  title: ReactNode;
  date?: string;
  details?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[2px] break-inside-avoid">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[12px]">
        <p className="m-0 font-semibold">{title}</p>
        {date ? <p className="m-0 shrink-0 text-(--resume-muted) tabular-nums">{date}</p> : null}
      </div>
      {details ? <p className="m-0 text-(--resume-muted)">{details}</p> : null}
      {children}
    </div>
  );
}

function Bullets({ items }: { items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="m-0 mt-[2px] flex list-disc flex-col gap-[1px] pl-[14px] marker:text-(--resume-muted)">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

const join = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(" · ");
const titled = (a: string, b?: string) => (b ? `${a} — ${b}` : a);

function Highlights({ items }: { items: readonly Highlight[] }) {
  return (
    <>
      {items.map((h) => (
        <Entry key={h.id} title={titled(h.title, h.organization)} date={formatPartialDate(h.date)} details={h.description} />
      ))}
    </>
  );
}

function SectionBody({ resume, section, embedded }: { resume: Resume; section: SectionKey; embedded: boolean }) {
  switch (section) {
    case "summary":
      return <p className="m-0">{resume.summary}</p>;

    case "education":
      return (
        <>
          {resume.education.map((edu) => (
            <Entry
              key={edu.id}
              title={titled(educationTitle(edu), edu.institution)}
              date={formatDateRange(edu.dates)}
              details={join(edu.boardOrUniversity, formatScore(edu.score))}
            >
              <Bullets items={edu.highlights} />
            </Entry>
          ))}
        </>
      );

    case "experience":
      return (
        <>
          {resume.experience.map((exp) => (
            <Entry
              key={exp.id}
              title={titled(exp.role, exp.organization)}
              date={formatDateRange(exp.dates)}
              details={join(
                exp.type !== "full_time" && EXPERIENCE_TYPE_LABEL[exp.type],
                exp.location,
                exp.remote && "Remote",
              )}
            >
              <Bullets items={exp.bullets} />
            </Entry>
          ))}
        </>
      );

    case "projects":
      return (
        <>
          {resume.projects.map((p) => (
            <Entry
              key={p.id}
              title={titled(p.name, p.role)}
              date={formatDateRange(p.dates)}
              details={p.techStack.length > 0 ? `Tech: ${p.techStack.join(", ")}` : undefined}
            >
              {p.description ? <p className="m-0">{p.description}</p> : null}
              <Bullets items={p.bullets} />
              {p.links.length > 0 ? (
                <p className="m-0 flex flex-wrap gap-x-[10px]">
                  {p.links.map((l, i) => (
                    <TextLink key={`${i}-${l.url}`} href={l.url} embedded={embedded} accent>
                      {l.label}: {displayUrl(l.url)}
                    </TextLink>
                  ))}
                </p>
              ) : null}
            </Entry>
          ))}
        </>
      );

    case "skills":
      return (
        <ul className="m-0 flex list-none flex-col gap-[2px] p-0">
          {resume.skills.map((g) => (
            <li key={g.id}>
              <span className="font-semibold">{g.category}: </span>
              {g.skills.join(", ")}
            </li>
          ))}
        </ul>
      );

    case "certifications":
      return (
        <>
          {resume.certifications.map((c) => (
            <Entry
              key={c.id}
              title={titled(c.name, c.issuer)}
              date={formatPartialDate(c.date)}
              details={
                c.credentialUrl ? (
                  <TextLink href={c.credentialUrl} embedded={embedded} accent>
                    {displayUrl(c.credentialUrl)}
                  </TextLink>
                ) : undefined
              }
            />
          ))}
        </>
      );

    case "achievements":
      return <Highlights items={resume.achievements} />;
    case "positionsOfResponsibility":
      return <Highlights items={resume.positionsOfResponsibility} />;
    case "extracurriculars":
      return <Highlights items={resume.extracurriculars} />;

    case "languages":
      return (
        <p className="m-0">
          {resume.languages
            .map((l) => (l.proficiency ? `${l.name} (${l.proficiency[0]!.toUpperCase()}${l.proficiency.slice(1)})` : l.name))
            .join(" · ")}
        </p>
      );
  }
}
