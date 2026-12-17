# Web UI kit (ui-web): how it works

- **Status:** Current
- **Last updated:** 2026-12-12
- **Owner area:** `packages/ui-web`

## 1. What it does, in simple English

Think of a set of ready-made forms at a government office. Every form has the same boxes in the same places, so clerks never relearn them, and nobody can leave out the signature box. The web UI kit is that set of forms for screens: a status badge, a data table, a record header, a money amount. A screen picks the form by name and fills it with values. It cannot redraw the form. Where the analogy breaks: the forms also speak. They read their words from the language catalogue and their colours from the design tokens, so a Hindi user or a dark-mode user gets the same screen with no extra code.

The user gets screens where every status shows an icon and a word (never colour alone), money always reads the same way, dates are always in the organisation's time zone, and every control works from the keyboard.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| DST-014 | Detail layout: landmarks, two columns from `lg`, centred at 1440 px (class level; real viewports are checked in the workbench) | `packages/ui-web/test/records.test.tsx` |
| DST-017 | Every state-map entry renders as a badge with a word and a hidden icon; no two look the same in grayscale | `packages/ui-web/test/status.test.tsx` |
| DST-018 | A status change is spoken in a polite live region and focus does not move | `packages/ui-web/test/status.test.tsx` |
| DST-020, CMT-034 | The four command statuses and their labels; icon plus text; accessible name equals the label | `packages/ui-web/test/status.test.tsx` |
| DST-021 | A record with a queued command shows the server state plus "Saved on this phone", never the intended state | `packages/ui-web/test/records.test.tsx` |
| DST-022 | An unknown state shows "Unknown status", logs a dev error, does not throw | `packages/ui-web/test/status.test.tsx` |
| DST-024 | The timeline has no input, textarea, contenteditable or input-like slot | `packages/ui-web/test/data.test.tsx` |
| DST-025, DST-026 | The table emits the sort and never sorts rows; sort header is a button with `aria-sort`; the change is announced | `packages/ui-web/test/data.test.tsx`, `package.test.ts` |
| DST-035 | One primary action, the extra one is demoted; 48 px primary | `packages/ui-web/test/records.test.tsx` |
| DST-036 | A disabled action keeps focus and shows its reason as text with `aria-describedby` | `packages/ui-web/test/records.test.tsx` |
| DST-037 | Confirm dialog: `alertdialog`, focus on Cancel, Esc cancels, confirm names the action | `packages/ui-web/test/records.test.tsx` |
| DST-039 | Money: Indian grouping, exact big values, spoken label, qualifier, no wrapping | `packages/ui-web/test/data.test.tsx` |
| DST-040 | Org-zone dates; a plain date never shifts | `packages/ui-web/test/data.test.tsx` |
| DST-055 | Only lucide icons; icons hidden from assistive tech | `packages/ui-web/test/package.test.ts`, `status.test.tsx` |
| DST-058 | "Required" / "Optional" in words; invalid field points at its error (the error summary and focus move belong to the form screen) | `packages/ui-web/test/records.test.tsx` |
| DST-085 | Radii 4 / 6 / 8 / 12, card without shadow, no blur in sources or built CSS | `packages/ui-web/test/primitives.test.tsx`, `css.test.ts` |
| DST-087 | Icon strokes 2 and 1.75; empty and error icons are 32 px | `packages/ui-web/test/status.test.tsx` |
| DST-088 | Row context drops the tint from normal states; a screen cannot force a tint | `packages/ui-web/test/status.test.tsx` |
| DST-090 | `PrimaryActionBar.Status`, `RecordHeader.Breadcrumb` and the other slots exist in `slots.json`; breadcrumb is a named nav | `packages/ui-web/test/package.test.ts`, `records.test.tsx` |
| DST-091 | `EmptyState` all-clear and blocked | `packages/ui-web/test/status.test.tsx` |
| DST-092 | Timeline order by happened-at in org time, late entries marked, reversal under its entry, custody variant | `packages/ui-web/test/data.test.tsx` |
| DS-037 | Axe clean in light and dark for every composite and primitive | every test file |
| DS-OQ-17 | `StatusChip` `summary` variant (All synced, Sending N, N waiting, N not accepted, Sign in to send, Offline) | `packages/ui-web/test/status.test.tsx` |

Not verified at T5: colour contrast (jsdom has no layout or CSS variables) and the DST-014 real-layout checks (two columns at `lg`, centring at 1440 px, which are checked by class name here). T14 does both in a real browser with axe and layout assertions.

`MoneyAmount` never uses float maths: `paise` is a `bigint` or a safe integer. An unsafe or fractional `number` is reported as a development error (DS-030) and is not formatted as if it were exact; a `bigint` above 2^53 keeps every digit.

## 3. The step-by-step flow

n/a for SDK, API, DB and outbox: this is a presentation package and touches none of them. The path inside the browser:

