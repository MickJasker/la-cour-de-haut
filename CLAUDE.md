@AGENTS.md

## Start here

Gîte vacation-rental site (Normandy) — an **inquiry-and-confirmation funnel**, not a booking engine; no online payments. Single owner manages requests + content via `/admin`.

- **Domain model, booking lifecycle, iCal sync, i18n** → read `CONTEXT.md` first.
- **Why things are the way they are** → `docs/adr/`.
- **Code-level conventions (naming, React patterns, comments, caching, i18n nav)** → `CODING_STANDARDS.md`.
- **Stack:** Next.js 16 (App Router) · React 19 · Drizzle ORM + Neon Postgres · Better Auth · Tailwind · native i18n (no next-intl). Package manager: **pnpm**.

## New worktree

Run `scripts/setup-worktree.sh` inside it: copies `.env.local` from the main checkout, installs, and runs `next typegen`.

The globally installed pnpm must be 12 or newer (`cd ~ && pnpm --version`). An 11.x launcher adds `@pnpm/exe` entries to `pnpm-lock.yaml` when it switches to the pinned version; upgrade it rather than committing them.

Parallel e2e runs from different worktrees each need their own `E2E_PORT` (default 3100), spaced by at least the worker count, e.g. `E2E_PORT=3200 pnpm test:e2e`.

## Pre-Commit / CI Checklist

Always run typecheck, lint, format, and the relevant tests locally BEFORE committing or pushing. Verify CI will pass — do not push code that fails build/typecheck/format.

The lefthook `pre-commit` hook already runs **format, lint, and typecheck** automatically on staged files. Tests and the production build are **not** in the hook — run those yourself:

- `pnpm tsc --noEmit` — TypeScript typecheck (also run by the pre-commit hook; there is no `typecheck` npm script)
  - `next-env.d.ts` is gitignored, so a worktree without `next typegen` (see New worktree) fails on image/JSX types
- `pnpm lint` — oxlint, incl. type-aware rules (the pre-commit hook lints staged files only). Why not ESLint: ADR-0032
  - The CI Lint job runs `pnpm exec next typegen` first (`.github/workflows/ci.yml`): without the generated route and image types, type-aware rules silently skip code that uses them
- `pnpm format:check` — oxfmt (use `pnpm format` to auto-fix; the hook auto-formats staged files)
- `pnpm test` — Vitest unit tests (not in the hook)
- `pnpm test:e2e` — Playwright, and the local build check (not in the hook): it builds and migrates on throwaway Neon branches. Required for migrations, changes that affect the build (rendering, caching, config), and changes touching affected flows
  - Leave `E2E_SKIP_BUILD` unset when it serves as the build check
  - Needs `NEON_API_KEY` and `NEON_PROJECT_ID`. Without them, leave build verification to CI and say so in the PR

Do not run `pnpm build` as a check: it runs `db:migrate` against whatever database the environment points to, which locally is the dev database in `.env.local`. A bare `next build` is no substitute either: it skips migrations, but can still read that database during prerender and fail against an old schema.

## Environment & Config

Use existing env var names already present in the codebase (e.g., `NEXT_PUBLIC_APP_URL`) — grep for existing names before introducing new ones. Never assume a secret like `DATABASE_URL` exists in CI/GitHub without verifying it is set.

The DB client (`src/db/index.ts`) accesses `DATABASE_URL` **lazily**, because `neon()` throws at module load if it's unset — which crashes `next build` during prerender. Keep DB access lazy/request-time; never read `DATABASE_URL` at module top-level in code that runs during the build.

## Commands

- `pnpm dev` — dev server (http://localhost:3000)
- `pnpm db:generate` — generate a migration from `src/db/schema.ts` changes
- `pnpm db:migrate` — apply migrations (`drizzle/`) + chained data scripts; also runs inside `pnpm build`. Split into `db:migrate:schema` (`drizzle-kit migrate`) and `db:migrate:data` (content-blocks rich-text migration, gallery backfill, seeds — idempotent, order matters)
- `pnpm db:push` — push schema directly (prototyping only, skips migration files)
- `pnpm seed-owner` / `pnpm seed-ical-sources` — seed scripts (`scripts/*.mts`)

Migrations need the **unpooled** connection (`DATABASE_URL_UNPOOLED`) — PgBouncer blocks DDL. `drizzle-kit` does not read `.env.local` automatically (the config loads it manually via `process.loadEnvFile`).

## UI / Design Guidelines

Preserve existing UI/layout (e.g., masonry, design system) when fixing bugs or tests — never flatten or simplify the design just to make tests pass. Ask before changing visual structure.

## Planning / Design Workflow

When a feature has design decisions to lock down, run a guided requirements interview (grill), capture decisions in an ADR (`docs/adr/`), and update the GitHub issue ONLY after explicit user approval.

## Reviewing subagent work

Subagent work gets an independent two-axis review (standards + spec) before its PR opens:

1. The implementation subagent stops before opening the PR and hands back to the orchestrating session.
2. The orchestrating session runs `mattpocock-skills:code-review` on that work. A subagent's review of its own diff does not count.
3. Fix each finding before the PR opens, or list it in the PR with the reason for leaving it.

## E2E testing patterns

- Each Playwright worker has its **own Neon branch + server** (ADR-0027): use `process.env.DATABASE_URL` / `process.env.E2E_BASE_URL` in specs, never a hardcoded `localhost:3000`. Needs `NEON_API_KEY` + `NEON_PROJECT_ID`; runs a production build (`E2E_SKIP_BUILD=1` reuses `.next`). Cross-worker races are gone; the isolation concerns below only apply to spec files that run one after another on the same worker.

- `clearBookings()` truncates `booking_request` only — `ical_source` is seeded by global-setup; seed test iCal rows with `ON CONFLICT (id) DO UPDATE` and a fixed ID, never truncate the table in tests
- `page` is seeded by `db:migrate` (system pages `privacy`/`terms`, ADR-0020) — never `TRUNCATE page` in specs, and scope cleanup to rows the spec itself created (fixed id or slug prefix); a blanket `DELETE FROM page WHERE system = false` races other page specs sharing the same worker DB
- `getByText("some heading")` matches substrings — use `getByRole("heading", { name })` for section headings to avoid false positives against body copy containing the same words
- `booking-lifecycle.spec.ts` has a `beforeAll` that seeds `requested` bookings without `afterAll` cleanup; add `test.describe.configure({ mode: "serial" })` to any spec whose all-clear state can be dirtied by other spec files run earlier on the same worker (workers no longer share a DB, ADR-0027)

## Agent skills

### Issue tracker

Issues live in GitHub Issues, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout — one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
