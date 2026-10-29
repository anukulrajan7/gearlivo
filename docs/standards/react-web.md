# React web standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** `apps/web`, `packages/ui-web`, and (for the `STD-SDK` rules) `packages/sdk`
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (Areas 2, 3 and 6)
- **Related:** [README](README.md) · [typescript.md](typescript.md) · [shared-conventions.md](shared-conventions.md) · [security.md](security.md) · [testing.md](testing.md) · [react-native.md](react-native.md)

Levels: **MUST** is a hard rule, **SHOULD** needs a reason to skip, **AVOID** needs a reason to do. Tags like `(default, pending STD-OQ-06)` mean the rule follows the research default until the founder answers that open question in the README.
Nothing here overrides an Accepted ADR, `AGENTS.md` or a plan decision (H-n). ADR-0015 and ADR-0016 are still **Proposed**; rules that lean on them say so.

## 1. React and effects

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-01 | MUST | Follow the Rules of React: pure components and hooks, immutable props and state, hooks at the top level, never call a component as a function. | Other React tools (Compiler, StrictMode) assume it. | Lint (`eslint-plugin-react-hooks` recommended, incl. `purity`, `immutability`, `refs`); `<StrictMode>` in dev |
| STD-WEB-02 | MUST | No Effect where a render calculation or event handler works. Reset state with `key`; subscribe with `useSyncExternalStore`. | Effects that set state cause extra renders and bugs. | Lint (`set-state-in-effect`); review checklist |
| STD-WEB-03 | SHOULD | Every `useEffect` names the external system it syncs with. AVOID `useEffect` inside `packages/ui-web` composites. | Composites are presentational (DS-045). | Review checklist; lint warning |
| STD-WEB-04 | SHOULD | React Compiler: fix its lint diagnostics now; turn the compiler on in `apps/web` and `packages/ui-web` after the Vite spike passes. *(default, pending STD-OQ-06)* | Compiler skips code it cannot prove safe; diagnostics work without it. | Lint; spike `RESULT.md` |
| STD-WEB-05 | AVOID | New `useMemo` / `useCallback` / `React.memo` in UI code without a one-line reason, once the compiler is on. *(default, pending STD-OQ-06)* | The compiler does this work. | Review checklist |

```tsx
// Derived value: compute in render, no Effect, no extra state.
const overdue = rentals.filter(isOverdue)
```

## 2. SDK-only data access

These `STD-SDK` rules cover every client. [react-native.md](react-native.md) points here.

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-SDK-01 | MUST | UI never calls `fetch`, `XMLHttpRequest`, `WebSocket`, the Hono client, PowerSync or SQL. Data comes from `packages/sdk` hooks only. | AGENTS.md hard rule; ADR-0007. | Lint (`no-restricted-globals` in `apps/*/src/**`, `packages/ui-*`; `no-restricted-imports` for `hono/client`, `@powersync/*`, `wa-sqlite`, `@op-engineering/op-sqlite`, `drizzle-orm`) |
| STD-SDK-02 | MUST | `/l/:token` link pages use a thin `packages/sdk/link` client, never raw `fetch` in components. | Link pages have no sync and no local DB (ADR-0007). | Lint; review checklist |
| STD-SDK-03 | MUST | `packages/sdk` never imports `packages/db`. Only the adapters (`/native`, `/web`) import PowerSync or SQLite drivers. | ADR-0003, ADR-0012 (`SyncAdapter` swap). | Lint + CI boundaries job (tooling pending STD-OQ-07) |
| STD-SDK-04 | MUST | Filtering and sorting live in the SDK query. Selectors are pure functions, memoized, and import no React. | ADR-0007; unit-testable without React. | Lint (no `react` import in `packages/sdk/core`, `*.selector.ts`); unit tests |
| STD-SDK-05 | SHOULD | Keep manual memoization in SDK selectors even after the compiler is on. | Selectors are plain functions outside React; compiler coverage is **[unverified]**. | Review checklist |
| STD-SDK-06 | MUST | Every write is an SDK command function. It creates `command_id` and picks the online or offline path. UI shows the real command status. | ADR-0004. | Review checklist; E2E offline handover |
| STD-SDK-07 | MUST | Permission checks use `useCan()`. Never check a role by name. | AGENTS.md. | Lint (`no-restricted-syntax` on role strings, proposed); review |

## 3. Pending, optimistic and offline UI

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-06 | MUST | Online-only commands (reserve, approve, cancel, money, role change) show `Reserving…` style pending text and are disabled offline with a `DisabledReason`. | ADR-0004 path 2. | Storybook story per state; Playwright |
| STD-WEB-07 | AVOID | `useOptimistic` for custody or money changes. A queued change shows `Queued`, never confirmed. | PRD §9.4: never show a queued custody change as confirmed. | Review checklist; one `StatusChip` story per command status |
| STD-WEB-08 | MUST | Rental creation and reservation screens exist on web only in P0. | H-10. | Review checklist |
| STD-WEB-09 | MUST | Every screen handles loading, empty (first run and filtered), error, offline, stale and permission-denied, using `LoadingSkeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`, `StaleLabel`. Hide a tab with zero read scope. | Spec §6.4 states matrix; H-9. | Storybook states; Playwright |

