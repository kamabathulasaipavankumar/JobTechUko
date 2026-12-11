import { jobRole } from "@jobtechuko/shared";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { TailoredCopy } from "@/lib/tailoring/context";

/** A base resume's tailored copies (newest first), each with its job and match. */
export function TailoredCopies({ copies }: { copies: readonly TailoredCopy[] }) {
  if (copies.length === 0) return null;
  return (
    <section aria-labelledby="tailored-copies-heading" className="flex flex-col gap-3">
      <h2 id="tailored-copies-heading" className="font-heading text-base font-semibold">
        Tailored copies ({copies.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {copies.map((copy) => (
          <li key={copy.id}>
            <Link
              href={`/resume/${copy.id}`}
              className="flex min-h-11 items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium break-words">{copy.job ? (jobRole(copy.job) ?? copy.title) : copy.title}</span>
                <span className="text-muted-foreground">
                  {copy.job?.company ? `${copy.job.company} · ` : ""}
                  {copy.matchAfter !== null ? `Job match ${copy.matchAfter}` : "Not scored"}
                </span>
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
