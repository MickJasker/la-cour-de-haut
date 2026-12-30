# ADR-0032: oxlint replaces ESLint and React Doctor

**Status:** Accepted

## Context

TypeScript 7 no longer ships the JavaScript compiler API that `typescript-eslint` is built on, and `typescript-eslint` declares `typescript <6.1.0`. As `eslint-config-next` pulls it in, ESLint blocked the TypeScript 7 upgrade. ESLint was also stuck on version 9, because `eslint-plugin-react` does not support 10.

React Doctor did not block the upgrade, but its CI job failed only on errors and it reported none, so its roughly 90 warnings changed nothing.

## Decision

- **oxlint is the only linter**, configured in `oxlint.config.mts`. ESLint, its configs and React Doctor are removed.
- **Every rule is an error.** All `correctness` rules are on, plus the 19 rules that `eslint-config-next` enabled and oxlint files under other categories. Those need an explicit entry, or they are silently off.
- **Type-aware rules run through `oxlint-tsgolint`**, which bundles its own Go TypeScript compiler and so does not depend on the installed `typescript` version. All type-aware `correctness` rules are on, plus the ones listed in `oxlint.config.mts`.
  - **Off in tests and e2e only:** `no-unsafe-argument`, `no-unsafe-assignment`, `no-unsafe-member-access`, `no-unsafe-return` and `no-unsafe-type-assertion`. Mocks and parsed fixtures are `any` by nature.
  - **`no-unsafe-type-assertion` is on in `src`:** narrow with a type guard (`hasLocale`, `requireLocale`, `isRecord`) or a Zod schema instead of casting. Where TypeScript cannot express the type, such as `Object.fromEntries` over a typed registry, disable the rule for that line and give the reason.
  - **`no-unnecessary-condition` needs `noUncheckedIndexedAccess`**, which is on in `tsconfig.json`. Without it `const [row] = await db.select()` is typed as always present, so the rule calls `if (!row) notFound()` unnecessary. Where stored `jsonb` or an external feed can lack a value its type promises, correct the type and keep the check. Off in tests and e2e, where a redundant check does no harm.
  - **Off everywhere** (hits outside tests, oxlint 1.98):
    - `require-await` (13): the functions are `async` to meet a contract, such as a server action, `"use cache"` or an adapter interface that returns a promise.
    - `promise-function-async` (34): style only. Returning a promise directly is fine.
    - `no-deprecated` (12): not a type-safety rule, and a new deprecation in a dependency would fail CI on an unrelated upgrade.
    - `strict-boolean-expressions` (120), `no-confusing-void-expression` (94), `prefer-readonly-parameter-types` (626), `consistent-return` (11), `strict-void-return` (4), `prefer-optional-chain` (2) and any other type-aware rule missing from the config: strictness or style preferences outside the `typescript-eslint` recommended set.
- **The ADR-0026 status-write rule is an oxlint JS plugin**, `lint/booking-plugin.mts`, using the same selector as before. oxlint has no `no-restricted-syntax`.
- **oxlint is pinned to an exact version** and held in `renovate.json5`, because JS plugins are alpha. `status-write-rule.test.ts` runs the real config, so an upgrade that breaks the plugin fails the unit tests.
- **oxfmt replaces Prettier as the formatter**, configured in `.oxfmtrc.json`. It is pinned to an exact version and held in `renovate.json5` (the `oxfmt` rule has `enabled: false`), because it is pre-1.0 and a bump can reformat the repo and fail the Format job.

## Alternatives rejected

- **Keep ESLint next to TypeScript 7** by aliasing `typescript` to `@typescript/typescript6`, as the Next.js ESLint docs describe. It means maintaining two TypeScript versions until `typescript-eslint` supports 7, and it keeps the ESLint 9 hold.
- **Run oxlint and ESLint together.** It keeps the dependency chain this change is meant to remove.

## Consequences

- Four rules have no oxlint equivalent as of 1.100.0. We accept each gap instead of porting the rule (#287):
  - `react-hooks/config` and `react-hooks/gating` check React Compiler options and gating. We only set `reactCompiler: true`, so they have nothing to check. Revisit if we configure either.
  - `react/no-deprecated`: React 19 and its types have dropped many of the APIs it reports, so using those is a type error. `typescript/no-deprecated` would cover more, but stays off for the reason above.
  - `@next/next/no-location-assign-relative-destination`: the only `window.location` assignment in `src` is the locale switch, which must be a full navigation. Enable the native rule once an oxlint release has it ([oxc#26301](https://github.com/oxc-project/oxc/pull/26301)).
- `react/jsx-uses-react` and `react/jsx-uses-vars` only fed ESLint's unused-variable check and are not needed.
- `jsx-a11y` coverage grows from 6 rules to the whole `correctness` set. `prefer-tag-over-role` is off, because its suggestions do not fit our components.
- Without React Doctor we lose its React, Next.js and security heuristics. `oxlint-plugin-react-doctor` could bring many of them back, but we rejected it (#287). A trial of 0.9.23 gave 261 reports on `src`: 189 were about new functions, objects, arrays or JSX as props, which React Compiler largely makes moot. `server-auth-actions` only flagged the public booking form, and `verify-session.test.ts` already enforces auth in the admin. The plugin would also be a second one on oxlint's alpha plugin API.
- We also lose its dead-code report (unused files and exports), which needs the whole module graph and so cannot be an oxlint rule. #332 evaluates knip for this.
- `eslint-disable` comments keep working. An unused one is an error.
- CI runs `next typegen` before linting. Without the generated types lint still passes, but type-aware rules cannot check code that uses them.
