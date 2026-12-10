# Shared conventions

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** all code, commits and pull requests in `apps/*` and `packages/*`
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (Area 6, X-1..X-9)

Levels are explained in [`README.md`](README.md). The PR checklist and the code-review checklist at the bottom are what the `gearlivo-review` skill walks.

## Rules

### STD-SHR-01 (SHOULD) Naming

| Thing | Convention |
|---|---|
| Files | `kebab-case.ts` |
| React components | `PascalCase.tsx`, file name matches the export |
| Hooks | `useX` |
| Types | `PascalCase` |
| DB | `snake_case`, plural tables, `org_id` first column |
| Commands | verb first: `reserve_asset` |
| Permissions | `resource.action` |

No abbreviations outside the glossary in `docs/specs/_vocabulary.md`. Named exports for modules.
**Why:** One vocabulary for specs, code and tests.
**Enforced by:** `eslint-plugin-check-file` **[unverified]** or a small script; vocabulary check in the review checklist.

### STD-SHR-02 (MUST) Folders by module, not by type

**Rule:** `apps/api/src/modules/<module>/{routes.ts, commands/, queries/, index.ts}`. Only `index.ts` is importable across modules. UI packages: one folder per composite with `Component.tsx`, `Component.stories.tsx`, `Component.test.tsx`. Locale files per prefix (ADR-0016).
**Why:** Keeps the modular monolith modular (ADR-0003).
**Enforced by:** boundaries lint ([`STD-TS-06`](typescript.md)); a scaffold script `pnpm gen module` (planned) so structure is copied, not remembered.

### STD-SHR-03 (MUST) One error registry

**Rule:** `packages/contracts/errors.ts` lists, for every error: `code`, HTTP status, problem `type`, i18n key (`common.error.<code>`), retryable flag. Server, SDK, UI and tests all read it. A code never changes meaning. Every code has an `en` copy key.

| Family | Status |
|---|---|
| `VALIDATION_*` | 400 / 422 |
| `AUTH_*` | 401 |
| `FORBIDDEN` | 403 |
| `NOT_FOUND` | 404 |
| `*_CONFLICT`, `INVALID_TRANSITION` | 409 |
| `IDEMPOTENCY_KEY_REUSED` | 422 |
| `RATE_LIMITED` | 429 |
| `INTERNAL` | 500 |

**Why:** Aligned to CMD-017. One list stops server, UI and tests drifting. Note: for the batch endpoint, a rejection is a per-command result inside a 2xx (default, pending STD-OQ-05).
**Enforced by:** tests: codes unique; every code has an i18n key (ADR-0016 catalogue check); every `DomainError` maps to a code; OpenAPI lists codes per route.

### STD-SHR-04 (MUST) Money is integer paise end to end (default, pending STD-OQ-03)

**Rule:** Use a branded `Paise` type, never `float`. Default: `bigint` in domain, string in JSON, `bigint` column in DB. Format only in the `MoneyAmount` component, with Indian digit grouping (ADR-0016). Totals never go through `Number` if they might exceed safe integers.
**Why:** Float rounding on money is a classic bug. This is Gearlivo's own rule; there is no external source for it.
**Enforced by:** `no-restricted-syntax` for `parseFloat`, `toFixed`, `* 100`, `/ 100` in money files; property tests (testing doc); DB `bigint` with `CHECK`; review checklist. Form money inputs are strings parsed to paise in the schema.

### STD-SHR-05 (MUST) Dates: instants vs calendar dates, org timezone

**Rule:** Store instants as `timestamptz` (UTC) and calendar dates (rental start/end) as `date`. "Overdue" and day boundaries are computed in `packages/domain` with the org IANA timezone from session context. UI only formats, with `Intl.DateTimeFormat({ timeZone })`. Domain code never calls `Date.now()` or `Math.random()`; inject `Clock` and id-generator ports.
**Why:** An "overdue" label must agree on every device (ADR-0016). Hermes time-zone support is **[unverified]**; the ADR defers it to a spike.
**Enforced by:** `no-restricted-globals` for `Date`/`Math.random` in `packages/domain`; lint against `new Date(` with arguments, `.getHours()`, `.toLocaleDateString()` outside `packages/domain/time` and the `DateText`/`MoneyAmount` components; timezone tests under `TZ=UTC` and `TZ=Pacific/Kiritimati`.

