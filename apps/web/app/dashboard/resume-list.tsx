import { FileTextIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUpdatedAt, listResumes } from "@/lib/resumes";
import { NewResumeButton } from "./new-resume-button";
import { ResumeCard } from "./resume-card";

export async function ResumeList() {
  const resumes = await listResumes();

  if (resumes.length === 0) {
    return (
      <Card className="items-center text-center">
        <CardHeader className="w-full justify-items-center">
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
          <CardTitle>Create your first resume</CardTitle>
          <CardDescription>
            Start with your details and we&apos;ll help you turn them into a job-ready resume.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NewResumeButton label="Create your first resume" />
        </CardContent>
      </Card>
    );
  }

  return (
    <section aria-labelledby="resumes-heading" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <h2 id="resumes-heading" className="text-lg font-medium">
          Your resumes <span className="text-muted-foreground">({resumes.length})</span>
        </h2>
        <NewResumeButton />
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {resumes.map((resume) => (
          <li key={resume.id}>
            <ResumeCard
              id={resume.id}
              title={resume.title}
              updatedLabel={formatUpdatedAt(resume.updatedAt)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ResumeListSkeleton() {
  return (
    <div aria-busy="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <Card key={i}>
          <CardHeader>
            <div className="h-5 w-32 animate-pulse rounded bg-muted" />
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}
