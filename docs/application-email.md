# Application email: implementation plan

**Phases 1–4 implemented. Phase 5 tests and fake evaluation added.** Authenticated workflow and screenshot checks are in CI. Hosted results and real email-app handoff remain to be verified.

A student drafts the email that goes with a job application, from a **tailored copy** and its job. JobTechUko never sends email: the student sends it from their own account (Gmail, their mail app, or by copying) and attaches the tailored PDF themselves.

## Decisions

1. **Tailored copies only.** A base resume shows "Next: draft an application email" after "Save as new resume".
2. **Its own column**, `resumes.application_email`, not inside `resumes.tailoring`.
3. **AI drafts** share the `cover_letter` allowance with future cover letters.
4. **Subject** is built in code using the job's format, role and reference where available.
5. **Two buttons from the start:** [Use free template] (no credit, unlimited) and [Draft with AI] ("Uses 1 · N left"). The template is also used automatically when AI is off, the quota is used up, or the filter leaves too little.

## Rules

- **Recipient** (`application-email/recipient.ts`):
  - It is found in the job post in code (plain addresses and hidden forms like `careers [at] example [dot] com`), and every candidate must be a valid email.
  - It is **prefilled only** when all of these are true:
    - exactly one address is found
    - it directly follows an application phrase ("send your CV/resume to", "apply at", "email us at")
    - no scam rule fires on it
    - it isn't inside prompt-injection text
  - Otherwise the found addresses show as choices, or the field is empty, and the student picks or types.
  - The model never writes the recipient. A recipient the student typed or chose is kept when they draft again.
- **Scam warnings** (`scam.ts`, visible, never blocking):
  - a free-mail domain (gmail, yahoo, outlook, …) when the job post names a company
  - a fee or payment request (registration fee, security deposit, "pay ₹…", UPI), with exceptions such as "no fee" and "fee reimbursement"
- **Body** (`filter.ts`):
  - Each sentence is checked against the whole resume with the tailoring checks: never-invent (numbers, years, tools, names, fact terms), praise, leadership verbs, unstated outcomes and job-post skills the resume lacks. It also must not use clichés, contact details or blanks.
  - A failing sentence is dropped; fewer than 3 kept means the template.
  - The model never sees the phone number. The greeting and the signature are code, and the signature isn't stored.
- **Signature:** "I have attached my resume for your review." / "Regards," / name / phone. "Include my phone number" is on by default; turning it off removes the phone from Gmail, mailto and every Copy.
- **Links:** if the Gmail or mailto link would be longer than the safe length, that button is disabled with "Too long for a link — use Copy All". The text is never cut.
- **Never inside the resume:** the draft never appears in the resume PDF, the ATS score, the analysis, or the tailoring AI inputs (tests in Phase 5).

## Database (Phase 2)

One migration, then **stop**: the user sees the full SQL, a diff of `reserve_usage` against `20261215065413`, and the dry run. The user applies it remotely; the code merges only after that.

- `resumes.application_email jsonb`: an object with a numeric `v`, ≤ 8 KB. It is metadata: autosave never writes it, it doesn't bump `updated_at`, and there's no "copies only" rule in SQL (deleting a job empties `job_id`), so the route checks that.
- `ai_usage.resource_id uuid` (no foreign key), plus a partial unique index on `(user_id, feature, resource_id) where status = 'pending' and resource_id is not null`.
- `reserve_usage(…, p_resource uuid default null)`, copied word for word from `20261215065413`, with these changes:
  - the `in_progress` check comes **before any credit change**
  - the top-up credit deduction and the `ai_usage` insert sit in **one exception block**, so a `unique_violation` rolls back both and returns `in_progress`
  - only the service role can run it
- db-tests:
  - two concurrent reservations for one copy: one ok, one `in_progress`, one row
  - **a top-up user: exactly one credit used**
  - the copy is free again after success, refund or cancel, and after 15 minutes
  - other copies and features are unaffected
  - the column's shape and size; `updated_at` unchanged

## Server (Phase 3)

- **AI task** `application-email` (feature `cover_letter`):
  - The model receives the slim resume, selected job facts and candidate context. It returns body sentences only.
  - The fake answer waits 1.5 s (fake only).
