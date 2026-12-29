# JobTechUko UI audit · 29 December 2026

Baseline `main@9597cde`. **Make the next useful action obvious, especially when a student has unsaved work.** Start with save feedback, the inactive Chat path and the phone allowance label. Preserve explicit consent, user-reviewed suggestions, separate tailored copies, and the manual attachment reminder.

## Evidence and scope

- **V** means observed in local Chrome. I reviewed synthetic phone and desktop views plus tablet layouts. The temporary app used a local mock backend, precompiled project CSS and a cached font. Signed-in views are visual samples, not proof of real account or provider behaviour. Local tablet sampling was 768×800. No live student data.
- **S** means a source finding. Screenshot references are reproduction targets for the screens project. A filename does not imply a CI run passed. **Gap** denotes a state without a dedicated audit shot. Check the artifact against this inventory even when the workflow is green. Review screenshots are non-blocking.
- `apps/web/e2e/ui-audit.screens.spec.ts` writes `audit-<state>-<width>.png` to `test-results/screens` in the **tailor-screens** artifact. Widths 375×812 and 1280×800, with 768×1024 for the dashboard, Jobs and core workspace. Public long pages also have a `-full` suffix. Single-width controls are identified below. No images in Git.
- `pnpm design:contrast` passed 363 configured comparisons. Light foreground/background 17.06, muted foreground/card 7.58, primary foreground/primary 5.93, destructive/card 4.83 and ring/card 5.93 to 1. This tests tokens. Translucency, rasterised text, interaction states and contrast over imagery need separate inspection. The 44×44 CSS px target is a product goal. A smaller hit area alone does not establish a WCAG AA violation.

## Inventory and review

Paths are relative to `apps/web`. M, A and P abbreviate `app/(marketing)`, `app/(auth)` and `app/(app)`. C is `components`, E is `components/editor`, T is `components/editor/tailoring`. Routed screens use `page.tsx` under the indicated folder. Component names without extensions are .tsx unless stated otherwise. Shot names below omit the audit prefix and width. Files grouped with braces are siblings.

| Route or state | Screen and state owner | Shot keys and review |
|---|---|---|
| / | M/page.tsx, C/layout/{marketing-header,site-footer} | home. Clear primary signup action. Check the choice before continuing, U06. Gap for alternate landing choices. |
| /contact | M/contact | contact. Direct support address and a useful warning against sharing credentials. Keep the address selectable. |
| /privacy and /terms | M/{privacy,terms} | privacy, terms. Section hierarchy survives wrapping. Long scroll, U16. Preserve approved wording. |
| /refund-policy | M/refund-policy, C/layout/interim-legal-page | refund-policy. Explicit preparation state with a route home. Keep legal approval separate. |
| /login | A/login | login, google-{cancelled,unavailable,callback,network}. Good recovery affordance. Gap for pending, incorrect credentials, throttling and invalid confirmation. |
| /signup | A/signup | signup. Google note distinguishes consent paths. U07. Gap for invalid password, duplicate account and email confirmation. |
| /forgot-password | A/forgot-password | forgot-password, invalid-email, cooldown. Keep the non-enumerating response and countdown. Gap for resend-ready. |
| /reset-password | A/reset-password | reset, expired, mismatch. Clear next action for a missing link. Gap for verification, success and network failure. |
| /profile-unavailable | A/profile-unavailable | profile-unavailable. Retry competes with signing out, U08. |
| /dashboard | P/dashboard/{page,overview,intent-banner,resume-section,error} | dashboard, dashboard-{build,edit,optimize}, resumes, resume-list, resume-search. Search has a recovery path. Gap for skeleton, filter-specific empties, load more, base/copy caps and load failure. |
| /jobs | P/jobs/{page,tracker,job-form,tailor-dialog} | jobs, jobs-empty, jobs-no-results. Distinct reset vs create actions. Gap for flag-off, cap, concurrency conflict, missing link and failed fetch. |
| /resume/import | P/resume/import, C/import/{import-flow,import-upload,file-drop-zone,import-review} | import, import-invalid, import-paste, review, review-fallback. Clear privacy note. Gap for parsing, scanned document, allowance exhausted, offline and failed create. |
| /resume/[id] | P/resume/[id], E/{resume-editor,resume-preview-pane,section-registry,sections.ts} | editor, edit, analysis, tailoring, chat, templates. State details below. Gap for missing resume and inaccessible copy. |
| /resume/[id]/tailor | P/resume/[id]/tailor | Redirect to the base editor with job context. Same destination as tailoring. No independent canvas. |
| /account/ai-health | P/account/ai-health/{page,health-check-panel} | Gap. Restricted diagnostics, skeleton, 404, ready, running and outcome. Do not exercise the real-provider check for screenshots. |
| /auth/callback and POST /jobs/share | app/{auth/callback,jobs/share}/route.ts | Redirects land on auth, consent, dashboard or jobs-share. Gap for malformed, oversize and expired shares. No external OAuth or mobile share sheet in CI. |
| Unknown route, app crash, root crash | app/{not-found,error,global-error}.tsx | audit-not-found. Gap for error boundaries. Verify keyboard retry and route home after injected failure. |
| Non-page surfaces | app/manifest.ts, app/api/{import,tailor/match,tailor/proposals}/route.ts, app/api/resume/[id]/{analysis,pdf,application-email,cover-letter,cover-letter/pdf,cover-letter/docx}/route.ts | Install metadata, streamed progress and downloads surface through the UI below. Native install prompts and file viewers are out of browser capture scope. |

