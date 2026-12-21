# Cover letters · F14

**Status — shipped**

The editor offers one editable letter per saved tailored copy. In Tailoring, place **Cover letter** immediately after **Application email**. The student downloads a separate PDF or editable Word document or copies the text. Nothing is sent automatically. Reuse the [application email](application-email.md) workflow, with the decisions below.

## 1. Storage and lifecycle

The nullable `resumes.cover_letter jsonb` column stores the current draft. One owner, one copy and one current letter fit the existing resume RLS and deletion lifecycle. A generic drafts table adds joins, policies and cleanup. Reconsider it for multiple versions or independent letters.

- Allow SQL null or a JSON object of at most 16 KiB measured as UTF-8 JSON text. Require numeric `v = 1` and an array of 3–4 paragraphs. Reject missing keys. Validate nonempty plain text, job ID, source, optional fallback reason, `createdAt` and nullable `editedAt` in shared schemas.
- Write only this column. Preserve resume `updated_at`, email, content and score. Exclude letters from resume autosave, duplication, resume PDF, analysis and tailoring inputs. Deleting a letter keeps the copy and job. Deleting the job leaves the letter editable and exportable, with both generation actions disabled and explained.
- Require same-origin authenticated requests and owner checks. Generate only from a saved tailored copy with a live owned job. Guard save/delete by `createdAt`. For generation, check the expected draft and atomically compare owner, job and prior creation/edit timestamps or null before writing. A lost race preserves the newer draft, refunds the AI save conflict and returns 409 with Reload.

## 2. Shared allowance, independent requests

Keep feature `cover_letter` for both documents. Email keeps the copy UUID. On the server derive the letter resource with UUIDv5 using the copy UUID as namespace and the fixed name `cover-letter`. Never accept the resource from the client. The existing pending index and `reserve_usage` already distinguish these IDs. No index or RPC change.

With two uses left, email and letter can run together and spend one each. With one left, enforce the shared limit and existing top-up policy. Two AI letters on one copy yield one reservation and one `409 in_progress` before any second charge. Reusing the email UUID would block unrelated work. Omitting the resource would allow duplicate charges.

## 3. Letter content and safety

Target 250–350 body words for AI drafts and about 100–250 for the free template. Use three or four short paragraphs. Never pad a short letter or invent experience to reach a word count.

1. Open with the target role and company when known. For freshers use the education end date or Present to choose completed or pursuing. For year-only dates use pursuing through the end year and completed thereafter. Keep status neutral when dates are missing or inconclusive. For experienced applicants give the current or latest role and only stated years. Never calculate tenure from dates.
2. Use up to four AI or three free-template first-person evidence sentences from real bullets. Prioritize current then older jobs, with internships only if space remains. Include relevant projects. Preserve source, action, tense and result. Skip fragments and quoted text. Emphasize enterprise applications, performance or end-to-end delivery only with supporting bullet evidence. State learning, familiarity or certification only as recorded in the resume.
3. Explain interest using only facts in the stored extraction. If company context is missing, describe role fit. Filter company praise and unsupported “I admire <Company>” claims out of generated text and count them as hard failures in evaluation. A name alone supplies no company context. Never present requested duties as past work.
4. Vary role-fit wording by a stable hash of the copy ID. Close the free template with “I would welcome the chance to discuss how I can contribute. Thank you for your time and consideration.”

Send only the contact-free resume and allowlisted stored extraction through the email prompt helpers. Never send the raw JD, email draft or other letters. Request grouped body sentences only. Reuse candidate classification, never-invent, contact, cliché, inflation and unsupported-outcome checks per sentence, without the email's short sentence-count cap. Check evidence against its source bullet: same facts, not the same words. Every number and tool stays, nothing is added (number, tool, outcome, stronger verb or scope, tense, activity), and trailing role links are removed. Keep role fit in its own paragraph of at most two sentences. Role-fit sentences may link skills the resume shows to the role ("My work with React and Jest fits this role's focus on …"), but never claim past work, praise the company or name its mission or values. Detect JD duty leakage. When some sentences pass, keep the AI draft and fill only the failed paragraph from the free template: the first example in the template's wording, or the template's role-fit paragraph. The draft stays `source: "ai"` with `filled: ["evidence" | "fit"]`. Only when no evidence sentence passes, refund and use the deterministic free template.

