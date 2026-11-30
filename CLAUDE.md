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
- **Backend:** Supabase (Postgres, Auth, Storage). Not wired up yet.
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
packages/shared/    zod schemas, inferred types and fixtures; TS source, no build step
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
cd apps/web && pnpm dlx shadcn@latest add <component>   # add a shadcn/ui component
```

## Conventions

- The Next.js version is newer than most training data. Read `apps/web/AGENTS.md`, and check `node_modules/next/dist/docs/` before using Next.js APIs.
- Add new shared logic (schemas, pure helpers) to `packages/shared` when the future mobile app would also need it.
- Use shadcn/ui primitives and Tailwind theme tokens (`bg-background`, `text-muted-foreground`, …) rather than hard-coded colors.
