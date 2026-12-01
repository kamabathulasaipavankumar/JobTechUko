import { ResumeSchema, sampleResume, type Resume } from "@resumora/shared";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

function formatScore(score: Resume["education"][number]["score"]) {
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

export default function Home() {
  // All resume data is JSON validated against the shared zod schema.
  const resume = ResumeSchema.parse(sampleResume);
  const { personal } = resume;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-16">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Resumora · AI resume builder</p>
        <h1 className="text-3xl font-semibold tracking-tight">{personal.fullName}</h1>
        {personal.headline && <p className="text-muted-foreground">{personal.headline}</p>}
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Education</h2>
        <ul className="flex flex-col gap-2">
          {resume.education.map((edu) => (
            <li key={edu.id} className="rounded-lg border p-3">
              <p className="font-medium">
                {[edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ") || edu.level}
              </p>
              <p className="text-sm text-muted-foreground">
                {[edu.institution, formatScore(edu.score)].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex gap-3">
        <Link href="/signup" className={buttonVariants()}>
          Build my resume
        </Link>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Log in
        </Link>
      </div>
    </main>
  );
}
