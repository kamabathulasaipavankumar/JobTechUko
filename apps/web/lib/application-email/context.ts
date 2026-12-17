import {
  ApplicationEmailSchema,
  recipientChoice,
  scamWarnings,
  type ApplicationEmail,
  type JobExtraction,
} from "@jobtechuko/shared";

/** This month's "Application drafts" (the `cover_letter` quota) for the Draft with AI button. */
export type EmailUsage = { used: number; limit: number; credits: number; nextReset: string };

/**
 * What a tailored copy's "Application drafts" card needs, worked out on the
 * server: the job post itself never goes to the browser, only the addresses
 * found in it (code, never the model), the safe prefill and the fee warning.
 */
export type EmailContext = {
  /** The stored draft, or null (none yet, or one that no longer parses). */
  draft: ApplicationEmail | null;
  /** The copy's `updated_at` when the page loaded ("Your resume changed after this draft was made"). */
  updatedAt: string;
  /** False when the copy's job was deleted: a saved draft still works, a new one can't be made. */
  jobAvailable: boolean;
  role?: string | null;
  /** Addresses found in the job post, in order (the student picks one or types their own). */
  candidates: string[];
  /** Filled into "To" only when it is safe to (`recipientChoice`). */
  prefill: string | null;
  /** The company the job post names (a personal mailbox for it gets a warning). */
  company: string | null;
  /** The fee warning's message when the job post asks for money. */
  feeWarning: string | null;
  usage: EmailUsage | null;
};

export function emailContext({
  stored,
  updatedAt,
  job,
  ownEmail,
  usage,
}: {
  stored: unknown;
  updatedAt: string;
  job: { description: string; company: string | null; extraction: JobExtraction | null } | null;
  ownEmail: string | null;
  usage: EmailUsage | null;
}): EmailContext {
  const draft = stored == null ? null : (ApplicationEmailSchema.safeParse(stored).data ?? null);
  if (!job) {
    return { draft, updatedAt, jobAvailable: false, candidates: [], prefill: null, company: null, feeWarning: null, usage };
  }
  const company = job.extraction?.company ?? job.company;
  const choice = recipientChoice(job.description, { company, ownEmail });
  const fee = scamWarnings({ jd: job.description }).find((w) => w.kind === "fee");
  return {
    draft,
    updatedAt,
    jobAvailable: true,
    role: job.extraction?.role,
    candidates: choice.candidates.map((c) => c.email),
    prefill: choice.prefill,
    company: company ?? null,
    feeWarning: fee?.message ?? null,
    usage,
  };
}
