import { ResumeSchema, type TemplateId } from "@jobtechuko/shared";
import { ResumeTemplate, TEMPLATES, getTemplatePaper } from "@jobtechuko/templates";
import { BeforeAfterExamples, type ExampleSlides } from "./before-after-examples";
import { LANDING_EXAMPLES } from "./examples";

/** Classic, Modern and Compact: the switcher's choices. */
const SHOWN = TEMPLATES.slice(0, 3);

const SUMMARY: Record<string, string> = {
  fresher: "Both versions of Ananya’s resume state the same facts. The before version has a wordy headline and summary, rambling internship bullets and one unsorted skills list. The after version has a clear headline, short results-first bullets and grouped skills.",
  switching: "Both versions of Arjun’s resume state the same facts. The before version has fragment bullets, a long unsorted skills list and passive project lines. The after version starts each bullet with what he did and groups his skills by area.",
};

/**
 * Before/after section: the REAL templates from @jobtechuko/templates (the
 * spec the editor preview and the PDF use), rendered here on the server for
 * each example, side and template, so the page ships no template code. The
 * client part only picks which one to show. Validated at build time.
 */
export function BeforeAfter() {
  const examples: ExampleSlides[] = LANDING_EXAMPLES.map(example => {
    const before = ResumeSchema.parse(example.before);
    const after = ResumeSchema.parse(example.after);
    return {
      id: example.id,
      label: example.label,
      caption: example.caption,
      summary: SUMMARY[example.id] ?? "",
      slides: Object.fromEntries(SHOWN.map(t => [t.id, {
        before: <ResumeTemplate resume={before} templateId={t.id} embedded />,
        after: <ResumeTemplate resume={after} templateId={t.id} embedded />,
      }])) as ExampleSlides["slides"],
    };
  });
  return (
    <BeforeAfterExamples examples={examples}
      templates={SHOWN.map(t => ({ value: t.id as TemplateId, label: t.label, fade: getTemplatePaper(t.id).paper }))} />
  );
}