## 4. Forms, router and tables

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-10 | MUST | Forms use react-hook-form with the zod schema from `packages/contracts`. No `yup`, `joi` or inline schemas in `apps/*`. | H-7, ADR-0015; one schema for server and client. | Lint (`no-restricted-imports`); review |
| STD-WEB-11 | MUST | Give every field a `defaultValues` entry (never `undefined`). Put rules in the schema, not in `register`. Use `valueAsNumber` for numbers. Prefer `mode: 'onTouched'`. | RHF docs. | Helper `useContractForm(schema)`; review |
| STD-WEB-12 | MUST | Money fields hold a string in the form and parse to integer paise in the schema. | Shared money rule (see shared-conventions.md); type pending STD-OQ-03. | Property tests; review |
| STD-WEB-13 | MUST | Every route with filters or sort has `validateSearch` (zod, `.catch()` for defaults). Read with `Route.useSearch()`. | H-7; URL is state. | Review checklist; unit test for bad params |
| STD-WEB-14 | MUST | TanStack Table runs in manual mode. Never sort or filter rows in JS. | ARCHITECTURE §8; H-7. | Lint (ban `getSortedRowModel`, `getFilteredRowModel`); option names **[unverified]** |

## 5. Composition, tokens and no board views

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-15 | MUST | Build screens from design-system composites by their spec names (`StatusChip`, `RecordHeader`, `DetailLayout`, `PrimaryActionBar`, `DisabledReason`, `MoneyAmount`, `OrgDate`, `DataTable`, ...). No unmapped custom UI. | Design-system spec §6.3; same names on mobile. | Review checklist; Storybook |
| STD-WEB-16 | SHOULD | shadcn code is ours: edit it, prefer composition (`Card.Header`), and note the upstream version in a comment in each copied file. | ADR-0015 consequence; hand-applied upstream fixes must be findable. | Review checklist |
| STD-WEB-17 | MUST | Composites are presentational. They take view-model props, import only `tokens` and `contracts` types, never `sdk` or `db`. | DS-045, ADR-0015. | Lint (`no-restricted-imports`) |
| STD-WEB-18 | MUST | Use tokens for colour, spacing, radius and type. No raw hex/rgb, no arbitrary pixel values. Spacing follows the 8px grid (4px only for inline gaps). | DS-008, DS-010, H-2. | Lint (ADR-0015 grid lint); CI contrast script (DS-005) |
| STD-WEB-19 | MUST | No board, kanban, inbox or comment-input views, anywhere. | AGENTS.md; DS-043. | Review checklist; design-system export test |

## 6. Accessibility

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-20 | MUST | Meet WCAG 2.1 AA. Use native HTML first; add ARIA only when needed (a role is a promise of keyboard behaviour). | APG; PRD §9.4. | axe in Storybook and Playwright (DS-037); `getByRole` locators; `eslint-plugin-jsx-a11y` **[unverified]** |
| STD-WEB-21 | MUST | Every state is shown as icon plus text, never colour alone. Status icons have an adjacent label; decorative icons are hidden from assistive tech. | PRD §9.4; DS-041. | `StatusChip` / `StateBadge` own it; review |
| STD-WEB-22 | MUST | Everything works by keyboard with a visible focus ring (3:1). Targets are at least 24px, and 44px for primary actions. The 24px rule is a Gearlivo rule (WCAG 2.5.8 is 2.2 only). | DS-035, DS-036. | Storybook + Playwright keyboard tests |
| STD-WEB-23 | MUST | Form errors use `aria-invalid` and `aria-describedby`; a failed submit moves focus to an error summary. | DS-044. | Playwright; review |
| STD-WEB-24 | SHOULD | Respect reduced motion and 200% zoom. | DS-011, DS-038. | Storybook visual tests |

## 7. i18n

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-25 | MUST | No user-visible string literals or template-literal text in JSX. Use keys `<pfx>.<screen>.<element>` (shared text under `common.*`). ICU messages only, no concatenation. | ADR-0016 (Proposed), H-8. | Lint (`eslint-plugin-i18next` `no-literal-string`); catalogue check |
| STD-WEB-26 | MUST | Ship all 7 locales (en, hi, te, ta, kn, mr, bn); a missing key in any locale fails CI. Never reuse a key for a different meaning. | H-24, ADR-0016 amendment. | CI catalogue check; pseudo-locale (`en-XA`, +40%) overflow test |
| STD-WEB-27 | MUST | Show money with `MoneyAmount` and dates with `OrgDate`. Never call `toFixed`, `parseFloat` or `toLocaleDateString` in UI. Org timezone, Latin digits. | ADR-0016. | Lint (`no-restricted-syntax`) |

## 8. Locators

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-WEB-28 | MUST | Playwright locators: `getByRole` and visible text first. Use `data-testid` only when no role or label works, named `<screen>.<element>` like the copy key. Assert with web-first assertions. | Playwright best practices; H-11. | `eslint-plugin-playwright` **[unverified]**; review |

## 9. Open items

- `STD-OQ-06` React Compiler on or off (WEB-04, WEB-05).
- `STD-OQ-03` Money type, `number` or `bigint` (WEB-12).
- `STD-OQ-07` Boundary tooling (SDK-03).
