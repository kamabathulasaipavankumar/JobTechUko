<p align="center">
  <img src="docs/brand/wordmark-light.png" alt="JobTechUko: Your first job starts with an honest resume" width="560">
</p>

JobTechUko is an AI resume builder for final-year students and freshers in India. You enter your details (or import an existing resume), and it helps you turn education, projects, internships and certifications into a clean, ATS-friendly resume. The AI suggests better wording, but it never invents facts: every change is a proposal you can edit, accept or decline, and the resume you download is exactly what the preview shows.

## Features that work today

- **Sign-up and dashboard:** email and password accounts; create, rename, duplicate and delete resumes.
- **Editor:** 11 sections built for freshers (Class X/XII, CGPA or percentage, projects, internships, certifications, positions of responsibility), with autosave, validation, reordering and document undo/redo.
- **Live A4 preview:** separate pages that break exactly where the downloaded PDF does.
- **Templates and style:** Classic, Modern and Compact (single-column, ATS-friendly); fonts, sizes, spacing, margins, accent colour, date format, header alignment and "Fit to one page".
- **PDF download:** free, with selectable text and embedded fonts.
- **Import:** upload a PDF or DOCX, or paste text; the AI fills the sections and you review them before anything is saved.
- **ATS score:** a free, instant, rule-based score with targeted tips.
- **AI analysis:** section-by-section feedback and suggested changes, shown as a draft in the preview first. Blanks like `[N]` must be filled in by you before a change can be accepted.
- **Plans and quotas:** monthly AI quotas per feature, shown in the header.

Planned next: tailoring to a job description, an AI chat assistant, cover letters, a job tracker and DOCX export (see [docs/requirements.md](docs/requirements.md)).

## Tech stack

- **Monorepo:** Turborepo and pnpm workspaces
- **Web app:** Next.js (App Router), TypeScript, Tailwind CSS v4, shadcn/ui
- **Backend:** Supabase (Postgres with row-level security, Auth)
- **Validation:** zod; every resume is one JSON document checked against a shared schema
- **AI:** Vercel AI SDK with Groq (a fallback model, and a fake provider for tests)
- **PDF:** react-pdf, rendering the same layout as the HTML preview
- **Tests:** Vitest (unit), Playwright (end-to-end), database tests in CI

## Monorepo layout

```
apps/web/            Next.js app (the product)
packages/shared/     zod schemas, types, formatting, scoring, edit rules (reused by the future mobile app)
packages/templates/  resume templates, rendered as HTML (preview) and PDF
packages/ai/         server-only AI layer: tasks, providers, metering, eval harness
packages/db-tests/   database integration tests (CI only)
supabase/            Supabase CLI project and SQL migrations
scripts/             repo scripts (types, contrast check, fonts, icons, bundle check)
docs/                requirements, design system, brand assets
```

## Run it locally

You need Node.js and pnpm (the version is pinned in `package.json`), and a Supabase project with the migrations from `supabase/migrations` applied.

1. Install dependencies:

   ```sh
   pnpm install
   ```

2. Copy [`apps/web/.env.example`](apps/web/.env.example) to `apps/web/.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`
   - `GOOGLE_AUTH_ENABLED` (server only, default `false`). See [rollout and rollback](docs/google-sign-in.md#rollout-and-rollback). Never set it for Vercel Preview.
   - `SUPABASE_SECRET_KEY` (server only, required for Delete account and AI metering)
   - `AI_ENABLED`, `AI_PROVIDER` (`groq` or `fake`), `GROQ_API_KEY`, `GROQ_MODEL_MAIN`, `GROQ_MODEL_FALLBACK`
   - optional: `GEMINI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_GLOBAL_DAILY_CAP`, `AI_HEALTHCHECK_USER_IDS`, `NEXT_PUBLIC_SHOW_SOCIAL_PROOF`

   With `AI_PROVIDER=fake` the AI features need no model provider key. The Supabase admin client still requires `SUPABASE_SECRET_KEY`. Supply the Supabase secret key for the same project as `NEXT_PUBLIC_SUPABASE_URL` through the server environment. Mark it Sensitive on Vercel. Never prefix it with `NEXT_PUBLIC_`, commit its value or import the admin client into browser code. See [account deletion and consent](docs/ba-review-implementation.md#account-deletion-and-consent).

3. Start the dev server and open http://localhost:3000:

   ```sh
   pnpm dev
   ```

## Tests and checks

```sh
pnpm test             # unit tests (Vitest), all packages
pnpm typecheck
pnpm lint
pnpm build
pnpm check:bundle     # after a build: production bundle guard
pnpm design:contrast  # WCAG contrast of the design tokens and template colours
pnpm test:e2e         # Playwright, against a production build on port 3100 (fake AI provider)
```

End-to-end tests need a dedicated test account in `apps/web/.env.test.local` (see [`apps/web/.env.test.example`](apps/web/.env.test.example)); without it the signed-in tests are skipped. Database tests (`pnpm test:db`) run in CI only.

## AI honesty rules

- **Never invent:** the AI may rephrase what you wrote, but it can't add numbers, employers, degrees, skills or tools that aren't in your resume. A code-level filter rejects any suggestion that does, and any that drops a fact you had.
- **No empty praise:** words like "expert" or "high-traffic" are rejected unless your resume already says so.
- **You decide:** suggestions are proposals. Nothing changes until you accept, you can edit any suggestion first, and blanks like `[N]` must be filled with your real figure (or left out).
