# ADR-0032: oxlint replaces ESLint and React Doctor

**Status:** Accepted

## Context

TypeScript 7 no longer ships the JavaScript compiler API that `typescript-eslint` is built on, and `typescript-eslint` declares `typescript <6.1.0`. As `eslint-config-next` pulls it in, ESLint blocked the TypeScript 7 upgrade. ESLint was also stuck on version 9, because `eslint-plugin-react` does not support 10.

React Doctor did not block the upgrade, but its CI job failed only on errors and it reported none, so its roughly 90 warnings changed nothing.

## Decision

- **oxlint is the only linter**, configured in `oxlint.config.mts`. ESLint, its configs and React Doctor are removed.
- **Every rule is an error.** All `correctness` rules are on, plus the 19 rules that `eslint-config-next` enabled and oxlint files under other categories. Those need an explicit entry, or they are silently off.
- **Type-aware rules run through `oxlint-tsgolint`**, which bundles its own Go TypeScript compiler and so does not depend on the installed `typescript` version. All type-aware `correctness` rules are on, plus the rules below. Hit counts were measured on oxlint 1.98 (`-D typescript/<rule>`), split into `src` and tests.
  - **On, because they have no hits:** `no-mixed-enums`, `no-unnecessary-template-expression`, `no-unnecessary-type-conversion`, `no-unnecessary-type-parameters`, `no-unsafe-call`, `no-unsafe-class-instance-assignment`, `no-unsafe-enum-assignment`, `no-unsafe-enum-comparison`, `prefer-promise-reject-errors`, `restrict-plus-operands`, `return-await`, `switch-exhaustiveness-check`.
  - **On, with tests exempt:** `no-unsafe-argument` and `no-unsafe-member-access` have no hits in `src`; the 10 hits are mocks in tests, scoped out by an `overrides` entry.
  - **On, with fixes:** `no-misused-promises` had 4 hits in `src`. Three were `if (!first)` on a Drizzle query builder, which is a thenable; they now compare with `undefined`. One was an `async` `onSubmit` handler in `book-form.tsx`, which React ignores the promise of; it now discards it with `void`.
  - **Off:**
    - `require-await` (13 in `src`): Next.js requires pages, layouts and server actions to be `async`, and `promise-function-async` (36) asks for the same thing.
    - `no-unsafe-assignment` (7) and `no-unsafe-return` (4): every hit is an `any` that comes from the standard library (`JSON.parse`, `Object.fromEntries`). Fixing them means casting at each call site, not fixing a defect.
    - `no-unsafe-type-assertion` (65) and `no-unnecessary-type-assertion` (29): assertions at framework boundaries (FormData, Drizzle, route params). The second would be worth a clean-up pass of its own.
    - `no-unnecessary-condition` (76): reports defensive checks on values that are only typed as non-null, such as indexed access without `noUncheckedIndexedAccess`.
    - `no-unnecessary-boolean-literal-compare` (1) and `no-unnecessary-type-arguments` (3): style only.
- **The ADR-0026 status-write rule is an oxlint JS plugin**, `lint/booking-plugin.mts`, using the same selector as before. oxlint has no `no-restricted-syntax`.
- **oxlint is pinned to an exact version** and held in `renovate.json5`, because JS plugins are alpha. `status-write-rule.test.ts` runs the real config, so an upgrade that breaks the plugin fails the unit tests.

## Alternatives rejected

- **Keep ESLint next to TypeScript 7** by aliasing `typescript` to `@typescript/typescript6`, as the Next.js ESLint docs describe. It means maintaining two TypeScript versions until `typescript-eslint` supports 7, and it keeps the ESLint 9 hold.
- **Run oxlint and ESLint together.** It keeps the dependency chain this change is meant to remove.

## Consequences

- Four rules have no oxlint equivalent: `react/no-deprecated`, `react-hooks/config`, `react-hooks/gating` and `@next/next/no-location-assign-relative-destination`. (`react/jsx-uses-react` and `react/jsx-uses-vars` only fed ESLint's unused-variable check and are not needed.)
- `jsx-a11y` coverage grows from 6 rules to the whole `correctness` set. `prefer-tag-over-role` is off, because its suggestions do not fit our components.
- Without React Doctor we lose its dead-code report (unused files and exports) and its React, Next.js and security heuristics, such as sequential awaits and `server-auth-actions`. `oxlint-plugin-react-doctor` can bring the heuristics back as a JS plugin.
- `eslint-disable` comments keep working. An unused one is an error.
- CI runs `next typegen` before linting. Without the generated types lint still passes, but type-aware rules cannot check code that uses them.
