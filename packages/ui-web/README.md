# @gearlivo/ui-web: How it works

shadcn primitives (copied in, Radix, Tailwind 4) and the web composites, each with a `slots.json` manifest (ADR-0015).

Think of a kitchen. The primitives (`Button`, `Dialog`, `Table`) are plain pans and knives. The composites (`StateBadge`, `DataTable`, `RecordHeader`) are recipes built from them, with the house rules baked in: icon plus word for every status, copy from keys only, colours from tokens only. A screen asks for a recipe by name and never cooks from raw parts. Where the analogy breaks: the recipes cannot fetch their own data. A screen hands them ready values.

State of this package: client slice 1 (task T5) and slice 2 (task S2-T13). 18 primitives and 35 composites; the 18 slice-2 composites are listed under "Slice-2 composites". Requirements: DS-014 to 022, 027 to 031, 035 to 037, 039, 040, 041, 044, 064, 066, 067, 069 to 071 and CMT-034. Explainer: [`docs/explainers/ui-web.md`](../../docs/explainers/ui-web.md).

## Flow

```
screen (apps/web)
  |  <UiProvider i18n orgTimeZone>      one provider at the app root
  v
composite (src/composites/<name>/)     view-model props in, markup out
  |  t('common.…')   formatPaise()   formatOrgDate()      from @gearlivo/i18n
  |  lookupState()   state map                            from @gearlivo/tokens
  v
primitive (src/primitives/)            shadcn copy-in on radix-ui
  v
Tailwind 4 utilities  ->  CSS variables from @gearlivo/tokens (light, dark by system setting)
```

## Main files

| Path | Purpose |
|---|---|
| `src/index.ts` | The one public entry. Everything an app may import |
| `src/styles.css` | Imports Tailwind, `@gearlivo/tokens/css/tokens.css` and `tailwind/theme.css`. The app imports it once |
| `src/lib/ui-context.tsx` | `UiProvider` and `useT()`: the translate function, the locale and the organisation time zone |
| `src/lib/icon.tsx` | `Icon`: lucide only, always `aria-hidden`, sizes 16, 20, 24, 32 with the DS-066 stroke |
| `src/lib/state-icons.ts` | Static map from the state map's icon names to lucide components |
| `src/lib/cn.ts` | `cn()`: clsx plus tailwind-merge, taught our font-size and shadow token names |
| `src/lib/dev-error.ts` | `reportDevError()`: one place that logs a misused composite |
| `src/primitives/*.tsx` | The copied shadcn parts. The top comment of each file names the upstream style and version (STD-WEB-16) |
| `src/composites/<name>/<name>.tsx` | A composite, with its `slots.json` beside it |
| `test/` | Vitest, Testing Library, axe |

## Using it

```tsx
import '@gearlivo/ui-web/styles.css';
import { UiProvider, StateBadge } from '@gearlivo/ui-web';

<UiProvider i18n={i18n} orgTimeZone="Asia/Kolkata">
  <StateBadge group="asset" value="out" context="row" />
</UiProvider>
```

The app must have loaded the `common`, `shl` and `cmd` catalogue prefixes (`i18n.enterRoute`). A missing key shows as raw text.

## Slice-2 composites (S2-T13)

Presentational pieces for the rental golden path and smart-action screens. Each takes ready values and returns markup; no data, no fetch. All take `state` (or `viewState`) `'ready' | 'loading' | 'error'` with `onRetry`, through `StateGate` in `src/lib/state-gate.tsx`.

| Composite | Used by |
|---|---|
| `RentalHeader`, `RentalLineTable` | GP-S05 (money slot only with `showMoney`) |
| `AvailabilityCalendar`, `DateRangePicker` | GP-S02 (blocked ranges, typed entry equal to the calendar) |
| `ReservationConflictPanel` | GP-S03, GP-S04 |
| `ActionCard`, `ActionStepList` | SA-S02, SA-S05 |
| `ScanInput` | GP-S12, GP-S14 (wedge or typed serial, single manual reason) |
| `AccessoryChecklist` | GP-S12, GP-S14 (nothing pre-selected) |
| `EvidenceGrid` | GP-S12 (only `stored` counts) |
| `SignaturePad`, `TermsAcceptance` | GP-S10, GP-S12 (typed name is an equal method) |
| `DueList` | GP-S06 |
| `InspectionChecklist` | GP-S09 (closed check and finding keys) |
| `DepositBalanceCard`, `ProposalCard` | GP-S11, GP-S13, SA-S04 |
| `DiscrepancyList` | GP-S08, GP-S14 |
| `ContractDownloadButton` | GP-S05 |

