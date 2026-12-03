import { StaggerItem, StaggerList } from "@/components/motion/stagger-list";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUpdatedAt, type ResumeSummary } from "@/lib/resumes";
import { ResumeCard } from "./resume-card";

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

export function ResumeGrid({ resumes }: { resumes: ResumeSummary[] }) {
  return (
    <StaggerList className={GRID}>
      {resumes.map((resume) => (
        <StaggerItem key={resume.id}>
          <ResumeCard
            id={resume.id}
            title={resume.title}
            updatedLabel={formatUpdatedAt(resume.updatedAt)}
            atsScore={resume.atsScore}
          />
        </StaggerItem>
      ))}
    </StaggerList>
  );
}

export function ResumeGridSkeleton() {
  return (
    <div className={GRID} aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-lg" />
            <Skeleton className="h-5 w-32" />
          </div>
          <Skeleton className="h-4 w-44" />
        </div>
      ))}
    </div>
  );
}
