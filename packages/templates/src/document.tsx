import {
  EXPERIENCE_TYPE_LABEL,
  SECTION_TITLE,
  displayUrl,
  educationTitle,
  formatDateRange,
  formatPartialDate,
  formatScore,
  importedDate,
  formatPhone,
  importedPhone,
  orderedSections,
  targetKey,
  type ContactItem,
  type Highlight,
  type Resume,
  type SectionKey,
} from "@jobtechuko/shared";
import { Fragment, type ReactNode } from "react";
import type { Primitives, Style } from "./primitives";
import { A4_HEIGHT_PT, type TemplateSpec } from "./spec";

type Ctx = { resume: Resume; spec: TemplateSpec; p: Primitives };

/**
 * A wrapper a block sits in: its section, its entry, or a bullet list. Wrappers
 * only carry `data-target` (editor highlights); they never add space, so a page
 * break inside one changes nothing but which page its blocks land on.
 */
type Wrap = { key: string; kind: "section" | "entry" | "list"; target: string };

/**
 * One unbreakable piece of the resume: the header, an entry's head (title and
 * date, details, description and FIRST bullet), each later bullet, a skills
 * line, the summary. Pages only ever break between blocks, in the PDF and in
 * the preview alike.
 * - `gap`: space above the block (pt). It stays when the block starts a page
 *   (react-pdf keeps a moved block's top margin), so the preview keeps it too.
 * - `heading`: the section title, drawn INSIDE this block (the first block of
 *   a section), so a heading can never end a page.
 * - `path`: the wrappers around the block, outermost first.
 */
type Block = {
  key: string;
  path: Wrap[];
  gap: number;
  heading?: string;
  style?: Style;
  /** The block is a list item (a bullet after the first): drawn as the `li` itself, with this target. */
  item?: { target: string };
  content: ReactNode;
};

/**
 * Page breaks: the indexes of the blocks that start pages 2, 3, … (strictly
 * increasing, each between 1 and the block count − 1). Empty = one flowing page.
 */
export type PageBreaks = readonly number[];

/** Wraps each rendered page (HTML host chrome: a card and a "Page 1 of 2" label). `index` is 0-based. */
export type PageFrame = (page: ReactNode, index: number, count: number) => ReactNode;

/**
 * The ONE resume layout. Every template is a `TemplateSpec` rendered through
 * this component; the HTML preview and the PDF only swap the primitives `p`.
 * Pure (no hooks, no client code), single column, real text, standard
 * section titles: ATS-friendly by construction.
 *
 * - `breaks` (from `paginate()`, or the preview's breaks sent with a download):
 *   one `Page` per page. Without breaks there is one `Page`; react-pdf flows it
 *   across as many pages as it needs, breaking only between blocks.
 * - `page`: render only that page (0-based) of `breaks`.
 * - `flowSlack`: the PDF without breaks reserves the same bottom slack the
 *   preview's pagination does (`pageSlack`), so it breaks by the same rule.
 *   (react-pdf sometimes sets text in fewer lines than the browser, so it can
 *   still fit one block more on a page: only breaks sent with a download
 *   guarantee the preview's pages.)
 */
export function ResumeDocument({
  resume,
  spec,
  p,
  breaks,
  page,
  frame,
  flowSlack = false,
}: Ctx & { breaks?: PageBreaks; page?: number; frame?: PageFrame; flowSlack?: boolean }) {
  const { paper, font } = spec;
  const blocks = resumeBlocks({ resume, spec, p });
  const pages = splitPages(blocks.length, breaks);
  const paddingY = spec.page.paddingY;
  const style: Style = {
    backgroundColor: paper.paper,
    color: paper.ink,
    fontSize: font.body,
    lineHeight: font.lineHeight,
    paddingLeft: spec.page.paddingX,
    paddingRight: spec.page.paddingX,
    paddingTop: paddingY,
    paddingBottom: paddingY + (flowSlack && pages.length === 1 ? pageSlack(spec) : 0),
  };
  return (
    <>
      {pages.map(([from, to], i) => {
        if (page !== undefined && page !== i) return null;
        const node = (
          <p.Page key={i} templateId={spec.id} font={font.family} pageNumber={pages.length > 1 ? i + 1 : undefined} style={style}>
            {renderBlocks({ p, spec }, blocks.slice(from, to), from, 0, false)}
          </p.Page>
        );
        return frame ? <Fragment key={i}>{frame(node, i, pages.length)}</Fragment> : node;
      })}
    </>
  );
}