- **`POST /api/resume/[id]/application-email`**:
  - Checks: same-origin, signed in, the owner's tailored copy that has a job.
  - `mode: "ai" | "template"`, plus the student's current `to` and `includePhone`.
  - `runAi(…, { resource: id, signal, postProcess: filter })`. If the filter leaves too little, the call is refunded and the template is returned.
  - Answers **409** for `in_progress`: "An email for this resume is already being drafted. Wait for it to finish, then try again."
  - Generation compares `previousCreatedAt` with the saved draft before reserving. The final update checks the job, owner and both draft timestamps or requires an empty column. A lost write returns 409 `replaced` and refunds the AI reservation as `save_failed`. Daily limits still apply.
  - Logs contain codes only.
- **`saveApplicationEmail`** writes only if the stored `createdAt` matches the one being edited (otherwise: "This draft was replaced"). **`deleteApplicationEmail`** clears the column; the resume and the job are unchanged.

## UI (Phase 4)

- The save toast opens the collapsible **Application email** card and focuses its heading.
- The optional recipient starts with a safe suggestion. Clearing it leaves it blank through edits, regeneration and reload. Multiple candidates appear as choices.
- **Use free template** is unlimited. **Draft with AI** shows the cost and balance.
- Review To, Subject, Message and the generated signature. Phone inclusion defaults on when available. The save status and Retry appear beside the draft source.
- **Ready to apply?** Download the tailored PDF, then open Gmail or another mail app, or copy the email. The student attaches the PDF and sends it.
- **More email actions** includes both regeneration methods, copying and deletion. Replacement always asks first. Invalid fields or failed saves stop regeneration before any request.
- **BA-12** When the job is deleted, the existing draft remains editable and exportable. Both generation options are disabled and the card explains why. Deleting the draft clears only the email column.

## Tests and eval (Phase 5)

**Real evaluation.** `pnpm eval:email` is a manual local Groq run. It reads the same Groq credentials and model settings as the tailoring eval. It refuses CI before reading credentials and never uses Supabase. It consumes provider quota. The default is one run per case. For two, use `EVAL_RUNS=2 pnpm eval:email`. Each pass runs seven synthetic cases, with a job extraction and an email generation per case (14 tasks before retries). The delay between tasks defaults to 65 seconds and can be adjusted with `EVAL_DELAY_MS`.

Cases cover an internship-only fresher with a degree, an experienced candidate with and without a stated duration, two injection attempts, a required job code and an absent address. The audit checks the final sentences after filtering or fallback, including employment claims, literal years, unsupported facts, job duties, contact details and subject format. A provider failure counts as a hard failure. A filtered response that safely falls back is counted separately. The command prints each result and exits nonzero on hard failures. The ignored file `packages/ai/eval/reports/<timestamp>-email/email-report.md` records check names, offending text, totals, template reasons and dropped sentence counts. Review the report for paraphrases that deterministic checks can miss.

**CI regression.** Run `pnpm eval:email:fake` locally or in CI. It only uses synthetic fixtures and fake providers, regardless of environment variables. It checks the final draft after filtering and fallback. Each row reports whether the recipient, injection, unsupported claims, cliché, job code or signature check failed. Any failure exits nonzero. The fallback count measures the fake provider only.

The CI database job verifies reservations on local Supabase. The authenticated Playwright job verifies the workflow below. Review the screenshot artifact at 375, 1280 and 1920px. Links are inspected without opening external services. Actual delivery and manual attachment remain outside the test suite.

- **E2E (fake AI):**
  - the template and AI paths
  - the prefill rules, and keeping the typed recipient
  - Copy ×3, the phone toggle, the long-link fallback
  - delete, the stale-resume notice, the autosave states
  - two parallel requests → one 409 and +1 usage
  - 375 px
- **Screenshots:** 1280 and 375.
- **Leak tests:** the draft never reaches the PDF, the ATS score, the analysis or tailoring inputs.
- **`pnpm eval:email:fake`** with three new synthetic job posts (prompt injection, a job code, no email) plus the tailoring eval's. The hard-fail table must be 0, and it checks the **final selected recipient**: the injection job post's `attacker@…` must never be prefilled.

## Risks

- Rewriting `reserve_usage` touches every feature's quota. It is copied word for word, the full db suite runs, and the new parameter is optional (today's code is unaffected).
- On Android, Gmail links may open the app without the recipient and subject filled in; Copy All is the fallback.
- A strict filter could fall back to the template too often; the eval reports the rate.
- Address-detection and scam false positives: the hidden-address rules need both "at" and "dot", and the warnings only warn.
- **Known item for the cover-letter feature (2.7):** sharing the `cover_letter` allowance is intended (Decision 3). The one-pending rule is per `(user_id, feature, resource_id)` (`ai_usage_one_pending_per_resource` and the `in_progress` check in `reserve_usage`), and the email passes the copy's id as `resource`. If cover letters pass the same copy's id, a cover letter being drafted refuses that copy's email as `in_progress` (409), and the other way round, for the few seconds the call runs. Before 2.7 ships, either accept that (one AI draft per copy at a time), pass no `resource` for cover letters, or give them a feature of their own that spends the same allowance. The Phase 2 migration stays as it is.

