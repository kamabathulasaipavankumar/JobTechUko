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
