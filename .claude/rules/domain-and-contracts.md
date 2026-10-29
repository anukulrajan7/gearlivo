---
paths:
  - "packages/domain/**"
  - "packages/contracts/**"
---

# Domain and contracts rules (pointer)

Full text: [`docs/standards/typescript.md`](../../docs/standards/typescript.md) and [`docs/standards/shared-conventions.md`](../../docs/standards/shared-conventions.md). Docs win over this file.

## Domain (`packages/domain`)

- **STD-TS-07 (MUST):** imports no framework and no `node:*`. Zod is not allowed here (default, pending STD-OQ-01).
- **STD-TS-05 (SHOULD):** expected outcomes return `Result<T, DomainError>`; no `throw` except `assertNever` (default, pending STD-OQ-02).
- **STD-TS-04 (MUST):** state machines are discriminated unions with exhaustive switches.
- **STD-SHR-05 (MUST):** time comes from an injected `Clock`; no `Date.now()`, no `Math.random()`. "Overdue" and day boundaries use the org IANA timezone.
- **STD-SHR-04 (MUST):** money is integer paise in a branded type; no `float`, `parseFloat`, `toFixed`, `* 100` (default `bigint`, pending STD-OQ-03).
- The permission catalog and `can()` live here. Never check roles by name elsewhere.

## Contracts (`packages/contracts`)

- **STD-TS-03 (MUST):** ids are branded through zod `.brand()` or parse helpers.
- **STD-SHR-03 (MUST):** `errors.ts` is the single error registry: `code`, HTTP status, problem `type`, i18n key `common.error.<code>`, retryable flag. A code never changes meaning.
- **STD-SHR-07 (SHOULD):** feature flags are typed entries with owner, spec ID and expiry **[unverified]**.
- `contracts` imports `domain` only. It is the source of OpenAPI and client types.
- Response schemas are explicit allow-lists, never a DB row (STD-SEC-04).

## Shared

- **STD-SHR-01 (SHOULD):** `kebab-case` files, verb-first command names, `resource.action` permissions, terms from `docs/specs/_vocabulary.md`.
- **STD-SHR-06 (MUST):** copy keys are `<pfx>.<screen>.<element>`; ICU only.
- Money and custody are append-only: corrections are new events or reversals.

If the session is in coach mode, coach the founder against these rules; don't write the solution.
