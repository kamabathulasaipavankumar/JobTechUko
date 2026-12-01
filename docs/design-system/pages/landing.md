# Page override: Landing (`/`)

Overrides `MASTER.md` for the public landing page only.

- **Rendering:** fully static (no session read). The marketing header shows **Log in** (ghost) and **Get started** (primary); signed-in users are redirected from `/login` to `/dashboard` by `proxy.ts`.
- **Pattern:** Product Demo + Features. Hero → 3 features → How it works (3 steps) → closing CTA band → footer.
- **Hero:** headline (h1, up to 48px on desktop), one-sentence subline aimed at final-year students and freshers, one primary CTA ("Build my resume, it's free" → `/signup`) and a secondary "Log in". On `lg` and up, a live **resume preview** built from `sampleResume` sits beside it; on mobile it goes below the CTAs.
- **The hero headline and CTA are not animated in** (LCP). Below-the-fold sections may stagger in once on scroll (`whileInView`, once).
- **Copy:** honest and modest. Only claim features that exist or are clearly marked as coming soon.
- **Sections:** generous spacing (`--space-2xl` / `--space-3xl`) and alternating `background` / `card` bands. At most one `highlight` accent per view.
