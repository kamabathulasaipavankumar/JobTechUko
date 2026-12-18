# Cover letters · F14 implementation plan

**Approved v1** — Offer one editable letter per saved tailored copy. In Tailoring, place **Cover letter** immediately after **Application email**. The student downloads a separate PDF or copies the text. Nothing is sent automatically. Reuse the [application email](application-email.md) workflow, with the decisions below.

## 1. Storage and lifecycle

Add nullable `resumes.cover_letter jsonb`. One owner, one copy and one current letter fit the existing resume RLS and deletion lifecycle. A generic drafts table adds joins, policies and cleanup. Reconsider it for multiple versions or independent letters.

- Allow SQL null or a JSON object of at most 16 KiB measured as UTF-8 JSON text. Require numeric `v = 1` and an array of 3–4 paragraphs. Reject missing keys. Validate nonempty plain text, job ID, source, optional fallback reason, `createdAt` and nullable `editedAt` in shared schemas.
- Write only this column. Preserve resume `updated_at`, email, content and score. Exclude letters from resume autosave, duplication, resume PDF, analysis and tailoring inputs. Deleting a letter keeps the copy and job. Deleting the job leaves the letter editable and exportable, with both generation actions disabled and explained.
- Require same-origin authenticated requests and owner checks. Generate only from a saved tailored copy with a live owned job. Guard save/delete by `createdAt`. For generation, check the expected draft and atomically compare owner, job and prior creation/edit timestamps or null before writing. A lost race preserves the newer draft, refunds the AI save conflict and returns 409 with Reload.

## 2. Shared allowance, independent requests

Keep feature `cover_letter` for both documents. Email keeps the copy UUID. On the server derive the letter resource with UUIDv5 using the copy UUID as namespace and the fixed name `cover-letter`. Never accept the resource from the client. The existing pending index and `reserve_usage` already distinguish these IDs. No index or RPC change.

With two uses left, email and letter can run together and spend one each. With one left, enforce the shared limit and existing top-up policy. Two AI letters on one copy yield one reservation and one `409 in_progress` before any second charge. Reusing the email UUID would block unrelated work. Omitting the resource would allow duplicate charges.

## 3. Letter content and safety

Target 180–300 body words for AI drafts only (prompt v2; was 250–350, which the evidence of a fresher resume rarely supports). Aim for 100–250 words in the free template when the evidence supports it. Use three or four short paragraphs. Never pad a short letter or invent experience to reach a word count.

1. Open with the target role and company when known. For freshers use the education end date or Present to choose completed or pursuing. For year-only dates use pursuing through the end year and completed thereafter. Keep status neutral when dates are missing or inconclusive. For experienced applicants give the current or latest role and only stated years. Never calculate tenure from dates.
2. Use up to three first-person evidence sentences from real bullets. Prioritize current then older jobs, with internships only if space remains. Include relevant projects. Preserve source, action, tense and result. Skip fragments and quoted text.
3. Explain interest using only facts in the stored extraction. If company context is missing, describe role fit. Filter company praise and unsupported “I admire <Company>” claims out of generated text and count them as hard failures in evaluation. A name alone supplies no company context. Never present requested duties as past work.
4. Vary role-fit wording by a stable hash of the copy ID. Close the free template with “I would welcome the chance to discuss how I can contribute. Thank you for your time and consideration.”

Send only the contact-free resume and allowlisted stored extraction through the email prompt helpers. Never send the raw JD, email draft or other letters. Request grouped body sentences only. Reuse candidate classification, never-invent, contact, cliché, inflation and unsupported-outcome checks per sentence, without the email's short sentence-count cap. Check evidence against its source bullet: same facts, not the same words. Every number and tool stays, nothing is added (number, tool, outcome, stronger verb or scope, tense, activity), and it may end with a short clause linking it to the role. Role-fit sentences may link skills the resume shows to the role ("My work with React and Jest fits this role's focus on …"), but never claim past work, praise the company or name its mission or values. Detect JD duty leakage. When some sentences pass, keep the AI draft and fill only the failed paragraph from the free template: the first example in the template's wording, or the template's role-fit paragraph. The draft stays `source: "ai"` with `filled: ["evidence" | "fit"]`. Only when no evidence sentence passes, refund and use the deterministic free template.

## 4. Editing and export

- Collapsible card with role · company. Offer **Use free template** (unlimited) and **Draft with AI** (1 AI draft · N left). Reuse current consent, progress AppDialog, Cancel and re-read after cancellation. Early cancellation refunds. A completed save remains charged. Show source and fallback reason (AI off, quota, filtered or provider error). Keep conflicts and consent prompts separate.
- Show the exact resume header before export with name, phone, email and selected link when present. At each download or copy, format today in Asia/Kolkata as “18 December 2026”. Never store the letter date. When the company is known, follow the date with “Hiring Manager” and the company on separate lines. Omit both lines otherwise. Generate “Dear Hiring Manager,” and “Sincerely,” plus name in code. Application email keeps “Regards,”. Edit each paragraph in a labelled textarea. Show Saving/Saved/Retry and warn after resume changes. More offers both replacement methods and Delete. Flush valid edits first, stop on failure and confirm every replacement or deletion in an alert AppDialog.
- **Download PDF** and **Copy text** use the same assembled letter. In `packages/templates`, reuse `getResumeSpec`, bundled fonts, accent, header alignment and contact formatting. Export selectable A4 text as `FullName_Cover_Letter_Company_Role.pdf`. Sanitize path characters and omit missing parts.
- **One-page guarantee:** Measure the complete letter including wrapped contacts with the PDF fonts. Tighten spacing, then font size within the existing 8 pt / 1.2 floors. Render with wrapping enabled and verify one page and no out-of-bounds text before serving. If it still overflows, keep edits and Copy available, explain what to shorten and block PDF export. Never clip or silently rewrite. Word count alone cannot guarantee fit.

