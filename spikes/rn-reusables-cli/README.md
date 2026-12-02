# Spike: React Native Reusables on bare RN CLI

- **Status:** Started 2026-10-30, not finished. Android debug evidence only; no verdict yet (see [RESULT.md](RESULT.md)).
- **Date written:** 2026-10-27
- **Time box:** 2 working days. Stop at the end of day 2 and record whatever was learned.
- **Blocks:** [ADR-0015](../../docs/architecture/adr/0015-ui-stack-and-tokens.md) (mobile half) and the Approval of the [design-system spec](../../docs/specs/design-system/spec.md) (DS-OQ-03, DS-047).
- **Rule:** per [AGENTS.md](../../AGENTS.md), this is a throwaway spike. Its code is never promoted into `apps/mobile`. The only deliverable that survives is `RESULT.md`.

## Question to answer

Do **NativeWind v4 + React Native Reusables (RNR) + `@rn-primitives` (with `PortalHost`) + `react-native-vision-camera`** work together on a **bare React Native CLI** app (not Expo) with the **New Architecture** enabled, on **iOS and Android**, in debug and release builds?

Secondary (non-blocking, record anyway): Hermes `Intl`, bundled fonts with tabular numerals, FlashList, `@gorhom/bottom-sheet`, on-device Storybook, token variables.

## Why it matters

RNR documents mainly Expo. We use RN CLI (ADR-0007) and the camera is the core of the scan flow (AST-04, HND-02). If RNR or its portal does not work here, the mobile composites need a different base (see "Outcomes").

## Setup rules