## 4. Editing and export

- Collapsible card with role · company. Offer **Use free template** (unlimited) and **Draft with AI** (1 AI draft · N left). Reuse current consent, progress AppDialog, Cancel and re-read after cancellation. Early cancellation refunds. A completed save remains charged. Show source and fallback reason (AI off, quota, filtered or provider error). Keep conflicts and consent prompts separate.
- Show the letter header with name, then email | phone | LinkedIn | location in resume display format, omitting missing fields. At each download or copy, format today in Asia/Kolkata as “18 December 2026”. Never store the letter date. Follow the date with “Hiring Manager”, the company when known, and a bold 11 pt “Subject: Application for <Job Title>”. Use “the advertised position” for an unavailable or unsafe title. Generate “Dear Hiring Manager,” and “Sincerely,” plus name in code. Application email keeps “Regards,”. Edit each paragraph in a labelled textarea. Show Saving/Saved/Retry and warn after resume changes. More offers both replacement methods and Delete. Flush valid edits first, stop on failure and confirm every replacement or deletion in an alert AppDialog.
- **Download PDF**, **Download Word (.docx)** and **Copy text** share one composition. Use a fixed A4 layout independent of the resume preset, 0.75 inch margins, left-aligned black on white, 18 pt bold name, 11 pt body, 1.15 line spacing and 8 pt between paragraph groups. Keep contact items together and wrap at separators. No rules, icons, tables, columns or text boxes. Use bundled Carlito with Arimo fallback for selectable PDF text and Calibri for editable Word paragraphs. Sanitize `FullName_Cover_Letter_Company_Role.pdf` or `.docx`, omitting missing parts.
- **PDF fit** — Check the rendered page count, text order and bounds at 11, 10.5 and 10 pt in order. Keep the name and subject sizes fixed. If none fits, block PDF with “Too long for one page — shorten a paragraph”. Preserve edits, Word and Copy. Word uses the fitted body size when available, otherwise 11 pt. Word processors may repaginate.

## 5. Delivery and acceptance

| Phase | Scope and required checks |
|---|---|
| 1 · Shared | Schema, template, composition and resource derivation. Unit-test sparse, fresher, experienced ± stated years, missing contacts, unsafe claims and stable distinct UUIDs. |
| 2 · Database | **Only migration.** New additive migration, frozen history. Test malformed/oversize JSON, cross-owner denial, unchanged timestamps, independent email/letter writes, simultaneous reservations, last use, top-ups and refunds on local CI Supabase. Show the owner full SQL and `supabase db push --dry-run`. The dry run must list only the new migration. Stop for review. Only the owner applies it remotely, before dependent code merges. Refresh generated types afterward. |
| 3 · Server | Fake-provider route tests for ownership, missing job, consent, cancel before/after completion, duplicate 409, quota, fallbacks and stale writes. Verify one charge or the expected refund and no raw JD or contacts in prompts. |
| 4 · UI, PDF and Word | Component tests for keyboard focus, confirmations, Retry, reload and independent save indicators. Across all presets and original layout test long contacts, one-page bounds, extracted text order, Word and Copy parity and overflow rejection. |
| 5 · Release | CI browser flow from tailored save through edit, reload, export and delete. Check concurrent email/letter creation and isolation. Review screenshots at 375, 1280 and 1920 px. Run the evals below. |

Use synthetic fixtures only. CI runs `pnpm eval:cover-letter:fake`. Manual `pnpm eval:cover-letter` uses Groq outside CI with fixed stored extractions, one pass by default and configurable `EVAL_RUNS`. Hard-fail invented claims, wrong seniority or years, missing current role, company praise or ungrounded admiration, copied duties, injection, contact leakage in body, missing evidence, malformed structure or unsafe PDF output. Report case, failed check and text, totals, word counts, fallback reasons and drops per filter. Review short drafts and fallback rates separately.

