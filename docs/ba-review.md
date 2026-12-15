# JobTechUko business analysis and Claude Code handoff

14 December 2026 · Repository 82388eb · Review only

The primary outcome is a student downloading an accurate, readable PDF for a real application while keeping the original resume intact. I recommend resolving the privacy and import failures before expanding the feature set. The priorities below are recommendations awaiting product review. This document does not authorize implementation.

## Architecture and journey

| Journey and requirements | Current implementation | Acceptance boundary |
|---|---|---|
| Discover, sign up, return (F1, F18) | Next.js marketing and auth pages, Supabase email/password, consent and dashboard actions | Preserve the intended destination, disclose data use, support account recovery and provide a working contact path. |
| Create or import (F1, F8) | Web import route extracts PDF, DOCX or text. AI produces a draft for review. Shared schemas validate content. | Reject invalid files before charging. A cancelled draft creates no resume. Apply the same capacity rule to manual creation and import. |
| Edit and design (F2–F5, F19) | Web workspace edits versioned JSON. Shared code upgrades stored documents. Supabase stores content and style. Templates supply layout rules. | Confirm save state before leaving, recover after a network interruption and verify undo and reload. Track section visibility and ordering separately from text styling. |
| Assess and improve (F9, F10, F16) | Shared rule-based score, server AI tasks, proposal filters and database usage reservations | Explain the score as guidance. Distinguish a saved analysis from an accepted edit. Reject unsupported claims and preserve declined text. |
| Match and tailor (F11, F12) | Match route saves job descriptions and extraction. Proposals use resume evidence and user answers. Tailored resumes link to the job and original. | Distinguish free matching from metered rewriting. Reopen the copy and compare the unchanged original. Verify job deletion behavior. Release status needs confirmation. |
| Download (F6, F7) | Template specs feed HTML preview and PDF generation. DOCX export remains planned. | Compare page count, section boundaries, selectable text and links on one and multiple pages. PDF must remain available when AI quota is exhausted. |
| Return and manage data (F13–F18) | Dashboard and usage display exist. Chat, cover letters, application tracking, paid plans and self-service account deletion/export remain roadmap items. | Separate available actions from previews. Define support ownership and data lifecycle before exposing new collection paths. |

Keep the current package boundaries. The web app owns interaction and server routes, shared owns portable schemas and rules, AI owns provider calls and metering orchestration, templates owns rendering, and Supabase migrations define storage constraints. The most consequential gaps occur where two layers describe the same behavior differently. Expo is future scope.

## Findings for Claude Code

### High · Privacy requests end at a placeholder (F18)

The privacy page directs students to Contact to request access, correction, deletion or withdrawal. The contact page only offers a link home. See apps/web/app/(marketing)/{privacy,contact}/page.tsx and components/layout/placeholder-page.tsx under apps/web.

Product decision needed — identify a monitored channel, owner, identity verification process and response expectations. Do not invent a support address. Acceptance requires a signed-out student to reach a real channel from the notice and receive confirmation in a controlled test.

### High · The notice understates what is saved (F10–F12, F18)

The notice says results are stored only when saved by the user and that submitted text is not kept. apps/web/lib/ai/analysis-run.ts around line 139 writes analysis automatically. apps/web/lib/tailoring/run.ts around lines 132–140 stores the pasted description and extraction on successful match. Usage accounting and saved application records are distinct.

Decide retention and deletion behavior for each record, including linked copies. Align the notice and in-flow explanations with that decision. Verify what persists after matching, declining every proposal, reloading and deleting. Confirm the provider configuration before naming providers. This is a product consistency finding, not a legal assessment.

### High · Tailored copies can incorrectly block import (F8, F12)

apps/web/app/api/import/route.ts lines 84–94 counts every resume against 50. supabase/migrations/20261210095452_jobs_and_tailored_resumes.sql lines 159–196 separates 50 base resumes from 200 tailored copies. With one base and 49 copies the import check rejects a student with 49 base slots left. The error suggests deleting work unnecessarily.

Use the base count where job_id is null for import capacity. Check creation, duplication and error wording against the same rule. Test 1+49 and 49+200 as eligible, 50+0 as blocked before reservation, and a concurrent final-slot save. Keep database enforcement. Update the guide's single-limit explanation.

### High · Students repeat their work after signup (F1, F8, F12)

apps/web/components/landing/hero-tool-card.tsx collects a file or text and job description. Only intent and source enter the signup link. The dashboard intent banner explains the loss after the fact. This is deliberate privacy behavior with a usability cost.

Recommended design — let the visitor choose Build, Improve or Tailor, then show “Sign up to continue” and an existing-account link. Collect documents once after authentication. Test all three paths, including returning users, and keep sensitive text out of URLs and browser storage before signup.

### Medium · Feature availability conflicts with the product (F6, F11, F12)

apps/web/components/landing/sections.tsx lines 111 and 152–175 marks PDF and matching as upcoming and says AI suggestions are coming soon. PDF is implemented and marked done. The guide describes matching and tailoring as available while the requirements still say in progress or review.

Remove the PDF badge for releases with export. Confirm deployed availability before advertising matching or tailoring. Check the landing page, dashboard, editor and guide against one release matrix. Explain that matching has no monthly tailoring charge and remains subject to daily limits.

### Medium · Mobile hierarchy and consent controls (F1, F18)

At 375 × 850 the header and hero repeat the wordmark. The first intent starts around 613 px and the second step barely appears. Retain the header brand, shorten the introduction and place the next action alongside the choice. Test whether the intended path and next action are visible without scrolling at this size.

Signup Privacy Policy and Terms links measured 18 px high against the project's 44 px mobile target in requirements §6. See apps/web/components/auth/consent-checkbox.tsx. Give each link a distinct tap area and verify that opening either document does not toggle consent. Retest at 375 px and with enlarged text.

### Medium · Returning students lack a recovery journey (F1)

The login form and auth routes expose no forgotten-password flow. Define recovery request, expired link, resend, successful password change and return to the existing dashboard. Verify that the student can reopen the same saved resumes. Treat this as a missing requirement.

## Decisions and evidence before sign-off

- Reconcile docs/requirements.md §§2, 7 and 8, the 12 December product guide and CLAUDE.md. The stack summary still says Supabase is disconnected despite implemented clients and migrations. Track implemented, tested and released independently.
- Publish quota behavior for the free plan across import, analysis and tailoring. The documented monthly allowances are 3, 5 and 5 respectively, resetting at midnight in India on the first. Explain daily limits, cancellations, invalid input and failed saves separately. Test the boundary when AI succeeds but persistence fails.
- For each future change, record the student outcome, requirement ID, existing behavior, proposed change, acceptance examples, mobile and failure states, and verification result. Keep unresolved decisions visible to the product owner.
- Suggested outcome measures are first successful PDF per signup, import review completion, and successful tailored downloads per match. Define denominators and consent before instrumentation. Exclude resume and job text.

## Verification scope

Reviewed the requirements, local product guide, architecture notes, relevant source paths, migrations and test inventory. The existing local production build returned HTTP 200 without document-level horizontal overflow for /, /login, /signup, /privacy, /terms, /contact and /refund-policy at 375 and 1440 px. This does not establish production deployment or accessibility compliance. The repository test command replayed 779 passing tests from cache across four packages. Signed-in screens were reviewed through source and test scenarios. Live database behavior, AI quality, authenticated browser journeys and exported file parity still need runtime verification.
