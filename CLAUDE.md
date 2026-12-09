# Resumora

An AI resume builder for final-year students and freshers in India. Users enter (or import) their details, get AI help writing and tailoring content, and export a polished resume.

- **Web first.** `apps/web` is the product today.
- **Mobile later.** An Expo (React Native) app will be added as `apps/mobile` and will reuse `packages/shared`. Don't put web-only code (React DOM, Next.js, Tailwind) in `packages/shared`.
- **Requirements and roadmap:** `docs/requirements.md` covers:
  - the feature list with status
  - plans and quotas
  - the AI rules (proposals, never invent)
  - Phase 2 data model changes
  - the gap analysis
  - roadmap steps 2.2–2.10

  Read it before starting a Phase 2 step, and update its status column when a step ships.

## Audience

Indian final-year students and freshers. Design for their reality:
- Education comes first and is detailed: Class X / XII (board + percentage), diploma, UG/PG (university + CGPA or percentage).
- Little or no work experience. Internships, projects, certifications (NPTEL, Coursera, etc.), positions of responsibility and extracurriculars carry the resume.
- Mobile-heavy usage and patchy connectivity, so keep pages light.

## Stack

- **Monorepo:** Turborepo + pnpm workspaces (`apps/*`, `packages/*`).
- **Web:** Next.js (App Router, TypeScript, Tailwind CSS v4, ESLint) in `apps/web`, with shadcn/ui components in `apps/web/components/ui`.
- **Backend:** Supabase (Postgres, Auth, Storage). Schema is in `supabase/migrations`. The app isn't connected to Supabase yet.
- **Validation and types:** zod (v4), in `packages/shared`.

## Resume data: the core rule

**All resume data is JSON that matches `ResumeSchema` in `packages/shared/src/schemas/resume.ts`.**

- Store a resume as one JSON document (e.g. a `jsonb` column in Supabase), not spread across relational tables.
- Validate with `ResumeSchema.parse` / `safeParse` at every boundary: form submit, API route / server action input, AI model output, import. **Every DB read uses `parseStoredResume(row.data)`**, which upgrades older stored versions first (`upgradeResume`, `schemas/upgrade.ts`).
- Use the inferred types (`Resume`, `ResumeInput`, `Education`, …) from `@resumora/shared`. Don't hand-write duplicate types.
- AI features must produce or edit JSON that validates against the schema. Never use free-form text as the source of truth.
- To change the schema, edit it in `packages/shared` only. For a breaking change, bump `RESUME_SCHEMA_VERSION` and add an upgrade step to `UPGRADES` in `schemas/upgrade.ts` (pure, idempotent, never invents content; ids it adds must be **deterministic** so an unsaved upgraded resume gets the same ids on every load), with tests. Stored rows upgrade on read and are saved by the next autosave; no SQL data migration.
- **v2 (Step 2.3):** links and languages have `id`s, so every editable item can be targeted. New rows (`LinksField`, `LanguagesForm`) get `crypto.randomUUID()`.
- `sampleResume` in `packages/shared/src/fixtures` is the reference example. Keep it valid when the schema changes.

## Layout

```
apps/web/           Next.js app (imports @resumora/shared)
packages/shared/    zod schemas, inferred types, fixtures, formatters, generated DB types; TS source, no build step
packages/templates/ resume templates: one spec per template, rendered as HTML (preview) and PDF (react-pdf); web only, not React Native
packages/ai/        server-only AI layer: Vercel AI SDK, Groq main + fallback, fake provider, runMeteredTask
packages/db-tests/  database integration tests; run in CI only (GitHub Actions `db` job)
supabase/           Supabase CLI project: config.jsonc + migrations/
scripts/            repo scripts (gen-db-types.mjs, check-contrast.py, build-resume-fonts.py)
docs/design-system/ design system: MASTER.md, tokens.md, pages/*.md
turbo.json          task pipeline
```

`packages/shared` exports TypeScript source directly (`exports` → `./src/*.ts`). Next.js transpiles workspace packages automatically. Expo/Metro will do the same.

## Commands

Run from the repo root:

```sh
pnpm install
pnpm dev          # turbo run dev
pnpm build        # turbo run build
pnpm lint         # turbo run lint
pnpm typecheck    # turbo run typecheck
pnpm test         # unit tests (Vitest) in all packages
pnpm test:e2e     # Playwright end-to-end tests (local only; needs apps/web/.env.test.local; always the fake AI provider)
pnpm test:db      # database integration tests: CI only (the `db` job); never run them on the office laptop
pnpm design:contrast  # WCAG contrast check of design tokens and template paper colors
pnpm check:bundle  # after a build: fails if source constant names survive in production chunks (minifier bug guard)
pnpm db:types     # regenerate packages/shared/src/database.types.ts from the linked project
cd apps/web && pnpm dlx shadcn@latest add <component>   # add a shadcn/ui component
```

## Auth (apps/web)

Email and password sign-in through Supabase Auth with `@supabase/ssr`. Google OAuth is not added yet; it will reuse `/auth/callback`.