**Built** (`packages/ai/eval/cover-letter.ts`): six cases (`fresher`, `experienced-stated`, `experienced-no-years`, `company-unknown`, `injection`, `sparse`), each a synthetic resume with a fixed extraction grounded in its JD. `checkCoverLetter` records the first failing check for every dropped sentence. The audit runs on the letter the student would get, AI or template. Each run reports total and body words, AI or template (with the reason, or the paragraphs filled from the template), drops per filter, and the AI difference: the % of body sentences not in the free template's letter for the same input. Reports (`cover-letter-report.md` and `.json`, which keeps the raw answer) are rewritten after each run. `missingEvidence` accepts the first example reworded with every number and protected term and most of its words. The fake run adds probe sentences that must be dropped. PDF checks run in the templates and web unit suites.

## Final decisions and privacy

Each tailored copy holds one letter. The dashboard links to the Cover letter card in Tailoring for a visible tailored copy. If the visible resumes are all base resumes, it links to Tailoring to create a copy first. There is no independent letter library.

Use the same assembled text for Copy, PDF and Word. Keep ligatures disabled in PDF to preserve individual characters for text extraction. Keep the subject separate from the two job-title mentions allowed in generated body text. Preserve the student’s edits when blocking oversized PDFs.

**Approved wording on the privacy page under AI features**

The contact header in your cover letter comes from your resume. If you choose Draft with AI, we send resume content and selected job details to our AI provider to draft the letter. Your letter is saved with your tailored resume until you delete the letter or that resume.

### Phase 3 verification

- `packages/ai/src/prompts/cover-letter.ts` builds the provider prompt from the slim resume, candidate context, selected evidence and allowlisted job terms. `packages/ai/src/generate.ts` passes that prompt to the configured provider. The raw job description is used locally for grounding. Neither draft column is part of the prompt. The free template runs locally on the server without a model call.
- `apps/web/app/api/resume/[id]/cover-letter/route.ts` stores the latest letter on the tailored resume. In `apps/web/app/(app)/resume/[id]/cover-letter-actions.ts`, deletion sets only `cover_letter` to null. In `apps/web/app/(app)/dashboard/actions.ts`, deleting a resume removes its row. Deleting the job alone keeps the saved letter. These statements describe application storage and make no claims about backups or provider retention.
- Verification used code inspection and synthetic fake-provider tests. Public wording still needs owner approval.

### Phase 4 · Editor and exports

POST `/api/resume/[id]/cover-letter` with `mode` set to `template` or `ai`. For replacement send both `previousCreatedAt` and `previousEditedAt` from the last saved letter, including the latest successful autosave. Omitted timestamps mean no draft. Handle `409 replaced` with Reload, `409 in_progress` by waiting, and `403 quota:consent_required` with the consent prompt. After Cancel call `readCoverLetter`.

The Cover letter card follows Application email in Tailoring. A partially filled AI letter displays “Drafted with AI · some parts from the free template”. Edit one paragraph per field. Before replacement, deletion or download, wait for pending edits to save. A deleted job still permits editing, Copy, Word and PDF export.

Copy and the owner-only GET routes `/api/resume/[id]/cover-letter/pdf` and `/api/resume/[id]/cover-letter/docx` use `letterForResume`. The card sends the latest saved version to prevent downloading a newer letter from another tab. Each export uses the current date in India.

### Phase 5 · Release checks

`apps/web/e2e/cover-letter.spec.ts` runs against the local CI stack with fake AI. It checks a tailored save, template and autosave, reload, dashboard navigation, confirmed replacement, cancellation and refund, PDF/Word/Copy parity, overflow and isolated deletion. It verifies saved drafts and charges for concurrent email and letter requests and the 409 response for a duplicate letter. The test reads records with the student’s own permissions.

The CI screens project captures the empty card, AI letter, partially filled letter, More menu, replacement confirmation and overflow at 375, 1280 and 1920 px. Screenshot responses are simulated. The release spec exercises the real routes.

### Known items

- Short resumes can yield letters below the target length. Use supported evidence and avoid padding.
- The company-claim detector uses phrase matching against stored extraction fields. It can miss paraphrases or reject a valid alternative wording. The company name alone supplies no product facts.
- DOCX pagination can differ between editors and installed fonts. Only PDF enforces the one-page limit.