### Overlays, feedback and exceptional states

| Surface and state | Owner | Audit keys, checks and gaps |
|---|---|---|
| Shared modal, alert, popover, menu, toast | C/ui/{app-dialog,dialog,alert-dialog,popover,dropdown-menu,sonner} | Inspect openers and focus return in each consumer. Dialog body scrolls separately from actions. Native select menus depend on OS. |
| Consent, failed profile, sign out and deletion | C/consent/{consent-gate,consent-dialog}, C/layout/delete-account-dialog, C/landing/deletion-notice | consent, delete-account, deleted. Gap for acceptance failure and failed deletion. Keep account exit reachable. |
| Usage popover, account menu, Jobs link, dashboard search | C/layout/{app-header,usage-menu,user-menu,resume-search} | usage, account, resume-search. Gap for usage unavailable, exhausted or top-up credit. U03. |
| Welcome, dashboard walkthrough, workspace walkthrough | C/onboarding/{onboarding-tour,guided-tour,workspace-tour} | tour. Gap for individual spotlights and workspace steps. Keep Skip in reach, U09. |
| Create and card menus, inline title, download warning, delete confirmation and undo | P/dashboard/{new-resume-button,resume-card,pending-deletes,dismiss-getting-started}, C/resume/placeholder-download-dialog | new-menu, card-menu, rename, placeholder, delete, undo. Gap for restore, rename, duplicate, PDF pending/success/failure, hide failure and cap toasts. U13. |
| Tracker add/edit, insecure link, share, status history, More, delete, choose base | P/jobs/{job-form,tracker,tailor-dialog} | jobs-{add,http,share,edit,history,menu,delete,tailor}. Gap for clear applied date confirmation, invalid dates, no base, pending and stale revision. U10–11. |
| Import discard and detected style | C/import/import-review, E/template-picker | discard, review, review-fallback. Keep the fallback reason close to the template picker. |
| Workspace title, Download menu, phone More, report bug | E/workspace/workspace-top-bar, C/feedback/report-bug-dialog | download, overflow (375), bug, bug-required. Gap for editor rename, sending, confirmation and failure. No reports sent. |
| Form, collapsed entries, empty lists, reorder mode and phone dialog | E/{basics-form,section-nav,list-section,section-registry}, E/section-forms/* | editor (Basics), editor-{summary,education,experience,projects,skills,achievements,certifications,positions,extracurriculars,languages}, reorder (375). Gap for removed-entry Undo, drag, invalid rows and individual list limits. |
| Printed field navigation, inline text, bullets and validation | E/{inline-editor,preview-connector,resume-preview-pane}, E/workspace/preview-tools | preview (375), inline and inline-invalid (1280). Also edit-on-page.screens for heading, bullet and cross-page states. Gap for IME and stale target. |
| Saving, disconnected, retry, saved and invalid sections | E/{save-status,use-autosave.ts,resume-editor} | saving, save-error, saved. Gap for last valid export warning and failed download toast. U01. |
| Design panel and phone sheet, style, advanced layout, zoom and fit | E/workspace/{design-panel,style-panel,advanced-layout,fit-to-page,preview-tools}, E/template-picker | templates, style, advanced. Gap for fit failures and undo. Keep preview visible behind the sheet. |
| Analysis score, progress dialog, failure and results | E/analysis/{analysis-mode,analyzing-dialog}, E/resume-editor | analysis, analyzing, analysis-error, feedback. Gap for cancelling, quota, fixed items, suggestion apply/Undo, unresolved placeholders and blocked edits. |
| Quick actions (Chat removed, U02) | E/workspace/workspace-nav, E/analysis/{analysis-mode,quick-actions} | analysis. U02 fixed: no Chat destination, Fit to one page in context. |
| Job entry, match, progress dialogs, suggestions and save | T/{base-tailoring,save-tailored}, C/tailor/{tailor-progress,tailored-saved-toast.ts} | tailoring, match-progress, match, proposals-progress, proposals, save-copy, copy-toast. Gap for stale/expired sessions, missing JD, cap, cancel, retry and Leave without saving. |
| Skill dialog, draft chips, replace text confirmation | T/know-skill-dialog, E/resume-editor | skill, skill-drafts, skill-replace. Gap for optional base update and undo. Keep skill proficiency explicit. |
| Tracker link, replacement and application date | T/tracker-actions | record-application. Gap for already linked, retry, replace linked copy and preserved Interview/Offer. |
| Application email, cover letter, progress, More, replace/delete | T/{application-drafts,email-draft-editor,email-progress,cover-letter-card}, E/draft-toolbar | email and cover-letter each with -empty, -draft, -export, -menu, -replace, -delete. Companion application-email.screens and cover-letter.screens exercise warning, partial drafts, fallback, progress, conflicts and overflow. Gaps for copy/delete toasts, cancelled-but-saved, missing job, stale resume, retry and allowances. Check both document handoffs before release. |

## Findings

P1 means broken or confusing on a core journey. P2 means inconsistent or materially harder to use. P3 is polish. S is a local change, M needs multiple states, L crosses components or flows. **3 P1 · 10 P2 · 3 P3**. No confirmed data loss. Findings are design judgements, not observed abandonment rates.

**Fixed in PR 1 (`fix-ui-p1`):** U01, U02, U03. Shots `audit-save-error-*`, `audit-analysis-*` and `audit-dashboard-*` show the new states; `audit-chat-*` is no longer taken.

| ID | Screen | Screenshot file | Issue | Why it matters | Recommendation | Severity | Effort |
|---|---|---|---|---|---|---|---|
| U01 | Editor save | audit-save-error-375.png | S · save-status hides “not saved” on phones. The reason is screen-reader text and a title. | A student with patchy connectivity may leave with unsaved edits. | Show “Not saved” and Retry. Keep the latest edit and explain the connection issue inline until recovery. | P1 | S |
| U02 | Workspace and analysis | audit-analysis-375.png, audit-chat-375.png | V · Chat has a full navigation slot and three unavailable actions precede useful suggestions. | A fresher looking for help hits a dead end. “Make it one page” also competes with the real fit tool. | Remove the inactive destination from primary navigation and the disabled suggestions. Surface the existing fit action in context. | P1 | M |
| U03 | Phone allowance | audit-dashboard-375.png | V · The pill shows a ring and a fraction without a unit or direction. The accessible label has both. | A student can read remaining uses as consumed uses or a score. | Show “AI · N left” using the current remaining value. Keep the split and reset date one tap away. | P1 | S |
| U04 | Tablet Basics | audit-editor-768.png | V · Two columns inside a narrow split pane truncate the headline and email. | Hard to proofread a phone number or address before applying. | Stack long fields by pane width. Keep pairs only where complete common values fit. | P2 | M |
| U05 | Workspace toolbar | audit-editor-768.png, audit-editor-375.png | V · At 768 rename measured 32×32, back 36×36 and several actions 36 high. Phone Download was 42×44. | Tight adjacent controls invite wrong taps. | Extend hit areas to 44 square. Collapse low-frequency actions earlier and keep the visible icons compact. | P2 | M |
| U06 | Home | audit-home-375.png | V · “Optimize for a job” is preselected above the first-resume path. | Students with no CV may think an upload is required. | Lead with “Build my first resume” for a new visit. Preserve explicit choices and explain which paths need an existing file. | P2 | S |
| U07 | Signup | audit-signup-375.png | V · Only the top edge of the email submit action appears at the first fold. | Long gap between data entry and completion once a keyboard opens. | Trim brand and inter-group spacing. Preserve the consent target, separate policy links and all notices. | P2 | S |
| U08 | Profile load failure | audit-profile-unavailable-375.png | V · The copy offers a retry first but sign-out is the primary button. | A transient error can prompt avoidable reauthentication on a shared device. | Lead with Retry, keep sign-out clearly available and return focus to the outcome. | P2 | S |
| U09 | Welcome dialog | audit-tour-375.png | V · A short introduction sits well above an isolated bottom action group. | Empty space resembles a missing tour illustration or a load in progress. | Use the existing compact dialog size for the introduction. Keep step geometry stable once the walkthrough starts. | P3 | S |
| U10 | Job list | audit-jobs-375.png | V · Seven filter choices wrap over three lines above the first role. | Reviewing applications requires scrolling past infrequently used controls. | Keep the active filter and count visible. Put all counts in a labelled phone status picker, with a clear All option. | P2 | M |
| U11 | Add job | audit-jobs-add-375.png | V · The Source label sits just above the fixed footer while its input is below the fold. | The footer can look like the end of the form. | Group optional fields under a labelled disclosure. Expand for errors and scroll the label and input into view together. | P2 | M |
| U12 | Dashboard and import | audit-dashboard-768.png, audit-import-375.png | V · Import looks secondary even for existing CVs. The file-size limit is in small drop-zone text while the allowance note dominates. | Students must find the accepted format before a metered action. | Give Import equal reach for edit and optimise intents. Put PDF/DOCX and 4 MB next to Choose file. Preserve the cost before submission. | P2 | S |
| U13 | Dashboard deletion | audit-undo-375.png | S · pending-deletes.tsx commits after a six-second Undo toast. | A user navigating back by keyboard may miss the recovery window after confirmation. | State the consequence in confirmation. Keep Undo reachable on the dashboard during the window and verify keyboard pause behaviour. | P2 | M |
| U14 | Tablet navigation | audit-analysis-768.png | V · Mode labels disappear at tablet width while the phone shows labels. Account and usage controls fall to 36 px high. | The two gauge-like actions are hard to distinguish by sight. | Keep the active mode named and expose names on focus. Apply U05 hit areas to the header. | P2 | M |
| U15 | Job match entry | audit-tailoring-375.png | V · “At least 300 characters” and the counter sit apart, with the example below another field. | A short job snippet can look complete. | While short, show the number of characters still needed beside the counter. Retain the free match note. | P3 | S |
| U16 | Long policies | audit-privacy-375-full.png, audit-terms-375-full.png | V · A long vertical read separates sections from footer navigation. | Returning users have to scan for a specific section. | Add keyboard-accessible local section links using the existing headings, without editing policy text. | P3 | S |

## Shared design decisions for review

- **Hierarchy and language.** Keep the Jakarta family through font-heading and font-sans. Use text-2xl for page headings, text-xl for panels, text-base for input text, text-sm for labels and supporting copy, text-xs only for secondary metadata. Expand ATS as “applicant tracking system” on first use. Explain job match as skill overlap. Do not imply hiring probability. Use actual balances and student-entered facts only.
- **Spacing.** Use the existing 4 px steps. Pair a label and field with gap-2, stack groups with gap-4, separate sections with gap-6. Use p-4 on phones and p-6 for wide cards. Align card titles, fields and action edges. Use form container width to choose columns. Allow long roles and institutions to wrap. Keep Save and Cancel visible above the software keyboard.
- **Controls and feedback.** One primary next action per task, outline for alternatives, ghost for tertiary controls. Give icon-only actions an accessible name. Keep the visual size compact and reserve min-h-11 and min-w-11 for interactive targets. Pair status colour with text. Prefer a status line near the changed object for saving, retry, quotas and blocked actions. Use Sonner for incidental confirmation. A delayed request should acknowledge the action immediately and prevent repeat submission.
- **Surfaces.** Use existing card and foreground pairs, muted-foreground on card for help, primary with primary-foreground for the main action, destructive on card for errors and ring on card for focus. No palette change. Re-run the contrast checker and inspect actual focus indicators over gradients and dimmers. One card per task, one overflow menu per object. Keep AppDialog at 85dvh maximum, scroll the body, keep heading/actions visible, use alertdialog for destructive confirmations and return focus to the opener or a surviving heading.
- **Keyboard and mobile.** Follow reading order, support Escape except where an explicit decision is required, and preserve the current tab and draft after retry. Only the focused preview field needs a focus outline. Keep phone actions clear of the bottom tabs and safe area. Test the final field with a keyboard open and at text zoom. Never substitute a hover-only hint for an explanation.

## Top ten quick wins

In delivery order, each item is independently checkable.

1. U01 · Keep “Not saved” visible on phones.
2. U03 · Label the AI balance and its direction.
3. U02 · Remove the three unavailable quick actions first.
4. U05 · Bring phone Download to 44 px wide.
5. U08 · Make Retry the primary recovery action.
6. U07 · Tighten the signup masthead.
7. U09 · Use compact welcome sizing.
8. U12 · Put formats and size beside the chooser.
9. U15 · Count down to a usable description.
10. U14 · Name the active tablet mode.

## Proposed delivery, one area per PR

Update ui-audit.screens.spec.ts in each PR alongside the named specs under apps/web/e2e. Compare both target widths and the tablet views where applicable. Keep every behavioural assertion.

| PR | Area | Acceptance | Other specs to update or run |
|---|---|---|---|
| 1 | Editor save feedback | Disconnect during typing, see Not saved, keyboard Retry saves latest content once, reload matches. | edit-on-page.screens, workspace |
| 2 | Header and workspace navigation | No dead-end tab. Usage direction visible. 44 px controls at all three widths, focus stays visible through overflow. | edit-on-page.screens, tailor.screens, dashboard |
| 3 | Editor fields and preview | Tablet contact fields readable, keyboard reaches final field, design sheet and preview fit without page-level horizontal scroll. | layout.screens, edit-on-page.screens |
| 4 | Job tracker | Counts preserved before status filtering. All options accessible by keyboard. Invalid optional fields reveal themselves and keep input. | jobs.screens, jobs |
| 5 | Public entry and auth | Explicit intents survive login. Signup action is visible at 375×812 with default text size. Retry remains usable. All policy wording unchanged. | public, recovery, consent |
| 6 | Dashboard and tour | Welcome uses compact spacing, import intent stays prominent, confirm and Undo reachable with keyboard, no accidental deletion. | dashboard, import-original.screens |
| 7 | Import | Type, size, cost and failure recovery visible before retry. Fallback explains why the default layout was selected. | import-original.screens |
| 8 | Tailoring and documents | Show the shortfall at 299 and allow 300. Preserve score explanation, cost, confirmation, attachment reminder, failed-save recovery and export actions. | tailor.screens, application-email.screens, cover-letter.screens |

## Verification limits

Local public and authentication scenarios ran against an isolated copy with a test-only port adjustment. I checked synthetic signed-in layouts separately. No complete disposable Supabase run or uploaded CI artifact was available. Treat every signed-in scripted transition, local signup for the gate, simulated connection loss and capture timing as unverified until the artifact is reviewed. Gaps above are outstanding coverage, not passes.

The sampled layouts showed no document-width spill. That does not exclude inner-panel scroll, long translations, real keyboard occlusion, device safe areas or focus behind sticky elements. Check Android Chrome, iOS Safari, hardware keyboard, TalkBack/VoiceOver, 200% zoom, reduced motion and actual network delays before sign-off. No live Google, AI, payments, account deletion, employer sites, external email handoff, OS downloads or assistive technology were exercised. No measured speed or conversion claims.