Copy lives in `gp.*`, `sa.*` and (for state badges) `common.state.*`; the caller loads the `gp`, `sa` and `evd` prefixes with `enterRoute`.

## Rules the code follows

- Composites are presentational (DS-045). No `@gearlivo/sdk`, `db` or `domain` import, no `fetch`. The lint and dependency-cruiser enforce it.
- Only copy keys reach the screen (DS-039). Text a screen owns (a page title, a button label) comes in as children, already translated by the screen.
- Colours, radii and shadows come from token utilities (`bg-success-subtle`, `rounded-xs`, `shadow-elev-3`). The 8px grid lint is on: a 4px half step needs `data-inline-gap`.
- No blur, no backdrop filter, no pill badges (DS-064). `test/css.test.ts` compiles the real Tailwind output and checks it.
- Icons: `Icon` only. A status icon sits next to its word (DS-014).
- `StatusChip` owns a live region only with `announce` (default on for the `summary` variant and `PrimaryActionBar.Status`). The region is empty on mount. `DetailLayout.Main` is a `div` unless `as="main"`.
- Compound parts: `Composite.Part`. The parts are listed in `slots.json`, and `test/package.test.ts` fails if the file and the code disagree (DST-090).

## Lint contracts

Three attributes tell the design lints what an element is. Add them on the JSX element itself.

- `data-inline-gap` (DST-009): lets `gap-1`, `gap-x-1` and `gap-y-1` (4px) pass for the space between an icon and its label. `p-1`, `m-1` and `space-*-1` still fail. Every other value must be on the 8px grid.
- `data-script="latin"` (DST-079): on an element with a copy key, lets `tracking-tight` pass for large Latin type (24px and up). Without it, any `tracking-*` class on copy fails.
- `data-status-icon` (DST-055): marks a lucide icon that shows a status. The lint fails it unless a sibling in the same parent carries text, so status is never icon only. (`Icon` is not a lucide import, so the lint does not see it. The composites use `Icon` and put the word next to it.)

## Test setup: jsdom, not browser mode

Tests run in Vitest with the `jsdom` environment, Testing Library and `axe-core` called directly.

- Why jsdom: no browser download, runs in about 3 seconds, works in every CI job. The composites are markup and keyboard behaviour, which jsdom handles.
- What jsdom cannot do: layout and CSS variables. So colour contrast is not checked here (the tokens package checks every pair, DST-006), and "never wraps" or "48 px high" are checked by class name. The workbench (task T14) runs the same states in a real browser with `@axe-core/playwright` in light and dark, plus visual baselines.
- Light and dark: the helper toggles the `dark` class on `<html>` and runs axe in both. Structure is the same in both themes, so this catches ARIA problems only.
- Radix focus guards are meant to be focusable and `aria-hidden`, so the helper switches off only the `aria-hidden-focus` rule for `[data-radix-focus-guard]`. Every other rule still covers them.
- `vitest-axe` is not used: its last release is 0.1.0 and `axe-core` has a small direct API.

Run: `pnpm --filter @gearlivo/ui-web test`. Tests are named `"<ID>: ..."`.

## Pinned versions

| Package | Version | Note |
|---|---|---|
| `radix-ui` | 1.8.4 | The single package that current shadcn uses (`import { Dialog } from 'radix-ui'`) |
| `lucide-react` | 1.90.0 | Newest release past the one-day release-age gate; no exclusion line needed |
| `tailwindcss` | 4.3.5 | Utilities only. The theme comes from tokens |
| `class-variance-authority` | 0.7.1 | Variants |
| `clsx` / `tailwind-merge` | 2.1.1 / 3.7.3 | `cn()` |
| `input-otp` | 1.5.0 | `OtpInput` |
| `@testing-library/react` / `dom` / `user-event` / `jest-dom` | 16.3.3 / 10.4.2 / 14.6.15 / 8.0.0 | |
| `jsdom` / `axe-core` | 31.2.0 / 4.14.1 | |

## Not built here (on purpose)

`compact` variant of `OfflineBanner` (mobile), `DateRangeField`, the `typed` variant of `ConfirmDangerous`, TanStack Table plumbing in `DataTable`, a toast (DS-OQ-07), a theme switch (DS-OQ-02: system only), the Sidebar mobile sheet.