### STD-SHR-06 (MUST) i18n keys and ICU messages

**Rule:** Keys are `<pfx>.<screen>.<element>`. ICU MessageFormat only. No string concatenation and no literal user-facing text in JSX, including template literals. Pseudo-locale in checks.
**Why:** Stable keys that specs can cite; Indian-language support (ADR-0016, status Proposed).
**Enforced by:** `eslint-plugin-i18next` `no-literal-string`; catalogue check; pseudo-locale run.

### STD-SHR-07 (SHOULD) Feature flags are short-lived and typed **[unverified]**

**Rule:** A flag is a typed entry in `packages/contracts/flags.ts` with owner, spec ID and expiry date. Delete the flag in the PR that removes the old path.
**Why:** Flags support parallel change during migrations, but long-lived flags rot. No primary source was opened; this is a proposal.
**Enforced by:** CI fails when a flag is past expiry (planned).

### STD-SHR-08 (MUST) Code review follows the reviewer standard

**Rule:** Approve when the change clearly improves code health, even if not perfect. Facts and data beat preference. Style questions defer to the lint config. Optional comments start with "Nit:". The checklists below apply.
**Why:** Google's published reviewer standard; keeps a solo review loop fast.
**Enforced by:** PR template (planned); the `gearlivo-review` skill.

### STD-SHR-09 (MUST) Conventional Commits with requirement IDs

**Rule:** Header `type(scope): description`. Scope is the module (`rentals`, `sdk`, `db`). Footers are git trailers. Use `!` or `BREAKING CHANGE:` for breaking changes. `feat` and `fix` carry a `Refs:` footer listing requirement IDs.
**Why:** AGENTS.md requires commits and PRs to cite requirement IDs.
**Enforced by:** commitlint **[unverified]** with a custom `Refs:` rule (planned); PR title check in GitHub Actions (planned).

```text
feat(rentals): reserve asset command

Refs: RNT-02, CMD-008
```

## PR checklist

Copy into the PR template (planned). Tick or write "n/a".

- [ ] Spec is Approved and its ADRs are Accepted; PR cites requirement IDs (`CMD-`, `GP-`, `EVD-`, `AIC-`, PRD IDs).
- [ ] Acceptance tests were written first and every cited ID has a test.
- [ ] Tenant scope: every query, export, link and AI context is scoped to one org.
- [ ] Sync rules changed? If yes, a leak test per role is included.
- [ ] Migration states its phase (`expand | migrate | contract`) and new tables have `org_id`, forced RLS and a policy.
- [ ] New copy has keys in `en`; error codes are in the registry.
- [ ] Security-sensitive change: ASVS item IDs listed ([`STD-SEC-14`](security.md)).
- [ ] Explainer updated (STD-DOC): `docs/explainers/<feature>.md` and the package README match the new behaviour.
- [ ] No new dependency without an Accepted ADR or a `spikes/` result.

## Code-review checklist

1. **Spec and IDs:** each requirement cited is met with evidence; no orphan behaviour.
2. **Tests first:** tests describe behaviour, use a real database where relevant, and tag IDs.
3. **Tenant scope:** `org_id` on data; `SET LOCAL app.org_id` in the transaction; no cross-tenant read or unique key.
4. **Permissions:** `can()` is present on every write handler, with the resource; no role-name checks in UI or handlers.
5. **Write order (CMD-008):** authenticate → org check → idempotency replay lookup → `can()` → validate → transaction (`SET LOCAL` → rules → writes → outbox → `command_log`). STD-OQ-04 resolved 2026-12-10 by the founder.
6. **No UI fetch or SQL:** data only via `packages/sdk` hooks.
7. **Boundaries:** no import breaks the table in [`typescript.md`](typescript.md); no `any`, `!`, `as`.
8. **Money and dates:** paise only; org-timezone logic in domain only.
9. **Append-only:** money and custody are never updated in place; corrections are new events.
10. **AI:** AI paths only produce proposals; PII redacted before provider calls.
11. **Scope:** nothing resembles tickets, boards, chat or email intake.
12. **Migration:** phase header present; contract step waits for the minimum supported mobile version (default, pending STD-OQ-08).
13. **Copy and a11y:** copy keys used, status not shown by colour alone, keyboard and screen-reader roles correct.
14. **Logs and errors:** no secrets in logs; errors map to the registry and problem+json.
15. **Nits:** marked "Nit:" and never block.
