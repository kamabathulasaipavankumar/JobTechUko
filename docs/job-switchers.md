# Job switchers: plan

Plan only, 31 December 2026. Nothing here is built yet. Source: "Job switcher gaps" in [visual-refresh.md](visual-refresh.md#job-switcher-gaps). Every line reference below was re-checked against `main` at `c55101f`. Paths starting with `app/` or `components/` are relative to `apps/web/`.

The product already handles part of this. A switcher can import a resume, choose a paid work type, reorder sections, pick an experience-first template and save tailored copies. Application emails already treat full-time, part-time and freelance work as "experienced" (`packages/shared/src/application-email/template.ts:9,39`). The footer already names job switchers (`components/layout/site-footer.tsx:20`).

What is still missing:
- The copy, defaults, scores and prompts assume a student.
- The app has no idea which stage a user is at.

**Do not promise** a "seniority-aware score" or a "career-change coach". We promise advice that fits the resume in front of us, under the same honesty rules.

## 1. Who we serve

| | Student | Fresher | Experienced / switcher |
|---|---|---|---|
| Who | Final-year or pre-final-year, still studying | Graduated, under 1 year of paid work | 1–10 years of paid work. Includes staying in the same field and moving into a new one |
| Section order | Education → Projects → Skills → Experience | Same, or Experience second once there is a real internship | Summary → Experience → Skills → Projects → Education |
| Page length | One page | One page, two at most | Two pages is normal. Never push to one |
| Opening | Objective-style summary: degree plus the role wanted | Same, naming the strongest internship or project | Summary of what they have done. A career changer bridges the old work to the new role |
| CGPA and marks | Expected; Class X/XII often checked | Expected for 1–2 years after graduation | Optional. Never a deduction. Drop school marks |
| ATS rules | The same readability rules for everyone: real text, standard headings, contact details, bullets with verbs | Same | Same, plus nothing about projects or internships when work carries the resume |
| AI wording | "Built", "Worked on". Academic scope | Same | Scope, ownership and outcomes, **only as the resume states them**. Leadership verbs only if already there |
| Templates | Fresher group (First Step, Graduate, Intern Ready) | Fresher or Simple/ATS | Experienced group (Professional, Clean, Compact), or any group in a work-first order |
| Tailoring | Coursework and projects matched to the JD. Internships count half | Same | Work entries first. Transferable experience named honestly. Years checked against dates |
| Cover letter / email tone | Eager, learning, projects | Same | Peer to peer. Recent role and results. A career changer gets one honest sentence on why the move |

People with more than 10 years of work are out of scope. The product still works for them but is not tuned for them.

## 2. Gaps

Effort: **S** = copy or a default only, **M** = interaction or fixtures, **L** = scoring or a model change with evals. Phases are described in section 4.

### Landing, auth, dashboard

**G1. Metadata and social image** (P1, S)
- *Now:* `app/layout.tsx:16,23,31,36` and `app/(marketing)/page.tsx:9–13` say "for freshers". The OG image says "Land your first job…" (`app/opengraph-image.tsx:75,78`).
- *Proposed:* inclusive titles; the OG headline is changed in the same PR.
- *Copy:* "`${PRODUCT_NAME}`: AI resume builder for students, freshers and job switchers in India". OG: "A resume that gets read, for your first job or your next one."
- *Risk:* low. SEO wording changes. Needs owner approval of the headline.
- *Tests:* the existing metadata unit tests updated; an OG render snapshot.

**G2. Brand tagline and full logo** (owner decision, M)
- *Now:* `PRODUCT_TAGLINE` = "Your first job starts with an honest resume" (`packages/shared/src/brand.ts:12`). The same line is drawn into `public/brand/logo-full-{light,dark}.svg`.
- *Proposed:* new artwork and alt text in one change once the owner supplies them. Until then the wordmark stays and the full logo is unchanged.
- *Risk:* brand consistency. Out of every phase until the artwork exists.
- *Tests:* `brand-logo.test.tsx` alt text.

**G3. Signup copy** (P1, S)
- *Now:* `app/(auth)/signup/page.tsx:23` names students and freshers only; `:29` build intent says "build your first resume".
- *Proposed:* neutral description. "First resume" stays only where the visitor picked it.
- *Copy:* "Sign up free and build an ATS-friendly resume in minutes, for your first job or your next one." Build intent: "Create a free account to build your resume."
- *Risk:* none. *Tests:* signup page unit test.

**G4. Build path assumes education first** (P1, S)
- *Now:* `components/landing/hero-tool-card.tsx:29` says "start with your education and projects". `app/(app)/dashboard/intent-banner.tsx:21–22` says "first resume… education, projects, internships".
- *Proposed:* one line covering both. Intent URLs unchanged (`parseLandingChoice`).
- *Copy:* "After sign-up, start with your work or your education, whichever is stronger." Banner: "Let's build your resume" / "Create a resume below. We'll guide you through your experience or education, projects and skills."
- *Risk:* none. *Tests:* intent banner unit test, landing e2e text.

**G5. Empty dashboard means "first resume"** (P1, S)
- *Now:* `app/(app)/dashboard/overview.tsx:59` says "Let's build your first job-ready resume." `:392` says "Let's build your first resume". Import is the second item in the New resume menu (`new-resume-button.tsx:50–52`).
- *Proposed:* neutral heading. The empty state gives **Import your resume** and **Start from scratch** equal size: one primary (Start), one outline (Import) with "fastest if you have one".
- *Copy:* "Let's get your resume ready." Empty state: "Already have a resume? Import it and we'll keep your wording."
- *Risk:* the "one primary CTA" rule. Import stays outline.
- *Tests:* dashboard e2e (empty state buttons), the onboarding tour target `new-resume` still found.

**G6. Getting started treats work-heavy resumes as unfinished** (P2, M)
- *Now:* `overview.tsx:225` marks "Build" done at strength ≥ 60. `:232` says "Fill in education, projects and skills."
- *Proposed:* done when the resume is usable: contact, one entry with bullets (work or project), skills, no placeholders. The copy follows the stage.
- *Copy:* experienced: "Fill in your experience and skills."
- *Risk:* the step completes for different resumes than before. Only the checklist changes.
- *Tests:* unit tests for paired profiles (student with projects, switcher with jobs and no projects), both done.

**G7. Dashboard tour** (P1, S)
- *Now:* `components/onboarding/onboarding-tour.tsx:24–26` says "Make one per role or company". There is no mention of importing a master resume and tailoring copies.
- *Proposed:* step 1 explains both paths.
- *Copy:* "Start or import a resume here. Keep one main resume, then tailor a copy for each job."
- *Risk:* changing a step means bumping the tour key (`resumora:tour:v2` → `v3`), so everyone sees the tour again. **Open question Q6.**
- *Tests:* tour unit test, dashboard e2e `skipTourIfShown`.

**G8. Workspace tour calls the score "readability"** (P1, S)
- *Now:* `components/onboarding/workspace-tour.tsx:19` says "A free check of how well tracking systems can read your resume."
- *Proposed:* honest description of a heuristic.
- *Copy:* "A quick rule-based check: can systems read it, and is it complete? It's a guide, not a recruiter's verdict. It updates as you type."
- *Risk:* none (the analysis tour key only shows the tour once anyway). *Tests:* workspace tour unit test.

### Editor

**G9. Education guidance makes school marks sound required** (P1, S)
- *Now:* `components/editor/sections.ts:105` says "Include your degree, Class XII and Class X." `section-forms/education-form.tsx:118` says "Recruiters in India usually expect all three."
- *Proposed:* highest qualification first; school marks optional.
- *Copy:* "Most recent first. Add your highest qualification; Class XII and X help if you graduated recently." Empty: "Add your degree or diploma first. Class XII and X are optional once you have work experience."
- *Risk:* none. *Tests:* sections unit test.

**G10. New experience defaults to Internship** (P1, M)
- *Now:* `section-forms/experience-form.tsx:84` sets `type: "internship"`. The role placeholder is "Backend Developer Intern" (`:38`). Paid work saved without anyone noticing the default becomes an internship. Matching counts it half (`packages/shared/src/tailoring/experience.ts:88`), and emails treat it as a fresher's (`application-email/template.ts:9`).
- *Proposed:* a new entry has no type. "Type" is the first field, a required native select with "Choose…". The entry is invalid until a type is chosen, like the empty role is today. Saved entries keep their type.
  - `ExperienceSchema` is unchanged. Only the form's `newItem` changes: `type` starts undefined and the cleaned resolver reports it as required.
- *Copy:* label "Type of work". Error: "Choose the type of work". Placeholder for role: "Backend Developer".
- *Risk:* adding an entry now takes one more choice. The section shows "Complete Experience to save" until a type is chosen, as it does for an empty role.
- *Tests:*
  - experience form unit test (no default type)
  - `ListSection` add-row focus goes to Type
  - e2e: add a full-time job, reload, check it is still full-time
  - tailoring unit test: a full-time entry counts as full years

**G11. Examples are student-only** (P1, S)
- *Now:*
  - `section-forms/projects-form.tsx:43`: placement-cell portal
  - `:93` and `sections.ts:107`: "a fresher's strongest proof"
  - `simple-forms.tsx:347`: "Final-year B.Tech CSE student…" summary placeholder
  - `:184`: placement-cell volunteer
- *Proposed:* placeholders that read for both. Never seeded into saved data (placeholders only).
- *Copy:*
  - summary: "Backend developer with 3 years building payment APIs in Node.js, or: Final-year B.Tech CSE student…"; pick one per stage in P2, a neutral one in P1
  - projects intro: "Work, personal or academic projects that prove a skill."
  - projects empty: "Add projects from work, college or your own time."
- *Risk:* none. *Tests:* snapshot of form markup.

**G12. New resumes start education-first** (P1 default, P2 stage-aware; M)
- *Now:* `packages/shared/src/resume-factory.ts:5` sets `NEW_TEMPLATE = "first-step"`, and the Fresher order is education first (`:19`). The legacy schema default order also puts education early (`schemas/resume.ts:144–156`).
- *Proposed:*
  - P1: the New resume menu and empty state get two starts. **"First resume"** uses First Step, as today. **"I've been working"** uses Professional, which is experience first through `newResumeMeta`. `createResume` takes an optional template choice (validated with `TemplateIdSchema`).
  - P2: the default follows the stage.
  - In both phases, existing documents, imports and explicit orders are untouched.
- *Copy:* menu items "First resume (student or fresher)" and "I've been working".
- *Risk:* one more choice on the first screen. Keep it to two items.
- *Tests:*
  - `createResume` action test (template passed through and validated)
  - `resume-factory` test (Professional order)
  - e2e: start "I've been working", check that Experience is the first section after Summary in the preview

**G13. Template picker has one "Experienced" group and a student preview** (P1, M)
- *Now:* `TEMPLATE_GROUPS` (`resume-factory.ts:8–14`). Thumbnails render the student `sampleResume`.
- *Proposed:*
  - group hint text: "Experienced: work first, fits two pages". Tech and Non-tech groups are labelled "work first" too.
  - add a synthetic experienced fixture (`packages/shared/src/fixtures/experienced-resume.ts`: a fictional person, `@example.com`, "Example" employers, 4 years across two jobs). The Experienced group's thumbnails use it.
- *Risk:* thumbnail bundle size (the fixture is small). Two fixtures must stay valid.
- *Tests:* fixture parses with `ResumeSchema`; templates tests run it through every template (HTML and PDF titles, no overflow).

**G14. Page count copy pushes one page** (P1, S)
- *Now:* `components/editor/resume-preview-pane.tsx:398,418` say "most fresher resumes fit on one or two". Fit to one page is offered in Quick actions and the Style tab (`workspace/style-panel.tsx:104`). The failure copy (`resume-editor.tsx:576`) says "Try removing older items."
- *Proposed:* neutral page counts. Fit stays voluntary. 3+ pages keeps the gentle note.
- *Copy:*
  - 2 pages: "2 pages" (neutral, no note)
  - 3+: "N pages: most resumes fit on one or two"
  - fit failure: "Too much content for one page. Two pages is fine if your experience needs it."
- *Risk:* none. *Tests:* preview pane unit test strings.

**G15. Field limits found only by hitting them** (P1, S)
- *Now:* 8 bullets × 300 characters per job (`schemas/resume.ts:98`), summary 600 (`:165`). `ListSection` max 10.
- *Proposed:* counters already exist on textareas; add a hint under the bullets list: "Up to 8 bullets per role. Keep the most relevant." No limit changes.
- *Risk:* none. *Tests:* experience form markup.

### Scoring

**G16. Strength score rewards student evidence** (P2, L)
- *Now:* `packages/shared/src/strength/score.ts`:
  - Education is worth 20, of which marks are 6 and Class X/XII are 3 + 3. The only exception is PG with UG (`:96–113`).
  - Projects are worth 15 (`:116–125`).
  - ATS × 0.2 feeds back in (`:149`).
  - A switcher with no CGPA and no projects loses up to 27 points for details recruiters don't expect.
- *Proposed:* for the experienced stage:
  - marks and school entries are not scored (their points move to Experience)
  - "Projects" becomes "Work evidence": 1 paid role with bullets 8, a second 4, every role with bullets 3; projects count as a fallback
  - hints never ask an experienced user for marks or school
  - student and fresher scores stay byte for byte the same (regression test)
  - bump `CARD_VERSION` (`dashboard/card.ts:15`) so cards rebuild
- *Risk:* the dashboard tiles and Getting started shift for switchers. Strength stays internal (CLAUDE.md "One score").
- *Tests:*
  - paired profiles (same switcher with and without marks → same score)
  - student fixture scores unchanged
  - hints for experienced contain no "Class X", "CGPA" or "project"

**G17. ATS score mixes readability, fresher advice and length** (P2, L)
- *Now:* `packages/shared/src/ats/score.ts`:
  - education 5 plus degree score 2, and the missing-education copy says "fresher recruiters" (`:94–105`)
  - advice to add projects or internships (`:118,121,179`)
  - anything over one estimated page loses up to 15 points, with a high-priority "trim" tip (`:182–187`)
  - help text says freshers are expected to fit one page (`ats/help.ts:10–30`)
- *Proposed:*
  - P1, copy only, no point changes:
    - `entries-*` tips say "project or role"
    - `length-over` help: "Recruiters skim. Cut older or weaker points if a page is mostly old detail."
  - P2:
    - for the experienced stage, the length budget is two pages: deduct only past 2. The `length-over` tip becomes medium priority past 1 page for students and freshers only.
    - Missing CGPA is no deduction for experienced users. Its points move to experience bullets coverage, so the total stays 100.
    - Store the stage used in the analysis and the card, so a stage change shows "Outdated".
  - The score is shown everywhere (chip, rings, filter), so add an `ATS_SCORE_VERSION` constant, include it in `CARD_VERSION`'s bump and note it in CLAUDE.md.
- *Risk:* **highest in the plan.** The same resume gets a different number by stage. The Strong / Needs work filters move. Users who compare two copies with different stages see different rules. Mitigation: the Analysis breakdown says which rules applied ("Scored as: working professional · change").
- *Tests:*
  - one- and two-page work histories in every stage
  - student and fresher scores unchanged on all existing fixtures
  - total of part maxima is 100 for each stage
  - `atsTipKey` stable for rules that didn't change

### Import

**G18. Import limits sound like advice** (P1, M)
- *Now:* `apps/web/lib/import/errors.ts:20` says "Upload your resume only (1–2 pages)". The limits are 5 PDF pages, 4 MB, 20,000 extracted and 30,000 pasted characters (`packages/shared/src/import/constants.ts:7–14`).
- *Proposed:* state the exact limit that failed. No limit changes. For text over budget, say so and offer paste of the most recent roles.
- *Copy:*
  - "That PDF has 7 pages. We can read up to 5. Upload a shorter version or paste your most recent roles."
  - "That resume is longer than we can read at once (about 20,000 characters). Paste your most recent experience first."
- *Risk:* none. *Tests:* import route unit tests per error code; e2e `expectClientError` for the page limit unchanged.

**G19. Import prompt frames everyone as a student** (P2, M)
- *Now:* `packages/ai/src/prompts/resume-import.ts:12` says "The resumes belong to Indian final-year students and freshers." `:19` says "internships are type internship; jobs are full_time or part_time".
- *Proposed:*
  - neutral framing ("Indian job seekers, from final-year students to people with up to 10 years of work")
  - explicit types: "freelance, contract and consulting are freelance; a promotion at the same company is a separate entry with the same organization; concurrent roles stay separate; never call a job an internship unless the text says intern or trainee"
  - bump to version 5
  - the review screen already lets the user correct types (G10's required Type makes a missing one visible)
- *Risk:* extraction changes for students. Grounding (`groundDraft`) is unchanged.
- *Tests:*
  - import fixtures: a synthetic 2-job resume with a promotion and a freelance gig
  - fake provider covers the types
  - real eval only when the owner asks

### AI

**G20. Analysis prompt is student-only** (P2, L)
- *Now:* `packages/ai/src/prompts/resume-analysis.ts:54` says "You review resumes of Indian final-year students and freshers". `:66` gives priority to "this student". The fake response says "Internship experience stands out for a fresher." (`:161`) and "include your CGPA" (`:170`).
- *Proposed:*
  - a `<candidate>` block with `stage` (code-computed, never the model's guess)
  - stage-specific priority examples ("high = a vague bullet in their most recent role" for experienced)
  - fake output branched by stage
  - version 12
  - the never-invent, never-drop, fidelity, praise, outcome and inflation filters are identical for all stages (see section 3)
- *Risk:* model drift on student resumes. Compare v11 vs v12 on the four existing fixtures before shipping.
- *Tests:*
  - two new eval fixtures: `experienced` (4 years, two jobs, no CGPA) and `career-change` (support engineer moving to QA)
  - `eval/run.test.ts` on the fake provider
  - the filter unit tests unchanged

**G21. Job match and tailoring lead with freshers** (P2, L)
- *Now:* `packages/ai/src/prompts/job-match.ts:30` says "roles open to Indian final-year students and freshers". Seniority already reads mid and senior (`:36`). `resume-tailoring.ts:71` says "tailor resumes of … students and freshers".
- *Proposed:*
  - neutral framing; the stage goes in the tailoring input
  - one rule for career changers: "name the old work in the job's terms only when the resume already shows that work"
  - no change to `jdSkillNotInResume`, `jdResponsibility` or the repair round
  - job-match v3, tailoring v5
- *Risk:* the honesty filters stay the safety net; the risk is more filtered proposals, not invented ones.
- *Tests:* `pnpm eval:tailor` on the existing 4 JDs plus a mid-level JD for the experienced fixture; hard-fail table must stay 0 (owner runs it; real calls).

**G22. Experience check depends on the work type** (P1 copy, P2 logic; M)
- *Now:* `components/tailor/match-result.tsx:225–235` shows the years check. Internships count half (`tailoring/experience.ts:88,117–118`). A mislabelled job halves the years.
- *Proposed:*
  - P1: the line names the entries it counted as internships and links to fix the type
  - P2: no logic change beyond G10 making types explicit
- *Copy:* "You have 1 year 6 months of work (plus 6 months of internships, counted as half). Not an internship? Change its type."
- *Risk:* none. *Tests:* `experience.test.ts` message; base-tailoring component test for the link.

**G23. Application email and cover letter edge cases** (P2, M)
- *Now:* `WORK_TYPES` = full-time, part-time, freelance (`application-email/template.ts:9`, `tailoring/experience.ts:32`). An apprenticeship-only history gets the student opening.
- *Proposed:* apprenticeship counts as work in both sets. Volunteer stays out, unless the owner decides otherwise (Q4). The stage (section 3) replaces `isExperienced` where it decides tone. Years are never computed for prose (`yearsStated` stays as written).
- *Risk:* a tone change for apprentices.
- *Tests:*
  - template unit tests for mixed histories (internship + apprenticeship, volunteer only)
  - `pnpm eval:email:fake`, `pnpm eval:cover-letter:fake`

## 3. How the app knows the stage

Stages are `student`, `fresher` and `experienced` (`CareerStageSchema` in `packages/shared/src/career/stage.ts`, new). The user-facing labels are:
- "I'm still studying"
- "I've graduated, looking for my first job"
- "I've been working (1–10 years)"

**Source, in order of precedence:**
1. **The resume's own choice** (`meta.careerStage`, optional, P2). It is set from the Style tab's "Scored as" control or the Analysis breakdown. It is an optional field, so there is no schema version bump.
   - `layoutKey` must ignore it: strip it before `hashResumeLayout`, only when present, so existing keys don't change.
   - AI and import never set it, like the rest of `meta`.
2. **Inferred from the resume** (`inferCareerStage(resume)`, pure, P2):
   - **experienced:** ≥ 12 months of dated paid work (full-time, part-time, freelance, apprenticeship), with overlaps merged using `tailoring/experience.ts`'s logic.
   - **student:** otherwise, an education entry that is current or ends after today.
   - **fresher:** otherwise.
   - Undated paid entries don't count toward the 12 months. When they exist, the Analysis breakdown asks "Is this right?" instead of guessing.
3. **The profile answer** (`profiles.career_stage`, P3), when the resume has too little to infer from: no education, no experience.
4. **Default:** `fresher`, today's behaviour.

Why per resume first:
- One person can keep a fresher resume and a switcher resume.
- A tailored copy inherits `meta` from its base, so it keeps the stage.
- P1 and P2 need no database change.

The profile answer only helps before there is a resume. It also feeds the landing intent and the first template.

**Onboarding question (P3).**
- When it shows: once, on the first dashboard visit after consent and before the tour. It is a non-blocking card, not a modal.
- The question: "Where are you in your career?", with the three options and "Skip". Skipping stores nothing, and the card doesn't return.
- Where it can be changed: the account page.
- What it changes: the empty state's default start (G12), the dashboard copy, and the inference fallback.

**Migration SQL, for review only (do not create the file until approved):**

```sql
-- profiles.career_stage: the user's own answer to "Where are you in your career?".
-- Null = not asked or skipped. A default for new resumes and copy only;
-- each resume's own meta.careerStage or its inferred stage wins.
alter table public.profiles
  add column career_stage text
    constraint profiles_career_stage_check
    check (career_stage in ('student', 'fresher', 'experienced'));

-- Users may set and clear their own answer (RLS already limits updates to their row).
grant update (career_stage) on table public.profiles to authenticated;

comment on column public.profiles.career_stage is
  'Self-reported career stage (student | fresher | experienced); null when not answered.';
```

What comes with it:
- db-tests:
  - a user can set and clear their own value
  - an invalid value is rejected
  - another user's row can't be changed
  - `anon` can't update it
  - `credits`, `plan_id` and consent stay unwritable
- `pnpm db:types` after the owner applies it.
- `handle_new_user` is unchanged. The column starts null, so signup is not slowed down.

**Honesty rules: unchanged by stage.**
- The stage changes which advice is shown, the examples, the defaults and the score weights. It never changes what may be claimed.
- `checkNeverInvent`, `checkNeverDrop`, rewrite fidelity, praise, outcome trimming, leadership-verb inflation and every tailoring filter run identically for all three stages.
- No stage unlocks "led", "managed", "senior" or "expert".
- Years are never computed into prose: `yearsStated` is copied as written.
- The stage is sent to the model as code-computed data inside `untrusted` tags, never as an instruction.

## 4. Phases (one PR each)

**P1: copy and defaults, no DB and no score changes.**
- *Status (31 December 2026):* built on branch `switchers-p1`, awaiting owner approval of the copy. Owner decisions were not supplied, so everything is "as recommended", with these choices:
  - G1 inclusive titles and OG headline: done; the OG pill reads "Free · No card required".
  - G2 tagline: `PRODUCT_TAGLINE` is "Your next job starts with an honest resume". The full logo's alt keeps the drawn line (`LOGO_ARTWORK_TAGLINE`) until the artwork is redrawn.
  - G7: the tour copy changed without bumping the tour key (only new users see it).
  - G12: two starts. "I have work experience" uses Professional.
  - G22: copy only (Type of work hint).
  - Import leaves a missing experience type unset (review asks for it), pulled forward from P2 at review.
- Gaps: G1 (if the owner approves the headline), G3, G4, G5, G7 (if Q6 says yes), G8, G9, G10, G11, G12 (two starts), G13, G14, G15, G17 (copy only), G18, G22 (copy).
- Effort: about M overall. G10 and G13 are the only interaction or fixture work.
- Done when:
  - typecheck, lint and unit tests pass
  - e2e is green in CI
  - `pnpm design:contrast` passes
  - 375px and keyboard checks are done
  - strength and ATS scores are identical on every fixture (a regression test)

**P2: stage-aware analysis and AI, no DB.**
- What it covers:
  - `CareerStageSchema`, `inferCareerStage` and optional `meta.careerStage`, with a "Scored as" control in the Analysis breakdown
  - G6, G12 (stage default), G16, G17 (points), G19, G20, G21, G23
  - `CARD_VERSION` bump and `ATS_SCORE_VERSION`
  - analysis stores the stage
  - prompt versions: import 5, analysis 12, job-match 3, tailoring 5
  - new eval fixtures (fictional only)
- Effort: L. It ships only after the owner has run `pnpm eval:ai` and `pnpm eval:tailor` on the new fixtures (hard-fail table 0) and confirmed that student results did not regress.
- Done when:
  - student and fresher scores are byte-identical
  - the paired-profile tests pass
  - the fake evals pass in CI
  - CLAUDE.md is updated (score rules, stage precedence)

**P3: profile answer and onboarding, needs a migration.**
- What it covers:
  - the migration above, after review; the owner applies it
  - db-tests and regenerated types
  - the onboarding card, the account-page setting, and the inference fallback
  - the landing intent never sets the answer: only the user's own click does
- Effort: M.
- Order: the migration goes in its own commit and CI `db` run first, following CLAUDE.md's schema workflow; app code follows after the remote apply.
- Privacy: check whether the Privacy Policy must mention the stage (Q7).

## 5. Open questions for the owner

1. **Headline and tagline:** approve the inclusive title and OG line in G1? Will new full-logo artwork (G2) come, or should the full logo be retired in favour of the wordmark?
2. **The 10-year ceiling:** is it a hard positioning line, or only "not tuned beyond"? It changes the onboarding label.
3. **Career changers:** a separate fourth stage ("changing field"), or a flag on `experienced`? The plan assumes one stage plus a prompt rule.
4. **Volunteer work:** does a volunteer-only history count as work for tone (G23) and inference? The plan says no.
5. **Score by stage (G17):** accept the same resume scoring differently by stage, with "Scored as" shown? The alternative keeps one ATS score for all, and makes only the advice and strength stage-aware. That is safer and less useful.
6. **Tour replay (G7):** bump the dashboard tour key so everyone sees the new first step, or show it only to new users (change the copy without a bump)?
7. **Privacy Policy:** does storing a self-reported career stage need a line in `/privacy` (owner-approved text only) before P3?
8. **Two-page budget:** two pages for every experienced resume, or two only after 3+ years of work?
9. **Default start (G12):** keep First Step as the default with "I've been working" as the second option, or ask on every new resume?