## 5. Delivery and acceptance

| Phase | Scope and required checks |
|---|---|
| 1 · Shared | Schema, template, composition and resource derivation. Unit-test sparse, fresher, experienced ± stated years, missing contacts, unsafe claims and stable distinct UUIDs. |
| 2 · Database | **Only migration.** New additive migration, frozen history. Test malformed/oversize JSON, cross-owner denial, unchanged timestamps, independent email/letter writes, simultaneous reservations, last use, top-ups and refunds on local CI Supabase. Show the owner full SQL and `supabase db push --dry-run`. The dry run must list only the new migration. Stop for review. Only the owner applies it remotely, before dependent code merges. Refresh generated types afterward. |
| 3 · Server | Fake-provider route tests for ownership, missing job, consent, cancel before/after completion, duplicate 409, quota, fallbacks and stale writes. Verify one charge or the expected refund and no raw JD or contacts in prompts. |
| 4 · UI and PDF | Component tests for keyboard focus, confirmations, Retry, reload and independent save indicators. Across all presets and original layout test long contacts, one-page bounds, extracted text order, Copy parity and overflow rejection. |
| 5 · Release | CI browser flow from tailored save through edit, reload, export and delete. Check concurrent email/letter creation and isolation. Review screenshots at 375, 1280 and 1920 px. Run the evals below. |

Use synthetic fixtures only. CI runs `pnpm eval:cover-letter:fake`. Manual `pnpm eval:cover-letter` uses Groq outside CI with fixed stored extractions, one pass by default and configurable `EVAL_RUNS`. Hard-fail invented claims, wrong seniority or years, missing current role, company praise or ungrounded admiration, copied duties, injection, contact leakage in body, missing evidence, malformed structure or unsafe PDF output. Report case, failed check and text, totals, word counts, fallback reasons and drops per filter. Review short drafts and fallback rates separately.

**Built** (`packages/ai/eval/cover-letter.ts`): six cases (`fresher`, `experienced-stated`, `experienced-no-years`, `company-unknown`, `injection`, `sparse`), each a synthetic resume with a fixed extraction grounded in its JD. `checkCoverLetter` records the first failing check for every dropped sentence. The audit runs on the letter the student would get, AI or template. Each run reports total and body words, AI or template (with the reason, or the paragraphs filled from the template), drops per filter, and the AI difference: the % of body sentences not in the free template's letter for the same input. Reports (`cover-letter-report.md` and `.json`, which keeps the raw answer) are rewritten after each run. `missingEvidence` accepts the first example reworded with every number and protected term and most of its words. The fake run adds probe sentences that must be dropped. PDF checks run in the templates and web unit suites.

## Approved boundaries and privacy review

Use the single column and copy-only access for v1. Defer dashboard access and DOCX. Preserve edits when blocking oversized PDFs.

**Privacy draft for owner approval only**

The contact header in your cover letter comes from your resume. If you choose Draft with AI, we send resume content and selected job details to our AI provider to draft the letter. Your letter is saved with your tailored resume until you delete the letter or that resume.

### Phase 3 verification

- `packages/ai/src/prompts/cover-letter.ts` builds the provider prompt from the slim resume, candidate context, selected evidence and allowlisted job terms. `packages/ai/src/generate.ts` passes that prompt to the configured provider. The raw job description is used locally for grounding. Neither draft column is part of the prompt. The free template runs locally on the server without a model call.
- `apps/web/app/api/resume/[id]/cover-letter/route.ts` stores the latest letter on the tailored resume. In `apps/web/app/(app)/resume/[id]/cover-letter-actions.ts`, deletion sets only `cover_letter` to null. In `apps/web/app/(app)/dashboard/actions.ts`, deleting a resume removes its row. Deleting the job alone keeps the saved letter. These statements describe application storage and make no claims about backups or provider retention.
- Verification used code inspection and synthetic fake-provider tests. Public wording still needs owner approval.

### Phase 4 · Editor and PDF

POST `/api/resume/[id]/cover-letter` with `mode` set to `template` or `ai`. For replacement send both `previousCreatedAt` and `previousEditedAt` from the last saved letter, including the latest successful autosave. Omitted timestamps mean no draft. Handle `409 replaced` with Reload, `409 in_progress` by waiting, and `403 quota:consent_required` with the consent prompt. After Cancel call `readCoverLetter`.

The Cover letter card follows Application email in Tailoring. A partially filled AI letter displays “Drafted with AI · some parts from the free template”. Edit one paragraph per field. Before replacement, deletion or download, wait for pending edits to save. A deleted job still permits editing, Copy and PDF export.

Copy and the owner-only `GET /api/resume/[id]/cover-letter/pdf` use `letterForResume` with the template contact order and separator. The card sends the latest saved version to prevent downloading a newer letter from another tab. Each export uses the current date in India. The PDF starts at 11 pt or the template body size, whichever is larger. It tightens spacing before reducing type to the 8 pt floor. Check the rendered page count, text order and bounds before responding. A letter that cannot fit stays editable and copyable.

The CI screens project captures six states at 375 and 1280 px using simulated draft and overflow responses. Full browser verification with the real routes and fake provider belongs to Phase 5.