/** How many blocks this resume has in this template (to validate breaks sent with a download). */
export function blockCount(ctx: Ctx): number {
  return resumeBlocks(ctx).length;
}

/** [from, to) block ranges per page. Invalid breaks fall back to one flowing page. */
export function splitPages(count: number, breaks: PageBreaks | undefined): [number, number][] {
  const valid =
    breaks !== undefined &&
    breaks.every((b, i) => Number.isInteger(b) && b > 0 && b < count && (i === 0 || b > breaks[i - 1]!));
  const starts = [0, ...(valid ? breaks : [])];
  return starts.map((from, i) => [from, starts[i + 1] ?? count]);
}

/**
 * Bottom slack the preview's pagination reserves on every page (pt): one body
 * line. react-pdf wraps lines with a different algorithm than the browser
 * (Knuth-Plass), so a PDF page following the preview's breaks must never
 * overflow because a paragraph came out a line taller; the slack guarantees it.
 */
export function pageSlack(spec: TemplateSpec): number {
  return spec.font.body * spec.font.lineHeight;
}

/** Height of the area blocks may fill on one A4 page (pt), after margins and slack. */
export function pageCapacity(spec: TemplateSpec): number {
  return A4_HEIGHT_PT - 2 * spec.page.paddingY - pageSlack(spec);
}

/**
 * Renders blocks, opening a wrapper for each run of consecutive blocks that
 * share it. A wrapper takes the top gap of its first block (so a highlight
 * outline doesn't include the space above). `index` is the first block's
 * index in the whole document (for `data-block`).
 */
function renderBlocks(r: Renderer, blocks: Block[], index: number, depth: number, gapTaken: boolean): ReactNode[] {
  const { p } = r;
  const out: ReactNode[] = [];
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i]!;
    const wrap = groupWrap(block, depth);
    const first = i === 0;
    if (!wrap) {
      out.push(<Unit key={block.key} r={r} block={block} index={index + i} margin={first && gapTaken ? 0 : block.gap} />);
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < blocks.length && groupWrap(blocks[j]!, depth)?.key === wrap.key) j += 1;
    // react-pdf: when none of a wrapper's children fit, the wrapper moves to the
    // next page, unless it has no earlier sibling: then react-pdf assumes the
    // page is empty and squeezes the whole wrapper onto it (overlapping text).
    // So a wrapper that would be the first child of another wrapper gets an
    // empty sibling before it.
    if (first && depth > 0) out.push(<p.Box key={`${wrap.key}@${index + i}:anchor`} />);
    const Wrapper = wrap.kind === "list" ? p.List : p.Box;
    out.push(
      <Wrapper key={`${wrap.key}@${index + i}`} target={wrap.target} style={{ marginTop: first && gapTaken ? 0 : block.gap }}>
        {renderBlocks(r, blocks.slice(i, j), index + i, depth + 1, true)}
      </Wrapper>,
    );
    i = j;
  }
  return out;
}

/** The wrapper a block is grouped by at this depth; none = draw the block here. A heading block is drawn at section level. */
function groupWrap(block: Block, depth: number): Wrap | undefined {
  if (block.heading !== undefined && depth >= 1) return undefined;
  return block.path[depth];
}

type Renderer = { p: Primitives; spec: TemplateSpec };

