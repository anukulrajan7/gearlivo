# ADR-0007: Clients (React 19, React Native CLI) and the shared SDK

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** §1.3 one internal app with role-based views, §3.1, §3.4 UX rules, AST-04 scanning, HND-02 evidence

## Context

The product needs a mobile staff app (camera, QR, offline) and a web admin. Customers and vendors use link pages only. Both internal clients need the same data rules, permission checks and pending-state handling.

## Decision

- **Web:** React 19 + Vite. It hosts the admin SPA and lightweight `/l/:token` pages. Link pages use the link REST API only, with no sync and no local DB.
- **Mobile:** React Native **CLI**, the team's standard.
  - **Known cost:** there are no OTA updates (CodePush has been retired) unless `expo-updates` is added, so fixes ship through store review.
  - **Native upgrades:** we do them ourselves.
- **SDK (`packages/sdk`):** the only data layer the UI may use.
  - **Query:** SQL on local SQLite, watched. Filtering and sorting happen here.
  - **Selector:** pure, memoized row → view-model functions. Shaping happens here. Unit-tested without React.
  - **Command:** generates `command_id`, picks the online or offline path (ADR-0004), exposes status.
  - **`useCan()`:** shares `can()` with the server.
  - **Adapters:** `/native` (op-sqlite + SQLCipher) and `/web` (wa-sqlite).
  - **React bindings:** built on `useSyncExternalStore`.
- **Design tokens (`packages/tokens`):** shared semantic tokens, 8px grid, WCAG 2.1 AA.
- **Independence:** the SDK and selector pattern are implemented from scratch. No code, design or internal spec from any employer is reused (PRD §1.4).

## Consequences

- **Easier:** web and mobile behave the same, and there is one place to optimise data access.
- **Harder:** the SDK API needs careful design up front.
- **Must test:** selector unit tests, command status transitions offline → online, golden-path E2E on both clients.
