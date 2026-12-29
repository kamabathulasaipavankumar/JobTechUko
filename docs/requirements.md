# JobTechUko requirements (Phase 2)

Status: draft for review, 2026-12-03. Based on a review of the code at commit `57e3069` (`apps/web`, `packages/*`, `supabase/migrations`, `apps/web/e2e`, `CLAUDE.md`, `docs/`).

This file says **what** we build and **in what order**. `CLAUDE.md` says **how** the code is built; when a step ships, its rules move into `CLAUDE.md` and its status changes here.

We match the feature set that students expect from modern AI resume tools. We do **not** copy any product's branding, names, wording, template designs or UI.

---

## 1. Product summary

JobTechUko (called Resumora until December 2026) is an AI resume builder for **Indian final-year students and freshers**. A user enters or imports their details, gets AI help writing and tailoring them to a job, and exports a polished, ATS-friendly resume. Around the resume we add what a first job search needs: a resume check, cover letters and a simple application tracker.

**Platforms:** web now (`apps/web`, Next.js). An Expo app (`apps/mobile`) comes later and reuses `packages/shared`, so every schema, rule and pure helper that mobile would need lives there.

### Target users

- **Final-year UG/PG students** (B.Tech, B.Sc, B.Com, BBA, MCA, MBA…) preparing for campus placements and off-campus applications.
- **Freshers** (0–2 years) applying to their first or second job.

What this means for the product:

- **Education first and detailed:** Class X/XII (board, percentage), diploma, UG/PG (university, CGPA or percentage).
- **Thin experience:** internships, projects, certifications (NPTEL, Coursera…), positions of responsibility and extracurriculars carry the resume. AI help must make real material stronger, not pad it.
- **Mobile-heavy, patchy connectivity, price-sensitive:** light pages, a generous free plan, and no paywall on the basics (editing, templates, PDF).
- **Many similar applications:** the same base resume is tailored to many job descriptions (JDs), so tailoring creates a copy linked to a job and never overwrites the base resume.

---

## 2. Feature list and status

**Done** refers to the main branch. **Partial** means some parts exist. **Planned** means future work. The following branch changes are tracked separately.

| Change | Implementation | Verification | Release |
|---|---|---|---|
| F1 password recovery | Request, resend, reset and login path implemented | Mocked unit tests passed. Hosted email and browser flow unverified | Pending setup and deployment per [recovery guide](password-recovery.md) |
| F1 onboarding and consent, F8 capacity, F6 and F11–12 labels | Implemented on fix-ba-review | Unit suite and build passed. Browser and database checks unverified | Branch changes pending deployment |
| F11 matching and F12 tailoring | Editor flow implemented | Release confirmed by owner. No live retest | Released |
| F14 Cover letters | Implemented on tailored copies | Unit tests passed, CI browser verification pending | Shipped in code |
| F13 Chat, F15 tracker | Planned | Unverified | Unavailable |