function Unit({ r, block, index, margin }: { r: Renderer; block: Block; index: number; margin: number }) {
  const { p, spec } = r;
  if (block.item) {
    return (
      <p.ListItem keepTogether block={{ index, gap: block.gap }} target={block.item.target} style={{ ...BULLET_ROW, marginTop: margin }}>
        {block.content}
      </p.ListItem>
    );
  }
  if (block.heading === undefined) {
    return (
      <p.Box keepTogether block={{ index, gap: block.gap }} style={{ ...block.style, marginTop: margin }}>
        {block.content}
      </p.Box>
    );
  }
  // The heading's block: title, then the content inside its own entry/list wrappers.
  const inner = block.path.slice(1).reduceRight<ReactNode>((content, wrap) => {
    const Wrapper = wrap.kind === "list" ? p.List : p.Box;
    return (
      <Wrapper target={wrap.target} style={wrap === block.path.at(-1) ? block.style : undefined}>
        {content}
      </Wrapper>
    );
  }, block.content);
  return (
    <p.Box keepTogether block={{ index, gap: block.gap }} style={{ marginTop: margin, rowGap: spec.gap.entry }}>
      <SectionHeading spec={spec} p={p}>
        {leaves(p, block.path[0]!.target).leaf("heading", block.heading)}
      </SectionHeading>
      {block.path.length > 1 ? inner : <p.Box style={block.style}>{block.content}</p.Box>}
    </p.Box>
  );
}

const PERSONAL = (field: string) => targetKey({ section: "personal", field });

// Only the interactive DOM adapter wraps leaves. Keep the original single
// string runs for PDF shaping, thumbnails and every other renderer.
function leaves(p: Primitives, section: string, id = "") {
  const prefix = section + ":" + encodeURIComponent(id) + ":";
  function leaf(field: string, value: string, index?: number) {
    return p.find ? p.find(prefix + field + (index === undefined ? "" : ":" + index), value) : value;
  }
  function parts(separator: string, ...values: [string, string | false | undefined][]) {
    const present = values.filter(([, value]) => value);
    if (!present.length) return undefined;
    if (!p.find) return present.map(([, value]) => value).join(separator);
    return present.map(([key, value], i) => (
      <Fragment key={key}>{i ? separator : ""}{leaf(key, value as string)}</Fragment>
    ));
  }
  function list(field: string, values: readonly string[]) {
    return p.find ? values.map((v, i) => <Fragment key={i}>{i ? ", " : ""}{leaf(field, v, i)}</Fragment>) : values.join(", ");
  }
  return { leaf, parts, list };
}

function Header({ resume, spec, p }: Ctx): ReactNode {
  const { paper, header, page } = spec;
  const { personal } = resume;
  const band = header.variant === "band";
  const ink = band ? (paper.bandInk ?? paper.paper) : paper.ink;
  const muted = band ? ink : paper.muted;
  const linkColor = band ? ink : paper.accent;
  const { leaf, parts } = leaves(p, "personal");
  const location = parts(", ", ["city", personal.city], ["state", personal.state]);

  // Each contact item's nodes; drawn in the spec's order (`contactOrder`), each once.
  const byItem: Record<ContactItem, ReactNode[]> = {
    email: [
      <p.Link key="email" target={PERSONAL("email")} href={`mailto:${personal.email}`} style={{ color: muted }}>
        {leaf("email", personal.email)}
      </p.Link>,
    ],
    phone: personal.phone
      ? [
          <p.Link key="phone" target={PERSONAL("phone")} href={`tel:${personal.phone}`} style={{ color: muted }}>
            {leaf("phone", importedPhone(resume) ?? formatPhone(personal.phone))}
          </p.Link>,
        ]
      : [],
    location: location
      ? [
          <p.Text key="location" target={PERSONAL("city")} style={{ color: muted }}>
            {location}
          </p.Text>,
        ]
      : [],
    links: personal.links.map((link, i) => (
      <p.Link
        key={`link-${i}`}
        target={targetKey({ section: "personal", field: "links", index: i })}
        href={link.url}
        style={{ color: linkColor }}
      >
        {leaf("links", displayUrl(link.url), i)}
      </p.Link>
    )),
  };
  const items: ReactNode[] = header.contactOrder.flatMap((item) => byItem[item]);

  const separated =
    header.contact === "separator"
      ? items.flatMap((item, i) =>
          i === 0
            ? [item]
            : [
                <p.Text key={`sep-${i}`} decorative style={{ color: muted }}>
                  {header.separator}
                </p.Text>,
                item,
              ],
        )
      : items;

  const center = header.align === "center";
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
          textAlign: header.align,
        }}
      >
        {leaf("fullName", personal.fullName)}
      </p.Text>
      {personal.headline ? (
        <p.Text target={PERSONAL("headline")} style={{ fontSize: header.headlineSize, color: muted, textAlign: header.align }}>
          {leaf("headline", personal.headline)}
        </p.Text>
      ) : null}
      <p.Box
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: center ? "center" : "flex-start",
          columnGap: header.contact === "separator" ? 4.5 : 7.5,
          rowGap: 1.5,
        }}
      >
        {separated}
      </p.Box>
    </p.Box>
  );
}