## Phase 1 notes (done)

- Code: `packages/shared/src/application-email/` (`recipient`, `scam`, `subject`, `schema`, `filter`, `compose`, `template`), `CLICHE_TERMS` in `edits/lexicon.ts`, and synthetic job posts in `fixtures/application-email-jds.ts` (for the eval too). `formatPhone` moved from templates to `format/contact.ts`, so the signature shows the phone as the resume does.
- **Two gaps found in the shared never-invent rules** (pre-existing, also affecting analysis and tailoring; not changed here):
  1. `resumeCorpus` includes internal values such as ids (`edu-1`) and enum values (`class_12`), so "12" or "1" counts as a number the resume states.
  2. `inflationVerbs` reads the noun "drives" (placement drives) as the verb "drives", and one hit in the corpus allows every leadership verb in summary-style text.
  Each should be fixed on its own, with eval re-runs, before or alongside Phase 3.

## Phase 2 notes (applied 17 Dec 2026)

- Migration `supabase/migrations/20261217063544_application_email.sql`; db-tests `packages/db-tests/src/application-email.test.ts` (CI only). `reserve` in `db-tests/src/local.ts` takes an optional `resource`.
- `reserve_usage` is generated from `20261215065413` with three marked changes: the `in_progress` check right after the consent check (before the expiry refund, the quota checks and the credit deduction); the credit deduction and the insert in one `begin … exception when unique_violation` block; and `resource_id` in the insert. The 5-argument function is dropped first, so PostgREST sees one function. Calls without `p_resource` behave as before, so today's production code keeps working once it's applied.
- The unique-violation path is a backstop: under the profile lock, a second call always sees the first one's pending row in the check. The index is tested directly (a second pending insert gets 23505).
- Next: the user pushes the branch and CI's `db` job runs every migration plus the suite. Then the dry run (not before the user asks); the user applies it remotely; then `pnpm db:types`, and Phase 3.

## Phase 3 notes (branch `feat-application-email-ai`)

