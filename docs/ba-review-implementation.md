# BA review implementation register

## Phase 1 · 14 December 2026 · Classification baseline

Branch `fix-ba-review` starts at local main `f278fae`, which includes `feat-tailor-skill-gaps` at `82388eb` with the same committed tree. Reviewed the working copy including the existing BA review and local product guide. Phase 2 approvals and results are recorded below. Evidence paths below are relative to apps/web unless prefixed by ~/ for the repository root. Effort is estimated engineering time including focused tests, excluding owner decisions, CI queues and external configuration.

| Priority and finding | Classification | Evidence file:line | Proposed fix and acceptance | Effort |
|---|---|---|---|---|
| High · F18 privacy requests end at a placeholder | Confirmed defect | app/(marketing)/privacy/page.tsx:56, app/(marketing)/contact/page.tsx:9 | Owner supplies a monitored channel, request owner and acknowledgement process. Verify a signed-out student can submit and receive confirmation. | 2–4 h for an existing channel |
| High · F10–12, F18 notice conflicts with automatic saves | Confirmed defect | app/(marketing)/privacy/page.tsx:42, lib/ai/analysis-run.ts:139, lib/tailoring/run.ts:136–140 | Explain saved job text and analysis separately from usage counters and accepted edits. Check persistence after declining edits and reloading. Review consent version for material changes. | 3–5 h |
| High · Retention, withdrawal and linked records | Requires product owner decision | app/(marketing)/privacy/page.tsx:53–57, ~/packages/db-tests/src/tailoring.test.ts:160–165 | Define retention, deletion, export, verification and response ownership. Job deletion currently detaches copies. Preserve existing behavior pending approval. | 1–2 h discovery only |
| High · F8 import counts tailored copies | Confirmed defect | app/api/import/route.ts:84–94, lib/import/errors.ts:27, app/(app)/dashboard/actions.ts:174–176 | Count owned rows with null job_id before reserving usage. Say “base resumes” in create, duplicate and import errors. Allow 1+49 and 49+200, block 50+0 before charging. Test final-slot contention. | 4–6 h |
| High · F12 separate database caps | Already resolved in migration source | ~/supabase/migrations/20261210095452_jobs_and_tailored_resumes.sql:159–196, ~/packages/db-tests/src/tailoring.test.ts:140–165, ~/docs/requirements.md:419 | Preserve trigger and job deletion exception. Extend CI coverage for mixed pools and concurrent final-slot writes. No duplicate migration for the existing split. | 2–4 h for tests |
| High · F1/F8 repeated entry before signup | UI/UX improvement | components/landing/hero-tool-card.tsx:62–72,151–157, ~/docs/design-system/pages/landing.md:18 | Collect intent first and content once after authentication. Test Build, Improve and Tailor for new and returning students. Keep private text out of URLs and pre-auth storage. | 5–8 h |
| High · Intent forwarding | Already resolved for signup and contextual login links in source | app/(auth)/actions.ts:68–91, app/(auth)/signup/page.tsx:81–83 | Preserve validated intent and safe redirects. Cover confirmation, existing login and already signed-in paths in CI. | Included above |
| Medium · F6 PDF advertised as upcoming | Confirmed defect | components/landing/sections.tsx:171–174, app/api/resume/[id]/pdf/route.ts:25–47 | Remove stale badge. Assert PDF is available independently of AI quota. Keep DOCX marked upcoming. | 1–2 h |
| Medium · F11–12 matching and AI copy | Confirmed defect | components/landing/sections.tsx:111,163, lib/tailoring/run.ts:115,186, ~/docs/requirements.md:47–48 | Owner confirmed both released. Align landing, dashboard and editor. Distinguish daily-limited matching from monthly tailoring. | 2–3 h |
| Medium · Mobile hero hierarchy | UI/UX improvement | components/layout/marketing-header.tsx:11, components/landing/hero.tsx:15,41, ~/docs/design-system/MASTER.md:154 | Repeated branding follows the current design. Approve a mobile exception, shorten the intro and expose the next action at 375 × 850. | 2–3 h |
| Medium · Signup consent links | Confirmed defect against project target | components/auth/consent-checkbox.tsx:25–29, ~/docs/design-system/MASTER.md:111 | Prior review measured 18 px links. Provide 44 × 44 px targets and 8 px separation. Verify keyboard access and that following links leaves consent unchanged. | 2–3 h |
| Medium · F1 password recovery | Missing business requirement | components/auth/login-form.tsx:23–43, app/(auth)/actions.ts:71–97, app/auth/callback/route.ts:11–29 | Add generic request confirmation, recovery verification, new password, expired or reused link, resend and return to the existing dashboard. Test without revealing account existence. | 8–12 h |
| Medium · Architecture and release documentation | Confirmed defect | ~/CLAUDE.md:32,351, lib/supabase/server.ts:2, ~/docs/requirements.md:47–48,286,419 | Reconcile Supabase integration, separate limits and stale gap analysis. Track implemented, tested and released independently. Flag guide correction separately. | 2–4 h |

## Approval dependencies

The import precheck is the demonstrated failure. Creation and duplication insert base rows (app/(app)/dashboard/actions.ts:34,87) and rely on the trigger. The trigger counts rows without an explicit per-user lock. Concurrent oversubscription is a hypothesis, unverified. If database changes are required after approval, use a new timestamped migration and db-tests, preserve all applied migrations, show the remote dry run and never apply it. No dry run was performed in Phase 1.