function SectionHeading({ spec, p, children }: { spec: TemplateSpec; p: Primitives; children: ReactNode }) {
  const { heading, paper } = spec;
  // Upper case is drawn by the renderer (textTransform): the text an ATS extracts stays as written.
  const text: Style = {
    fontSize: heading.size,
    fontWeight: heading.weight,
    letterSpacing: heading.letterSpacing,
    textTransform: heading.case === "upper" ? "uppercase" : "none",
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
    <p.Box style={box}>
      <p.Text role="heading" style={text}>
        {children}
      </p.Text>
    </p.Box>
  );
}

/** Space between bullets of one list (pt). */
const BULLET_GAP = 0.75;
/** Space between skills lines (pt). */
const SKILLS_GAP = 1.5;

const join = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(" · ");
const titled = (a: string, b?: string) => (b ? `${a} — ${b}` : a);

// Frozen: spread whole AND read by the renderer (CLAUDE.md minifier rule).
const BULLET_ROW: Style = Object.freeze({ flexDirection: "row", columnGap: 4 });

/** A bullet's glyph and text (the row inside its list item). */
function BulletText({ spec, p, text }: { spec: TemplateSpec; p: Primitives; text: ReactNode }) {
  return (
    <>
      <p.Text decorative style={{ color: spec.paper.muted, width: 6, flexShrink: 0 }}>
        {spec.bullet}
      </p.Text>
      <p.Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{text}</p.Text>
    </>
  );
}

/** What an entry (education, experience, project, certification, highlight) shows. */
type EntryParts = {
  /** "section:itemId". */
  target: string;
  title: ReactNode;
  /** Drawn inside the title, after it (a project's inline tech stack). */
  titleExtra?: ReactNode;
  /** Right-aligned on the title row, before the date (a company's location, a project's organization). */
  right?: ReactNode;
  /** A second title row (company-first: the italic role); the date goes on it instead. */
  second?: { title: ReactNode };
  date?: ReactNode;
  details?: ReactNode;
  /** Set when `details` is one editable field (e.g. a description). */
  detailsTarget?: string;
  /** A paragraph under the details (project description). */
  body?: ReactNode;
  /** The list field ("section:itemId:field") and its items. */
  bullets?: { render: (text: string, index: number) => ReactNode; target: string; items: readonly string[] };
  /** Drawn after the bullets (project links). */
  footer?: ReactNode;
};

/**
 * The blocks of one section: its entries (head + one block per later bullet,
 * plus a footer block), or its single paragraph / lines. The caller adds the
 * heading to the first one.
 */
