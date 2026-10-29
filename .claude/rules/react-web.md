---
paths:
  - "apps/web/**"
  - "packages/ui-web/**"
---

# React web rules

Full text: [`docs/standards/react-web.md`](../../docs/standards/react-web.md). Spec gate first: no screen code before the spec is Approved and its ADRs Accepted.

Top MUSTs:

- **STD-WEB-01** Follow the Rules of React; `react-hooks` lint must pass.
- **STD-WEB-02** No Effect where a render calculation or event handler works.
- **STD-SDK-01** No `fetch`, `XMLHttpRequest`, `WebSocket`, Hono client, PowerSync or SQL in UI. Data comes from `packages/sdk` hooks only.
- **STD-SDK-06** Writes are SDK command functions; show the real command status.
- **STD-SDK-07** Use `useCan()`; never check roles by name.
- **STD-WEB-06** Online-only commands show pending text and are disabled offline with a `DisabledReason`.
- **STD-WEB-07** Never show a queued custody or money change as confirmed (no `useOptimistic` for it).
- **STD-WEB-08** Rental creation and reservation are web only in P0 (H-10).
- **STD-WEB-09** Handle loading, empty, error, offline, stale and permission-denied on every screen.
- **STD-WEB-10** Forms use react-hook-form with the zod schema from `packages/contracts`.
- **STD-WEB-13** Filter and sort state lives in the URL via `validateSearch`.
- **STD-WEB-14** TanStack Table is manual mode; never sort or filter rows in JS.
- **STD-WEB-15** Use design-system composites by spec name. No unmapped custom UI.
- **STD-WEB-17** Composites are presentational: no `sdk`, no `db`.
- **STD-WEB-18** Tokens only: no raw colours, no arbitrary pixels, 8px grid.
- **STD-WEB-19** No board or kanban views.
- **STD-WEB-20..23** WCAG 2.1 AA; status is icon plus text; keyboard and focus; form errors linked.
- **STD-WEB-25..27** No string literals; keys `<pfx>.<screen>.<element>`; 7 locales; `MoneyAmount` and `OrgDate`.
- **STD-WEB-28** Playwright: `getByRole` first, `data-testid` only as fallback.

Compiler stance (default, pending STD-OQ-06): fix lint diagnostics now; no new `useMemo` without a reason once the compiler is on.