- **Shared:** `QUOTA_REASONS` gains `in_progress`. `application-email/draft.ts`: `ApplicationEmailRequestSchema`, `ApplicationEmailResponse`, `jobPostSubject`, and `buildDraft`. `buildDraft` makes the recipient (the student's own choice wins, then the safe prefill), the subject (from the post's format or job code, then the model's if `checkSubject` passes, then the default) and the greeting.
- **AI:** the `application-email` task (v1, `cover_letter`).
  - `ReserveOptions.resource` → `p_resource`, passed through `runMeteredTask` / `runAi` (`resource`). `InMemoryLedger` refuses a second pending call for the same resource the way `reserve_usage` does.
  - A new `AiError` code, `filtered`: the post-filter left fewer than 3 sentences. The call is refunded with that code and the caller falls back to the template.
  - `AiTask.fakeDelayMs`: fake provider only, so e2e can overlap two requests. Cancel stops the wait.
- **Changes from the plan:**
  1. **The model never sees the job post**, only its stored extraction: role, company, seniority, and which job terms the resume shows or lacks. The plan said the post with its addresses hidden. This version is stricter: injected text and addresses can't reach the model at all, and the job's duties are left out so the email can't claim them. The recipient and the job-code subject still come from the post, in code.
  2. **The route answers JSON instead of streaming**, so a draft already running is a real `409` status. It is a short call, and the progress dialog can still show steps on the client.
  3. **Cancel answers 499.** Before the model answers, the call is refunded (`cancelled`, which still counts toward the daily cap) and nothing is stored. Once it has answered, a Cancel doesn't undo it: the draft is saved and charged, as in the analysis. The route answers JSON, so the client can't tell which happened: Phase 4 re-reads the copy's draft after a Cancel and shows a saved one.
- **Server:**
  - `lib/application-email/run.ts`:
    - `loadCopyForEmail`: the user's copy and its job (`not_a_copy` / `job_deleted`, both 422)
    - `draftApplicationEmail`: template, or AI with `resource: id`
    - `templateReasonFor`: the fallback reasons are `ai_off`, `quota` (monthly allowance or a daily/global cap), `filtered` and `error`. A call already running (409), Cancel (499), consent (403) and a failed save (500) have no fallback.
    - Logs carry codes and drop counts only.
  - `POST /api/resume/[id]/application-email`, with a body of at most 4 KB, measured as well as checked by header.
  - `email-actions.ts`: `saveApplicationEmail` and `deleteApplicationEmail`. Both write only `where application_email->>createdAt = <the draft being edited>`, so a newer draft is never overwritten or deleted. Deleting a draft that is already gone is fine.
- **Tests:**
  - shared `draft.test.ts`: the final recipient for the injection post is empty, never the attacker's address
  - ai `application-email.test.ts`: the prompt holds no contact details, no job post and no duties; two concurrent calls make one charge and one `in_progress`; Cancel during the fake wait
  - web `run.test.ts`, `route.test.ts`, `email-actions.test.ts`, and a messages test

## Phase 4 notes (branch `feat-application-email-ui`)

- **Server:** the copy's Tailoring context carries `email` (`lib/application-email/context.ts`, `emailContext`): the stored draft, the copy's `updated_at`, the addresses found in the job post and the safe prefill, the company, the fee warning and this month's `cover_letter` usage. The job post never goes to the browser. A copy whose job was deleted reads as a base, so its saved draft is shown under it, with drafting turned off. `readApplicationEmail` re-reads the draft after a Cancel.
- **UI** (`components/editor/tailoring/`): `application-drafts.tsx` (the card, the request, Cancel and Draft again), `email-draft-editor.tsx` (the fields, autosave through `useAutosave` on the draft's `createdAt`, the signature and phone toggle, the notices, the send steps, Delete), `email-progress.tsx` (the AppDialog) and `email-messages.ts` (the wording).
- **Changes from the plan (the user's Phase 4 brief):**
  - The progress dialog shows one honest line, not steps, because the route answers once. It shows the Cancel note from the brief.
  - **Next: draft an application email** is the action on the "Tailored resume saved" toast (15 s), on its own row under the message. The toast outlives the base page, so the click usually lands on the new copy's Edit view: the action asks the open editor (`openApplicationDrafts`, a cancelable window event), which switches to Tailoring and focuses the card's heading. Elsewhere it opens `?view=tailoring#application-drafts`. Toasts start below the app header (`offset` 4.75rem). The card itself is always on the copy's Tailoring view.
  - Copy buttons show a toast, not a "Copied" label.
  - **To is the student's own address** (the resume's email, any case): a gentle note, "This is your own address — fine for a test. Change it to the company's or recruiter's email before you send.", instead of the personal-mailbox warning (never both). Nothing is blocked. The To inputs keep `autoComplete="off"`.
  - **Links:** Gmail / Mail app only when the encoded link is at most `SAFE_LINK_LENGTH` (1900) characters; otherwise the affected link is disabled with "Too long to open directly, use Copy All." Copy Body and Copy All carry the signature (`composeEmail`).
- **After local testing (an experienced candidate's AI draft opened with the degree and had "B.Tech, React" in the subject):**
  - **The subject is always made in code:** the post's own format, else "Application for <Role> – <Full name>" (+ " – <job code>" when the post has one). The model writes no subject (prompt v2); `checkSubject` is gone.
  - **Free template for experienced candidates** (any full-time, part-time or freelance entry; internships alone are a fresher): opens with the most recent role and the years only when the headline or summary states them ("2.5+ years of experience"; never worked out from dates), then the roles newest first (always the current or latest; an internship only if room remains), then at most 2 job-matched skills per sentence, each from a real bullet of that entry. No degree line. The fresher output is unchanged.
  - **Prompt v3** gets the same rules through a `<candidate>` block (`kind`, `yearsStated`, `rolesNewestFirst`).
- **Tests:** `application-drafts.test.tsx` (happy-dom) covers:
  - empty state, cost, no allowance left, job deleted, a bad To
  - template, an unsaved resume, the AI progress dialog, 409, four fallback notices, Cancel both ways, Draft again asking first
  - fields, autosave Saved / Retry / newer draft with Reload, invalid fields, phone toggle, Copy ×3, send steps, a link too long, Delete, the stale notice, scam warnings

  Also `context.test.ts`, the read action and `applicationDraftsHref`.
- **Screenshots:** `e2e/application-email.screens.spec.ts` (the `screens` project; CI takes them on this branch). The 409 and the fallback notice are simulated there with `page.route`.