function sectionBlocks(ctx: Ctx, section: SectionKey, wrap: Wrap): Block[] {
  const { resume, spec, p } = ctx;
  const accent = { color: spec.paper.accent };
  const forItem = (item: { id: string }) => leaves(p, section, item.id);
  const dateLeaf = (item: {id: string}, field: string, value?: string) =>
    value ? forItem(item).leaf(field, value) : undefined;
  const entries = (parts: EntryParts[]) => parts.flatMap((e) => entryBlocks(ctx, wrap, e));
  const single = (key: string, content: ReactNode, style?: Style): Block[] => [
    { key, path: [wrap], gap: spec.gap.entry, style, content },
  ];

  switch (section) {
    case "summary":
      return single("summary", <p.Text target={targetKey({ section: "summary", field: "summary" })}>{leaves(p, section).leaf("summary", resume.summary ?? "")}</p.Text>);

    case "education":
      return entries(
        resume.education.map((edu) => ({
          target: targetKey({ section: "education", itemId: edu.id }),
          title: p.find ? (
            <>
              {edu.level === "class_10" || edu.level === "class_12" || !(edu.degree || edu.fieldOfStudy)
                ? forItem(edu).leaf("level", educationTitle(edu))
                : forItem(edu).parts(", ", ["degree", edu.degree], ["fieldOfStudy", edu.fieldOfStudy])}
              {" — "}{forItem(edu).leaf("institution", edu.institution)}
            </>
          ) : titled(educationTitle(edu), edu.institution),
          date: dateLeaf(edu, "dates", importedDate(resume, edu) ?? formatDateRange(edu.dates, spec.dateFormat)),
          details: forItem(edu).parts(" · ",
            ["boardOrUniversity", edu.boardOrUniversity?.trim().toLowerCase() === edu.institution.trim().toLowerCase()
              ? undefined : edu.boardOrUniversity],
            ["score", formatScore(edu.score)],
          ) || undefined,
          bullets: { target: targetKey({ section: "education", itemId: edu.id, field: "highlights" }), items: edu.highlights, render: (text, i) => forItem(edu).leaf("highlights", text, i) },
        })),
      );

    case "experience":
      return entries(
        resume.experience.map((exp) => {
          const base: Pick<EntryParts, "target" | "date" | "bullets"> = {
            target: targetKey({ section: "experience", itemId: exp.id }),
            date: dateLeaf(exp, "dates", importedDate(resume, exp) ?? formatDateRange(exp.dates, spec.dateFormat)),
            bullets: { target: targetKey({ section: "experience", itemId: exp.id, field: "bullets" }), items: exp.bullets, render: (text, i) => forItem(exp).leaf("bullets", text, i) },
          };
          const type = exp.type !== "full_time" && EXPERIENCE_TYPE_LABEL[exp.type];
          const { parts, leaf } = forItem(exp);
          const location = ["location", exp.location] as [string, string | undefined];
          const remote = ["remote", exp.remote && "Remote"] as [string, string | false];
          // Company-first: "Company … Location", then "Role · Internship … dates" in italics.
          return spec.entry.layout === "company-first"
            ? { ...base, title: leaf("organization", exp.organization), right: parts(" · ", location, remote), second: { title: parts(" · ", ["role", exp.role], ["type", type]) } }
            : { ...base, title: parts(" — ", ["role", exp.role], ["organization", exp.organization]), details: parts(" · ", ["type", type], location, remote) };
        }),
      );

    case "projects":
      return entries(
        resume.projects.map((proj) => ({
          target: targetKey({ section: "projects", itemId: proj.id }),
          // "Name · Organization — Role": the same string in the HTML preview and the PDF
          // (or the organization right-aligned: `projects.org`).
          title: p.find ? (
            <>
              {forItem(proj).parts(" · ", ["name", proj.name], ["organization", spec.projects.org === "title" && proj.organization])}
              {proj.role && <> — {forItem(proj).leaf("role", proj.role)}</>}
            </>
          ) : titled(proj.organization && spec.projects.org === "title" ? `${proj.name} · ${proj.organization}` : proj.name, proj.role),
          right: spec.projects.org === "right" && proj.organization ? forItem(proj).leaf("organization", proj.organization) : undefined,
          date: dateLeaf(proj, "dates", importedDate(resume, proj) ?? formatDateRange(proj.dates, spec.dateFormat)),
          // "Tech: …" on its own line, or "Name | tech, tech" with the tech in italics (`projects.tech`).
          titleExtra:
            spec.projects.tech === "inline" && proj.techStack.length > 0 ? (
              <>
                <p.Span style={{ fontWeight: 400, color: spec.paper.muted }}>{" | "}</p.Span>
                <p.Span target={targetKey({ section: "projects", itemId: proj.id, field: "techStack" })} style={{ fontWeight: 400, fontStyle: "italic" }}>
                  {forItem(proj).list("techStack", proj.techStack)}
                </p.Span>
              </>
            ) : undefined,
          details: spec.projects.tech === "line" && proj.techStack.length > 0 ? p.find ? <>Tech: {forItem(proj).list("techStack", proj.techStack)}</> : `Tech: ${proj.techStack.join(", ")}` : undefined,
          detailsTarget: targetKey({ section: "projects", itemId: proj.id, field: "techStack" }),
          body: proj.description ? (
            <p.Text target={targetKey({ section: "projects", itemId: proj.id, field: "description" })}>{forItem(proj).leaf("description", proj.description)}</p.Text>
          ) : undefined,
          bullets: { target: targetKey({ section: "projects", itemId: proj.id, field: "bullets" }), items: proj.bullets, render: (text, i) => forItem(proj).leaf("bullets", text, i) },
          footer:
            proj.links.length > 0 ? (
              <p.Box style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 7.5 }}>
                {proj.links.map((l, i) => (
                  <p.Link key={`${i}-${l.url}`} href={l.url} style={accent}>
                    {forItem(proj).leaf("links", `${l.label}: ${displayUrl(l.url)}`, i)}
                  </p.Link>
                ))}
              </p.Box>
            ) : undefined,
        })),
      );

    case "skills":
      if (spec.skills === "inline") {
        // One paragraph; a very long one splits between groups (see chunkByLength).
        return chunkByLength(resume.skills, (g) => g.category.length + g.skills.join(", ").length + 5).map((groups, c) => ({
          key: `skills:${c}`,
          path: [wrap],
          gap: c === 0 ? spec.gap.entry : SKILLS_GAP,
          content: (
            <p.Text>
              {groups.map((g, i) => (
                <p.Span key={g.id} target={targetKey({ section: "skills", itemId: g.id, field: "skills" })}>
                  {i > 0 ? "  |  " : ""}
                  <p.Span style={{ fontWeight: 600 }}>{forItem(g).leaf("category", `${g.category}: `)}</p.Span>
                  {forItem(g).list("skills", g.skills)}
                </p.Span>
              ))}
            </p.Text>
          ),
        }));
      }
      if (spec.skills === "list") {
        // Every skill in one comma-separated list, no labels; a very long one splits between groups.
        return chunkByLength(resume.skills, (g) => g.skills.join(", ").length + 2).map((groups, c) => ({
          key: `skills:${c}`,
          path: [wrap],
          gap: c === 0 ? spec.gap.entry : SKILLS_GAP,
          content: (
            <p.Text>
              {groups.map((g, i) => (
                <p.Span key={g.id} target={targetKey({ section: "skills", itemId: g.id, field: "skills" })}>
                  {i > 0 ? ", " : ""}
                  {forItem(g).list("skills", g.skills)}
                </p.Span>
              ))}
            </p.Text>
          ),
        }));
      }
      // One block per line, so a long skills list can split between lines.
      return resume.skills.map((g, i) => ({
        key: `skills:${g.id}`,
        path: [wrap],
        gap: i === 0 ? spec.gap.entry : SKILLS_GAP,
        content: (
          <p.Text target={targetKey({ section: "skills", itemId: g.id, field: "skills" })}>
            <p.Span style={{ fontWeight: 600 }}>{forItem(g).leaf("category", `${g.category}: `)}</p.Span>
            {forItem(g).list("skills", g.skills)}
          </p.Text>
        ),
      }));

    case "certifications":
      return entries(
        resume.certifications.map((c) => ({
          target: targetKey({ section: "certifications", itemId: c.id }),
          title: forItem(c).parts(" — ", ["name", c.name], ["issuer", c.issuer]),
          date: dateLeaf(c, "date", importedDate(resume, c) ?? formatPartialDate(c.date, spec.dateFormat)),
          details: c.credentialUrl ? (
            <p.Link href={c.credentialUrl} style={accent}>
              {forItem(c).leaf("credentialUrl", displayUrl(c.credentialUrl))}
            </p.Link>
          ) : undefined,
        })),
      );

    case "achievements":
    case "positionsOfResponsibility":
    case "extracurriculars":
      return entries(
        (resume[section] as readonly Highlight[]).map((h) => ({
          target: targetKey({ section, itemId: h.id }),
          title: forItem(h).parts(" — ", ["title", h.title], ["organization", h.organization]),
          date: dateLeaf(h, "date", importedDate(resume, h) ?? formatPartialDate(h.date, spec.dateFormat)),
          details: h.description && forItem(h).leaf("description", h.description),
          detailsTarget: targetKey({ section, itemId: h.id, field: "description" }),
        })),
      );

    case "languages": {
      const names = resume.languages.map((l) => ({ l, text:
        l.proficiency ? `${l.name} (${l.proficiency[0]!.toUpperCase()}${l.proficiency.slice(1)})` : l.name }));
      // One line of text; a very long one splits between languages.
      return chunkByLength(names, (n) => n.text.length + 3).map((chunk, c) => ({
        key: `languages:${c}`,
        path: [wrap],
        gap: c === 0 ? spec.gap.entry : SKILLS_GAP,
        content: <p.Text target="languages">{p.find ? chunk.map(({ l, text }, i) => (
          <Fragment key={l.id}>{i ? " · " : ""}{forItem(l).leaf("name", l.name)}
            {l.proficiency && forItem(l).leaf("proficiency", text.slice(l.name.length))}
          </Fragment>
        )) : chunk.map(n => n.text).join(" · ")}</p.Text>,
      }));
    }
  }
}

