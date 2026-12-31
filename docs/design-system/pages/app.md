# Page override: signed-in app (`/dashboard`, `/resume/*`)

Overrides `MASTER.md` for pages under the `(app)` route group.

- **Chrome:** sticky `AppHeader` (`bg-card/95` with a backdrop blur, 64px): the `BrandLogo` wordmark on the left links to `/dashboard` (accessible name "JobTechUko — Dashboard"); on the right, resume search (from lg, 224–256px), the **AI usage pill** and the account menu. No navigation items until there are more real pages (Tailoring, Cover letters).
  - **AI usage pill:** an outline, fully rounded button: an 18px `ProgressRing` (the monthly share left) and "**AI · N left**" on every width: the uses the student can still start (monthly allowances left plus top-up credits), never a bare fraction or a percentage that could read as used or as a score. Its accessible name is the same text. It opens the full usage popover (per-feature split and reset date).
  - **Account menu:** a 32px `bg-primary` circle with the first name's initial, then the first name and a chevron from sm.
- Content goes in `PageContainer`; every page starts with one h1 (`PageHeader`, or the dashboard's welcome card).

## Dashboard (`/dashboard`)

- **Background:** three large, soft radial gradients (`primary` 14%, `brand-accent` 12%, `success` 7%, mixed into transparent) behind the content; no blur filter (cheap on phones), `aria-hidden`.
- **Welcome card** (`SURFACE` = `rounded-xl border bg-card shadow-sm`): the h1 "Welcome back, Priya" (just "Welcome" before the first resume) with a waving hand (`aria-hidden`), a summary line ("4 resumes · best strength 86 · 2 placeholders to fill"), then **Import resume** (outline) and **New resume ▾** (the screen's only solid primary: First resume (student or fresher), I have work experience, Import a PDF or DOCX, Duplicate an existing resume ▸).
- **Tiles** (2 columns, 4 from lg; each a link with a −2px hover lift): Overall score (best strength /100 with a 44px ring; opens that resume), Resumes (count, "N Strong" and a 3-colour band bar; jumps to the list), Average ATS score (/100 with its band badge; opens the lowest one's Analysis), AI analyses (run this month · left, "AI" badge). Numbers count up once.
- **Getting started** (until dismissed with ×, stored on the profile, or both steps are done): three steps in a row from md: Build your resume (done at strength 60+, an internal rule; the card only says "Fill in education, projects and skills"), Get AI feedback, Tailor to a job ("Coming soon", dashed). The next step has `border-ring` + `bg-accent/40` and a link to the latest resume.
- **Your resumes:** the h2 with a count pill, then a toolbar that wraps: filter links in a segmented control (All · Recent · Strong · Needs work, `aria-current`), search (below lg; the header has it from lg), a native sort select (Last updated · Name), and a grid/list toggle (`aria-pressed`, remembered in this browser). Everything except the layout is in the URL (`?q=&filter=&sort=&limit=`).
- **Resume card** (1 column, 2 at md, 3 at xl): a grid with the page-1 thumbnail on the left (the trimmed copy in `resumes.card`, in the app font, `aria-hidden` + `inert`) carrying a 48px strength ring ("SCORE" + number) over its corner and the band badge under it (Strong: `bg-success`; Good: `bg-primary`; Needs work: `bg-highlight`); the title (h3, a real link whose `::after` covers the card, so the whole card opens it), "Updated 2 hours ago" (`<time>`, the full date in `title`), chips (template; "1 page" / "2 pages" when the stored breaks match; "N placeholders to fill" in `bg-highlight`). Actions: **Edit** (tinted primary: `bg-accent` + `ring-primary/25`), **Improve** (outline, opens Analysis), ⋯ (Duplicate, Rename (inline: Enter or blur saves, Esc cancels), Download PDF, Tailor to job ("Coming soon", disabled), then Delete). On phones the actions span the card's full width under the thumbnail. The most recently edited card (default order only) gets `border-ring ring-4 ring-ring/15` and "Last edited".
- **List view:** the same data in rows inside one card: a small thumbnail, title, "Template · pages · Updated …", the placeholder chip, a 36px ring with the band (from sm), Edit (from md) and ⋯.
- **Create card** (grid, unfiltered): dashed `border-ring/40`, a gradient plus circle, "Create new resume", opening the same menu as New resume.
- **Delete:** an `AlertDialog` naming the resume, then the card disappears with a 6s **Undo** toast; focus goes to the "Your resumes" heading. The server delete runs when the toast ends, or at once if the student leaves the page; closing the tab within the 6s keeps the resume.
- **Download** from a card with placeholders asks first (the editor's dialog: **Open to fill** opens `?fill=1`, which jumps to the first blank; Download anyway).
- **Recommendations:** two cards side by side from lg: "Suggested fixes" (placeholders first, then each card's top strength hints with "+N pts", as 44px rows linking to the exact section) and "Coming next" (Tailor to a job, Cover letters, Job tracker, each "Coming soon"; no fake actions).
- **Empty state** (no resumes): the welcome card ("Welcome", "Start a new resume or import the one you have."), then a dashed card with the full logo, "Let's get your resume ready", one line, two equal start choices in a group "Start a resume" (**First resume**: student or fresher, education and projects first; **I have work experience**: experience first, with a summary; card buttons, neither is a solid primary) and, under a rule, "Already have a resume? Import it and we'll keep your wording." with **Import a PDF or DOCX** (outline). A search or filter with no results says so and offers "Show all resumes".
- **Loading:** a skeleton shaped like the welcome card, the tiles and three cards. **Errors:** the route's error boundary keeps the header and offers Retry.
- **Motion** (CSS, runs from the first paint, before hydration): cards and tiles rise 8px and fade in, 320ms, staggered 40ms (at most 8 steps); rings fill and numbers count up once (600ms). Reduced motion: everything appears at once.

## Resume editor workspace (`/resume/[id]`)
- **Layout (md and up, ≥768px):** the workspace fills the screen under the app header (`100dvh − 4rem`); each column scrolls on its own, the page itself doesn't.
  - **Top bar:** Back (icon button), the resume title (the page h1, truncated) with a pencil button for inline rename, the `SaveStatus` (inline from lg, on its own line below), the ATS chip, **Tailor to job** (the screen's only primary button), **Templates & settings** (outline, opens a side sheet), **Download ▾** (outline menu: PDF; DOCX disabled with "Coming soon").
  - **Left rail:** the modes Analysis · Tailoring · Edit · Chat as a vertical `tablist` (Lucide icon + label from lg, icon only below; ≥56px tall items, arrow keys move). Selected: `bg-accent`.
  - **Middle panel:** the active mode, half the width at md (the preview gets the other half), `minmax(20rem,28rem)` (lg), `minmax(24rem,34rem)` (xl), `minmax(40rem,48rem)` (2xl).
  - **Right:** the live preview, always visible, on a `bg-muted/40` canvas.
- **Phones (below md):** the rail becomes a fixed **bottom tab bar** with five tabs (Analysis, Tailoring, Edit, Chat, Preview), ≥56px tall, `text-xs` labels, safe-area padding; content gets bottom padding so nothing sits under it. The top bar is sticky under the app header and keeps Back, the title, the ATS chip, Download (icon) and a "More" menu (Tailor to job, Templates & settings, Rename, Report a bug). No sideways scrolling at 375px.
- **Analysis mode:**
  - **Score:** a 112px ring (`ScoreRing`): `stroke-destructive` (Needs work), `stroke-primary` (Good), `stroke-success` (Strong) on a `stroke-muted` track, with the number and band label as text in the middle (colour is never the only cue), then "N points to reach 80+" and a collapsible "Score breakdown".
  - **"Get AI feedback"** is an outline button with the Sparkles icon: Tailor to job stays the screen's only primary button.
  - **Quick actions:** pill buttons for actions that work today only: "Fit to one page" (from 2 pages; the Style tab's action) and "Try another template". Never a disabled "coming soon" chip.
  - **Suggestions:** an Active / Fixed segmented `tablist` (44px tabs, arrow keys), then cards (`SuggestionCard`): a priority badge (High: `bg-highlight`; Medium: `bg-muted`; Low: bordered), "+N pts" (`bg-success`) only when re-scoring proves it, an "AI" marker, the location as a 44px (32px from md) button with an Eye icon, then "What to improve" and "Why and how to fix" (`h4`s), then actions (outline "Fix" / "Fix with AI", ghost "Edit" and "Decline"; full width on phones). A card in the draft gets a `border-ring` and "In the preview".
  - **Analyzing dialog:** a checklist (done: a success circle with a check; active: a spinning loader, static with reduced motion; pending: a muted circle), "This usually takes 20–40 seconds", Cancel (outline). Steps move only on real events.
- **Preview marks:** the highlighted target gets a 3px solid `--preview-mark-ring` outline and a `--preview-mark` background; draft changes get a 2px dashed outline and the same background ("Hide changes" removes them). Outlines only, so nothing moves. These two tokens are the same in both themes because the paper is always white.
- **Connector (lg and up):** a 1.5px `stroke-ring` curve with 3px dots from the card to the target, `aria-hidden`, fixed overlay, hidden when either end is off screen; 150ms fade only.
- **Draft toolbar:** above the page, `border-ring` card: the count and "Nothing is saved until you accept", then **Accept changes (N)** (primary, the one primary inside the preview), Hide / Show changes (outline), Decline changes (ghost).
- **Report a bug:**
  - On desktop (md and up), a vertical side tab on the right edge of the workspace: `bg-card`, a border, `rounded-l-lg`, 44px wide, with the Bug icon above vertical text. The preview column gets extra right padding (`md:pr-14`), so the tab never covers the page. On phones it's an item in the top bar's More menu.
  - Both open a `Dialog`: the title "Report a bug", the Textarea "What happened?" with the hint "We'll include this page's address. Don't include passwords." and the buttons Cancel (outline) and Send report (primary inside the dialog). An empty or too-short message shows the error under the field (`aria-invalid`, focus moves to the field), and it re-checks as you type only while the error shows.
  - Success shows a toast ("Thanks! Your report was sent.") and closes the dialog; other failures show an error toast.
- **Coming-soon modes** (Tailoring, Chat): an `EmptyState` saying what the mode will do. No fake controls.
- **Edit mode:** a native `<select>` labelled "Section" at the top of the panel (below 2xl), or a 12rem section list beside the form (2xl). Under the form: "← Previous" and "Next: Education →".
- **Templates & settings:** a `Sheet` (right panel from sm, bottom sheet on phones) with the template picker and a short note about the page.
- **Preview tools** (above the page, right of "Live preview" and the fit status): Undo / Redo (icon buttons, `aria-keyshortcuts`), then zoom − / 100% / + (50–200%, the % resets to fit the width). Zoom is remembered per browser.
- **Undo / Redo:** every document change (typing is grouped by section, about 1s), template changes and applied suggestions. Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y work anywhere except inside text fields, which keep the browser's own undo. Each undo/redo is announced ("Undid editing Projects.").
- **Section heading:** an `h2` that receives focus after switching sections (for screen readers), plus a one-line intro.
- **Forms:**
  - two columns from `sm` up, one on mobile
  - grouped with `fieldset`/`legend` (Contact, Links)
  - every input has a visible label, the right `type`/`inputMode`/`autoComplete` and helper text for format hints
  - repeatable rows (links) are cards with a 44px remove button and an "Add …" outline button, with a limit shown as (n/6)
- **Unbuilt sections:** an `EmptyState` with the section's icon and the number of entries already saved, so data is never silently hidden.
- **List sections** (Education, Experience, Projects, …):
  - Each item is a card with a header row: a chevron toggle with a one-line summary (e.g. "B.Tech, CSE · PSG College · CGPA 8.6"), then 44px ghost icon buttons for Move up, Move down and Delete (destructive on hover).
  - Rows with errors get a destructive border and a "Needs fixing" label, and are always open.
  - The body is a 2-column grid from `sm` up; long fields (`col-span-full`) are dates, score, textareas and string lists.
  - An empty list shows a dashed box with the section icon and fresher-specific guidance, then the "Add …" outline button.
  - Deleting shows a toast, `Removed "<summary>"` with **Undo** (6s); there's no confirm dialog.
- **String lists** (bullets, skills): a small dot, then an input, then a 44px remove button. An "Add bullet" outline button with an (n/max) counter in the legend. Pasting several lines splits them into items.
- **Live preview:**
  - **Page:** a white A4 page with `shadow-lg`, a hairline ring and `rounded-md`, scaled to the column width (× zoom; wider than the column scrolls sideways inside the preview only).
  - **Above the page:** "Live preview" plus a status. It reads "Fits on one page" (success) or "About 1.3 pages: trim to fit one" (highlight).
  - **Overflow:** a dashed destructive line labelled "End of page 1"; content past it is faded, not hidden.
  - **Targets:** every section, entry, editable field and bullet carries `data-target` (from `targetKey`), for highlighting what a suggestion points at.