1. **App root:** `apps/web` wraps the tree in `UiProvider` (`src/lib/ui-context.tsx`) with the i18n instance and the organisation time zone, and imports `@gearlivo/ui-web/styles.css` once.
2. **Screen:** an app route reads SDK hooks and passes plain values to a composite, for example `<StatusChip status="queued" />`.
3. **Composite:** `src/composites/<name>/<name>.tsx`. Words come from `t(key)`. Money and dates come from `formatPaise` and `formatOrgDate` in `@gearlivo/i18n`. State colour, icon and key come from `lookupState` in `@gearlivo/tokens`.
4. **Primitive:** `src/primitives/*.tsx` (shadcn copy-in on `radix-ui`) provides focus handling, dialogs and menus.
5. **Style:** Tailwind utilities map to token CSS variables. Light and dark switch by the system setting only (DS-OQ-02).
6. **Manifest:** each composite has a `slots.json` (`composite`, `platforms` array, `slots`, `variants` as an object keyed by axis). `packages/ui-native` uses the same shape, plus an optional `slotProps` key (slots that are render props, not child parts; ui-web has none today). The workbench parity script reads both sets (T14) and must ignore `slotProps` when it compares slot names, or compare it only when both sides have it. `packages/ui-native/test/slots.test.ts` reads the ui-web files from disk and checks both sets against one shape.

### How to add a composite

1. Write the failing test named `"<ID>: ..."` in `test/`.
2. Create `src/composites/<name>/<name>.tsx` and `slots.json`. Slots are `Object.assign(Root, { Part })`.
3. Export it from `src/index.ts`. `test/package.test.ts` fails until the manifest and the exported parts match.
4. Words by `useT()` only. Colours by token utilities only. Spacing on the 8px grid.

## 4. Where the data lives

n/a: no database table. The package holds no data and reads none: every value arrives as a prop. No `org_id` or RLS applies here.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| A label shows as raw text such as `cmd.status.queued` | The route did not load that catalogue prefix | `i18n.enterRoute(['common','shl','cmd'])` in the app | n/a |
| `UiProvider is missing` error | A composite rendered outside the provider | app root, test helper `renderUi` | n/a |
| Console: `StateBadge: no state-map entry for asset.x` | A state value the state map does not know | `packages/tokens/state-map.json` | n/a |
| Console: `StateBadge: subtle is not allowed ... in row context` | A screen tried to force an appearance (DS-067) | the caller of `StateBadge` | n/a |
| Console: `PrimaryActionBar: more than one Primary` | Two primary actions in one bar (DS-027) | the screen using the bar | n/a |
| Two or more live regions announce the same list | Several `StatusChip`s mounted with `announce` | `announce` is on by default only for the `summary` chip and `PrimaryActionBar.Status`; leave it off in rows | n/a |
| A Tailwind class has no effect | The class is not a token utility, or the app's CSS does not scan this package | `src/styles.css` (`@source`), `test/css.test.ts` | n/a |
| Axe `aria-hidden-focus` on a dialog | Radix focus guards, expected | the helper skips only the `aria-hidden-focus` rule, and only for `[data-radix-focus-guard]` | n/a |
| Nested `main` landmark | `DetailLayout.Main` inside the shell's `main` | `Main` is a `div` by default; use `as="main"` only where no shell supplies the landmark | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/tokens build
pnpm --filter @gearlivo/ui-web test
pnpm --filter @gearlivo/ui-web typecheck lint
```

Run one file: `pnpm --filter @gearlivo/ui-web exec vitest run test/status.test.tsx`. A dev error appears as `[@gearlivo/ui-web] StateBadge: no state-map entry for asset.teleported; showing "Unknown status" (DS-018).`

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| shadcn/ui | new-york-v4 style, copy-in | https://ui.shadcn.com/docs | Components are copied and edited, not installed; they import from the single `radix-ui` package; `data-slot` attributes |
| Radix Primitives | `radix-ui` 1.8.4 | https://www.radix-ui.com/primitives/docs | `AlertDialog` focuses Cancel first and closes on Esc; `Slot` merges props into a child; focus guards are `aria-hidden` and focusable |
| Tailwind CSS | 4.3.5 | https://tailwindcss.com/docs | `@theme inline` variables become utilities (`max-w-list` from `--container-list`); utility classes must appear as whole strings; `compile()` is used in `test/css.test.ts` |
| lucide-react | 1.90.0 | https://lucide.dev/guide/packages/lucide-react | Named icon imports; `nonScalingStroke` replaces the deprecated `absoluteStrokeWidth` and keeps the `stroke-width` attribute equal to the drawn stroke |
| input-otp | 1.5.0 | https://github.com/guilhermerodz/input-otp | One real input with `autoComplete="one-time-code"`; `onComplete` fires on the last digit; needs `document.elementFromPoint` (stubbed in jsdom) |
| Testing Library | react 16.3.3, user-event 14.6.15 | https://testing-library.com/docs/react-testing-library/intro/ | Query by role and name; `userEvent.paste` |
| axe-core | 4.14.1 | https://github.com/dequelabs/axe-core | `axe.run({ include, exclude }, options)`; colour contrast needs a real browser, so it is off in jsdom **[unverified]** that no other rule is silently skipped in jsdom |
