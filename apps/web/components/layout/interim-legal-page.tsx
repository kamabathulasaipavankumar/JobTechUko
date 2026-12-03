import { PageContainer } from "./page-container";
import { PageHeader } from "./page-header";

export type LegalSection = { heading: string; body: React.ReactNode };

/**
 * Short, plain-language interim legal text (what users agree to at sign-up).
 * Replace with the full, reviewed documents before launch or taking payments.
 */
export function InterimLegalPage({
  title,
  description,
  version,
  sections,
}: {
  title: string;
  description: string;
  version: string;
  sections: LegalSection[];
}) {
  return (
    <PageContainer size="narrow" className="flex flex-col gap-8 py-12 sm:py-16">
      <PageHeader title={title} description={description} />
      <p className="rounded-xl border bg-muted px-4 py-3 text-sm text-muted-foreground">
        Interim summary, version {version}. A complete, reviewed version will be published before launch.
      </p>
      <div className="flex flex-col gap-6">
        {sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-2">
            <h2 className="font-heading text-lg font-semibold">{s.heading}</h2>
            <div className="flex flex-col gap-2 text-muted-foreground [&_li]:ml-5 [&_li]:list-disc">{s.body}</div>
          </section>
        ))}
      </div>
    </PageContainer>
  );
}
