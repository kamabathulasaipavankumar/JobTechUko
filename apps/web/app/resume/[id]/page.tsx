import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUpdatedAt, getResume } from "@/lib/resumes";

export default function ResumePage(props: PageProps<"/resume/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-16">
      <Link href="/dashboard" className={buttonVariants({ variant: "ghost", className: "self-start" })}>
        <ArrowLeftIcon data-icon="inline-start" aria-hidden />
        Back to dashboard
      </Link>
      {/* params and the session are request-time data, so this streams in. */}
      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-muted" />}>
        <ResumeHeader params={props.params} />
      </Suspense>
    </main>
  );
}

async function ResumeHeader({ params }: Pick<PageProps<"/resume/[id]">, "params">) {
  const { id } = await params;
  const resume = await getResume(id); // 404s if missing, invalid or not yours
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{resume.title}</CardTitle>
        <CardDescription>
          Updated {formatUpdatedAt(resume.updated_at)} · Editor coming in the next step.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