| # | Feature | Status | Notes |
|---|---|---|---|
| F1 | Auth (email + password), profile, dashboard (create, rename, duplicate, delete) | Done; dashboard redesigned (PR C) | Optional Google sign-in uses `GOOGLE_AUTH_ENABLED` (server only, default off). See [rollout](google-sign-in.md#rollout-and-rollback). PR C: welcome card, stat tiles, "Getting started" (dismissal stored on the profile), cards with a page-1 thumbnail, the ATS score (0–100), page count and placeholder chip; search, filter, sort and "Show more" in the URL; grid/list; inline rename; delete with Undo; a placeholder check before a download; recommendations from the cards' hints. The header has no nav items yet: logo, search, AI usage pill, account menu. |
| F2 | Resume editor: 11 sections, autosave, validation, reorder, undo delete | Done; partial for customization | Accepting AI changes goes through the editor (B1/B8 fixed in 2.3). No UI for section order/visibility or target role yet (2.9). |
| F3 | Live A4 preview: separate A4 pages, page count, page breaks identical to the downloaded PDF | Done | Multi-page fixed (`fix-multipage`): headings never end a page, an entry's title stays with its first bullet, long lists split between bullets. The editor sends the preview's breaks with the download, and autosave stores them (`resumes.page_breaks`, with the layout key), so dashboard downloads use the same pages; a resume whose breaks were never measured for its current layout still breaks by the same rules (rarely one block differs). |
| F4 | Templates: Classic, Modern, Compact (single-column, ATS-friendly) | Done | Same spec renders HTML and PDF. |
| F5 | Template customization (accent color, font size, spacing, section order and visibility) | Partly done (PR B: font, text/heading size, line/section spacing, margins, accent, date format, header alignment (left / center) and "Fit to one page" in design mode's Style tab (`?view=design`, settings beside the live preview); section order and visibility still planned) | `meta.style`, `resolveSpec` |
| F6 | PDF export | Done | Free, no quota. |
| F7 | DOCX export | Planned (2.9) | |
| F8 | Upload and parse an existing resume (PDF, DOCX, pasted text) into `ResumeSchema` | Done (2.4) | `POST /api/import` + review screen at `/resume/import`. Contacts are redacted before the AI; values not in the file are dropped in code. The landing page collects intent only. Import collects the file or text once after authentication and checks base capacity before calling AI. |
| F9 | Rule-based ATS score (free, instant, no AI) | Done (2.3) | `scoreResume` in shared (5 weighted categories, targeted tips); live in the editor; the dashboard averages it (`resumes.ats_score`) and folds it into the cards' strength score (20 of 100 points). |
| F10 | AI resume analysis (section-by-section feedback with suggested edits) | Done (2.3; reworked in 2.4b) | Metered (analysis quota). Proposals pass code-level never-invent and never-drop filters; latest result stored with a content hash. 2.4b: streamed progress with Cancel, AI-rated priority, drafts in the preview. PR B: every card is editable (inline Edit, also from a click on its draft), Accept applies the student's version directly; placeholders ("[X]%") get fill-in inputs (numbers only where a number goes) and block Accept until filled, or "Accept without this part"; a top-bar chip and a download warning catch any placeholder left in the resume. |
| F11 | Jobs: save a JD (title, company, link, text) | Matching released, Jobs pages planned | `jobs` table built: a JD is saved (with its extraction) when the student checks a match. No Jobs pages yet. The same table backs the tracker (F15). |
| F12 | JD tailoring with keyword handling and clarifying questions | Tailoring released (2.5) | Metered. See §2.1. The editor's Tailoring mode: free job match (You have / Missing, computed in code), 1 tailoring for proposals (never-invent and never-drop filtered, plus reorders computed in code), accept / edit / decline with the tailored copy in the preview, "Save as new resume" (a new row; the base is never written). Instead of clarifying questions, "I know this" on a Missing skill lets the student add it in their own words (Familiar / Working knowledge, Skills only or an entry with their line), shown as "Added by you"; also "Use the job's wording" (same-skill spellings), a low-match notice and a repair round for rejected proposals. |
| F13 | AI chat assistant in the editor that proposes structured edits as accept / decline / edit cards | Planned (2.6) | Daily message limit. |
| F14 | Cover letters (from a resume + job, editable, PDF/DOCX) | Shipped (2.7) | Free template or one shared AI draft. |
| F15 | Job tracker: Saved → Applied → Interview → Offer / Rejected | Planned (2.8) | Free, no AI. |
| F16 | Plans and quotas: Free plan with monthly per-feature quotas, daily chat limit, usage display | Done (2.2); paid plans later (F17) | `plans`, `ai_usage`, server-only `reserve_usage`/`complete_usage`/`refund_usage`, header usage menu. |
| F17 | Paid plans and credit top-ups | Later | Needs real legal pages and a payment provider first. |
| F18 | DPDP consent, privacy notice, account deletion, data export | Partial: consent at sign-up + one-time prompt and interim notice done (2.2); self-service deletion implemented on fix-ba-review, export planned (2.10) | Account menu requires the exact phrase `delete my account`. Hard deletion cascades to owned records. CI flow unverified. Full reviewed legal text before launch. |
| F19 | Editor workspace: mode rail (Analysis, Tailoring, Edit, Chat), always-visible preview, inline rename, document undo/redo, preview zoom, phone bottom tabs, "Report a bug" | Done (2.4b) | Tailoring is built (2.5); Chat shows "Coming soon" until 2.6. Feedback goes to the `feedback` table (insert-only for users, 20 per India day). |
| F20 | Application email from a tailored copy | Implemented, hosted verification pending | Unlimited free template or one AI draft from the shared cover letter allowance. Edit, download the resume and attach it manually in your own mail app. [Workflow and checks](application-email.md) |

### 2.1 Rules for every AI feature

1. **JSON is the source of truth.** AI output is validated against zod schemas in `packages/shared` (`ResumeSchema` for resumes, new schemas for edit proposals, analyses and cover letters). Output that fails validation gets one repair retry and is otherwise discarded; free-form text is never saved as resume content.
2. **Proposals, not silent edits.** AI never writes to a resume the user hasn't reviewed. Edits arrive as **edit proposals** (§5.6) that the user accepts, declines or edits. Tailoring writes a **new copy** linked to the job; the base resume is untouched.
3. **Never invent.** The AI may not add employers, roles, dates, numbers, degrees, scores, certifications or skills the user hasn't given. For every JD keyword, tailoring picks exactly one of these actions:

   | Action | When | Example |
   |---|---|---|
   | **Present** | Already in the resume, wording fine | No change. |
   | **Add** | The skill is clearly evidenced elsewhere in the resume (e.g. a project's tech stack) but not listed where recruiters look | Add "PostgreSQL" to Skills because Project X lists it. |
   | **Rephrase** | The resume says the same thing in other words | "made REST endpoints" → "built REST APIs" to match the JD's term. |
   | **Match context** | A real experience fits the JD's requirement; reframe the bullet to show it, without new facts | Highlight the team-lead part of an existing project bullet for "collaboration". |
   | **Ask first** | It might be true, but the resume doesn't say | "Have you used Docker? If yes, where?" The answer becomes evidence; no answer, no change. |
   | **Flag missing** | Required skill with no evidence | Shown as a gap with learning suggestions; the user can confirm "I have this" (then it's treated as Add, with the user as the source) or leave it out. |

   Every change carries its **evidence** (which resume item or user answer supports it) and a short **reason**. Changes without evidence are rejected by the validator, not just by the prompt.
4. **Metered before the call, refunded on failure.** A quota unit is reserved before calling the model and released if the call fails or the output doesn't validate (§3).
5. **Minimum data to the model.** Prompts get the resume content needed for the task, not the user's email, phone or links (we re-attach those from the stored document).
6. **Mobile-ready.** Edit-proposal, analysis, keyword and quota schemas and the rule-based score live in `packages/shared`.

---

## 3. Plans and quotas

### 3.1 Rules

- **Free plan** for everyone at sign-up. Metered features have **monthly per-feature quotas**; chat has a **daily** message limit.
- **Unmetered (free forever):** editing, templates, customization, live preview, PDF/DOCX export, the rule-based ATS score, the job tracker, saving jobs.
- **Monthly reset** at 00:00 **Asia/Kolkata** on the 1st. Daily chat reset at 00:00 Asia/Kolkata. Periods are computed from timestamps (`(now() at time zone 'Asia/Kolkata')`), so no cron job is needed and there's nothing to "reset".
- **Paid plans later:** same features, higher quotas. Quotas live in a `plans` table, so they change without a deploy.
- **Optional credit top-ups later:** a purchased credit buys one extra use of any monthly-metered feature **after** that feature's monthly quota is used up. Credits don't apply to chat. Plan quota is always used first.

### 3.2 Free plan (decided 2026-12-03)

| Feature | Unit | Free | Why this number |
|---|---|---|---|
| JD tailorings | per month | 5 | Covers a placement season's main applications. |
| AI analyses | per month | 5 | Before/after each major revision. |
| Cover letters | per month | 3 | Freshers send fewer than resumes. |
| Resume imports | per month | 3 | Imports are mostly one-off. |
| Chat messages | per day | 20 | Enough for a working session; caps runaway cost. |

The table also needs a per-user **daily safety cap** across all AI calls (e.g. 50) and a **global daily budget** kill switch, so a free-tier AI bill can't run away (§6.2).

### 3.3 Existing credits

`profiles.credits` (default 3, `supabase/migrations/20261130102524_profiles_and_resumes.sql`) is shown in the header but **nothing spends it yet**. **Decided:** keep the column as the **top-up balance** (implemented in 2.2 **without renaming**: the column stays `profiles.credits`), **reset every existing balance to 0**, and default new users to 0, because the Free quotas now cover them. Top-up credits only come from purchases (later).

---

## 4. Out of scope

- **Job listings / "job reveals":** we don't scrape, aggregate or sell job postings. Users paste or link JDs they found themselves.
- **Money-back guarantees** or interview/placement guarantees.
- **Collaboration:** shared resumes, comments, reviewer or mentor access, teams.
- Also not now: auto-applying to jobs, browser extensions, LinkedIn import (beyond pasting text), and recruiter-facing features.

---

## 5. Data model changes

All new tables follow the `CLAUDE.md` migration rules: RLS on, policies `to authenticated` with `(select auth.uid())`, `revoke all … from anon, authenticated`, minimal (column-level where it matters) grants, size checks, `updated_at` trigger, `set search_path = ''`. JSON columns are validated by zod in the app and bounded by `octet_length` checks in the database.

### 5.1 `plans` (new)

| Column | Type | Notes |
|---|---|---|
| `id` | `text` PK | `'free'`, later `'pro'`… |
| `name` | `text` | Display name. |
| `monthly_tailorings`, `monthly_analyses`, `monthly_cover_letters`, `monthly_imports` | `int ≥ 0` | |
| `daily_chat_messages` | `int ≥ 0` | |
| `active` | `bool` | |

Readable by `authenticated` (select only); written by migrations only. Plus `profiles.plan_id text not null default 'free' references plans` (not user-writable, same as `credits`).

### 5.2 `ai_usage` (new)

One row per metered AI call. It is the quota ledger **and** the cost log.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` → `auth.users` cascade | |
| `feature` | enum `tailoring \| analysis \| cover_letter \| import \| chat` | |
| `status` | enum `reserved \| succeeded \| failed` | Failed rows don't count toward quota. |
| `source` | enum `plan \| topup` | Which allowance paid for it. |
| `period_month` | `date` | First day of the month in Asia/Kolkata. |
| `period_day` | `date` | Day in Asia/Kolkata (chat limit). |
| `resume_id`, `job_id` | `uuid` null, `on delete set null` | Context only. |
| `model`, `input_tokens`, `output_tokens`, `latency_ms` | | Cost tracking. No prompt or output text is stored. |
| `created_at` | `timestamptz` | |

Index `(user_id, feature, period_month)`. **Users can select their own rows** (for the usage display) but never insert, update or delete them. Writes go only through `security definer` functions `reserve_ai_usage(feature, …)` and `settle_ai_usage(id, status, …)`, which lock per user, check the plan quota, fall back to top-up credits, and are callable only by the server (service role), **not** by `authenticated`.

### 5.3 `jobs` (new)

Backs both tailoring and the tracker.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` → `auth.users` cascade | |
| `title` | `text` 1–200 | |
| `company` | `text` ≤ 150, null | |
| `location` | `text` ≤ 100, null | |
| `url` | `text` ≤ 2000, null | Validated `https?://` in zod. |
| `description` | `text` ≤ 20 000 chars, null | The JD text the user pasted. |
| `analysis` | `jsonb` null, ≤ 64 KB | Cached JD keywords/requirements (`JobAnalysisSchema`), so re-tailoring doesn't re-pay for extraction. |
| `status` | enum `saved \| applied \| interview \| offer \| rejected`, default `saved` | |
| `applied_on` | `date` null | |
| `notes` | `text` ≤ 2000, null | |
| `position` | `int` | Order within a tracker column. |
| `created_at`, `updated_at` | | |

Full CRUD for the owner (RLS). Cap: 200 jobs per user (trigger, like `enforce_resume_limit`).

### 5.4 `cover_letters` (new)

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `user_id` | `uuid` → `auth.users` cascade | |
| `job_id` | `uuid` → `jobs` null, `on delete set null` | |
| `resume_id` | `uuid` → `resumes` null, `on delete set null` | The resume it was written from. |
| `title` | `text` 1–200 | |
| `data` | `jsonb` object, ≤ 32 KB | `CoverLetterSchema` (recipient, greeting, paragraphs[], closing, sign-off). |
| `created_at`, `updated_at` | | |

Full CRUD for the owner. Cap: 50 per user.

### 5.5 `resumes` changes

- `job_id uuid null references jobs(id) on delete set null`: set on tailored copies. Deleting the job keeps the resume.
- `base_resume_id uuid null references resumes(id) on delete set null` (planned as `source_resume_id`): the base resume a tailored copy came from, so the dashboard can group copies under their base.
- **Resume caps (decided):** **50 base resumes** (`job_id is null`) and **200 tailored copies** (`job_id is not null`) per user, enforced by `enforce_resume_limit` in `20261210095452_jobs_and_tailored_resumes.sql`. The trigger also runs on update when `job_id` changes, so a row can't move between the two pools to dodge a cap. Job deletion can detach copies even when the base pool is full.
- `analysis jsonb null` (≤ 64 KB, `StoredAnalysisSchema`), `analysis_hash text null`, `analyzed_at` and `ats_score smallint` (done in 2.3): the **latest** AI analysis of this resume and a hash of the analyzed content (`hashResumeContent()` in shared: cyrb53 rather than SHA-256, because WebCrypto isn't synchronous in React Native; it's for change detection only: canonical JSON of the content sections, excluding `meta.templateId` and style, so a template change doesn't make it outdated). When the current hash differs, the UI shows the analysis as **outdated** with a "Re-analyze" action. Written only by the analysis route, never by autosave.
- `card jsonb null` (≤ 16 KB, must carry a numeric `v`) and `page_breaks jsonb null` (`{ key, breaks }`, ≤ 50 breaks) (done in PR C, migration `20261209104048_dashboard_cards_and_page_breaks.sql`): the dashboard card (`ResumeCardSchema`: strength, band, top 2 hints, placeholders, template, layout key, a trimmed page-1 copy for the thumbnail) written with every `data` write, and the preview's page breaks for one layout key. Metadata: neither bumps `updated_at`. `profiles.getting_started_dismissed_at` (user-writable, column grant) hides the dashboard's "Getting started".

### 5.6 New shared schemas (`packages/shared`, no migration needed)

- **`ResumeEditSchema`**: one proposed change. It holds:
  - `op` (`set` \| `add` \| `remove` \| `move`)
  - a typed `target`: section, item `id`, field, and an index for list fields like `bullets`
  - `value`, `before`
  - `reason`
  - `action` (the §2.1 keyword action) and `evidence` (resume item ids and/or a user answer id)

  A pure `applyResumeEdits(resume, edits)` in shared applies the edits and re-validates with `ResumeSchema`. Chat, analysis and tailoring all produce these.
- **`JobAnalysisSchema`:** keywords with importance and category, and must-have vs nice-to-have.
- **`TailoringResultSchema`:** keyword findings, questions, edits, a short summary.
- **`AnalysisResultSchema`:** a score by section, issues, edits.
- **`CoverLetterSchema`.**
- **`ResumeSchema.meta` additions** (non-breaking, defaults keep v1 valid): `style` for F5 (**done**, `schemas/style.ts`: `font`, `bodySize`/`headingSize`/`lineSpacing`/`sectionSpacing` as % of the template, `marginX`/`marginY` in inches, `accent` from a curated list, `dateFormat`, `headerAlign`; every field optional = template default). Use the existing `sectionOrder`/`targetRole`; hidden sections stay "not listed in `sectionOrder`".

### 5.7 Profile additions for privacy

`profiles.consent_version text`, `profiles.consented_at timestamptz` (§6.1). Not user-writable; set by the sign-up flow.

---

## 6. Non-functional requirements

### 6.1 Privacy (DPDP Act 2023)

- **Consent at sign-up:** an unticked checkbox linking the privacy notice; we record its version and time. Existing users accept at next login.
- **Plain notice of AI processing:** what is sent to the AI provider, that the provider doesn't train on it (pick a provider and plan that guarantees this), and how long it's kept.
- **Uploaded files are never stored:** they're parsed in memory in the request and discarded; no Supabase Storage bucket for resumes. Only the parsed JSON is saved, after the user reviews it.
- **No prompt/output logging** with personal data. `ai_usage` keeps counts, tokens and model only. Server logs keep ids and error codes, not resume text.
- **Data minimization in prompts** (§2.1 rule 5).
- **Rights:** the user can export everything (JSON) and delete the account (cascades remove profile, resumes, jobs, cover letters, usage). Both are needed before launch.
- Real privacy policy, terms and refund policy replace the placeholders in `app/(marketing)/` before launch and before any payment.

### 6.2 AI cost and free-tier limits

- **Quotas and limits:** per-feature quotas, the daily chat limit, a per-user daily safety cap, and a global daily budget that switches AI off gracefully ("AI is busy, try later"; editing keeps working).
- **Cheap model first:** use the smallest model that passes the eval set for each task (§8, step 2.10). Cache JD analysis per job.
- **Bounded inputs:** truncate JD and resume input to fixed limits; enforce maximum output tokens.
- **Timeouts and retries:** time out every call (e.g. 60 s), retry at most once, and stream chat replies.
- **Provider abstraction:** a server-only provider interface (`apps/web/lib/ai/`), so the model or provider can change per feature. A `mock` provider serves CI and e2e (CI must keep needing no secrets).

### 6.3 Mobile-first and performance

- **Small screens:** every new screen works at 375 px with no horizontal scroll and 44 px tap targets. Chat opens as a bottom sheet on mobile and a side panel at xl.
- **Lazy-loaded code:** AI UI code is lazy-loaded, so the editor's first load doesn't grow. No AI SDK, `docx` or PDF parsers in client bundles (ESLint import guard, as for react-pdf).
- **Patchy networks:** streamed responses show progress, and a dropped connection never loses accepted edits (they're in the document and autosaved).

### 6.4 Accessibility

WCAG 2.2 AA, as `docs/design-system/MASTER.md` already requires:

- **Proposal cards:** accept / decline / edit are real buttons with names that say what they change; focus moves predictably after each decision.
- **Status announcements:** chat and streaming output use a polite live region.
- **Scores:** never shown by color alone.
- **Tracker:** has a non-drag way to change status (a select or menu).

---

## 7. Gap analysis

This section records the original planning baseline. Use §2 for current release status and §5.5 for the implemented cap rules.

### 7.1 Blockers and refactors (fix these first)

| # | Area | Current code | Problem | Required change | Step |
|---|---|---|---|---|---|
| B1 | **Editor is one-way (form → document)** (fixed in 2.3: section registry + `applyEdits`) | Section forms are seeded once from `initialData` and stay mounted: `resume-editor.tsx` passes `defaultValues={initialData.personal}` / `defaultItems={initialData.…}`; `basics-form.tsx` `useForm({ defaultValues })`; `list-section.tsx:76` `useForm({ defaultValues: { items: defaultItems… } })`. `update()` in `resume-editor.tsx` only receives form changes. | An accepted AI edit (chat card, analysis fix, import into an open resume) would update `doc` and the preview, but the form would still show old values, and the **next keystroke in that section would overwrite the AI change** with the form's stale state. | Add a **document → form** path: an `applyExternal(nextDoc, changedSections)` in `ResumeEditor` that flushes pending autosave, then resets only the changed sections' forms (`form.reset(...)` through a per-section imperative handle, or a per-section `revision` key that remounts it), clears their invalid flag and schedules a save. Keep "rows with errors stay open" and focus behavior. Unit-test the merge; e2e-test "accept card → field shows new text → type → both kept". | 2.3 (first AI edits) |
| B2 | **No stable ids for some list items** (fixed in 2.3: schema v2 + id/field/position/expected-text targets) | `LanguageSchema` has no `id`; `LinkSchema` items have no `id`; bullets/highlights/skills are plain `string[]` (`packages/shared/src/schemas/resume.ts`). | Edit proposals need stable targets. Index-based targets break when the user reorders while a proposal is open. | Target items by `id` where present and lists by `(item id, field, index, before)`. `applyResumeEdits` rejects an edit whose `before` no longer matches (the card shows "this text changed"). Optional: add `id` to `LanguageSchema` (non-breaking with a default). | 2.3 |
| B3 | **Credits model doesn't fit quotas** | `profiles.credits int default 3` (migration `20261130102524`), shown by `components/layout/credits-badge.tsx` in `app-header.tsx` ("N AI credits left"), read by `getProfile()` in `lib/auth.ts`, explained in the onboarding tour (`onboarding-tour.tsx`, step `credits`: "used for AI suggestions, which are coming soon"), and documented in `CLAUDE.md` and `docs/design-system/MASTER.md`/`tokens.md`. Nothing spends credits. | A single number can't express per-feature monthly quotas and a daily chat limit. | Migration: `plans`, `profiles.plan_id`, `ai_usage`, `credits` becomes the top-up balance (done in 2.2, name kept), reset all balances to 0, default 0, and update `handle_new_user`. Replace the badge with a **usage** badge/popover ("Free plan · 4 tailorings left"); keep `data-tour="credits"` (or rename it with the tour version bump `resumora:tour:v2`). Update the tour copy and the docs. | 2.2 |
| B4 | **No trusted server path for quota writes** | `lib/supabase/server.ts` and `lib/supabase/proxy.ts` only create user-scoped clients with the publishable key. `lib/env.ts` validates only `NEXT_PUBLIC_*` vars. | Quota checks done with the user's own client can be skipped by calling Supabase directly with the public key. | `security definer` functions `reserve_ai_usage` / `settle_ai_usage` executable only by `service_role`, called from a new server-only `lib/supabase/admin.ts` using a **secret** key (`SUPABASE_SECRET_KEY`, never `NEXT_PUBLIC_`). Add a separate server env schema (`lib/env.server.ts`, `import "server-only"`) for the secret key and the AI provider key, validated lazily so CI builds without them. | 2.2 |
| B5 | **No AI layer** | No AI SDK or provider in any `package.json`; no AI env vars. | Every AI step needs the same call/validate/meter/retry logic. | `apps/web/lib/ai/`, server-only: <ul><li>a provider interface plus a mock provider</li><li>`runAiTask({ feature, schema, prompt, … })`: reserve quota, call with structured output (zod v4 `z.toJSONSchema`), validate, one repair retry, settle, return typed data</li><li>prompts in versioned modules</li><li>an ESLint import guard like the react-pdf one in `apps/web/eslint.config.mjs`</li></ul> | 2.2 |
| B6 | **Upload size vs platform limits** (fixed in 2.4) | `components/landing/file-drop-zone.tsx:8` allows `MAX_BYTES = 5 MB`. Server Actions accept 1 MB by default (Next docs, `serverActions.bodySizeLimit`); Vercel functions accept at most 4.5 MB request bodies. | A 5 MB PDF can never reach the server. | **Decided:** lower the cap to **4 MB** everywhere (shared constant `RESUME_UPLOAD_MAX_BYTES`, also used by the landing `FileDropZone`) and upload to a **Route Handler** (`app/api/import/route.ts`, multipart), not a Server Action, so the Expo app can call the same endpoint. The file is parsed in memory and **never stored**. | 2.4 |
| B7 | Resume capacity | Separate database limits are implemented. | Counting all copies blocked imports prematurely. | Import now filters owned base rows before metering. See §5.5. |
| B8 | **Autosave is last-write-wins** (rule in place since 2.3: AI never writes `resumes.data`; two-tab last-write-wins remains) | `use-autosave.ts`; `saveResumeData` (`app/(app)/resume/[id]/actions.ts`) overwrites the whole `data`. Known two-tab limit in `CLAUDE.md`. | A server-side AI write to an open resume would be overwritten by the editor's next autosave (or overwrite the user's typing). | Rule: **AI never writes an existing resume row on the server.** It returns proposals; the client applies them (B1) and autosave saves. Server writes only **new** rows (tailored copy, imported resume, cover letter). An optional later step adds an `updated_at` precondition to `saveResumeData` to detect conflicts. | 2.3 |
| B9 | **Templates can't be customized** (done in PR B: `resolveSpec`, `ACCENT_COLORS`, contrast-checked) | Specs are frozen constants (`packages/templates/src/<id>/<id>-spec.ts`); `getTemplateSpec(id)` in `src/templates.ts` ignores the resume's preferences; `check-contrast.py` reads only `*_PAPER` palettes. | Customization needs per-resume overrides without breaking ATS rules, contrast or the minifier rule. | `resolveSpec(base, meta.style)` returns a new frozen spec. The accent comes from a frozen, contrast-checked `ACCENT_PALETTE` (extend `scripts/check-contrast.py`); `fontScale`/`spacing` are multipliers clamped so headings keep ≤ 8% letter-spacing (existing test in `templates.test.tsx`). HTML and PDF both call `resolveSpec`, so the drift test still holds. | 2.9 |
| B10 | **No DOCX renderer** | `ResumeDocument` + primitives with two adapters (`src/dom.tsx`, `src/pdf.tsx`). | DOCX needs a third adapter; flex rows (title left, date right) don't exist in Word. | `src/docx.ts` mapping primitives to the `docx` library: `Box` → paragraph groups, `Text`/`Span` → runs, right-aligned dates → a right tab stop, `List` → bullets, pt → half-points/twips. Server-only export `@jobtechuko/templates/docx`, route `GET /api/resume/[id]/docx`. Rows that need it get a spec hint (e.g. `row: "split"`) rather than a second layout. | 2.9 |
| B11 | **No consent record** | `components/auth/signup-form.tsx` has no consent checkbox; legal pages are placeholders (`app/(marketing)/privacy/page.tsx` etc.). | DPDP requires informed consent before processing, and AI processing must be disclosed. | `profiles.consent_version`, `consented_at`; checkbox in `SignUpSchema` (`packages/shared/src/schemas/auth.ts`); `handle_new_user` copies it from `raw_user_meta_data`; a consent gate for existing users. | 2.2 |
| B12 | **E2E and CI can't call real AI** | CI uses dummy `NEXT_PUBLIC_*` values and no secrets (`.github/workflows/ci.yml`). The e2e fixture fails on any `console.error` or 5xx (`e2e/fixtures.ts`). | AI tests would be flaky, slow and cost money. | `AI_PROVIDER=mock` returns fixed, schema-valid responses keyed by task. E2E runs against the mock. Real-model quality is checked by the separate eval suite (step 2.10). | 2.2 |

### 7.2 Per-requirement gap

| Requirement | Exists now | Must change / add |
|---|---|---|
| **Resume editor** (F2) | 11 section forms (`components/editor/section-forms/`), `ListSection`, autosave contract, invalid set, URL-synced section, preview. | <ul><li>B1 (document → form).</li><li>Section order/visibility UI (schema already has `meta.sectionOrder`; nothing in `apps/web` reads or writes it).</li><li>Target role field (`meta.targetRole`, unused).</li><li>An "AI" entry point in the editor bar (`resume-editor.tsx`, next to Download PDF) opening the chat panel.</li></ul> |
| **Templates + customization** (F4, F5) | Three specs, `ResumeDocument`, HTML/PDF adapters, picker (`template-picker.tsx`), ATS tests. | B9. A "Customize" panel under the picker (accent swatches, font size, spacing, sections). |
| **PDF export** (F6) | `GET /api/resume/[id]/pdf`, `downloadResumePdf`, editor + dashboard menu. | Apply `resolveSpec` (B9). Cover letters use a fixed corporate layout independent of the resume preset. |
| **DOCX export** (F7) | None. | B10. Add "Download DOCX" next to PDF. Test: the DOCX text (via `mammoth` in tests) contains the name, email and section titles. |
| **Upload and parse** (F8) | Landing `FileDropZone` (PDF/DOCX, 5 MB, browser-only), `hero-tool-card.tsx` paste box; `?intent=…&source=upload\|paste` flows to `IntentBanner` (`app/(app)/dashboard/intent-banner.tsx`, says "coming soon"). | <ul><li>B6.</li><li>Server-side text extraction in the import route: PDF via `unpdf` (already a web dev dependency for tests; move to dependencies), DOCX via `mammoth`, pasted text as-is, in memory; the file is never stored.</li><li>AI parse into `ResumeSchema` with `id`s generated server-side.</li><li>A **review screen** before saving (low-confidence fields highlighted).</li><li>A new resume row (B8 rule).</li><li>Metered as `import`.</li><li>Update `IntentBanner` copy and the dashboard "New resume" button (`new-resume-button.tsx`) to offer "Import".</li><li>The landing card keeps its promise: nothing is uploaded before sign-up. The user re-selects the file after sign-up (or a client-only `sessionStorage` hand-off of pasted text).</li></ul> |
| **Rule-based ATS score** (F9) | Building blocks: `isSectionEmpty`, `orderedSections`, `SECTION_TITLE` (`packages/shared/src/format/resume-format.ts`); `paginate` / `measureBlocks` (`packages/templates`, real page breaks); `weakSampleResume` and `sampleResume` fixtures. | Pure `scoreResume(resume, job?)` in `packages/shared/src/ats/` with weighted, explainable checks: contact complete, education detail (score, dates), bullet count/length, action verbs, numbers in bullets, skills count, section titles, one page (page count passed in), keyword coverage when a job is given. Unit tests: `weakSampleResume` scores clearly lower than `sampleResume`. Shown in the editor as a score + checklist that links to sections. |
| **AI analysis** (F10) | None. | `AnalysisResultSchema`; `runAiTask("analysis")`. Results shown as issues + proposal cards (needs B1, B2). The latest result is stored per resume with a content hash (`resumes.analysis`, `analysis_hash`, §5.5) and shown as **outdated** when the content changes. |
| **Jobs + tailoring** (F11, F12) | Matching stores the JD and extraction. Tailoring saves a separate copy. | Dedicated Jobs pages and application tracking remain future work. |
| **AI chat assistant** (F13) | None. | <ul><li>A chat panel in the editor (side panel at xl, bottom sheet on mobile, lazy-loaded) and a streaming Route Handler (`app/api/resume/[id]/chat/route.ts`).</li><li>Tool-style output: text + `ResumeEdit[]` cards (accept / decline / edit inline).</li><li>The daily limit is shown in the panel.</li><li>History: **in the browser only** (no table; cleared with site data). The server gets the recent messages with each request and keeps nothing.</li><li>Depends on B1, B2, B5.</li></ul> |
| **Cover letters** (F14) | One autosaved letter per tailored copy in `resumes.cover_letter`. PDF, Word and Copy text. | [Release checks and known items](cover-letter.md) |
| **Job tracker** (F15) | None. | Board on `jobs.status` (columns on desktop; on mobile, a grouped list with a status select instead of drag), dates, notes, links to the tailored resume and cover letter. No AI, unmetered. |
| **Plans and quotas** (F16, F17) | `profiles.credits` + badge (B3). | §3 and B3/B4. A usage page (`/account/usage` or in the user menu), upgrade prompts at the point of use ("You've used 5/5 tailorings this month. Resets on 1 Jan"). Payments later, with `getUser()` (not `getClaims()`) for anything paid, as the `CLAUDE.md` security notes already say. |
| **Privacy** (NFR) | Landing promise "nothing is uploaded"; RLS; size caps; no Storage buckets. | B11, a real privacy notice, account deletion and data export, the AI provider choice (no training on user data), no logging of personal data. |
| **Mobile-first / a11y** (NFR) | Design system, 44 px targets, focus rules, reduced motion, 375 px checks in `CLAUDE.md`. | Apply them to the chat sheet, cards, tracker and import review. Add e2e at 375 px for the new flows. |
| **Expo reuse** | `packages/shared` holds schemas, formatters, fixtures. | Put the new schemas, `applyResumeEdits`, `scoreResume`, quota constants and period helpers (`istMonthStart`, `istDay`) in shared. Keep provider calls on the server (web Route Handlers), so mobile calls the same API. |

---

## 8. Revised Phase 2 roadmap

Each step ends with `pnpm typecheck`, `lint`, `test`, `build`, `check:bundle`, `design:contrast` and `test:e2e` green, `CLAUDE.md` updated, and this file's status column updated.

### 2.2 AI foundation, plans/quotas, consent (done)

- **Migrations** (one or more):
  - `plans` (with the Free row), `profiles.plan_id`
  - `ai_usage` + `reserve_ai_usage` / `settle_ai_usage` (service-role only)
  - `credits` kept as the top-up balance (not renamed), existing balances reset to 0
  - consent columns, and `handle_new_user` updated
  - regenerate `database.types.ts`
- **Server:** `lib/supabase/admin.ts`, `lib/env.server.ts`, `lib/ai/` (provider interface, mock provider, Groq provider with main + fallback model, Gemini provider behind a flag that is off by default, `runAiTask`), ESLint guard.
- **Shared:** quota constants, period helpers (Asia/Kolkata), `ResumeEditSchema` + `applyResumeEdits`, `JobSchema`.
- **UI:** usage badge/popover replacing the credits badge, tour copy (`v2`), consent checkbox at sign-up + gate for existing users.
- **Tests:**
  - **Unit:** period helpers around month/day boundaries in IST (e.g. 31 Jan 23:59 IST vs 1 Feb 00:00 IST = 31 Jan 18:30 UTC); `applyResumeEdits` (valid, stale `before`, invalid result rejected); `runAiTask` with the mock (success settles, invalid output refunds, retry once).
  - **SQL tests** (local `supabase db reset` + a script): a user can't insert into `ai_usage` or write `plan_id`/`credits`; `reserve_usage` refuses past quota; concurrent reserves don't exceed it.
  - **E2E:** sign-up requires consent; the header shows the Free plan usage.

### 2.3 Analysis (rule-based score + AI analysis) (done)

- **Document → form path (B1),** stable targets (B2), the "AI doesn't write open resumes" rule (B8).
- **Scoring:** `scoreResume` in shared; score + checklist in the editor.
- **AI analysis:** `analysis` task, results as proposal cards (accept / decline / edit), metered. Migration: `resumes.analysis` + `analysis_hash`; `hashResumeContent()` in shared; "outdated" badge when the hash differs. Unit test: editing content changes the hash, changing the template does not.
- **Tests:**
  - **Unit:** `scoreResume` (weak < strong fixture; each rule).
  - **Editor merge:** accepting an edit into a section with pending typing keeps both.
  - **E2E with the mock provider:** run analysis, accept a card, the field and preview update, reload shows it saved, quota decreases by 1, a failed mock call doesn't decrease it.

### 2.4 Import (upload and parse) (done)

Shipped as planned, plus: contact redaction before the AI (restored in code), code-level grounding of every parsed value against the file, a zip-bomb guard for DOCX, the scanned-PDF check before any quota, and a 50-resume check before the import is spent. Fixtures are generated in code rather than committed as files.

- **Upload limits:** B6 (size cap, Route Handler or client-side extraction).
- **Extraction and parsing:** PDF/DOCX/paste extraction, the AI parse into `ResumeSchema`, and a review screen that creates a new resume.
- **Entry points:** dashboard "Import", landing intent hand-off, `IntentBanner` copy.
- **Tests:**
  - **Unit:** extraction on fixture files (a PDF rendered from `sampleResume` with our own renderer, and a DOCX); parse output validates; oversized/empty/wrong-type files are rejected with friendly messages.
  - **E2E:** import the fixture PDF with the mock parser, review, save, and land in the editor with fields filled; the file isn't stored (no Storage call; the route doesn't persist the body).

### 2.4b Editor workspace (done)

Two merges to `main`; the user approves each.

- **Merge 1 (shipped):**
  - **Workspace shell:** mode rail and phone bottom tabs (`?view=analysis|tailoring|edit|chat|preview`), a top bar (inline rename, Tailor to job, Templates & settings sheet, Download menu with DOCX "Coming soon") and a preview that is always visible from md.
  - **Document undo/redo:** a pure history core in shared; Ctrl+Z outside text fields; restores go through the same reset path as `applyEdits`.
  - **Preview:** zoom (50–200%) and `data-target` marks on every section, entry, field and bullet (the HTML only; the PDF is unchanged).
  - **"Report a bug":** the `feedback` table (migration `20261204071509_feedback.sql`, db-tests in CI) and a dialog opened from a side tab (desktop) or the More menu (phones).
- **Merge 2 (`step-2.4b-analysis`):**
  - **Analysis:** AI-rated priority (prompt v5), `POST /api/resume/[id]/analysis` streaming real progress (NDJSON) with Cancel. A cancelled call is refunded but still counts toward the per-user daily cap (migration `20261204105201_cancel_counts_daily.sql`, db-tests in CI).
  - **Analysis mode:** score ring, one list of rule tips and AI suggestions with Active / Fixed tabs, priority badges, "+N pts" only when re-scoring proves it, "Why and how to fix" for every rule, quick actions that work today (Fit to one page, Try another template; the Chat chips were removed in the UI audit fixes, U02), and the analyzing dialog.
  - **Preview:** the exact target highlighted on hover / focus / tap with a connector line (desktop); on phones a card's location opens the Preview tab. AI changes are shown as drafts first (Accept changes / Show-Hide / Decline changes); only Accept writes, and Undo works afterwards.
  - **Guided tour** once, after the first AI analysis, with a finish dialog.
- **Tests:** e2e for rename, undo/redo, phone tabs and feedback (Merge 1); draft accept / decline / undo, hover highlight and tour (Merge 2). E2E feedback messages start with `[e2e]`.

### 2.5 Jobs + tailoring

- **Moved here from 2.2:** the `jobs` table, `resumes.job_id`, `resumes.source_resume_id` (built as **`base_resume_id`**) and the separate caps (50 base resumes, 200 tailored copies).
- **Released:** tailoring is a mode of the editor (`?view=tailoring`), not a separate page: the job match card, the JD form, You have / Missing, "Tailor my resume", the proposals as cards, the tailored copy in the preview and "Save as new resume" with a confirm dialog. `/resume/<id>/tailor` redirects there. Jobs pages and clarifying questions are not built.

- **Jobs pages** (add/edit/delete, paste JD); JD analysis cached in `jobs.analysis`.
- **Tailoring flow** with keyword findings, clarifying questions and an evidence-checked validator; creates the tailored copy; B7.
- **Tests:**
  - **Unit:** the validator rejects edits that add skills, numbers or employers without evidence; the "flag missing" → user confirms → "add" path.
  - **E2E (mock):** add a job, tailor, answer a question, accept edits, and a tailored copy appears linked to the job; the base resume is unchanged.

### 2.6 Chat assistant

- **Panel and route:** editor chat panel (side panel / bottom sheet, lazy-loaded), streaming route, edit cards, daily limit, reduced-motion-safe streaming.
- **Tests:**
  - **Unit:** message limit per IST day; card actions produce correct `ResumeEdit`s.
  - **E2E (mock):** send a message, receive a card, edit the card text, accept, and the document updates; the limit message appears at N+1; keyboard-only run; 375 px.

### 2.7 Cover letters

F14 is available in a tailored copy’s Tailoring view below Application email. The dashboard links to that view. Students can edit and autosave a letter, download PDF or Word, or copy the text. F14 and F20 share the monthly AI draft allowance and have separate free templates. JobTechUko never sends an email or attaches a file on the user's behalf.

See [Cover letters](cover-letter.md) for the storage, content safeguards, export rules and release tests.

### 2.8 Job tracker

- **Board** on `jobs.status` with non-drag status changes, dates, notes, links to the tailored resume and letter.
- **Tests:**
  - **Unit:** status transitions and ordering helpers.
  - **E2E:** move a job Saved → Applied → Interview with keyboard only, then reload and it persists; 375 px list view.

### 2.9 Template customization + DOCX

- **Customization:** B9 (`resolveSpec`, accent palette, font scale, spacing, section order/visibility UI).
- **DOCX:** B10 (adapter, route, buttons).
- **Tests:**
  - **Unit, per template × customization:** heading letter-spacing ≤ 8%; one-page sample still fits at the default; the drift test (HTML vs PDF titles) still passes; DOCX text contains the name, email and section titles; accent palette passes `design:contrast`.
  - **E2E:** change the accent, and the preview and downloaded PDF reflect it; download DOCX.

### 2.10 Testing and AI evaluation

- **Eval suite** (`packages/ai-evals` or `apps/web/evals`, run manually or on a schedule, **not** in CI). Golden inputs: `sampleResume`, `weakSampleResume` and ~20 anonymized resume/JD pairs across branches (CSE, ECE, mechanical, commerce, MBA). It checks:
  - **Schema validity rate:** must be 100% after repair.
  - **No-invention checks:** automated diff, so no new employers, dates, numbers or skills without evidence.
  - **Keyword coverage gain,** cover-letter grounding, latency and cost per task.
- **Model choice:** confirm the Groq main and fallback models per task against the thresholds (and Gemini, if it's ever enabled); record results in the repo.
- **Launch readiness:** account deletion and data export, real legal pages, a full keyboard/screen-reader pass of the new flows, a load test of quota functions, and the global budget kill switch tested.

---

## 9. Decisions

Decided 2026-12-03. The sections above already reflect them.

1. **Free plan numbers:** accepted as in §3.2: per month, 5 tailorings, 5 AI analyses, 3 cover letters and 3 imports, plus 20 chat messages per day. Months and days reset at midnight Asia/Kolkata. The numbers live in the `plans` table.
2. **AI provider: Groq**, with a **main** and a **fallback** Groq model.
   - The fallback is used when the main model is rate-limited, unavailable or times out, at most once per call. One quota unit covers the whole call, including the fallback, and it's refunded if both fail.
   - **Gemini** is implemented behind the same provider interface but **off by default** (an env flag); it is never called unless it's switched on.
   - Model ids come from server env vars (`GROQ_API_KEY`, `GROQ_MODEL_MAIN`, `GROQ_MODEL_FALLBACK`; `GEMINI_ENABLED=false`, `GEMINI_API_KEY`), validated in `lib/env.server.ts`, never `NEXT_PUBLIC_`.
   - CI and e2e use the mock provider.
   - The privacy notice names the provider(s) and their data-use terms.
3. **AI analysis:** keep the **latest** analysis per resume with a **hash of the analyzed content** (`resumes.analysis`, `resumes.analysis_hash`, §5.5). When the resume's content no longer matches the hash, show it as **outdated** with "Re-analyze". Re-analyzing uses one analysis from the quota.
4. **Chat history:** **in the browser only.** No chat table, and nothing is kept on the server beyond the usage count in `ai_usage`.
5. **Import:** on the **server, via an API route** (`app/api/import/route.ts`), with a **4 MB** cap. The file is parsed in memory and **never stored**. The Expo app reuses the same route.
6. **Resume limits:** separate caps of **50 base resumes** and **200 tailored copies** per user (§5.5, B7).
7. **Existing credits:** reset to **0** top-up credits; `profiles.credits` is the top-up balance with default 0 (kept the name instead of renaming it to `topup_credits`; §3.3).