/**
 * Characters of running text one block may hold before it splits. Every other
 * block is bounded by the schema's field limits (the longest, an entry head
 * with a 500-character description and a 300-character bullet, is ~15 lines),
 * but the schema doesn't cap how many skill groups or languages a resume has,
 * and a block taller than a page can't be split by react-pdf (it would run
 * past the bottom margin). Real resumes stay well under this: one block.
 */
const MAX_BLOCK_CHARS = 700;

/** Splits items into runs of at most MAX_BLOCK_CHARS (an item longer than that gets a run of its own). Empty in, empty out. */
function chunkByLength<T>(items: readonly T[], length: (item: T) => number): T[][] {
  const chunks: T[][] = [];
  let size = Infinity;
  for (const item of items) {
    const n = length(item);
    if (size + n > MAX_BLOCK_CHARS) {
      chunks.push([]);
      size = 0;
    }
    chunks.at(-1)!.push(item);
    size += n;
  }
  return chunks;
}

/**
 * One title row: the title (bold, or italic for a company-first role) on the
 * left, and on the right `right` then the date (" · " between). With
 * `entry.date` "inline" the date follows the title instead.
 */
function TitleRow({
  spec,
  p,
  title,
  extra,
  right,
  date,
  italic = false,
}: {
  spec: TemplateSpec;
  p: Primitives;
  title: ReactNode;
  extra?: ReactNode;
  right?: ReactNode;
  date?: ReactNode;
  italic?: boolean;
}) {
  const muted = spec.paper.muted;
  const inline = spec.entry.date === "inline" && !!date;
  const side = p.find
    ? right && !inline && date ? <>{right} · {date}</> : right || (!inline && date)
    : join(right as string, inline ? undefined : date as string);
  return (
    <p.Box style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", columnGap: 9 }}>
      <p.Text style={italic ? { fontStyle: "italic", flexGrow: 1, flexShrink: 1, flexBasis: 0 } : { fontWeight: 600, flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
        {title}
        {extra}
        {inline ? <p.Span style={{ fontWeight: 400, fontStyle: "normal", color: muted, fontSize: spec.font.meta }}>{p.find ? <> · {date}</> : ` · ${date}`}</p.Span> : null}
      </p.Text>
      {side ? <p.Text style={{ color: muted, flexShrink: 0, fontSize: spec.font.meta }}>{side}</p.Text> : null}
    </p.Box>
  );
}

/** An entry's blocks: the head (title row, details, body, first bullet), each later bullet, then the footer. */
function entryBlocks({ spec, p }: Ctx, section: Wrap, e: EntryParts): Block[] {
  const muted = spec.paper.muted;
  const entry: Wrap = { key: e.target, kind: "entry", target: e.target };
  const items = e.bullets?.items ?? [];
  const list: Wrap | undefined = e.bullets && { key: e.bullets.target, kind: "list", target: e.bullets.target };
  const head: Block = {
    key: `${e.target}:head`,
    path: [section, entry],
    gap: spec.gap.entry,
    style: { rowGap: spec.gap.line },
    content: (
      <>
        <TitleRow spec={spec} p={p} title={e.title} extra={e.titleExtra} right={e.right} date={e.second ? undefined : e.date} />
        {e.second ? <TitleRow spec={spec} p={p} title={e.second.title} italic date={e.date} /> : null}
        {e.details ? (
          <p.Text target={e.detailsTarget} style={{ color: muted }}>
            {e.details}
          </p.Text>
        ) : null}
        {e.body}
        {list && items.length > 0 ? (
          <p.List target={list.target}>
            <p.ListItem target={`${list.target}:0`} style={BULLET_ROW}>
              <BulletText spec={spec} p={p} text={e.bullets!.render(items[0]!, 0)} />
            </p.ListItem>
          </p.List>
        ) : null}
      </>
    ),
  };
  const bullets: Block[] = list
    ? items.slice(1).map((text, i) => ({
        key: `${list.target}:${i + 1}`,
        path: [section, entry, list],
        gap: BULLET_GAP,
        item: { target: `${list.target}:${i + 1}` },
        content: <BulletText spec={spec} p={p} text={e.bullets!.render(text, i + 1)} />,
      }))
    : [];
  const footer: Block[] = e.footer ? [{ key: `${e.target}:footer`, path: [section, entry], gap: spec.gap.line, content: e.footer }] : [];
  return [head, ...bullets, ...footer];
}

/** Every block of the resume, in reading order. */
function resumeBlocks(ctx: Ctx): Block[] {
  const blocks: Block[] = [
    { key: "personal", path: [], gap: 0, content: <Header resume={ctx.resume} spec={ctx.spec} p={ctx.p} /> },
  ];
  for (const key of orderedSections(ctx.resume)) {
    const wrap: Wrap = { key, kind: "section", target: key };
    const section = sectionBlocks(ctx, key, wrap);
    if (section.length === 0) continue;
    // The heading goes inside the section's first block, so it never ends a page.
    section[0] = { ...section[0]!, heading: ctx.spec.titles?.[key] ?? SECTION_TITLE[key], gap: ctx.spec.gap.section };
    blocks.push(...section);
  }
  return blocks;
}
