import type { Metadata } from "next";
import { ArrowLeftIcon, PencilRulerIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { FadeIn } from "@/components/motion/fade-in";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUpdatedAt, getResume } from "@/lib/resumes";

export const metadata: Metadata = { title: "Resume" };

export default function ResumePage(props: PageProps<"/resume/[id]">) {
  return (
    <PageContainer size="narrow" className="flex flex-col gap-6">
      <Link
        href="/dashboard"
        className={buttonVariants({ variant: "ghost", className: "-ml-3 self-start" })}
      >
        <ArrowLeftIcon data-icon="inline-start" aria-hidden />
        Back to dashboard
      </Link>
      {/* params and the session are request-time data, so this streams in. */}
      <Suspense fallback={<ResumeSkeleton />}>
        <ResumeContent params={props.params} />
      </Suspense>
    </PageContainer>
  );
}

async function ResumeContent({ params }: Pick<PageProps<"/resume/[id]">, "params">) {
  const { id } = await params;
  const resume = await getResume(id); // 404s if missing, invalid or not yours
  return (
    <FadeIn className="flex flex-col gap-8">
      <PageHeader title={resume.title} description={`Updated ${formatUpdatedAt(resume.updated_at)}`} />
      <EmptyState
        icon={PencilRulerIcon}
        title="The editor is coming next"
        description="Soon you'll fill in your details here and watch your resume update live."
        action={
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
            Back to your resumes
          </Link>
        }
      />
    </FadeIn>
  );
}

function ResumeSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading resume">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-5 w-48" />
      </div>
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
