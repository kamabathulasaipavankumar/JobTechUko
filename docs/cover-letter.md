# Cover letters · F14 implementation plan

**Recommendation:** Offer one editable letter per saved tailored copy. In Tailoring, place **Cover letter** immediately after **Application email**. The student downloads a separate PDF or copies the text. Nothing is sent automatically. Reuse the [application email](application-email.md) workflow, with the decisions below.

## 1. Storage and lifecycle

Add nullable `resumes.cover_letter jsonb`. One owner, one copy and one current letter fit the existing resume RLS and deletion lifecycle. A generic drafts table adds joins, policies and cleanup. Reconsider it for multiple versions or independent letters.

- Allow SQL null or a JSON object of at most 16 KiB measured as UTF-8 JSON text. Require numeric `v = 1` and an array of 3–4 paragraphs. Reject missing keys. Validate nonempty plain text, job ID, letter date, source, optional fallback reason, `createdAt` and nullable `editedAt` in shared schemas.
- Write only this column. Preserve resume `updated_at`, email, content and score. Exclude letters from resume autosave, duplication, resume PDF, analysis and tailoring inputs. Deleting a letter keeps the copy and job. Deleting the job leaves the letter editable and exportable, with both generation actions disabled and explained.
- Require same-origin authenticated requests and owner checks. Generate only from a saved tailored copy with a live owned job. Guard save/delete by `createdAt`. For generation, check the expected draft and atomically compare owner, job and prior creation/edit timestamps or null before writing. A lost race preserves the newer draft, refunds the AI save conflict and returns 409 with Reload.

## 2. Shared allowance, independent requests

Keep feature `cover_letter` for both documents. Email keeps the copy UUID. On the server derive the letter resource with UUIDv5 using the copy UUID as namespace and the fixed name `cover-letter`. Never accept the resource from the client. The existing pending index and `reserve_usage` already distinguish these IDs. No index or RPC change.

With two uses left, email and letter can run together and spend one each. With one left, enforce the shared limit and existing top-up policy. Two AI letters on one copy yield one reservation and one `409 in_progress` before any second charge. Reusing the email UUID would block unrelated work. Omitting the resource would allow duplicate charges.

## 3. Letter content and safety

Target 250–350 words in four short paragraphs. Merge the middle two for sparse evidence. Prefer a shorter truthful letter over padding.

1. Name the target role and company when known. Freshers lead with education and internships. Experienced applicants lead with the current or latest role, using years only as stated. Never calculate tenure from dates.
2. Connect one or two actual work, internship or project bullets to matched requirements. Keep the employer, activity and result together.
3. Explain interest using only facts in the stored extraction. If company context is missing, describe role fit. Never invent company values, praise or past performance of requested duties.
4. Invite a discussion and thank the reader.

Send only the contact-free resume and allowlisted stored extraction through the email prompt helpers. Never send the raw JD, email draft or other letters. Request grouped body sentences only. Reuse candidate classification, never-invent, contact, cliché, inflation and unsupported-outcome checks per sentence, without the email's short sentence-count cap. Check evidence against its source bullet and detect JD duty leakage. If filtering loses required evidence or structure, refund and use the deterministic free template.

## 4. Editing and export

- Collapsible card with role · company. Offer **Use free template** (unlimited) and **Draft with AI** (1 AI draft · N left). Reuse current consent, progress AppDialog, Cancel and re-read after cancellation. Early cancellation refunds. A completed save remains charged. Show source and fallback reason (AI off, quota, filtered or provider error). Keep conflicts and consent prompts separate.
- Show the resume header with name, phone, email and selected link when present. Generate the draft date once, greeting “Dear Hiring Manager,” and sign-off “Regards,” plus name in code. Edit each paragraph in a labelled textarea. Show Saving/Saved/Retry and warn after resume changes. More offers both replacement methods and Delete. Flush valid edits first, stop on failure and confirm every replacement or deletion in an alert AppDialog.
- **Download PDF** and **Copy text** use the same assembled letter. In `packages/templates`, reuse `getResumeSpec`, bundled fonts, accent, header alignment and contact formatting. Export selectable A4 text as `FullName_Cover_Letter_Company_Role.pdf`. Sanitize path characters and omit missing parts.
- **One-page guarantee:** Measure the complete letter including wrapped contacts with the PDF fonts. Tighten spacing, then font size within the existing 8 pt / 1.2 floors. Render with wrapping enabled and verify one page and no out-of-bounds text before serving. If it still overflows, keep edits and Copy available, explain what to shorten and block PDF export. Never clip or silently rewrite. Word count alone cannot guarantee fit.

## 5. Delivery and acceptance

| Phase | Scope and required checks |
|---|---|
| 1 · Shared | Schema, template, composition and resource derivation. Unit-test sparse, fresher, experienced ± stated years, missing contacts, unsafe claims and stable distinct UUIDs. |
| 2 · Database | **Only migration.** New additive migration, frozen history. Test malformed/oversize JSON, cross-owner denial, unchanged timestamps, independent email/letter writes, simultaneous reservations, last use, top-ups and refunds on local CI Supabase. Show the owner full SQL and `supabase db push --dry-run`. Stop for owner application before dependent code merges. Refresh generated types afterward. |
| 3 · Server | Fake-provider route tests for ownership, missing job, consent, cancel before/after completion, duplicate 409, quota, fallbacks and stale writes. Verify one charge or the expected refund and no raw JD or contacts in prompts. |
| 4 · UI and PDF | Component tests for keyboard focus, confirmations, Retry, reload and independent save indicators. Across all presets and original layout test long contacts, one-page bounds, extracted text order, Copy parity and overflow rejection. |
| 5 · Release | CI browser flow from tailored save through edit, reload, export and delete. Check concurrent email/letter creation and isolation. Review screenshots at 375, 1280 and 1920 px. Run the evals below. |

Use synthetic fixtures only. CI runs `pnpm eval:cover-letter:fake`. Manual `pnpm eval:cover-letter` uses Groq outside CI with fixed stored extractions, one pass by default and configurable `EVAL_RUNS`. Hard-fail invented claims, wrong seniority or years, missing current role, unsupported company praise, copied duties, injection, contact leakage in body, missing evidence, malformed structure or unsafe PDF output. Report case, failed check and text, totals, word counts, fallback reasons and drops per filter. Review short drafts and fallback rates separately.

## Risks and open decisions

- **Scope:** §2.7 proposes a separate table and dashboard/job list. Approve the single-column approach and copy-only access for v1? Recommend a dashboard shortcut later and DOCX after §2.9.
- **Fit:** Approve blocking oversized PDF exports while preserving edits? Recommend this over shrinking below readable limits.
- **Privacy:** A letter shares resume contact details. Recommend showing the exact header before export and reviewing consent and privacy wording before enabling AI.