The approved recovery implementation uses a dedicated reset link. See [password recovery setup](password-recovery.md) for the owner checklist. No hosted settings were changed.

## Phase 1 verification boundary

Static review only in this phase. All runtime results, hosted configuration, deployment, migrations, tests and current layout measurements are **unverified**. Prior cached tests and public-page observations are historical. After approval, extend Playwright specs for CI at 375, 390, 768, 1024 and 1440 px, including keyboard, reduced motion, errors and recovery. Use synthetic fixtures and fake AI. Database integration and E2E execution stay in CI. Keep honesty filters and tailoring logic unchanged. No production access, push, merge or deployment.

## Phase 2 · Local implementation results

| Approved group | Commit | Verification performed |
|---|---|---|
| #4 | 7d20db9 | 16 focused tests passed. Checks for 50 and 51 bases observed zero calls to mocked runAi. Create and duplicate omit job_id. |
| #8, #9 | 1244b7c | 167 web tests passed. Reviewed remaining upcoming labels. |
| #11 | f0fc2af | 167 web tests passed and contrast script passed with Python 3. |
| #10, #6, #7 | 8b470fe | TypeScript, 167 web tests and contrast passed. Added Playwright tests. |
| #12 | d05c129 | Nine recovery unit tests with a mocked provider passed. Build passed with dummy public settings and AI disabled. |
| #13 | 7541869 | Diff whitespace, CSS and bundle checks passed. |
| #5 | 207a356 | Database test package type-check passed. No migration. |

Final uncached results were 792 unit tests passed and nine lint/typecheck tasks passed. Browser and database tests remain unverified until CI. The database test checks two simultaneous reads followed by sequential saves. Truly simultaneous inserts remain unverified. Email delivery, hosted settings and live password changes are unverified. No push or deployment.

## Follow-up approval and verification

Privacy wording was approved with provider names and deletion details. Commit 6bc41cc updated the notice and consent version. Commit 141112f added self-service deletion and revised the notice again to explain the account menu and exact confirmation. Commit 91b939f added generic recovery responses and a 60-second cooldown.

All 803 unit tests ran without cache and passed. Lint, build, CSS, contrast and bundle checks passed. The browser asset scan checked 44 assets for secret markers. CI-only browser tests, live cascades, delivery and hosted settings are unverified.

## Account deletion and consent

Delete account requires one private setting, `SUPABASE_SECRET_KEY`. Use the Supabase project secret key in the server runtime. The existing public URL and publishable key support the signed-in client. Never expose the secret through a public environment variable. The client dialog invokes a Server Action. Only the server reads the key through `apps/web/lib/env.server.ts` and creates the privileged client in `apps/web/lib/supabase/admin.ts`. Run `pnpm check:bundle` after building to scan browser assets for secret markers.

The 2026-12-14 notice replaces 2026-12-03. On the next signed-in page load, a missing or older version opens “Your privacy, in short” before onboarding. The choices are **I agree** and **Log out**. Logging out leaves consent pending. Acceptance writes the current version and timestamp to the signed-in profile via `record_consent`, then refreshes the page data. An equal or newer version suppresses the prompt across sessions and devices. A save failure displays an error and allows a manual retry. There is no automatic resubmission. New signups record the version during registration.

CI checks that an account seeded with the old version prompts once and has the current consent marker after reload. Browser and database execution still require CI.

## Contact and recovery follow-up · 15 December 2026

Finding #1 is implemented. Contact, Privacy and Terms now link to jobtechuko.support@gmail.com. The owner confirmed the password recovery flow works with the [Gmail SMTP and reset template setup](password-recovery.md). Support inbox delivery was not tested.

## Historical review notes

### Initial privacy draft (#2, superseded by approved website wording)

When you use AI features, we send the text needed for that task to our AI provider. We process uploaded resumes in memory and do not keep the original file. A draft may stay in this browser tab while you review it. We add the imported resume to your account when you save it.

We automatically save your latest AI feedback with your resume. When you check a job match, we save the job description and the requirements we identify in your account. These records can remain even if you decline every suggestion. Accepting edits changes your resume. Saving a tailored version creates a separate copy.

We record AI usage to manage limits and diagnose errors. The usage log does not contain prompt or response text.

Contact for privacy requests is not available yet.

### Pre-implementation account deletion evidence (#3)

No self-service Delete account action, endpoint or RPC found. apps/web/components/layout/user-menu.tsx:66–68 offers logout and apps/web/app/(auth)/actions.ts:94–97 signs out. Neither deletes any records. Deleting a resume is separate (apps/web/app/(app)/dashboard/actions.ts:115–153).

A hard deletion of the auth user outside the app would cascade by schema to profiles and resumes (supabase/migrations/20261130102524_profiles_and_resumes.sql:23,67), usage (20261203062740_ai_plans_and_usage.sql:117), feedback (20261204071509_feedback.sql:11) and jobs (20261210095452_jobs_and_tailored_resumes.sql:46). Resume and job analyses are embedded columns (20261203094018_resume_analysis.sql:10 and 20261210095452_jobs_and_tailored_resumes.sql:53). Runtime cascade unverified. No deletion attempted. Contact page remains an unavailable placeholder. No retention or contact details approved.
