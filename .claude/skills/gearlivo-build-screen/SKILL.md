---
name: gearlivo-build-screen
description: Build or review a Gearlivo web or mobile screen or composite. Use for UI components, screens, forms, tables, lists, copy keys, states (loading, empty, error, offline, stale, permission-denied) and accessibility. Starts with the spec gate (spec Approved, ADRs Accepted) and maps a spec screen ID to design-system composites, SDK hooks, i18n keys and tests. Triggers - "build the X screen", "add a screen", "implement SHL-S03", "new composite", "add copy keys".
---

# Build a Gearlivo screen

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

Standards: web in [`docs/standards/react-web.md`](../../../docs/standards/react-web.md), mobile in [`docs/standards/react-native.md`](../../../docs/standards/react-native.md). SDK rules (`STD-SDK-*`) are in the web doc.

## Step 0. Gate

Stop unless **both** are true:
1. The target spec in `docs/specs/<feature>/spec.md` has status **Approved**.
2. Every ADR it depends on is **Accepted** (ADR-0015 and ADR-0016 are Proposed until the founder accepts them).

If not, stop and say which spec or ADR blocks. Exception: a throwaway spike in `spikes/<name>/` with a `RESULT.md`; spike code is never promoted.

## Step 1. Find the screen ID

Open the spec's §6.1 screen inventory. Note the Screen ID (for example `SHL-S03`), platform (M/W/L), roles, primary action and requirement IDs. No ID in §6.1 means the screen is not specced: stop and update the spec first. Check §6.2 for content priority and layout. Mobile has no rental creation or reservation in P0 (H-10).

## Step 2. Map to composites

Use §6.3 (component mapping) and the design-system composite list: `StatusChip`, `RecordHeader` + `DetailLayout`, `PrimaryActionBar` + `DisabledReason`, `MoneyAmount`, `OrgDate`, `DataTable` (web) / `RecordList` (mobile), and so on. Rules:
- Use composites by spec name. No unmapped custom UI; if one is missing, raise a design-system request (spec §5.y).
- Tokens only: no raw colours, 8px grid.
- Composites are presentational (no `sdk`, no `db`).
- No board, kanban, inbox or comment-input views.

## Step 3. States matrix

Fill the spec §6.4 row for this screen. Every screen covers: loading (`LoadingSkeleton`), empty first run and filtered (`EmptyState`), error (`ErrorState`), offline (`OfflineBanner`), stale (`StaleLabel`), permission-denied or hidden, and disabled with reason (`DisabledReason`). Command rows show `Pending`, `Queued`, `Synced`, `Rejected` through `StatusChip`. Never show a queued custody or money change as confirmed. Online-only actions are disabled offline.

## Step 4. Accessibility

Walk spec §6.6 and the standards: WCAG 2.1 AA, keyboard and visible focus (web), `accessibilityRole`/`Label`/`State` (mobile), targets 24px/44px web and 48dp mobile, status as icon plus text, form errors linked, reduced motion, 200% text.

## Step 5. i18n keys

List every visible string as a key `<pfx>.<screen>.<element>` (shared text in `common.*`). ICU only, no concatenation, no literals. All 7 locales (en, hi, te, ta, kn, mr, bn) need the key; the pseudo-locale must not clip text. Money via `MoneyAmount`, dates via `OrgDate`.

## Step 6. SDK hooks only

Data comes from `packages/sdk` hooks. No `fetch`, Hono client, PowerSync or SQL in UI. Writes are SDK commands with real status. Permissions use `useCan()`. Table sort/filter is SDK query plus URL state (`validateSearch`) on web; lists are FlashList with ordered rows on mobile. Forms use react-hook-form with zod from `packages/contracts`.

## Step 7. Tests

Tests first (`mattpocock-skills:tdd`). Each requirement ID in §6.1 gets at least one test that cites it. Cover: every state in the matrix (Storybook story per state), axe (web), Playwright with `getByRole` (web) or Maestro with accessibility labels (mobile), offline command flow, and selector unit tests without React. Use `testID` only when no role or label works.

## Done when

Every requirement ID is met with evidence, lint passes, and divergence from the spec is written back into the spec. Commits cite requirement IDs.
