# Page override: signed-in app (`/dashboard`, `/resume/*`)

Overrides `MASTER.md` for pages under the `(app)` route group.

- **Chrome:** sticky `AppHeader` (logo → `/dashboard`, credits badge, user menu). Content goes in `PageContainer`; every page starts with a `PageHeader` (one h1, optional description, actions on the right that wrap under the title on mobile).
- **Density:** standard (4/10). Card grid: 1 column on mobile, 2 at `sm`, 3 at `lg`, with a 16px gap.
- **Resume cards:** document icon, title (a real link, truncated with the full title in `title`), "Updated <IST date>" in `muted-foreground`, and a ⋯ menu (Rename, Duplicate, a separator, then Delete in the destructive style). Hover lift −2px plus `shadow-md`.
- **Empty state:** `EmptyState` with a `FileText` icon, "Create your first resume", one line of help and the primary action.
- **Loading:** `Skeleton` grid shaped like cards inside `<Suspense>`.
- **Feedback:** toasts for action results; inline text stays as the fallback next to the card.
- **Motion:** page fade-in on the content area; grid stagger on first render only (not on every `refresh()`).
