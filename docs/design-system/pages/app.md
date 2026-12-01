# Page override: signed-in app (`/dashboard`, `/resume/*`)

Overrides `MASTER.md` for pages under the `(app)` route group.

- **Chrome:** sticky `AppHeader` (logo → `/dashboard`, credits badge, user menu). Content goes in `PageContainer`; every page starts with a `PageHeader` (one h1, optional description, actions on the right that wrap under the title on mobile).
- **Density:** standard (4/10). Card grid: 1 column on mobile, 2 at `sm`, 3 at `lg`, with a 16px gap.
- **Resume cards:** document icon, title (a real link, truncated with the full title in `title`), "Updated <IST date>" in `muted-foreground`, and a ⋯ menu (Rename, Duplicate, a separator, then Delete in the destructive style). Hover lift −2px plus `shadow-md`.
- **Empty state:** `EmptyState` with a `FileText` icon, "Create your first resume", one line of help and the primary action.
- **Loading:** `Skeleton` grid shaped like cards inside `<Suspense>`.
- **Feedback:** toasts for action results; inline text stays as the fallback next to the card.
- **Motion:** page fade-in on the content area; grid stagger on first render only (not on every `refresh()`).

## Resume editor (`/resume/[id]`)
- **Layout:**
  - A sticky editor bar (under the app header) holds Back, the resume title (the page h1, truncated) and the live `SaveStatus` (Unsaved changes · Saving… · Saved · Fix highlighted fields · Error + Retry). It's always visible while scrolling, which matters on mobile.
  - Desktop: a 15rem sticky section sidebar (44px items, icon + label + count badge or a check for complete), with the form beside it.
  - Mobile: a native `<select>` labelled "Section", then the form below.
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
  - **xl (≥1280):** three columns: nav (14rem), form, and a sticky preview (22–30rem) that scrolls on its own if it's taller than the screen. The editor uses `PageContainer size="wide"` (96rem).
  - **Below xl:** Edit / Preview tabs (`role="tablist"`, 44px, arrow keys switch) sit in the sticky editor bar. Preview replaces the form; the form stays mounted, so nothing is lost.
  - **Page:** a white A4 page on the app background with `shadow-lg`, a hairline ring and `rounded-md`, scaled to the column width.
  - **Above the page:** "Live preview" plus a status. It reads "Fits on one page" (success) or "About 1.3 pages: trim to fit one" (highlight).
  - **Overflow:** a dashed destructive line labelled "End of page 1"; content past it is faded, not hidden.