- **Env:** `apps/web/.env.local`; copy it from `.env.example`. It holds `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SITE_URL`, validated in `lib/env.ts`. Only public values go in `NEXT_PUBLIC_*`. Never put the secret key or the `service_role` key there.
- **Clients:** `lib/supabase/server.ts` (`createClient()`, one per request) and `lib/supabase/proxy.ts` (`updateSession`). There's no browser client yet; auth runs through Server Actions in `app/(auth)/actions.ts`.
- **`proxy.ts`** (Next 16's replacement for `middleware.ts`) refreshes the session on every request. It also makes optimistic redirects: logged-out users on `/dashboard` or `/resume/*` go to `/login?next=…`, and logged-in users on `/login` or `/signup` go to `/dashboard`. It is not the security boundary.
- **Every protected page, Server Action and Route Handler must call `getCurrentUser()`** from `lib/auth.ts`. It verifies the JWT with `getClaims()` and redirects to `/login` if there's no valid session. RLS is the final guard.
- **`cacheComponents` is on.** Anything that reads the session, `cookies()` or `searchParams` must render inside `<Suspense>`, otherwise `next build` fails. Don't put Supabase calls inside `use cache`.
- **Redirects:** pass every user-supplied `next` through `safeNextPath()` in `lib/redirect.ts`, which blocks open redirects.
- **Sign-up** requires the unticked consent checkbox (`SignUpSchema.consent`) and sends `options.data.full_name` and `options.data.consent_version` (`CURRENT_CONSENT_VERSION` in shared). The `handle_new_user` trigger copies them into `profiles.full_name`, `consent_version` and `consented_at`. New users start on the Free plan with 0 top-up credits.
- **Consent (DPDP):** `ConsentGate` in `app/(app)/layout.tsx` shows a one-time, non-dismissable `ConsentDialog` ("I agree" or "Log out") when `needsConsent(profile.consentVersion)`. `acceptConsent()` calls `record_consent()`, which only updates the caller's own row. Bump `CURRENT_CONSENT_VERSION` when the Privacy Policy or Terms change materially: everyone is asked again. The dashboard tour waits until consent is recorded. `/privacy` and `/terms` hold a short interim text until the reviewed versions exist.
- **Validation:** auth form schemas (`SignUpSchema`, `LoginSchema`) live in `@resumora/shared`, so the mobile app can reuse them.
- **Hosted Supabase settings** are managed in the dashboard, not in `supabase/config.jsonc`:
  - Site URL: `http://localhost:3000`
  - Confirm email: on
  - Redirect URLs: add the production `/auth/callback` URL when deploying
  - Supabase's built-in email sender only delivers to project team members and is rate-limited, so set up custom SMTP before real users sign up.
- **`createClient()` calls `await connection()` first.** Supabase auth compares token expiry with `Date.now()`, which Next.js won't allow during (runtime) prefetch. Keep that call, or `/dashboard` throws "unstable value `Date.now()`" in dev.
- **Never run `supabase config push`.** The local `config.jsonc` still has local-dev defaults (email confirmations off, MFA off, and others) and would overwrite production auth settings. Use `pnpm exec supabase config diff` to compare.

## Resumes (apps/web)

- **Dashboard** (`app/dashboard/`) lists the user's resumes and can create, rename, duplicate and delete them through Server Actions in `app/dashboard/actions.ts`. Cards show the rule-based ATS score from the `ats_score` column, which `saveResumeData`, create and duplicate keep up to date (list queries never select `data`).
- **New resumes** always start from `createEmptyResume({ fullName, email })` in `@resumora/shared`. `ResumeSchema` requires a name and email, so a truly blank resume wouldn't be valid.
- **Row-level input** (id, title) is validated with `ResumeIdSchema`, `ResumeTitleSchema` and `RenameResumeSchema` from `@resumora/shared` (title 1–200 characters, matching the DB check).
- **Every resume read or write** goes through `lib/resumes.ts` or an action that calls `getCurrentUser()` and filters `.eq("user_id", user.id)`, in addition to RLS. List queries never select `data`.
- **After a change**, call `refresh()` from `next/cache`; create redirects to `/resume/<id>` instead. Return `{ ok, error, fieldErrors }`, log Supabase errors on the server and never show them raw.
- **Dates:** show them with `formatUpdatedAt()`, which formats in `en-IN` and `Asia/Kolkata`, because servers run in UTC.

## Resume editor (`/resume/[id]`, `components/editor/`)

- **Loading:** `app/(app)/resume/[id]/page.tsx` loads the row with `getResume()` (404 for a missing or foreign id), parses `data` with `parseStoredResume` (and shows an error state if that fails), and renders the client `ResumeEditor` with the stored analysis (`StoredAnalysisSchema`) and the analysis usage.
- **Workspace (Step 2.4b, `components/editor/workspace/`):** `ResumeEditor` is a workspace that fills the screen under the app header from md (`100dvh − 4rem`, each column scrolls on its own).
  - **The page never scrolls from md:** while the editor is mounted it sets `data-workspace-lock` on `<html>`; `globals.css` then hides the viewport's overflow and clips `<body>` to `100dvh` (`overflow: clip`, which also stops `scrollIntoView` scrolling it), and a scroll listener puts the window back at 0. Without it, an element a browser extension appends to `<body>` made the page scrollable and the sticky header slid over the rail (reproduced: rail at −275px; with the lock nothing scrolls). Phones keep normal page scrolling.
  - **Modes:** `WORKSPACE_MODES` (`sections.ts`): Analysis · Tailoring · Edit · Chat. A vertical `tablist` rail from md (`WorkspaceRail`, `data-tour="mode-*"`); below md a fixed bottom tab bar (`WorkspaceBottomTabs`) that adds a fifth tab, Preview. `?view=analysis|tailoring|edit|chat|preview|design` (`parseEditorView`, `modeOfView`; `preview` means Edit from md; `design` is design mode, below). Tailoring and Chat are `ComingSoonMode` empty states until 2.5 / 2.6.
  - **Layout:** the middle column is the active mode; the right column is the live preview, always visible from md. Tab panels are `workspace-panel-<mode>`, labelled by the rail tab.
  - **Top bar** (`workspace-top-bar.tsx`): back link, the title (`h1`) with inline rename (`renameResumeTitle` → `renameResumeForCurrentUser` in `lib/resumes.ts`, shared with the dashboard; no `refresh()`), the save status, the ATS chip, **Tailor to job** (the only primary button), Templates & settings (opens design mode; `data-design-opener`, like the phone's More button, is where focus returns), and the Download menu (`data-tour="download"`; DOCX disabled "Coming soon"). Below md a "More actions" menu holds Tailor, Templates, Rename and Report a bug.
  - **Report a bug** (`components/feedback/report-bug-dialog.tsx`): a side tab on the right edge (md+) or the More menu (phones) opens a dialog. `submitFeedback` (`app/(app)/feedback-actions.ts`) calls `getCurrentUser()`, validates with `FeedbackSchema`, sends the path from `feedbackPagePath()` (never the #fragment) and inserts with the user's client, without `.select()` (users can't read feedback back). The `feedback` table allows 20 reports per India day (`'feedback limit'`); logs carry the error code only. **E2E messages start with `[e2e]`**: e2e has no service-role key to delete them, so filter on the prefix.
- **Document state** (`use-editor-document.ts`): `useEditorDocument({ initialData, schedule })` owns `doc`, the invalid set, the section registry, `update(patch, { label, group, record })`, `applyEdits` and undo/redo.
  - **History** (pure core in `packages/shared/src/history/`): up to 50 snapshots of valid documents. Typing in one section within about 1s is one step; a template change or applied edits are one step each; a new change clears redo. Form echoes for about 400 ms after a reset aren't recorded.
  - **Restore** (undo/redo) calls `update(snapshot, { record: false })`, then `reset()`s and marks valid every changed or invalid form, and returns focus.
  - **Shortcuts:** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y run document undo/redo except inside text fields (the field's own undo) and while a dialog is open. Each step is announced in a live region.
- **Preview targets:** the HTML template renders `data-target` on the header fields, each section, entry, field and list item, from `targetKey({ section, itemId, field, index })` in shared (e.g. `projects:p1:bullets:0`; `targetFallbacks` gives the nearest ancestor). `pdf.tsx` ignores them. The Analysis mode uses them for the hover highlight and draft marks.
- **Applying changes from outside the forms (B1, `section-registry.tsx`):** every section form registers `{ read, reset, reveal }` with `useRegisterSection(key, …)` (Basics, Summary and `ListSection` already do; a new form must too). `applyEdits(edits)` (from `useEditorDocument`) is the ONLY way to change the document from outside a form (AI proposals, Undo; later tailoring and chat):
  1. refuses if a target section is in the invalid set ("Fix the highlighted fields in X first")
  2. reads each target form's latest values into the document (no keystroke is lost)
  3. `applyResumeEdits` (all-or-nothing; stale text or unknown targets fail)
  4. `update()` (autosave), `reset()` the affected forms, and puts focus back where it was
  `goTo(target)` opens a section and focuses the exact field (ATS "fix" links).
- **AI never writes `resumes.data` (B8).** AI actions return proposals; the user accepts them in the editor and autosave saves them. Server actions may only create new rows or write metadata columns (`analysis*`).
- **Sections:** `components/editor/sections.ts` lists Basics (`personal`) followed by every `SectionKeySchema` key, with label, icon, status and a `ready` flag.
  - The current section is in the URL (`?section=education`, updated with `history.replaceState`).
  - The Edit mode shows a native `<select>` labelled "Section" (below 2xl) or a section list beside the forms (2xl), plus Previous / Next buttons under the form. E2E opens sections with `openSection(page, name)` and modes with `openMode(page, name)`.
  - Sections that aren't `ready` show a placeholder with their saved entry count.
- **Autosave contract:**
  - each section form validates with its shared sub-schema from `ResumeSchema` and reports `onValidityChange(valid)` on every change, plus `onValidChange(value)` when valid
  - the editor keeps a per-section **invalid set**: those sections keep their last valid data, the status reads "Complete Education to save", and the nav shows a warning icon. Valid changes in other sections still save.
  - the editor merges them into the whole `Resume`, skips no-op changes, and `useAutosave` saves it after **1.5s** without further changes, one save at a time, the newest document always winning
  - pending changes are flushed when the tab is hidden, on in-app navigation and when switching sections, and the browser warns before closing with unsaved changes
  - `saveResumeData(id, data)` re-validates the **whole document** with `ResumeSchema`, filters `.eq("user_id", user.id)` on top of RLS, returns `{ ok, savedAt | error }`, and **never calls `refresh()`** (that would re-render the form mid-typing)
  - known limit: editing the same resume in two tabs means the last write wins
- **Section forms** (`components/editor/section-forms/`): all 11 sections are built and stay mounted (`hidden` when inactive) so their state survives section switches.
  - **List sections use the generic `ListSection`** (`list-section.tsx`). Give it `itemSchema` (the shared item schema), `newItem()` (with `id: crypto.randomUUID()` where the schema has an id), `summary(item)` for the card header, a `noun`, and `renderFields(index)`. It provides:
    - collapsible cards (rows with errors are always open)
    - 44px move up/down buttons, with focus following the moved row and a live-region announcement
    - delete with an **Undo toast**, used instead of a confirm dialog
    - add, with focus moved to the new row's first field
    - a UI cap (`max`, default 10)
  - **Repeated short text** (bullets, highlights, skills, tech stack) always uses `StringListField`: Enter adds a line, Backspace on an empty line removes it, and pasting several lines (or commas with `splitCommas`) adds several items.
  - **Other shared fields** live in `components/editor/fields/`: `TextField`, `TextareaField` (with counter), `SelectField` (native select), `CheckboxField`, `DateRangeField` (`type="month"`; `mode="year"` for Class X/XII), `ScoreField` (CGPA/percentage/grade union) and `LinksField`. They read the form via `useFormContext`.
- **Validation details:**
  - forms resolve with `cleanedResolver(schema, clean)`, so errors match what autosave sends
  - `clean.ts` turns empty optional strings into `undefined`, drops blank list entries and untouched link rows, removes empty `dates`/`score`, and converts numbers typed as text
  - messages come from `friendlyZodError` (`components/forms/zod-errors.ts`), passed per parse; messages defined on the schema itself (dates, phone) still win
- **Live preview** (`resume-preview-pane.tsx`):
  - renders `<ResumeTemplate resume={doc} embedded breaks={…} frame={…} />` from `@resumora/templates`: **separate A4 pages** (794×1123 px each), each in its own `ScaledPage` (`components/resume/scaled-page.tsx`, a `ResizeObserver`; the picker thumbnails and the landing page reuse it) with a "Page 1 of 2" label under it. `data-preview-page` (and `data-show-draft`) sit on the wrapper around all pages
  - **pagination** (see "Pages" under templates): after each render a layout effect runs `measureBlocks` on the rendered pages and `paginate(sizes, pageCapacity(spec))`; it settles in one extra render, before paint (block heights don't depend on where pages break). It re-measures when the pages are first scaled or become visible (a `ResizeObserver` on the pages, e.g. the phone's Preview tab) and when web fonts load. `onPagination({ resume, breaks })` reports the breaks to the editor
  - **preview tools** above the page (`preview-tools.tsx`): Undo / Redo and zoom (50–200%, the % resets to fit; remembered in `localStorage` with an in-memory fallback). `ScaledPage` takes `zoom`, and a page wider than the column scrolls sideways inside the preview only
  - **Design mode** (`?view=design`, `workspace/design-panel.tsx`, "Templates & settings"): **not a modal**: nothing covers or dims the preview, which stays the real paginated preview (zoom, "Page X of Y"), and every change shows there at once.
    - md+: the settings panel is the left column; the rail and the modes are hidden (still mounted: forms keep their state). Phones: the panel is fixed to the bottom **50dvh**, the bottom tabs are hidden, the top bar stops being sticky and the preview scrolls above it (chosen over a Preview/Style toggle: every change is visible without switching).
    - Opening moves focus to the panel's heading; **Done** or **Esc** (unless a dialog or menu is open) returns to the previous view and focus to the opener (`openDesign` / `closeDesign` in `resume-editor.tsx`). A reload keeps design mode.
    - E2E: `openTemplates(page)`, `closeTemplates(page)` (Done), `designPanel(page)` (a region, not a dialog).
  - the **template picker** (`template-picker.tsx`) lives in design mode's Templates tab: a native radio group of three thumbnails of the user's own resume. Choosing one calls `update({ meta: { …, templateId } })`, so the preview changes at once and autosave stores it. The radios are visually hidden; tests click the label (`chooseTemplate` in `e2e/fixtures.ts`, which opens and closes design mode)
  - design mode has **Templates | Style** tabs (`components/ui/tabs.tsx`). **Style** (`workspace/style-panel.tsx`) edits `meta.style` (see "Style settings" under templates): font (native select), text size, heading size, line spacing, section spacing and margins (`StepperSlider`: `components/ui/slider.tsx` + 44px −/+ buttons that snap to the step), accent swatches (visually hidden radios; tests click the swatch by its title), date format, and **Reset to template defaults** (clears `style`, one undo step). Each change calls `update(…, { group: "style:<field>" })`: one undo step per control per burst. "Under 9pt may be hard to read" shows only when the student made the text **smaller than the template's** and it's under 9pt (never on defaults); a live note says "Now 2 pages (was 1)" when a style change moves the page count
  - **Fit to one page** (Style tab, shown when the preview has more than one page): `fitToOnePage` (`packages/templates/src/fit.ts`) tries the current style, then `fitCandidates`: section spacing → line spacing → top/bottom margins → text size (never below 9pt, never if the student already chose < 9pt), each down to its limit on the step grid before the next, and takes the **first** that fits. Style only, never content; one `update` = one undo step. Can't fit within the limits: nothing changes and it says "Too much content for one page. Try removing older items." In the app each candidate is rendered off-screen at full A4 size and measured like the preview (`workspace/fit-to-page.tsx`, after the font has loaded); unit tests use react-pdf's page count (fits, can't fit, already one page)
  - it shows the editor's latest **valid** data, including edits not yet saved; an invalid edit appears once it's fixed
  - a chip gives the page count: "Fits on one page" (success), "2 pages" (neutral), 3+ a gentle `highlight` note (most fresher resumes fit on one or two)
- **Download PDF** (the top bar's Download menu and the dashboard card menu): `downloadResumePdf(id)` (`components/resume/download-pdf.ts`) fetches the route and saves the blob, so failures show a toast instead of saving an error page. The editor first calls `useAutosave().flushAndWait()`, because the server renders the **saved** row, then sends the preview's page breaks (`?breaks=14,31`) **only when they are `final` (measured with the chosen font loaded) and were measured on the same layout** (`layoutKey(pagination.resume) === layoutKey(docRef.current)`: content, template, style; not a draft, not a deferred older render), so each PDF page holds exactly what the preview showed. The dashboard sends none (see the known limit under "Pages").
- **Analysis mode** (`components/editor/analysis/analysis-mode.tsx`, `?view=analysis`; the top bar's ATS chip opens it; `goTo` switches to Edit):
  - **Score:** `ScoreRing` (score / 100, colour by band plus the band label as text), "N points to reach 80+", and a collapsible breakdown. `scoreResume` (shared) updates live.
  - **One card list** (`SuggestionCard`, `components/proposals/`, reusable): rule tips and AI suggestions, with **Active / Fixed** tabs, sorted by priority (rule severity, or the AI's `priority`), AI cards that gain points first. Each card shows a priority badge, its location (a button: highlights the place; opens the Preview tab on phones), "What to improve" (tip text or `ProposalDiff`), "Why and how to fix" (`ATS_RULE_HELP[tip.rule]` or the AI's `reason`), and actions.
  - **Rule tips** carry a stable `rule` id (`ATS_RULES`); `atsTipKey` (rule + target key) notices a tip that went away: a baseline taken when the mode opens (and after each analysis) minus the current tips = Fixed. "Fix" jumps to the field.
  - **AI cards (the student is always in control of the text):** "Accept" applies the change at once (`onAccept` → `acceptSuggestion` → `applyEdits`: B1, one undo step, Undo toast); "Fix with AI" starts a **draft**; "Edit" opens the AI's text in a textarea (also while it's a draft) with "Accept my version" / "Preview my version"; "Decline" hides the card (Show declined). Status comes from the document (`editStatus`), compared with the **student's version** when they filled or edited it (`mine` in `AnalysisMode`): applied = Fixed, stale = "This part changed", in the draft = "In the preview". **"+N pts" only when re-scoring the resume with that one change applied raises the score** (at most 8 re-scores).
  - **Placeholders** (`edits/placeholders.ts` in shared: `findPlaceholders`, `placeholderValueError`, `fillPlaceholders`, `removePlaceholderParts`, `findResumePlaceholders`; `PLACEHOLDER` is defined there): each "[X]%" / "[N]" / "[role]" in a card's text gets its own input ("Fill in: [X]% → ___"; number slots accept numbers only). Accept, Fix with AI and Preview stay disabled until every one is filled; **"Accept without this part"** drops the clause holding the blank (not offered when that would leave the text unchanged). "Fix all with AI" skips suggestions with a blank. What the student types is their own fact: it's applied as written (no never-invent check on student text) and is plain resume text afterwards, so later AI runs may reuse it. **A placeholder never reaches the resume from a card**; `acceptDraft` / `acceptSuggestion` refuse one as a safety net.
  - **Safety net:** `findResumePlaceholders(doc)` drives a top-bar chip ("1 placeholder to fill", jumps to the first with `goTo`) and an AlertDialog before the editor's PDF download ("Your resume still contains [X]. Fill it in first?": Fill it in / Download anyway). The PDF route sends `X-Resume-Placeholders`, and `downloadResumePdf` returns that count, so the dashboard's download toast warns too (the card has no resume data to check first).
  - **Quick actions:** three chips marked "Coming with Chat" (`aria-disabled`), plus "Try another template" (opens design mode).
  - **"Get AI feedback"** (outline; Tailor stays the only primary button) runs `useAnalysisRun`: `flushAndWait()`, then `POST /api/resume/[id]/analysis` (see "AI and usage"), read with `createLineSplitter` + `parseAnalysisEvent` from shared. **`AnalyzingDialog`** shows the real steps (saving, sending, answered, checking and saving), "usually 20–40 seconds", and Cancel (aborts the fetch; Esc too; clicking outside does nothing). After "answered", Cancel goes away and it says the analysis counts. Steps never go backwards, "Sending" turns active as soon as the request is sent (a client event), and `readAnalysisStream` handles any delivery: a proxy or browser that holds the stream and delivers every event at once at the end still completes normally (unit + e2e tested; seen with Chrome on the office laptop, while curl and Node received events live). The route writes through a `TransformStream` with `Cache-Control: no-transform` and `X-Accel-Buffering: no`. The result is stored in `resumes.analysis`; reopening shows it without quota; a different content hash shows "Outdated" with Re-analyze.
- **Drafts** (`resume-editor.tsx`, `draft-toolbar.tsx`): an AI change the student tries is first shown in the preview: `previewDoc = applyResumeEdits(doc, draft)`, each changed element marked `data-draft`. The **draft toolbar** above the page: **Accept changes (N)** is the only write (`applyEdits`: B1, one undo step, autosave, Undo toast), **Hide / Show changes** toggles the marks, **Decline changes** drops the draft (the document never changed). A draft that no longer applies says "These changes no longer match your resume" (Decline only). A new draft replaces the old one (toast with Undo). On phones, starting a draft opens the Preview tab. **Clicking a draft mark in the preview** (`onDraftClick`; marks carry `data-draft-index` and `title="Edit this change"`, `cursor: pointer`) switches to Analysis and opens that card's editor (`editRequest`); a mouse shortcut only, the card's Edit button is the keyboard path.
- **Highlight** (`ResumePreviewPane` props `highlight`, `draftTargets`, `showDraft`): hovering, focusing or tapping a card highlights the **exact** target (`targetFallbacks`: bullet, then field, item, section) with `data-highlight` on **every** element carrying that key (an entry split into a head block and later bullets, or across pages, has the same `data-target` on each part; draft marks likewise) and scrolls the preview to the first; `PreviewConnector` draws an `aria-hidden` line from the card to it at lg and up. The marks are DOM attributes on the template's elements, re-applied after each render; their colours are `--preview-mark` / `--preview-mark-ring` (the same in both themes: the paper is always white), checked by `pnpm design:contrast`.
- **E2E** (`e2e/analysis.spec.ts`): filling a blank (numbers only) before Fix with AI / Accept; accept bullet, headline (edited) and skills suggestions, edit each in Edit mode, reload, see the edits; "Accept without this part"; the chip and the download warning.
- **Workspace tour** (`components/onboarding/workspace-tour.tsx`, on `guided-tour.tsx`'s `Spotlight`): once per user and browser (`resumora:tour:analysis:v1:<userId>`), after the first successful analysis (not when an old one is reopened). Steps: `ats-score`, `suggestion-card`, `fix-with-ai`, `draft-toolbar` (or `preview-tools`), `download`; invisible targets are skipped. Finish opens "You're all set" (Keep editing / Tailor to a job); Skip or Esc ends it without that dialog. E2E: `runAnalysis(page)` skips it; `{ tour: "keep" }` leaves it open.
- **Server/client split:** never export plain functions from a `"use client"` module for server code to call; that throws "Attempted to call … from the server". Put parsers and helpers in plain modules, as `sections.ts` does for `parseEditorSection` and `parseEditorView`.
- **Unique DOM ids:** every form wraps its fields in `<FieldIdPrefix.Provider value="<section>-">`. Many sections share paths like `items.0.dates.start`, and all of them are mounted at once.
- **Blur helpers** live in `components/editor/normalize.ts` (Indian phone numbers to `+91…`, `https://` added to links), applied with `TextField`'s `normalize` prop. `normalizePhone`/`normalizeUrl` themselves are in shared (`format/contact.ts`), because import uses them too.
- **`SectionForms`** (`section-forms/section-forms.tsx`) renders all 11 forms with `useSectionHandlers(update, setValidity)`; the editor and the import review both use it, each with its own `wrap`. A new section form goes there.

## Resume import (`/resume/import`, `POST /api/import`)

- **The route** (`app/api/import/route.ts`) is a Route Handler, not a Server Action, so the mobile app can call it (multipart `file`, or `text` as multipart or JSON). It answers JSON (`ImportResponse` from shared) with `no-store`, never redirects (`getApiUser()` → 401), and refuses cross-site browser posts (Origin / `Sec-Fetch-Site`).
- **Order: no quota is reserved until the text is known to be usable.**
  1. size (4 MB, `RESUME_UPLOAD_MAX_BYTES`, B6) and the 50-resume cap
  2. magic bytes (`lib/import/sniff.ts`; old `.doc` and images get their own message)
  3. PDF ≤ 5 pages; DOCX through `checkDocxZip` (`lib/import/zip-guard.ts`), which inflates every entry with a hard output cap before mammoth sees it (zip bombs); a 10 s extraction timeout
  4. `looksScanned` (shared) → "This looks like a scanned resume…", no quota
  5. `redactContacts` → `runAi(resumeImportTask)` → post-process `finishImport` (restore contacts, `groundDraft`, `draftToResume`, `importWarnings`); any failure refunds
  Keep that order when changing the route.
- **Privacy:** the file is read into memory and dropped; never write it (or its text) to disk, Storage or logs. Logs carry error codes only. Emails, phones and links become `[EMAIL_n]`/`[PHONE_n]`/`[LINK_n]` before the AI and are restored in code; the same value always gets the same placeholder.
- **Never invent, in code:** `groundDraft` (`packages/shared/src/import/ground.ts`) drops any value the original text doesn't support (every number; at least 80% of the words; date years); the dropped count goes to `ai_usage.dropped_suggestions`. The prompt says copy, don't rewrite; rewriting is the analysis step's job.
- **The result may be incomplete** (`ImportResult.resume` can fail `ResumeSchema`, e.g. an empty institution). The review screen (`components/import/import-review.tsx`) mounts the editor's forms inside `ValidateOnMountProvider`, which shows every invalid field at once. That's the one deliberate exception to "no errors on untouched fields"; never enable it in the editor. "Create resume" reads every form (registry), and `createImportedResume` re-validates the whole document and inserts a NEW row (B8). Cancel saves nothing.
- **sessionStorage** (`resumora:import:v1:<userId>`, this tab only) keeps the parsed result across a reload, because the import was already counted; it's cleared on create or cancel.
- **The parsers are server-only:** ESLint blocks `unpdf`, `mammoth` and `@/lib/import/*` in client code.
- **Fixtures are synthetic and generated in code** (`apps/web/test/fixtures/import/fixtures.ts`: a tiny PDF writer, a zip writer, `docx`). Never add a real person's resume to the repo; test real resumes through the app only.

## Resume templates (`packages/templates`)

- **One source of truth per template:** a template is a frozen **`TemplateSpec`** (`src/<id>/<id>-spec.ts`): typography, spacing, colors (`<NAME>_PAPER`), header style and section-heading style, with all lengths in **pt**. There is exactly **one layout**, `ResumeDocument` (`src/document.tsx`), which renders any spec through a tiny set of **primitives** (`Page`, `Box`, `Text`, `Span`, `Link`, `List`, `ListItem`; `src/primitives.ts`):
  - `src/dom.tsx` maps them to HTML with inline styles (pt × 4/3 = px; no Tailwind in the package). `ResumeTemplate` from `@resumora/templates` is the HTML entry: client- and server-safe, pure, no hooks. It renders one A4 page at 794×1123 px (`A4` in `src/page.ts`); the host scales it.
  - `src/pdf.tsx` maps them to react-pdf (`View`, `Text`, `Link`, A4 `Page`). `@resumora/templates/pdf` (`renderResumePdf`, `renderResumePdfChecked`) is **server only**; ESLint blocks importing it (or `@react-pdf/*`) outside `apps/web/app/api`.
  - So the preview and the PDF can't drift: same tree, same numbers. A unit test checks that both contain the same titles in the same order.
  - Use only the `Style` subset in `primitives.ts` (what both browser flexbox and react-pdf's Yoga support), and set `flexShrink`/`flexBasis` explicitly in rows (Yoga's defaults differ from the browser's).
- **Why not show the react-pdf output as the preview:** react-pdf in the browser is roughly 500 KB+ (yoga, fontkit, pdfkit), it re-renders the whole PDF on every change, and Android Chrome can't show a PDF inline. That's too heavy for the editor and the landing page.
- **Fonts** (`src/fonts.ts`, `RESUME_FONTS`; ids `RESUME_FONT_IDS` in shared): Plus Jakarta Sans (default), Arimo (Arial-compatible), Carlito (Calibri-compatible), Tinos (Times-compatible), Inter, Lato, Source Serif 4, all **SIL OFL 1.1**, each in `packages/templates/fonts/<dir>/` with its `OFL.txt`. Faces 400, 400 italic, 600, 700; a font without a 600 (Carlito, Tinos) maps 600 to its Bold file **in both renderers** (one face list).
  - **Built by `scripts/build-resume-fonts.py`** from the google/fonts files (output committed; the script documents how each file was derived): fonts without a Reserved Font Name are instanced (variable → static) and subset to Latin + ₹, and the browser gets **WOFF2 made from the same subset TTFs** (`apps/web/public/resume-fonts/<dir>/`, with `OFL.txt`). **Lato and Carlito have a Reserved Font Name**, so they ship **unmodified** (upstream TTFs, byte for byte, to the PDF and the browser): never subset, convert or rename them.
  - **PDF:** `registerResumeFont(id)` registers only the font a resume uses, the first time (lazy; tested).
  - **Preview:** `useResumeFont(id)` (`components/resume/resume-font.ts`) adds that font's `@font-face` rules (`fontFaceCss`, unique family "Resumora <Label>" so a locally installed copy is never used) on first use and reports `ready` once its faces loaded. Plus Jakarta Sans is the app's own `next/font/google` (widths measured identical, 0.00%).
  - **Parity:** 3 templates × 7 fonts × 4 style sets × 3 resumes, measured in Chrome: 252/252 PDFs follow Chrome's breaks without overflow. `fontDir()` finds the folder from the source file or `process.cwd()`; `outputFileTracingIncludes` in `next.config.ts` ships it with the route, and the `/*turbopackIgnore: true*/` comments stop Next from tracing the whole project. Known limit: no Devanagari or other non-Latin glyphs yet.
- **PDF route:** `GET /api/resume/[id]/pdf` calls `getCurrentUser()`, then `getResume()` (404 for a missing or foreign id), validates with `ResumeSchema` (422 with a plain message if that fails), renders the template in `meta.templateId` with `meta.style` through `renderResumePdfChecked` (with `?breaks=` from `parsePageBreaks`: malformed or out-of-range breaks are ignored, and so are breaks that **overflow** in react-pdf, see "Pages") and returns `<Name>_Resume.pdf` (`pdfFileName()` in shared) with `Cache-Control: private, no-store` and `X-Resume-Placeholders` (the count of "[X]"-style blanks left). Downloads are free (no credits).
- **ATS rules (tested in `templates.test.tsx` for every template):** the PDF's extracted text contains the name, email and every section title. Heading letter-spacing stays **≤ 8% of the font size**, because wider tracking makes extractors read "S U M M A R Y". Hyphenation is off, so words stay whole.
- **Template ids:** `TEMPLATE_IDS`/`TemplateIdSchema` live in `@resumora/shared` (`meta.templateId`, default `"classic"`). `saveResumeData` also writes the `template_id` column from `data.meta.templateId`; the JSON stays the source of truth.
- **Logic vs markup:** formatting logic (dates, scores, section order, empty checks, display URLs) lives in `@resumora/shared` (`format/resume-format.ts`), where the PDF renderer and the mobile app can reuse it. Only markup lives in `packages/templates`.
- **Section rendering:** sections render in `meta.sectionOrder` through `orderedSections()`, which skips empty, unknown and duplicate keys.
- **ATS-friendly layout:** a single column, real text, standard section titles and real links, with no tables, icons or columns.
- **Style settings** (`meta.style`, `ResumeStyleSchema` in `packages/shared/src/schemas/style.ts`; every field optional, missing = the template's value): `font`, `bodySize` / `headingSize` / `lineSpacing` / `sectionSpacing` (integer % of the template's; limits in `STYLE_LIMITS`), `marginX` / `marginY` (inches, 0.3–1.0), `accent` (`ACCENT_IDS`), `dateFormat` (`short` "Aug 2024", `numeric` "08/2024", `year` "2024", through `formatDateRange(…, format)`), `headerAlign` (`left` | `center`: name, headline and contact line; the spec's `header.align`, `left` in all three templates; `textAlign` on the name and headline, `justifyContent: "center"` on the contact row, the same in both renderers; tested by PDF text positions). No schema version bump (optional field).
  - **`resolveSpec(base, style)`** (`src/style.ts`) returns a new frozen spec; **`getResumeSpec(resume, templateId?)`** is what every renderer and `pageCapacity` use (never the bare template spec for a resume). Floors: body ≥ 8pt (`MIN_BODY_PT`; Compact's 8pt stays 8pt at 90%), line height ≥ 1.2; heading letter-spacing scales with the heading size (≤ 8%, tested at every extreme); section spacing scales the section and entry gaps, not the gaps inside an entry.
  - **Accent** (`ACCENT_COLORS`, frozen, includes Charcoal for black/dark grey): section titles, rules, links and Modern's band only; **body and muted text never change** (ATS, print). `pnpm design:contrast` checks every accent on every paper, on `--preview-mark`, and white band text on it.
  - **AI and import never touch style:** edit targets are content sections only (`EditTargetSchema` rejects `meta`), `applyResumeEdits` never changes `meta`, `slimResumeForAi` never sends `meta`, and `draftToResume` builds `meta` without `style` (tests in `schemas/style.test.ts`).
  - **`layoutKey(resume)`** (`hashResumeLayout(resume, LAYOUT_VERSION)` in shared): the key that decides whether measured page breaks still apply (content + template + section order + style + layout version). **Bump `LAYOUT_VERSION`** (`src/style.ts`) when a layout change makes blocks a different height. `hashResumeContent` (analysis "outdated") still ignores `meta`, so style changes never outdate an analysis.
- **Pages (multi-page resumes):** the preview and the PDF break pages in the same places.
  - **Overflow guard** (`renderResumePdfChecked`): breaks from outside the process (the editor's download; stored breaks later) are honoured only if the PDF comes out with exactly breaks + 1 pages (`pdfPageCount`). Otherwise (breaks measured by Safari or Firefox can cram more onto a page than react-pdf fits, or leave too much for a later page) the result is discarded and react-pdf breaks the pages itself. The route logs only the page count when that happens. Tested with crammed breaks in every template.
  - **Blocks:** `ResumeDocument` builds the resume as a list of unbreakable **blocks** (`resumeBlocks`): the header; an entry's **head** (title and date line, details, description and its **first** bullet); each later bullet; a project's links; each skills line; the summary; languages. A **section heading is drawn inside its section's first block**, so it can never end a page; long bullet lists split between bullets. Blocks render inside transparent wrappers (section, entry, bullet list) that carry `data-target` only. In the PDF every block is `wrap={false}`.
  - **No block is taller than a page** (react-pdf can't split an unbreakable block; it would run past the margin). The schema's field limits bound every block (the largest, an entry head, is ~15 lines), except lists it doesn't cap: Compact's inline skills paragraph and the languages line split into blocks of at most `MAX_BLOCK_CHARS` (700) between items, so a real resume stays one block. Tested with maximal content (14 skill groups × 25, 200 languages) in every template: no react-pdf overflow warning, all text inside the margins. `paginate` still gives an oversized block a page of its own (no empty page, no loop).
  - **Breaks from a request are untrusted:** `parsePageBreaks` accepts only strictly increasing positive integers (≤ 4 digits, at most `MAX_PAGE_BREAKS` = 50), and the renderer (`splitPages`) also requires each to be below the block count; anything else falls back to react-pdf's own breaking (tested with out-of-range, unordered, repeated, fractional, negative and NaN breaks).
  - **Spacing is each block's top margin only** (`gap`; wrappers have no margin, padding or `rowGap` of their own, except a wrapper taking its first block's gap). react-pdf keeps a moved block's top margin at the top of the next page (and drops flex `rowGap`), so the preview keeps it too. A wrapper's first child is never another wrapper: react-pdf would squeeze such a wrapper onto a full page with overlapping text, so `renderBlocks` adds an empty first sibling (tested).
  - **The preview** (HTML) marks blocks with `data-block` (index) and `data-gap` (pt); `measureBlocks(root)` reads them (each page divided by its own scale; null until every page is laid out) and `paginate(sizes, pageCapacity(spec))` (pure, `src/page.ts`) gives the **breaks**: the indexes of the blocks that start pages 2, 3, … `pageCapacity` = A4 height − both margins − `pageSlack` (one body line).
  - **The PDF** with breaks (the editor's download) renders one react-pdf `Page` per preview page: the same per-page tree as the preview. Stress test: 120 random resumes × templates, 120/120 identical, never an overflow: react-pdf's line breaker (Knuth-Plass, may tighten word spacing) sets text in the same or fewer lines than Chrome, and the slack absorbs the rest. Without breaks (dashboard download, invalid breaks) it renders one flowing `Page` with the slack added to its bottom padding: same rules, but 14/120 two-page resumes put one block more on page 1 than the preview would. **Known limit**; the content is never lost or overlapping.
  - `ResumeTemplate` stays pure: `breaks` splits it into pages (`data-page` on each `article`), `page` renders one, `frame(node, index, count)` wraps each (the editor's card and label). Without breaks it's one page that grows (thumbnails, landing).
  - **Tests** (`pagination.test.tsx`, fixtures in `src/test-fixtures.ts`: fictional 1-, 2- and 3-page resumes): `paginate` rules; break parsing; per template: page counts 1/2/3, no page ends with a heading (also over 24 summary lengths), every entry's title is on the page of its first bullet, all text inside the margins, no overlapping bullets, breaks followed exactly, bad breaks ignored; HTML: blocks numbered once in order, heading and first bullet inside their blocks. E2E `e2e/pages.spec.ts`: a pasted 2-page resume shows two A4 pages and downloads as a 2-page PDF starting each page where the preview does.
- **`embedded` prop:** `embedded` renders the name as a `<p>`, section titles as `<h3>` and links as plain text (a click must not leave the editor), keeping the host page's heading outline. Without it the HTML uses `<h1>`/`<h2>` and `<a>`. `templateId` overrides `meta.templateId` (thumbnails, landing switcher).
- **Adding a template:**
  1. add the id to `TEMPLATE_IDS` in `packages/shared/src/schemas/resume.ts`
  2. create `src/<id>/<id>-spec.ts` with a frozen `<NAME>_PAPER` and `<NAME>_SPEC` (`Object.freeze<TemplateSpec>(…)`)
  3. add it to `TEMPLATES` and the static switch in `getTemplateSpec` (`src/templates.ts`)
  4. if the design needs something the spec can't express, add a spec option and handle it in `ResumeDocument`, never a second layout
  5. `pnpm test` (HTML + PDF per template) and `pnpm design:contrast` (its paper colors, plus `bandInk` on `band` for a header band) cover it automatically

## AI and usage (`packages/ai`, `apps/web/lib/ai/`)

- **One way to call a model:** `runAi(task, input)` (`lib/ai/run.ts`, or `runAiAction` for Server Actions), which wraps `runMeteredTask` from `@resumora/ai`:
  1. kill switch (`AI_ENABLED`) and misconfiguration: fail **before** reserving, so no usage row is written
  2. `reserve_usage` (atomic): plan quota → top-up credits → daily limits → global daily cap; refused → `QuotaError`
  3. `generateStructured`: Groq main model; on a provider error (HTTP, rate limit, timeout) one call to the Groq fallback (Gemini only if `GEMINI_ENABLED`); on invalid output (including Groq's own `json_validate_failed` 400) one repair call to the same model. So at most one call per model plus one repair: a repair that hits a 429 still gets the fallback. All models rate limited → `rate_limited` ("busy, try again in a minute")
  4. success → `complete_usage` (provider, model, tokens, latency); any failure → `refund_usage` (at most once), then rethrow
- **Change proposals and never-invent** (`packages/shared/src/edits/`): AI edits are `ResumeEdit`s (`replace` / `add` / `remove`) targeting section + item id + field + list position, with the expected current text (`before`). Only fields in `EDITABLE_FIELDS` can change (never names, organizations, roles, dates, degrees, scores, contact details or links). `checkNeverInvent` rejects new numbers, dates, metrics, organization/degree/tool look-alikes and `FACT_TERMS` (skills, degrees, employers) that aren't in the resume; placeholders like `[X]%` are allowed. Every AI feature that proposes edits must run its output through the same post-filter before showing it. Extend `FACT_TERMS` (`lexicon.ts`) when evals show an invented term slipping through. Each rejection records which sub-check fired (`NEVER_INVENT_CHECKS`: `number`, `techShape`, `acronym`, `properNoun`, `factTerm`, `skillNotInResume`; shape rules run before the lexicon, so `factTerm` counts what only `FACT_TERMS` catches), stored as counts in `analysis.neverInventChecks`.
- **No unverifiable praise** (`edits/unverified-claims.ts`, `checkUnverifiedClaims`): a proposal is rejected when its new text adds a `PRAISE_TERMS` phrase (`lexicon.ts`: "proven", "expert", "extensive experience", "high-traffic", "large-scale", "industry-leading", "significantly", …) that the resume doesn't already use; hyphens and spaces match alike. Describe only what the resume states ("about 300 orders a day", not "high-traffic"). Extend `PRAISE_TERMS` when evals show puffery slipping through.
- **Never-drop** (`edits/never-drop.ts`, `checkNeverDrop`): the mirror rule. A proposal is rejected when a term of its `before` text no longer appears anywhere in the same entry (item, Basics or summary) after the change: numbers, `FACT_TERMS`, `CONCEPT_TERMS` (engineering claims like "component architecture", "reusable", "scalable"), the resume's own skills, tech stacks and organizations, and proper-noun / acronym / tech-shaped tokens ("HTML5/CSS3" counts as both). Replacing named technologies with "modern UI frameworks" fails it. Moving a term to another bullet of the same item passes. Extend `CONCEPT_TERMS` when evals show specifics being generalized away.
- **Drop reasons** (`DROP_REASONS` in shared: `neverInventNumber`, `neverInventTerm`, `unverifiedClaim`, `neverDrop`, `invalidTarget`, `duplicate`; a missing count parses as 0, so older stored analyses still read): `filterSuggestions` returns counts per reason, checked in that order, with `duplicate` last. `runResumeAnalysis` adds the model's invalid proposals to `invalidTarget`, logs the counts (`console.info`) and stores them in `analysis.dropReasons`. The total still goes to `ai_usage.dropped_suggestions`. Counts only, never content.
- **Invalid targets** (`edits/diagnose.ts`): `invalidTarget` drops are split by why, as counts in `analysis.invalidTargets` and the log: `sectionNotEditable`, `fieldNotEditable`, `itemNotFound`, `indexOutOfRange`, `beforeMismatch`, `alreadyApplied`, `invalidShape` (not a valid edit as returned, or beyond the limit of 8), `invalidResult`. `diagnoseSectionField` runs in `fromWire`; `diagnoseEdit` in `filterSuggestions`.
- **Item repair** (`resolveEditItem`, run first in `filterSuggestions`): an item id on Basics or the summary is dropped (they have no items); a missing or unknown list-item id is repaired only when `before` matches that field in exactly **one** item (and the list position is taken from the match). Never a guess: no match or several matches stay invalid. Measured on 3 + 3 real Groq runs (same synthetic resume): invalid targets went from 5 (3 item not found, 1 before mismatch, 1 field) to 1, so the model still copies `before` (server-filled `before` was not needed: mismatches didn't dominate).
- **`postProcess`** (`runMeteredTask` / `runAi(task, input, { postProcess })`): runs after validation and before `complete`; its `droppedSuggestions` count goes to `ai_usage.dropped_suggestions`. A throw refunds.
- **Cancel and progress:** `runAi(task, input, { signal, onProgress })`. An abort stops the model call at once (no fallback, no repair) and refunds with code **`cancelled`**, which costs no monthly quota but **counts toward the per-user daily cap** (`reserve_usage`, migration `*_cancel_counts_daily.sql`), so start/cancel loops are bounded. Once the model has answered, the call completes and counts even if the signal aborts later. `onProgress` reports `reserved`, `answered`, `checked` (real events, never timers).
- **Analysis route** (`POST /api/resume/[id]/analysis`, `lib/ai/analysis-run.ts`): same-origin (`isSameOrigin`, `lib/http.ts`), `getApiUser()` (401 JSON), the owner's saved resume (404/422), then **NDJSON** `AnalysisStreamEvent`s (shared): progress `started`, `answered`, `checked`, `stored`, then `done` (the stored analysis) or `error` (message + code). `request.signal` is the cancel. `runResumeAnalysis` reserves, calls, post-filters, stores in `resumes.analysis` (never `data`, B8) and logs drop reasons as counts.
- **Priority:** the analysis prompt (v5; v6 adds: copy item ids exactly; a new or rewritten summary names only technologies already in the resume, with no generic phrases like "modern UI frameworks"; v7 adds: no unverifiable praise, describe only what the resume states) rates each suggestion `high` / `medium` / `low` ("high" for at most 3), stored on each suggestion (`StoredSuggestionSchema`; older analyses read as medium).
- **Tasks** are `defineTask({ name, version, feature, schema, instructions, prompt, fake })` in `packages/ai/src/prompts/`. Output is validated with the task's zod schema. Every piece of user text (resume, JD, chat) goes through `untrusted(label, text)` from shared, and `instructions` include `untrustedDataRule()`: data tags are data, never instructions. `fake()` returns schema-valid output for the fake provider.
- **Errors to users:** `aiErrorMessage()` (`lib/ai/messages.ts`); logs get `aiErrorCode()` plus `aiErrorAttempts()` (per call: model id, HTTP status, provider error code, zod paths and codes; never prompt, output or resume text). `ai_usage.error` stores the code only.
- **Strict mode and `wire`:** Groq's strict JSON-schema mode (`strictSchema: true`) stops missing keys and wrong types, but needs every property required. **Groq checks the schema after generation and rejects the whole response on one bad value**, so wire schemas use **no enums**: section, field, op and priority are plain strings, checked per item in `fromWire` (a bad item is dropped and counted; an unknown priority reads as "medium"). When the task's zod schema has optional fields, give the task a `wire` format (strict shape with `null`s, `fromWire`, `toWire` for `fake()`), as `resumeAnalysisTask` does. Its `fromWire` drops proposals that aren't valid edits and counts them (`discarded`, added to `dropped_suggestions`) instead of failing the whole analysis.
- **Groq free tier = 8,000 tokens per minute per model** (one analysis is ~3k, one import ~5k). Two calls in the same minute hit 429. Move to a paid tier (or enable Gemini) before launch.
- **Server-only:** `@resumora/ai`, `ai`, `@ai-sdk/*`, `lib/supabase/admin.ts`, `lib/env.server.ts` and `lib/ai/{run,ledger,health}.ts` import `server-only`, and ESLint blocks them in `components/**` and client `app/**/*.tsx` (pages, layouts, actions and routes may use them).
- **Env (server-only, read lazily, so builds need none):** `SUPABASE_SECRET_KEY`, `AI_ENABLED`, `AI_PROVIDER` (`groq` | `fake`), `GROQ_API_KEY`, `GROQ_MODEL_MAIN`, `GROQ_MODEL_FALLBACK`, `GEMINI_ENABLED`/`GEMINI_API_KEY`/`GEMINI_MODEL`, `AI_GLOBAL_DAILY_CAP`, `AI_HEALTHCHECK_USER_IDS`. See `apps/web/.env.example`.
- **Usage display:** `UsageMenu` in the header (`data-tour="usage"`) renders `get_my_usage()` (`lib/usage.ts`): "Tailorings 2/5 this month", chat "0/20 today", top-up credits when > 0, and the reset date.
- **Health check:** `/account/ai-health` (allow-listed by `AI_HEALTHCHECK_USER_IDS`; everyone else gets the not-found page) runs the real path once, and "Test fallback model" forces the main model to fail (no request) so the fallback answers. It's metered as `health_check`: daily and global caps only.

## Testing and CI

- **Unit tests (Vitest):** `*.test.ts(x)` next to the code, in each package, run by `pnpm test` (turbo `test` task). Web tests run in a Node environment, for pure modules only (no DOM). Every bug fix to a pure function gets a test that fails without the fix: `lib/redirect.test.ts` keeps the open-redirect bypasses (S1).
- **E2E (Playwright, `apps/web/e2e/`):**
  - runs `next build && next start` on **port 3100**, using the **installed Chrome** (`channel: "chrome"`), so it never clashes with `pnpm dev` on 3000
  - credentials come from `apps/web/.env.test.local` (gitignored; template `.env.test.example`) and must belong to a **dedicated, confirmed test account**, because the clean-up hook deletes all of its resumes
  - without credentials the signed-in flow is skipped
  - E2E runs locally only, not in CI yet
- **Every e2e test fails on runtime errors:** the auto fixture in `e2e/fixtures.ts` fails the test on any `console.error`, uncaught page error or 5xx from our own server. For a page you expect to 404, use `expectNotFound(page, path)`; for one deliberate 4xx API reply (e.g. the import route refusing a scanned PDF), `expectClientError(status, path)`, which ignores only that status for that path. A signed-in page that calls `notFound()` inside `<Suspense>` keeps status 200 (Next has already started streaming; it adds `noindex`), so use `expectStreamedNotFound(page, path, heading)` for those. **Don't weaken this guard**; it exists because errors like "called a client function from the server" pass typecheck and build.
- **E2E selectors:** use roles and labels (`getByRole`, `getByLabel`). Because all editor section forms stay mounted, read fields through the `field(page, label)` helper (visible only).
- **CI** (`.github/workflows/ci.yml`): on every push and PR it runs install, typecheck, lint, unit tests, build, `check:bundle` and the contrast check. CI uses **dummy `NEXT_PUBLIC_*` values** (the build never calls Supabase), leaves every AI variable unset (AI off; unit tests use the fake provider) and needs no secrets. Keep it that way.
- **Database tests** (`packages/db-tests`, CI job `db`, **CI only**): the GitHub Actions runner starts a throwaway Supabase in Docker with all migrations, then `pnpm test:db` checks quotas, concurrent reservations, refund-once, India-midnight resets, the global cap, consent and that signed-in users can't call the server-only functions or write credits/`ai_usage`. They refuse to run against anything but localhost. Each test uses its own far-future day via `p_now`.
- **E2E runs against the remote project**, so a migration the app depends on must be applied (see "Database and migrations") before running it. 
- **E2E never calls Groq or Gemini:** `playwright.config.ts` passes `E2E_AI_ENV` (`AI_ENABLED=true`, `AI_PROVIDER=fake`, empty `GROQ_API_KEY`, Gemini off) to the test server, which overrides `.env.local`. The config refuses to run if the shell or `.env.test.local` sets one of them to anything else, and it never reuses a server it didn't start (`reuseExistingServer: false`). `.env.test.example` lists the same values. Don't weaken this.

## Production-only bugs: lessons kept

Both bugs below passed typecheck, lint, unit tests and the build, and broke only in a browser. The e2e run against a **production** build caught them.

- **Freeze module-level object constants that are read property-by-property AND used as a whole.**
  - **What happened:** the minifier split `const CLASSIC_PAPER = { … }` into separate variables, because most code only read its properties. It then inlined `getTemplatePaper()` as a bare `CLASSIC_PAPER` reference to the object it had removed, so the browser threw "ReferenceError: CLASSIC_PAPER is not defined" and the editor crashed.
  - **Rule:** wrap such objects in `Object.freeze({ … })`, which the minifier can't split. That applies to template palettes and any token or config object that is returned or passed as a whole.
  - **Guard:** `pnpm check:bundle` (`scripts/check-bundle.mjs`, also in CI) fails if a distinctive constant name (`UPPER_SNAKE` or camelCase) survives in built chunks (verified: it exits 1 against the original, unfrozen code).
  - **When debugging:** if a production bug persists, delete `apps/web/.next/cache/turbopack` before concluding a fix doesn't work.
- **List sections use react-hook-form `mode: "onBlur"`, never `"onTouched"`.**
  - **What happened:** with any mode other than `"onSubmit"` or `"onBlur"`, react-hook-form validates the **whole field array** after append, move or remove. A just-added empty entry showed "This field is required" before the user had typed anything. When the first field lost focus, that stale error vanished, and the layout jumped up 28px between mouse-down and mouse-up, so **the click on the next button was lost**. Real users hit this, not just tests.
  - **Rule:** fields show errors after blur and re-validate as you type **only while they show an error** (`useRevalidateWhileInvalid`). Never display validation errors on fields the user hasn't touched yet.
  - **Watch for:** anything that changes height when a field loses focus (errors, hints, badges) can swallow the next click. Reproduce click bugs with a real mouse (`page.mouse.down/up`), not `dispatchEvent`.
- **E2E helpers wait for streamed UI:** the dashboard and onboarding modal stream in after navigation. Wait for "modal **or** heading" (`skipTourIfShown`) instead of a fixed timeout. While a modal is open it hides the rest of the page from `getByRole`.

## Security notes

- **Open redirects:** every user-supplied `next` goes through `safeNextPath()`. It rejects control characters and backslashes (browsers strip tab/CR/LF, which turns "/	/evil.com" into "//evil.com") and requires the path to stay on the same origin.
- **Security headers** are set in `next.config.ts`: no framing (`X-Frame-Options: DENY` + `frame-ancestors 'none'`), `nosniff`, a referrer policy and a permissions policy. A full script CSP with nonces is still to do.
- **Database limits** (migration `*_limits_and_hardening.sql`): `resumes.data` is capped at 256 KB of JSON, there are at most 50 resumes per user (trigger), and `profiles.full_name`/`college` are capped at 100/150 characters. RLS limits users to their own rows, but those rows can also be written directly with the public key, so the database must bound what's stored.
- **Auth errors:** sign-up errors are mapped to generic messages (`signUpErrorMessage`), so the form doesn't reveal whether an email has an account. Never return raw Supabase error text to users.
- **Passwords:** the app requires 8+ characters, and so must the Supabase project (Authentication → Passwords). Keep `supabase/config.jsonc` in step for local development.
- **Known limit:** `getCurrentUser()` uses `getClaims()`, which checks the token's signature but not whether the session was revoked, so a session logged out elsewhere stays valid until its token expires (≤ 1h). Use `getUser()` where that matters (e.g. future payments).

## Design rules

The design system lives in `docs/design-system/`: `MASTER.md` covers style and rules, `tokens.md` the values and contrast ratios, and `pages/*.md` page-specific overrides (a page file overrides MASTER). Read them before building UI. Style: **Friendly Minimal**, professional and trustworthy but warm, mobile-first, with light theme now and dark tokens ready (the `.dark` class).

- **Exception: generated images.** `app/opengraph-image.tsx` (`next/og`) can't read CSS variables, so its colors mirror the tokens in one `TOKENS` object; keep them in sync.
- **Exception: resume paper colors.** Templates define their own paper colors (`<NAME>_PAPER` in each template spec), because the printed page must look the same in dark mode and in the PDF. `pnpm design:contrast` checks them.
- **Tokens only.** Use the semantic utilities (`bg-primary`, `text-muted-foreground`, `bg-highlight`, `text-success`, `border-input`, `shadow-sm`, `rounded-xl`, …). Never raw hex, `rgb()`, or Tailwind palette classes (`bg-blue-600`, `text-zinc-500`) in components. Token values live only in `apps/web/app/globals.css`.
- **New colors:** add the token in both `:root` and `.dark`, add the pair to `scripts/check-contrast.py`, run `pnpm design:contrast` (WCAG AA: text at least 4.5:1, UI borders and focus at least 3:1), and record it in `tokens.md`. For hover states use a `*-hover` token, not opacity.
- **Fonts:** Plus Jakarta Sans through `next/font` (`--font-jakarta`), mapped to `--font-sans` and `--font-heading`. Headings use `font-heading` and 700 weight. Never point a font token at itself.
- **Layout:** wrap pages in `PageContainer` and start each one with a `PageHeader` (exactly one `h1` per page, headings in order). Signed-in pages go under `app/(app)/` (sticky `AppHeader` with the AI usage menu and user menu); public pages use `MarketingHeader` and must stay static (no session read).
- **States:** use `EmptyState` for no data, a `Skeleton` shaped like the content inside `<Suspense>` for loading, `toast` from `sonner` for action results (with inline error text as the fallback), and `AlertDialog` for destructive confirmations.
- **One primary CTA per screen.** Secondary actions are `outline` or `ghost`; destructive actions are `destructive` and set apart from the rest.
- **Touch and focus:** tap targets at least 44px on mobile (button, input and menu sizes already do this; don't override with smaller heights) and at least 8px apart. Never remove focus rings. Icon-only buttons need `aria-label`, and decorative icons get `aria-hidden`.
- **Forms:** use `Field` and `PasswordField` from `components/auth`: a visible label, a `hint` for constraints, and the error below the field linked through `aria-describedby`.
- **Icons:** Lucide only, with no emoji.
- **Motion:** only `components/motion/*` (`FadeIn`, `Reveal`, `StaggerList`/`StaggerItem`, `HoverLift`, `MotionLink`) with the tokens in `components/motion/tokens.ts`.
  - Animate transform and opacity only, keep each animation at or under about 400ms, and use at most 1–2 animated elements per view.
  - `MotionProvider` (`reducedMotion="user"`) plus the CSS rule in `globals.css` handle reduced motion. Looping or auto-moving things (the hero glow, the marquee) must also check `useReducedMotion()` and go static.
  - Never hide the landing hero headline behind an animation.
  - Dialogs and menus keep their CSS `data-open`/`data-closed` transitions.
- **Landing page** (`app/(marketing)/`, `components/landing/`): see `docs/design-system/pages/landing.md`.
  - The hero tool card never uploads or stores what users type. Only `intent`/`source` travel in URLs, validated with `parseLandingChoice` from `@resumora/shared`.
  - `proxy.ts` and the sign-up action carry that choice to `/dashboard`, where `IntentBanner` picks it up.
- **Social proof** is behind `NEXT_PUBLIC_SHOW_SOCIAL_PROOF` (default `false`) and the data in `lib/marketing/social-proof.ts` (zod-validated, empty). **Never add placeholder or invented stats or testimonials.** Only real, verifiable numbers, and quotes given with consent.
- **Tours** (`components/onboarding/`): `guided-tour.tsx` holds the shared `Spotlight` (popover below, above or beside the target; a bottom sheet on phones) and the "seen" helpers.
  - The dashboard `OnboardingTour` targets `data-tour="new-resume" | "usage" | "resume-menu" | "account-menu"`; the workspace tour targets `ats-score`, `suggestion-card`, `fix-with-ai`, `draft-toolbar`, `preview-tools`, `download`. Keep those attributes when refactoring.
  - a step whose target is missing or not visible is skipped
  - "seen" is stored per user in `localStorage` (`resumora:tour:v2:<userId>`, `resumora:tour:analysis:v1:<userId>`); bump the version to show a changed tour again
- **Legal pages** (`/privacy`, `/terms`, `/refund-policy`, `/contact`) are `noindex` placeholders and must be replaced before launch or taking payments.
- **Shared component changes:** shadcn components in `components/ui/` are ours to edit, but keep them on tokens. After adding a new one with `shadcn add`, check it for hard-coded colors, 50%-alpha focus rings and sub-44px mobile sizes.
- **Before finishing UI work:** run `pnpm design:contrast` and grep `apps/web/app` and `apps/web/components` for hex or palette color classes. Also check at 375px width (no horizontal scroll), with the keyboard only, and with reduced motion on.

## Database and migrations

The Supabase CLI is a root dev dependency, so run it as `pnpm exec supabase …`. Migrations in `supabase/migrations/` are the only source of truth for the schema. Never change the schema in the Supabase dashboard.

Tables:
- `profiles`: one row per auth user, created by the `handle_new_user` trigger on `auth.users`. Users can select it and update only `full_name`, `college` and `graduation_year` (column-level grants). `plan_id` (default `'free'`), `credits` (top-up balance, default 0) and `consent_version`/`consented_at` are not user-writable. There are no insert or delete policies; rows are removed by the cascade from `auth.users`.
- `resumes`: `data jsonb` holds a `ResumeSchema` document. RLS restricts every operation to `user_id = auth.uid()`.
- `plans`: quota limits per plan (monthly tailorings, analyses, cover letters, imports; daily chat messages; a per-user daily cap across all AI calls). Readable by signed-in users, written by migrations only.
- `ai_usage`: one row per AI call (`feature`, `status` pending/succeeded/failed/refunded, `source` plan/topup/unmetered, India-time `period_month`/`period_day`, provider, model, tokens, latency, error code). **No prompt or output text.** Users can select their own rows; nobody but the server functions writes them.
- `feedback` ("Report a bug", migration `*_feedback.sql`): `message` (5–2000 characters), `page_path` (a path, ≤300), `user_id` (defaults to `auth.uid()`). Signed-in users can only **insert** their own rows (column grants on `message`, `page_path`); nobody but the service role reads, updates or deletes. A `security definer` before-insert trigger allows 20 rows per user per India day.
- All tables have RLS enabled and an `updated_at` trigger (`set_updated_at`) where they have `updated_at`.

**Usage functions** (migration `*_ai_plans_and_usage.sql`):
- `reserve_usage`, `complete_usage`, `refund_usage` are `security definer` and executable **only by `service_role`** (the secret key, via `lib/supabase/admin.ts`). `reserve_usage` locks the profile row (`for update`), so concurrent reservations for one user are serialized, and takes an advisory lock for the global count. Rows count while `succeeded`, or `pending` for under 15 minutes; older pending rows become `failed` and return their top-up credit. `refund_usage` only moves `pending` → `refunded`, so it works once.
- Months and days are India time: `ist_month_start()` / `ist_day()` in SQL, `istMonthStart()` / `istDay()` in shared. No cron job resets anything; counts are per period.
- `get_my_usage()` (security invoker) and `record_consent()` (security definer, own row only) are callable by signed-in users.
- **Global daily cap exemptions** (migration `*_resume_analysis.sql`): `reserve_usage(…, p_counts_toward_global)` is false for fake-provider calls (the app passes it from `AI_PROVIDER=fake`), and plans with `counts_toward_global = false` are exempt too. Exempt calls neither count toward nor are blocked by the global cap; `ai_usage.counts_toward_global` records which.
- **`internal` plan:** high limits, exempt from the global cap, **never assigned at sign-up**. Only the dedicated e2e account is on it; it was moved by a one-off SQL update whose email came from `.env.test.local` via a shell variable. Never write that email into a file, migration, commit or log.
- **`resumes` metadata columns:** `analysis` (≤ 64 KB, `StoredAnalysisSchema`), `analysis_hash`, `analyzed_at`, and `ats_score` (0–100). Not resume content: `data` stays the source of truth.
- **`resumes.updated_at`** means "the resume last changed": its trigger fires only when `data`, `title` or `template_id` differ (`is distinct from`; migration `*_resumes_updated_at_content_only.sql`). Writing metadata columns (`analysis*`, `ats_score`) or re-saving identical data doesn't bump it, so the dashboard order and "Updated" time stay put. A new metadata column needs nothing; a new content column must be added to that trigger's `when` clause.
- `p_now` on `reserve_usage`/`get_my_usage` exists for the India-midnight tests; the app never passes it.

**Credits** (`profiles.credits`, the top-up balance) can't be written by users. Only `reserve_usage`/`refund_usage` or other trusted server code (service role) change them. Never grant `authenticated` write access to `credits`, `plan_id` or the consent columns, and never add insert or delete policies on `profiles`: deleting and re-inserting a profile would reset them.

**No local Docker on this machine.** It's an office laptop: never run Docker, `supabase start`, `supabase db reset`, `pnpm test:db` or any other local-stack command here. Database tests run only in CI (the GitHub Actions `db` job, which starts its own throwaway stack).

Workflow for a schema change:
1. `pnpm exec supabase migration new <snake_case_name>` creates a timestamped file. Write plain SQL in it. Never edit a migration that has already been applied to the remote project; add a new one instead.
2. For every new table: enable RLS, add policies `to authenticated` using `(select auth.uid())`, `revoke all … from anon, authenticated`, then grant only what's needed (column-level where it matters). Give functions `set search_path = ''` and schema-qualified names; use `security definer` only when required.
3. Add or extend the tests in `packages/db-tests` for the new behaviour (quotas, grants, RLS, triggers).
4. **Let CI test it:** commit the migration and its db-tests and push them to a branch (or to `main`, only if no deployed code depends on the change yet: Vercel deploys `main` straight away, and code that reads a column that doesn't exist yet breaks production). Wait for the GitHub Actions `db` job to pass; it applies every migration from scratch and runs `pnpm test:db`.
   - Keep app code that needs the new schema out of that push: the generated types (step 6) only exist after the remote apply, so write that code afterwards.
5. Apply to the remote project, after showing the user the dry run and getting their go-ahead. In CLI v3, `db` commands target the **local** stack unless you pass `--remote`. The project is `resumora` (ref `abzowbryfyhowkxqfijm`, region ap-south-1):
   - `pnpm exec supabase link --project-ref abzowbryfyhowkxqfijm` (once per machine, after `supabase login`)
   - `pnpm exec supabase db push --remote --dry-run` shows what will be applied
   - `pnpm exec supabase db push --remote` applies it
   - `pnpm exec supabase migration list --remote` shows which migrations are applied on the remote
6. `pnpm db:types` regenerates `database.types.ts` from the remote (it writes the file only when generation succeeds). Commit it right after the remote apply, before or together with the app code that uses the new schema. `@resumora/shared` re-exports `Database`, `Tables`, `TablesInsert` and `TablesUpdate`. The generated types don't reflect column grants, so `TablesUpdate<"profiles">` still includes `credits`. The database rejects that write; don't try to work around it in app code.
7. If the change affects resume data, update `ResumeSchema` in the same PR. Postgres only checks that `data` is a JSON object; zod enforces the full shape.

Ad-hoc SQL against the remote project: `pnpm exec supabase db query --remote --read-only -f <file.sql>`. On Windows, pass multi-line SQL as a file, because the `supabase.cmd` shim rejects it as an argument. Queries run as a temporary login role, so `information_schema` hides objects that role can't access; use `pg_catalog` or `has_*_privilege()` to check grants.

## Deployment (Vercel)

- Production deploys from pushes to `main` (Vercel Git integration, Hobby plan).
- **Commit author email must belong to the GitHub account `kamabathulasaipavankumar`.** On Hobby, Vercel blocks a commit whose author it can't match ("Deployment Blocked"), and "Redeploy" of that commit asks for Pro. This repo sets it locally: `git config --local user.email "166119656+kamabathulasaipavankumar@users.noreply.github.com"`.
- To recover from a blocked deploy, push a new commit with the right author that **changes files in the app** (an empty commit is skipped as "no changes").

## Conventions

- The Next.js version is newer than most training data. Read `apps/web/AGENTS.md`, and check `node_modules/next/dist/docs/` before using Next.js APIs.
- Add new shared logic (schemas, pure helpers) to `packages/shared` when the future mobile app would also need it.
- Use shadcn/ui primitives and Tailwind theme tokens (`bg-background`, `text-muted-foreground`, …) rather than hard-coded colors.
