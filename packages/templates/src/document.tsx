import {
  EXPERIENCE_TYPE_LABEL,
  SECTION_TITLE,
  displayUrl,
  educationTitle,
  formatDateRange,
  formatPartialDate,
  formatScore,
  orderedSections,
  targetKey,
  type Highlight,
  type Resume,
  type SectionKey,
} from "@resumora/shared";
import type { ReactNode } from "react";
import type { Primitives, Style } from "./primitives";
import type { TemplateSpec } from "./spec";

type Ctx = { resume: Resume; spec: TemplateSpec; p: Primitives };

/**
 * The ONE resume layout. Every template is a `TemplateSpec` rendered through
 * this component; the HTML preview and the PDF only swap the primitives `p`.
 * Pure (no hooks, no client code), single column, real text, standard
 * section titles: ATS-friendly by construction.
 */
export function ResumeDocument({ resume, spec, p }: Ctx) {
  const { paper, page, font, gap } = spec;
  return (
    <p.Page
      templateId={spec.id}
      style={{
        backgroundColor: paper.paper,
        color: paper.ink,
        fontSize: font.body,
        lineHeight: font.lineHeight,
        paddingLeft: page.paddingX,
        paddingRight: page.paddingX,
        paddingTop: page.paddingY,
        paddingBottom: page.paddingY,
        rowGap: gap.section,
      }}
    >
      <Header resume={resume} spec={spec} p={p} />
      {orderedSections(resume).map((key) => (
        <p.Box key={key} target={key} style={{ rowGap: gap.entry }}>
          <SectionHeading spec={spec} p={p}>
            {SECTION_TITLE[key]}
          </SectionHeading>
          <SectionBody resume={resume} spec={spec} p={p} section={key} />
        </p.Box>
      ))}
    </p.Page>
  );
}

const PERSONAL = (field: string) => targetKey({ section: "personal", field });

/** "+919876543210" → "+91 98765 43210"; other numbers unchanged. */
export function formatPhone(phone: string) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}

function Header({ resume, spec, p }: Ctx) {
  const { paper, header, page } = spec;
  const { personal } = resume;
  const band = header.variant === "band";
  const ink = band ? (paper.bandInk ?? paper.paper) : paper.ink;
  const muted = band ? ink : paper.muted;
  const linkColor = band ? ink : paper.accent;
  const location = [personal.city, personal.state].filter(Boolean).join(", ");

  const items: ReactNode[] = [
    <p.Link key="email" target={PERSONAL("email")} href={`mailto:${personal.email}`} style={{ color: muted }}>
      {personal.email}
    </p.Link>,
  ];
  if (personal.phone) {
    items.push(
      <p.Link key="phone" target={PERSONAL("phone")} href={`tel:${personal.phone}`} style={{ color: muted }}>
        {formatPhone(personal.phone)}
      </p.Link>,
    );
  }
  if (location) {
    items.push(
      <p.Text key="location" target={PERSONAL("city")} style={{ color: muted }}>
        {location}
      </p.Text>,
    );
  }
  personal.links.forEach((link, i) => {
    items.push(
      <p.Link
        key={`link-${i}`}
        target={targetKey({ section: "personal", field: "links", index: i })}
        href={link.url}
        style={{ color: linkColor }}
      >
        {displayUrl(link.url)}
      </p.Link>,
    );
  });

  const separated =
    header.contact === "separator"
      ? items.flatMap((item, i) =>
          i === 0
            ? [item]
            : [
                <p.Text key={`sep-${i}`} decorative style={{ color: muted }}>
                  |
                </p.Text>,
                item,
              ],
        )
      : items;

  const box: Style =
    header.variant === "band"
      ? {
          backgroundColor: paper.band,
          marginTop: -page.paddingY,
          marginLeft: -page.paddingX,
          marginRight: -page.paddingX,
          paddingLeft: page.paddingX,
          paddingRight: page.paddingX,
          paddingTop: page.paddingY * 0.8,
          paddingBottom: header.paddingBottom,
        }
      : header.variant === "rule"
        ? { borderBottomWidth: 0.75, borderBottomColor: paper.rule, paddingBottom: header.paddingBottom }
        : { paddingBottom: header.paddingBottom };

  return (
    <p.Box target="personal" style={{ ...box, rowGap: 2 }}>
      <p.Text
        role="name"
        target={PERSONAL("fullName")}
        style={{
          fontSize: header.nameSize,
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: -0.01 * header.nameSize,
          color: ink,
        }}
      >
        {personal.fullName}
      </p.Text>
      {personal.headline ? (
        <p.Text target={PERSONAL("headline")} style={{ fontSize: header.headlineSize, color: muted }}>
          {personal.headline}
        </p.Text>
      ) : null}
      <p.Box style={{ flexDirection: "row", flexWrap: "wrap", columnGap: header.contact === "separator" ? 4.5 : 7.5, rowGap: 1.5 }}>
        {separated}
      </p.Box>
    </p.Box>
  );
}