- Work in a scratch directory under `spikes/rn-reusables-cli/app/` (git-ignored by the team's choice; do not commit `node_modules` or build output).
- Record exact versions of every package and tool at the top of `RESULT.md`. Use the latest stable at spike time; do not pin to what this brief remembers.
- Real devices preferred: one iPhone and one mid-range Android phone (4 GB RAM class). Simulators are acceptable only for steps marked (sim ok).

## Steps

### Day 1: build and render

| # | Step | Notes |
|---|---|---|
| 1 | Create a bare RN CLI app with the New Architecture on (Android `newArchEnabled=true`; iOS `RCT_NEW_ARCH_ENABLED=1` on `pod install`). Confirm Hermes is on. Build and launch debug on both OSes | Record RN version |
| 2 | Add Tailwind (the major NativeWind v4 requires), NativeWind v4: Babel preset, Metro config wrapper, `global.css`, TypeScript env file. Render a `className` on a `View` | Note whether Tailwind 4 / NativeWind v5 is usable instead |
| 3 | Add the RNR setup the docs describe: `cn` helper, base components (Button, Text, Card, Badge, Input, Select, Dialog, AlertDialog, Popover, Tooltip, Skeleton), the `@rn-primitives/*` packages and `PortalHost` at the app root. Note which components exist and which do not (Table, Sheet, Toast, Combobox, Date picker per design-system Appendix D) | Compare with the inventory table; list every difference |
| 4 | Token stub: hand-write a `global.css` with ten of our variable names (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted`, `--border`, `--ring`, `--success`, `--danger`, `--warning`) in light and dark, mapped in a Tailwind preset. Prove classes like `bg-primary text-primary-foreground` resolve | Proves the "same variable names" claim (DS-002) |
| 5 | Dark mode follows the system: change the OS appearance while the app runs; confirm re-theme without restart. Record which form NativeWind v4 reads (`media` or class) | DS-004 |
| 6 | Portals: open Select, Dialog, AlertDialog, Popover and Tooltip. Confirm they render above content, receive touches and dismiss correctly. Then open the same inside a native `Modal` and inside a `react-native-screens` modal / form sheet screen. Record whether they appear under the native modal | Known RN risk |
| 7 | Release builds: build release on iOS and Android and repeat steps 2, 4, 6 | Metro/Babel differences often show only in release |

### Day 2: camera, performance, extras

| # | Step | Notes |
|---|---|---|
| 8 | Add `react-native-vision-camera` with its dependencies (worklets / Reanimated as required). Request permission. Show a preview with the code scanner enabled for QR and Code 128 | Record versions of vision-camera, Reanimated, worklets |
| 9 | Compose: camera preview full screen with an RNR `Button` overlay, a `Dialog` and a `Select` opened above it (portal over camera). Scan one QR and one Code 128 label; show the result in an overlay with text feedback, a haptic and a sound | The `ScanSheet` shape |
| 10 | Permission denied path: deny camera; confirm the screen shows a manual serial `Input` with a reason field | `ScanSheet` fallback |
| 11 | Fonts: bundle Inter, Noto Sans Devanagari, JetBrains Mono. Render Latin text, Devanagari sample (two lines), a serial in mono, and numbers with `fontVariant: ['tabular-nums']` in a column. Judge alignment and clipping on both OSes | DS-009, DS-040 |
| 12 | `Intl` on Hermes (both OSes): `new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(150000)` → expect `₹1,50,000.00`; `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'` while the device is in another zone; `Intl.PluralRules('en')` and `('hi')` | ADR-0016 |
| 13 | FlashList with 1,000 rows, each an RNR `Card` + `Badge` + icon (lucide-react-native). Scroll in a release build | Record dropped frames |
| 14 | `@gorhom/bottom-sheet` with a `PortalHost` interplay: open the sheet, open a Select inside it | Substitute for RNR's missing sheet |
| 15 | Reduced motion: toggle the OS setting; confirm the app can read it and a skeleton can be made static | DS-011 |
| 16 | On-device Storybook: add it in a dev-only flavour; render one story | Optional if time is short |

## Pass / fail criteria

A step passes only if it works on **both** iOS and Android in a **release** build, unless marked (sim ok).

| ID | Criterion | Blocking? |
|---|---|---|
| S-1 | App builds and runs with New Architecture on, Hermes on, iOS and Android, debug and release | Yes |
| S-2 | NativeWind v4 `className` styling works, including dark mode that follows the system without restart | Yes |
| S-3 | Token stub: variable names from our list resolve in classes and switch with the theme | Yes |
| S-4 | RNR Button, Card, Badge, Input, Select, Dialog, AlertDialog, Popover work as documented, with `PortalHost` | Yes |
| S-5 | Portals render above content and receive input, including above the camera preview | Yes |
| S-6 | Portals inside a native `Modal` / native modal screen: works, or a documented workaround that takes under half a day | Yes (workaround allowed) |
| S-7 | vision-camera preview and code scanner read QR and Code 128 on both OSes | Yes |
| S-8 | Camera permission denied leads to a working manual path | Yes |
| S-9 | Release build has no styling regressions versus debug | Yes |
| S-10 | FlashList of 1,000 styled rows scrolls without visible jank on the mid-range Android phone in release | No (record) |
| S-11 | Fonts and tabular numerals render correctly; Devanagari not clipped | No (record) |
| S-12 | `Intl` en-IN grouping, time zone and plural rules correct on Hermes, or a polyfill/fallback is identified | No (record) |
| S-13 | `@gorhom/bottom-sheet` works with the portal setup | No (record) |
| S-14 | OS reduced-motion setting readable from JS | No (record) |
| S-15 | On-device Storybook renders a story | No (record) |

**Overall:** PASS = S-1 to S-9 pass (S-6 may use a workaround). PARTIAL = one blocking item fails but has a workaround under one day. FAIL = otherwise.

## Outcomes

| Result | Action |
|---|---|
| PASS | Mark the mobile half of ADR-0015 Accepted (after founder review). Resolve every "verify in spike" item in the design-system spec; set DS-OQ-03 to decided |
| PARTIAL | Record the workarounds in `RESULT.md`; update the design-system Appendix D and the relevant composite specs; then as PASS |
| FAIL | Fallback in ADR-0015: NativeWind plus thin wrappers over `@rn-primitives` that we write, still on RN CLI. If that also fails: re-evaluate Tamagui or gluestack-ui in a second, separate 2-day spike. Do not start mobile UI work before a decision |

## Items to resolve ("verify in spike")

From the design-system spec and ADRs, answer each in `RESULT.md`:
1. Which RNR components exist (Table, Sheet, Toast, Combobox, Date picker, Switch, Checkbox, Radio, Tabs, Accordion, Skeleton, Progress).
2. NativeWind v4 dark-mode form (`media` vs class) and whether `oklch` colours work (we emit HSL channels).
3. Whether NativeWind v5 / Tailwind 4 is stable enough to share one Tailwind major.
4. `tabular-nums` with bundled Inter on Android.
5. FlashList v2 on the New Architecture.
6. `@gorhom/bottom-sheet` v5 on the New Architecture.
7. `sonner-native` (or another toast) on the New Architecture.
8. On-device Storybook on RN CLI.
9. Hermes `Intl`: `en-IN`, `timeZone`, plural rules (iOS, Android).
10. Style Dictionary v4 DTCG build (a quick check, non-blocking).
11. Reduced-motion API (React Native `AccessibilityInfo` vs the animation library's hook).

## `RESULT.md` template

Copy this into `spikes/rn-reusables-cli/RESULT.md` and fill it in.

```markdown
# RESULT: React Native Reusables on bare RN CLI

- **Date:**
- **Time spent:** (hours)
- **Overall:** PASS | PARTIAL | FAIL
- **Done by:**

## Versions

| Package / tool | Version |
|---|---|
| React Native | |
| Hermes / New Architecture | |
| Tailwind | |
| NativeWind | |
| @rn-primitives packages | |
| RNR (CLI or copy-in date) | |
| react-native-vision-camera | |
| Reanimated / worklets | |
| @gorhom/bottom-sheet | |
| FlashList | |
| Xcode / Android Studio / Gradle | |
| Devices (model, OS) | |

## Criteria

| ID | Pass / fail | iOS | Android | Evidence (screenshot, log, note) |
|---|---|---|---|---|
| S-1 | | | | |
| S-2 | | | | |
| S-3 | | | | |
| S-4 | | | | |
| S-5 | | | | |
| S-6 | | | | |
| S-7 | | | | |
| S-8 | | | | |
| S-9 | | | | |
| S-10 | | | | |
| S-11 | | | | |
| S-12 | | | | |
| S-13 | | | | |
| S-14 | | | | |
| S-15 | | | | |

## "Verify in spike" answers

| # | Question | Answer |
|---|---|---|
| 1 | RNR components that exist / are missing | |
| 2 | NativeWind dark-mode form; oklch support | |
| 3 | NativeWind v5 / Tailwind 4 usable? | |
| 4 | tabular-nums with Inter on Android | |
| 5 | FlashList v2 on New Architecture | |
| 6 | bottom-sheet v5 on New Architecture | |
| 7 | toast library | |
| 8 | on-device Storybook | |
| 9 | Hermes Intl (en-IN, timeZone, plurals) | |
| 10 | Style Dictionary DTCG build | |
| 11 | Reduced-motion API | |

## Problems found and workarounds

(For each: symptom, cause if known, workaround, time it took.)

## Recommendation

- ADR-0015 mobile half: Accept as written | Accept with changes (list) | Reject (use fallback)
- Changes needed to the design-system spec (Appendix D, composites, open questions):
- Follow-up spikes:

## Cleanup

- [ ] Spike code is not copied into `apps/mobile`
- [ ] `node_modules` and build outputs are not committed
```
