# @gearlivo/ui-native: How it works

React Native Reusables style primitives (written fresh on `@rn-primitives/*` and NativeWind v4), the `PortalHost` context, and the native composites with one `slots.json` each (ADR-0015, mobile half).

Think of it as a kit of ready-made screen parts. A screen asks for a `StatusChip` or a `ScanSheet` by name, hands it plain data and copy keys, and gets back a part that already has the right icon, word, size and screen-reader label. The part never fetches anything: where the analogy breaks is that the kit also owns accessibility and Back-key rules, so a screen cannot forget them.

State of this package: client slice 1, task T6. Requirements: DS-014, DS-017, DS-075 and the DST rows listed in the explainer ([`docs/explainers/ui-native.md`](../../docs/explainers/ui-native.md)), CMT-034.

## Rules this package keeps

- Presentational only: it never imports `sdk`, `db` or `domain`, and never calls `fetch` (DS-045, STD-RN-16). It may import `@gearlivo/i18n` and `@gearlivo/tokens`.
- Copy keys only (DS-039). The app wraps everything in `CopyProvider` (an `I18n` object and the organization time zone). Text slots take `copyKey` (and `values` for ICU parameters).
- Tokens only: classes come from the token preset, icon colours from `@gearlivo/tokens/native/theme`. Icons are `lucide-react-native` only, hidden from screen readers.
- No board, kanban, comment, chat or inbox shapes (AGENTS.md, DS-043).

## Flow

```
screen (apps/mobile)
  <CopyProvider i18n orgTimeZone>          copy/copy-provider.tsx
    <AppPortalHost />                      portal/portal-host.tsx  (one root host)
    <StatusChip status="queued" />         composites/<name>/<name>.tsx  -> primitives/*.tsx -> @rn-primitives/*
                                           composites/<name>/slots.json  (read by the workbench parity script, T14)
```

Main files:

| Path | What it is |
|---|---|
| `src/primitives/` | Button, Text, Input, Select, Dialog, AlertDialog, Switch, Card, Badge, Skeleton, Sheet (`@gorhom/bottom-sheet`) |
| `src/portal/` | `AppPortalHost`, `ModalPortalHost`, `usePortalHostProps` (build rule 1), `useBackClose` (build rule 4) |
| `src/composites/` | one folder per composite, each with its `slots.json`; `registry.ts` lists them for the parity test |
| `src/composites/scan-sheet/accept-frames.ts` | pure consecutive-frame accept logic (DS-075) |
| `src/lib/` | `cn`, `Icon` and `useThemeColor`, role-to-class tables, the icon map for the state map, `reportDevError` |

## Composites built in T6

`StateBadge`, `StatusChip` (and its `summary` variant), `OfflineBanner` (`compact`), `EmptyState`, `ErrorState`, `LoadingSkeleton`, `DisabledReason`, `ConfirmDangerous`, `PrimaryActionBar`, `AssetCard`, `RecordList`, `ScanSheet`, `OtpInput`, `LocaleSwitcher`, `MoneyAmount`, `OrgDate`.

## Lint contracts

Three attributes tell the design lints what an element is. Add them on the JSX element itself.

- `data-inline-gap` (DST-009): lets `gap-1`, `gap-x-1` and `gap-y-1` (4px) pass for the space between an icon and its label. `p-1`, `m-1` and `space-*-1` still fail. Every other value must be on the 8px grid.
- `data-script="latin"` (DST-079): on an element with a copy key, lets `tracking-tight` pass for large Latin type (24px and up). Without it, any `tracking-*` class on copy fails.
- `data-status-icon` (DST-055): marks a lucide icon that shows a status. The lint fails it unless a sibling in the same parent carries text, so status is never icon only.

The `i18next/no-literal-string` lint flags a JSX attribute named `copyKey` that holds a literal. Inside this package keys are held in a constant (`copyKey={RETRY_KEY}`). Screens in `apps/mobile` will hit the same lint (see the explainer, T12 notes).

## How to run and test

```sh
pnpm --filter @gearlivo/ui-native test        # Jest, react-native preset, React Native Testing Library
pnpm --filter @gearlivo/ui-native typecheck
pnpm --filter @gearlivo/ui-native lint
```

Jest does not run the NativeWind class engine, so a test cannot see styles. Tests check roles, labels, state, announcements and a `data-variant` or `data-appearance` marker instead. Real styling is checked in the workbench and on the emulator (T14, T15).