function SectionHeading({ spec, p, children }: { spec: TemplateSpec; p: Primitives; children: string }) {
  const { heading, paper } = spec;
  const text: Style = {
    fontSize: heading.size,
    fontWeight: 700,
    letterSpacing: heading.letterSpacing,
    textTransform: "uppercase",
    color: paper[heading.color],
    lineHeight: 1.3,
  };
  const box: Style =
    heading.variant === "rule"
      ? { borderBottomWidth: 0.75, borderBottomColor: paper.rule, paddingBottom: 1.5 }
      : heading.variant === "bar"
        ? { borderLeftWidth: 2.25, borderLeftColor: paper.accent, paddingLeft: 5 }
        : {};
  return (
    <p.Box style={box} keepWithNext>
      <p.Text role="heading" style={text}>
        {children}
      </p.Text>
    </p.Box>
  );
}

function Entry({
  spec,
  p,
  target,
  title,
  date,
  details,
  detailsTarget,
  children,
}: {
  spec: TemplateSpec;
  p: Primitives;
  /** The entry's place, "section:itemId". */
  target: string;
  title: string;
  date?: string;
  details?: ReactNode;
  /** Set when `details` is one editable field (e.g. a description). */
  detailsTarget?: string;
  children?: ReactNode;
}) {
  const muted = spec.paper.muted;
  return (
    <p.Box keepTogether target={target} style={{ rowGap: spec.gap.line }}>
      <p.Box style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", columnGap: 9 }}>
        <p.Text style={{ fontWeight: 600, flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{title}</p.Text>
        {date ? <p.Text style={{ color: muted, flexShrink: 0, fontSize: spec.font.meta }}>{date}</p.Text> : null}
      </p.Box>
      {details ? (
        <p.Text target={detailsTarget} style={{ color: muted }}>
          {details}
        </p.Text>
      ) : null}
      {children}
    </p.Box>
  );
}

function Bullets({
  spec,
  p,
  items,
  target,
}: {
  spec: TemplateSpec;
  p: Primitives;
  items: readonly string[];
  /** The list field's place, "section:itemId:field"; each item adds ":index". */
  target: string;
}) {
  if (items.length === 0) return null;
  return (
    <p.List target={target} style={{ rowGap: 0.75 }}>
      {items.map((item, i) => (
        <p.ListItem key={i} target={`${target}:${i}`} style={{ flexDirection: "row", columnGap: 4 }}>
          <p.Text decorative style={{ color: spec.paper.muted, width: 6, flexShrink: 0 }}>
            {spec.bullet}
          </p.Text>
          <p.Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{item}</p.Text>
        </p.ListItem>
      ))}
    </p.List>
  );
}

const join = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(" · ");
const titled = (a: string, b?: string) => (b ? `${a} — ${b}` : a);

function Highlights({
  spec,
  p,
  items,
  section,
}: {
  spec: TemplateSpec;
  p: Primitives;
  items: readonly Highlight[];
  section: "achievements" | "positionsOfResponsibility" | "extracurriculars";
}) {
  return (
    <>
      {items.map((h) => (
        <Entry
          key={h.id}
          spec={spec}
          p={p}
          target={targetKey({ section, itemId: h.id })}
          detailsTarget={targetKey({ section, itemId: h.id, field: "description" })}
          title={titled(h.title, h.organization)}
          date={formatPartialDate(h.date)}
          details={h.description}
        />
      ))}
    </>
  );
}

function SectionBody({ resume, spec, p, section }: Ctx & { section: SectionKey }) {
  const accent = { color: spec.paper.accent };
  switch (section) {
    case "summary":
      return <p.Text target={targetKey({ section: "summary", field: "summary" })}>{resume.summary}</p.Text>;

    case "education":
      return (
        <>
          {resume.education.map((edu) => (
            <Entry
              key={edu.id}
              spec={spec}
              p={p}
              target={targetKey({ section: "education", itemId: edu.id })}
              title={titled(educationTitle(edu), edu.institution)}
              date={formatDateRange(edu.dates)}
              details={join(edu.boardOrUniversity, formatScore(edu.score))}
            >
              <Bullets
                spec={spec}
                p={p}
                items={edu.highlights}
                target={targetKey({ section: "education", itemId: edu.id, field: "highlights" })}
              />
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
              spec={spec}
              p={p}
              target={targetKey({ section: "experience", itemId: exp.id })}
              title={titled(exp.role, exp.organization)}
              date={formatDateRange(exp.dates)}
              details={join(
                exp.type !== "full_time" && EXPERIENCE_TYPE_LABEL[exp.type],
                exp.location,
                exp.remote && "Remote",
              )}
            >
              <Bullets
                spec={spec}
                p={p}
                items={exp.bullets}
                target={targetKey({ section: "experience", itemId: exp.id, field: "bullets" })}
              />
            </Entry>
          ))}
        </>
      );

    case "projects":
      return (
        <>
          {resume.projects.map((proj) => (
            <Entry
              key={proj.id}
              spec={spec}
              p={p}
              target={targetKey({ section: "projects", itemId: proj.id })}
              title={titled(proj.name, proj.role)}
              date={formatDateRange(proj.dates)}
              details={proj.techStack.length > 0 ? `Tech: ${proj.techStack.join(", ")}` : undefined}
              detailsTarget={targetKey({ section: "projects", itemId: proj.id, field: "techStack" })}
            >
              {proj.description ? (
                <p.Text target={targetKey({ section: "projects", itemId: proj.id, field: "description" })}>
                  {proj.description}
                </p.Text>
              ) : null}
              <Bullets
                spec={spec}
                p={p}
                items={proj.bullets}
                target={targetKey({ section: "projects", itemId: proj.id, field: "bullets" })}
              />
              {proj.links.length > 0 ? (
                <p.Box style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 7.5 }}>
                  {proj.links.map((l, i) => (
                    <p.Link key={`${i}-${l.url}`} href={l.url} style={accent}>
                      {`${l.label}: ${displayUrl(l.url)}`}
                    </p.Link>
                  ))}
                </p.Box>
              ) : null}
            </Entry>
          ))}
        </>
      );

    case "skills":
      if (spec.skills === "inline") {
        return (
          <p.Text>
            {resume.skills.map((g, i) => (
              <p.Span key={g.id} target={targetKey({ section: "skills", itemId: g.id, field: "skills" })}>
                {i > 0 ? "  |  " : ""}
                <p.Span style={{ fontWeight: 600 }}>{`${g.category}: `}</p.Span>
                {g.skills.join(", ")}
              </p.Span>
            ))}
          </p.Text>
        );
      }
      return (
        <p.Box style={{ rowGap: 1.5 }}>
          {resume.skills.map((g) => (
            <p.Text key={g.id} target={targetKey({ section: "skills", itemId: g.id, field: "skills" })}>
              <p.Span style={{ fontWeight: 600 }}>{`${g.category}: `}</p.Span>
              {g.skills.join(", ")}
            </p.Text>
          ))}
        </p.Box>
      );

    case "certifications":
      return (
        <>
          {resume.certifications.map((c) => (
            <Entry
              key={c.id}
              spec={spec}
              p={p}
              target={targetKey({ section: "certifications", itemId: c.id })}
              title={titled(c.name, c.issuer)}
              date={formatPartialDate(c.date)}
              details={
                c.credentialUrl ? (
                  <p.Link href={c.credentialUrl} style={accent}>
                    {displayUrl(c.credentialUrl)}
                  </p.Link>
                ) : undefined
              }
            />
          ))}
        </>
      );

    case "achievements":
      return <Highlights spec={spec} p={p} items={resume.achievements} section="achievements" />;
    case "positionsOfResponsibility":
      return <Highlights spec={spec} p={p} items={resume.positionsOfResponsibility} section="positionsOfResponsibility" />;
    case "extracurriculars":
      return <Highlights spec={spec} p={p} items={resume.extracurriculars} section="extracurriculars" />;

    case "languages":
      return (
        <p.Text target="languages">
          {resume.languages
            .map((l) => (l.proficiency ? `${l.name} (${l.proficiency[0]!.toUpperCase()}${l.proficiency.slice(1)})` : l.name))
            .join(" · ")}
        </p.Text>
      );
  }
}
