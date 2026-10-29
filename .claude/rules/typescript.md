---
paths:
  - "**/*.{ts,tsx}"
---

# TypeScript rules (pointer)

Full text, rationale and enforcement: [`docs/standards/typescript.md`](../../docs/standards/typescript.md). Docs win over this file.

The spec gate applies: no application code until the spec is Approved and its ADRs are Accepted (spikes in `spikes/` excepted).

## Top MUSTs

- **STD-TS-01:** extend the strict `tsconfig.base.json` from `packages/config`. Never switch a strict flag off in a package.
- **STD-TS-02:** typescript-eslint `strict-type-checked` + `stylistic-type-checked`; zero warnings.
- **STD-TS-03:** branded types for entity ids, `command_id`, `org_id` and money. No raw `string` id in a signature, and no `as` cast to a brand outside the parse helpers.
- **STD-TS-04:** states and error codes are discriminated unions; every `switch` is exhaustive (`assertNever`).
- **STD-TS-06:** respect the dependency edges:
  - `domain` imports nothing
  - `contracts` and `db` import `domain` only
  - `sdk` imports `contracts` and `domain`, never `db`
  - apps never import each other
- **STD-TS-07:** `packages/domain` imports no framework (`node:*`, `react`, `hono`, `drizzle-orm`; zod too, default pending STD-OQ-01).

## SHOULD and AVOID

- **STD-TS-05 (SHOULD):** return `Result<T, DomainError>` for expected domain outcomes; throw only for bugs and infrastructure faults (default, pending STD-OQ-02).
- **STD-TS-08 (AVOID):** `any`, `!`, `as`, `@ts-ignore`. `@ts-expect-error` needs a reason.
- **STD-TS-09 (SHOULD):** `import type`.
- **STD-TS-10 (SHOULD):** other modules import only a module's `index.ts`.

## Reminders from AGENTS.md

- UI code never calls `fetch` or SQL; it uses `packages/sdk` hooks only.
- Never check roles by name; use `can()`.
- Do not add Express, MongoDB, tRPC or a second realtime channel.

If the session is in coach mode, coach the founder against these rules; don't write the solution.
