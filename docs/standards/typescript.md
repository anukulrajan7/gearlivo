# TypeScript standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** every `*.ts` and `*.tsx` file in `apps/*` and `packages/*`; config lives in `packages/config`
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (Area 1, findings TS-1..TS-9)

Decided already: TypeScript everywhere, Turborepo + pnpm, dependency direction ([ADR-0003](../architecture/adr/0003-modular-monolith-turborepo.md), [ARCHITECTURE §3](../architecture/ARCHITECTURE.md)). This doc adds the enforcement. Levels are explained in [`README.md`](README.md).

## Dependency edges (from ARCHITECTURE §3)

| Package | May import |
|---|---|
| `domain` | nothing |
| `contracts` | `domain` |
| `db` | `domain` |
| `sdk` | `contracts`, `domain`. Never `db` |
| `apps/*` | packages only. Apps never import each other |

## Rules

### STD-TS-01 (MUST) Strict base tsconfig

**Rule:** One `tsconfig.base.json` in `packages/config` that every package extends. It turns on `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`. `useUnknownInCatchVariables` comes with `strict`.
**Why:** `noUncheckedIndexedAccess` makes `arr[0]` be `T | undefined`, which removes the "empty list" crash class. Hono RPC also needs `strict: true` on server and client, with the same Hono version, or inferred types break.
**Enforced by:** `tsc --noEmit` per package in CI; a small script that fails if a package tsconfig turns a flag off.

### STD-TS-02 (MUST) typescript-eslint strict and stylistic, type-checked

**Rule:** Shared flat config uses `strict-type-checked` + `stylistic-type-checked` with `projectService: true`. Pin the typescript-eslint version and upgrade on purpose, because the strict preset is not semver-stable. CI runs `eslint --max-warnings 0`. `no-floating-promises` stays on.
**Why:** Catches unhandled promises and unsafe `any` flows before review.
**Enforced by:** ESLint config in `packages/config`; CI step.

### STD-TS-03 (MUST) Branded IDs

**Rule:** Every entity id, `command_id`, `org_id` and money value has a branded type. IDs are created only through `packages/contracts` zod `.brand()` or parse helpers. No raw `string` id in a function signature.
**Why:** Stops mixing `org_id` with `asset_id`; protects tenant isolation at compile time. The brand pattern is common, not an official TS feature **[unverified]** (TS Handbook not opened).
**Enforced by:** `no-restricted-syntax` against `as OrgId`-style casts outside the parse helpers; review checklist.

```ts
type OrgId = string & { readonly __brand: 'OrgId' };
```

### STD-TS-04 (MUST) Discriminated unions and exhaustive switches

**Rule:** Model asset and rental states, command status (`pending | queued | synced | rejected`, CMD-014) and error codes as discriminated unions. Every `switch` over them is exhaustive; use `assertNever()` from `domain`.
**Why:** A new state then breaks the build, not production.
**Enforced by:** `@typescript-eslint/switch-exhaustiveness-check` **[unverified: confirm it is in strict-type-checked]**; `assertNever()` helper.

### STD-TS-05 (SHOULD) Result for expected domain outcomes (default, pending STD-OQ-02)

**Rule:** In `packages/domain`, return a typed `Result<T, DomainError>` for expected outcomes such as `RESERVATION_CONFLICT` or `INVALID_TRANSITION`. Throw only for bugs and infrastructure faults. One mapper at the Hono boundary turns a `Result` error into problem+json (CMD-017). Handlers must not swallow exceptions, because throwing inside a transaction is how rollback happens (CMD-009). `Result` is our own ~20-line type.
**Why:** Domain conflicts are normal outcomes, not exceptions. Design guidance **[unverified]** by a primary source; Node best practices does support splitting expected from programmer errors.
**Enforced by:** `no-restricted-syntax` forbidding `throw` in `packages/domain/**` (except `assertNever`); unit test that every `DomainError.code` exists in the error registry ([`STD-SHR-03`](shared-conventions.md)).

### STD-TS-06 (MUST) Module boundaries in two layers (default tooling, pending STD-OQ-07)

**Rule:**
1. Package level: `package.json` dependencies list only the allowed edges in the table above. `turbo boundaries` is a second net only; the docs mark it experimental.
2. Import level: `no-restricted-imports` or `eslint-plugin-boundaries` for finer rules (for example `ui-*` may import `tokens` and `contracts` types only, ADR-0015). `dependency-cruiser` (or `madge`) in CI for cycles.

Each rule's error message names the ADR number.
**Why:** ADR-0003 says boundaries are "enforced by lint rules"; one tool alone is not enough. Flat-config support of `eslint-plugin-boundaries` is not confirmed **[unverified]**.
**Enforced by:** CI job "boundaries" running all three layers.

### STD-TS-07 (MUST) Domain imports no framework (zod pending STD-OQ-01)

**Rule:** `packages/domain/package.json` has an empty dependency allow-list. Lint forbids `node:*`, `react`, `hono`, `drizzle-orm` and `zod` (default, pending STD-OQ-01: zod lives in `contracts`, which wraps it).
**Why:** Domain runs on server and both clients; any framework import breaks that and ADR-0003.
**Enforced by:** `no-restricted-imports`; dependency-cruiser rule `domain-is-pure`.

### STD-TS-08 (AVOID) `any`, `!`, `as`, `@ts-ignore`

**Rule:** Do not use `any`, non-null `!`, `as` casts or `@ts-ignore`. `@ts-expect-error` is allowed with a description.
**Why:** Each one switches off the checker where bugs hide.
**Enforced by:** typescript-eslint strict set; `ban-ts-comment` with `allow-with-description`.

### STD-TS-09 (SHOULD) `import type` and `verbatimModuleSyntax`

**Rule:** Use `import type` for type-only imports and set `verbatimModuleSyntax`.
**Why:** Helps Metro and Vite, which transpile file by file. **[unverified]**: that part of the tsconfig page was not read.
**Enforced by:** tsconfig flag; `consistent-type-imports` lint (stylistic).

### STD-TS-10 (SHOULD) One public `index.ts` per module (proposal)

**Rule:** Each `apps/api/src/modules/<module>/` exposes only `index.ts` to other modules. Deep imports are banned from the start.
**Why:** Research's scaling question: past ~10 modules, deep imports become hard to undo. This is a proposal, not decided.
**Enforced by:** boundaries lint (STD-TS-06).

## Scaling question

When `apps/api` passes ten modules, do you want module APIs enforced by lint, or by review only? The docs assume lint (STD-TS-10).
