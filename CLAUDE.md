# Resumora

An AI resume builder for final-year students and freshers in India. Users enter (or import) their details, get AI help writing and tailoring content, and export a polished resume.

- **Web first.** `apps/web` is the product today.
- **Mobile later.** An Expo (React Native) app will be added as `apps/mobile` and will reuse `packages/shared`. Don't put web-only code (React DOM, Next.js, Tailwind) in `packages/shared`.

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
- Validate with `ResumeSchema.parse` / `safeParse` at every boundary: form submit, API route / server action input, AI model output, DB read, import.
- Use the inferred types (`Resume`, `ResumeInput`, `Education`, …) from `@resumora/shared`. Don't hand-write duplicate types.
- AI features must produce or edit JSON that validates against the schema. Never use free-form text as the source of truth.
- To change the schema, edit it in `packages/shared` only. For a breaking change, bump `RESUME_SCHEMA_VERSION` and add a migration for stored resumes.
- `sampleResume` in `packages/shared/src/fixtures` is the reference example. Keep it valid when the schema changes.

## Layout

```
apps/web/           Next.js app (imports @resumora/shared)
packages/shared/    zod schemas, inferred types, fixtures, generated DB types; TS source, no build step
supabase/           Supabase CLI project: config.jsonc + migrations/
scripts/            repo scripts (e.g. gen-db-types.mjs)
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
- **Sign-up** sends `options.data.full_name`. The `handle_new_user` trigger copies it into `profiles.full_name` and gives the user 3 credits.
- **Validation:** auth form schemas (`SignUpSchema`, `LoginSchema`) live in `@resumora/shared`, so the mobile app can reuse them.
- **Hosted Supabase settings** are managed in the dashboard, not in `supabase/config.jsonc`:
  - Site URL: `http://localhost:3000`
  - Confirm email: on
  - Redirect URLs: add the production `/auth/callback` URL when deploying
  - Supabase's built-in email sender only delivers to project team members and is rate-limited, so set up custom SMTP before real users sign up.
- **`createClient()` calls `await connection()` first.** Supabase auth compares token expiry with `Date.now()`, which Next.js won't allow during (runtime) prefetch. Keep that call, or `/dashboard` throws "unstable value `Date.now()`" in dev.
- **Never run `supabase config push`.** The local `config.jsonc` still has local-dev defaults (email confirmations off, MFA off, and others) and would overwrite production auth settings. Use `pnpm exec supabase config diff` to compare.

## Resumes (apps/web)

- **Dashboard** (`app/dashboard/`) lists the user's resumes and can create, rename, duplicate and delete them through Server Actions in `app/dashboard/actions.ts`. `/resume/[id]` is a placeholder until the editor exists.
- **New resumes** always start from `createEmptyResume({ fullName, email })` in `@resumora/shared`. `ResumeSchema` requires a name and email, so a truly blank resume wouldn't be valid.
- **Row-level input** (id, title) is validated with `ResumeIdSchema`, `ResumeTitleSchema` and `RenameResumeSchema` from `@resumora/shared` (title 1–200 characters, matching the DB check).
- **Every resume read or write** goes through `lib/resumes.ts` or an action that calls `getCurrentUser()` and filters `.eq("user_id", user.id)`, in addition to RLS. List queries never select `data`.
- **After a change**, call `refresh()` from `next/cache`; create redirects to `/resume/<id>` instead. Return `{ ok, error, fieldErrors }`, log Supabase errors on the server and never show them raw.
- **Dates:** show them with `formatUpdatedAt()`, which formats in `en-IN` and `Asia/Kolkata`, because servers run in UTC.

## Database and migrations

The Supabase CLI is a root dev dependency, so run it as `pnpm exec supabase …`. Migrations in `supabase/migrations/` are the only source of truth for the schema. Never change the schema in the Supabase dashboard.

Tables:
- `profiles`: one row per auth user, created by the `handle_new_user` trigger on `auth.users`. Users can select it and update only `full_name`, `college` and `graduation_year` (column-level grants). There are no insert or delete policies; rows are removed by the cascade from `auth.users`.
- `resumes`: `data jsonb` holds a `ResumeSchema` document. RLS restricts every operation to `user_id = auth.uid()`.
- Both tables have RLS enabled and an `updated_at` trigger (`set_updated_at`).

**Credits** (`profiles.credits`) can't be written by users. Change them only from trusted server code using the service role key, or through a `security definer` function that checks what it's doing. Never grant `authenticated` write access to `credits`, and never add insert or delete policies on `profiles`: deleting and re-inserting a profile would reset credits to the default.

Workflow for a schema change:
1. `pnpm exec supabase migration new <snake_case_name>` creates a timestamped file. Write plain SQL in it. Never edit a migration that has already been applied to the remote project; add a new one instead.
2. For every new table: enable RLS, add policies `to authenticated` using `(select auth.uid())`, `revoke all … from anon, authenticated`, then grant only what's needed (column-level where it matters). Give functions `set search_path = ''` and schema-qualified names; use `security definer` only when required.
3. Test locally (requires Docker): `pnpm exec supabase start`, then `pnpm exec supabase db reset` to apply all migrations from scratch.
4. Apply to the remote project. In CLI v3, `db` commands target the **local** stack unless you pass `--remote`. The project is `resumora` (ref `abzowbryfyhowkxqfijm`, region ap-south-1):
   - `pnpm exec supabase link --project-ref abzowbryfyhowkxqfijm` (once per machine, after `supabase login`)
   - `pnpm exec supabase db push --remote --dry-run` shows what will be applied
   - `pnpm exec supabase db push --remote` applies it
   - `pnpm exec supabase migration list --remote` shows which migrations are applied on the remote
5. `pnpm db:types` regenerates `database.types.ts` (it writes the file only when generation succeeds). Commit it together with the migration. `@resumora/shared` re-exports `Database`, `Tables`, `TablesInsert` and `TablesUpdate`. The generated types don't reflect column grants, so `TablesUpdate<"profiles">` still includes `credits`. The database rejects that write; don't try to work around it in app code.
6. If the change affects resume data, update `ResumeSchema` in the same PR. Postgres only checks that `data` is a JSON object; zod enforces the full shape.

Ad-hoc SQL against the remote project: `pnpm exec supabase db query --remote --read-only -f <file.sql>`. On Windows, pass multi-line SQL as a file, because the `supabase.cmd` shim rejects it as an argument. Queries run as a temporary login role, so `information_schema` hides objects that role can't access; use `pg_catalog` or `has_*_privilege()` to check grants.

## Conventions

- The Next.js version is newer than most training data. Read `apps/web/AGENTS.md`, and check `node_modules/next/dist/docs/` before using Next.js APIs.
- Add new shared logic (schemas, pure helpers) to `packages/shared` when the future mobile app would also need it.
- Use shadcn/ui primitives and Tailwind theme tokens (`bg-background`, `text-muted-foreground`, …) rather than hard-coded colors.
