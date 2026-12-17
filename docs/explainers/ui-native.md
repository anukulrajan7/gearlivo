# Mobile UI kit (ui-native): how it works

- **Status:** Current
- **Last updated:** 2026-12-12
- **Owner area:** `packages/ui-native`

## 1. What it does, in simple English

Think of a set of labelled stamps and stencils. A screen does not draw a "Saved on this phone" chip by hand. It picks the `StatusChip` stencil, says `queued`, and the stencil adds the right icon, word, size and screen-reader label. Where the analogy breaks: the stencils also carry behaviour. A scan sheet counts camera frames, a confirm dialog closes on the Back key, and a skeleton never animates.

The package holds two layers. Primitives (Button, Text, Input, Select, Dialog, AlertDialog, Switch, Card, Badge, Skeleton, Sheet) are small building blocks in the React Native Reusables style, written fresh on `@rn-primitives/*` and NativeWind v4. Composites (`StatusChip`, `ScanSheet` and the rest) are the design-system parts a screen uses by name. Composites only take data and copy keys. They never read the database or call the network.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| DST-019 | A changed `StatusChip` makes one polite announcement and does not move focus | `packages/ui-native/test/status-chip.test.tsx` |
| DST-020 | The four command statuses and their words, with the pending verb and the rejection reason | `packages/ui-native/test/status-chip.test.tsx` |
| DST-022, DST-016, DST-017, DST-088 | `StateBadge`: unknown value shows "Unknown status" and logs; every state-map icon is drawn; icon and word together; row and header appearance | `packages/ui-native/test/state-badge.test.tsx` |
| DST-033 | Camera denied: manual entry shows, a reason is required, and `manual` is emitted | `packages/ui-native/test/scan-sheet.test.tsx` |
| DST-035 | Two primary actions: one stays primary, one is demoted, a development error is logged | `packages/ui-native/test/primary-action-bar.test.tsx` |
| DST-039, DS-030, DS-031 | `MoneyAmount` (en-IN, exact, spoken label, no wrap) and `OrgDate` (org zone, calendar dates do not shift) | `packages/ui-native/test/money-and-date.test.tsx` |
| DST-090 | Every composite has a `slots.json` that matches its exported parts; `PrimaryActionBar.Status` shows "Not accepted: {reason}" | `packages/ui-native/test/slots.test.ts`, `primary-action-bar.test.tsx` |
| DST-095 | Only a QR seen in consecutive frames is accepted; the sheet holds about 150 ms; the result shows the last four characters in `mono-xl`; "already scanned" is not an error | `packages/ui-native/test/accept-frames.test.ts`, `scan-sheet.test.tsx` |
| CMT-034 | Each status has an icon and its `cmd.status.*` text; the accessible name equals the label; no two statuses share an icon | `packages/ui-native/test/status-chip.test.tsx` |
| DS-016 (summary), DS-028, DS-029, DS-056, DS-011, DS-049, DS-044, DS-051, DS-070, DS-075 | Summary chip, disabled reason, confirm dialog, compact offline banner, static skeleton, OTP input, locale switcher, empty and error states, unit card | `feedback.test.tsx`, `dialogs.test.tsx`, `inputs-and-lists.test.tsx` |
| ADR-0015 build rules 1, 4, 6 | Portal host by context, Back closes the top layer (Sheet then confirm: confirm first), no camera device shows the manual path with its own copy, a camera error and a pending permission prompt are handled | `dialogs.test.tsx`, `scan-sheet.test.tsx` |
| DS-039 | Every `common.state.qualifier.*` key a composite can build exists in en-IN | `packages/ui-native/test/qualifier-keys.test.ts` |

## 3. The step-by-step flow

1. **Screen:** an `apps/mobile` screen wraps the tree in `CopyProvider` (`src/copy/copy-provider.tsx`) with the `I18n` object and the organization time zone, and mounts one `AppPortalHost` (`src/portal/portal-host.tsx`) near the root.
2. **Composite:** the screen renders a composite with view-model props, for example `<StatusChip status="rejected" reason={...} />`. Text parts take `copyKey` and `values`, so the words come from `@gearlivo/i18n`.
3. **Primitive:** the composite builds on primitives in `src/primitives/`. A dialog or select opens as a portal. The primitive reads the nearest host name from context (`usePortalHostProps`), so a dialog inside a native `Modal` draws in the Modal's own host (build rule 1). A screen puts `ModalPortalHost` directly inside the Modal and does nothing else.
4. **Back key:** `ConfirmDangerous` and `Sheet` register `useBackClose`, so Back closes the layer opened last before the screen (build rule 4). Last registered closes first: React Native calls the newest `BackHandler` listener first. `dialogs.test.tsx` opens a Sheet, then a ConfirmDangerous: one Back closes only the confirm, the second closes the sheet.
5. **Scan:** `ScanSheet` checks `useCameraPermission()` and `useCameraDevice('back')` first. With no permission or no device it never mounts the camera view and shows manual entry (build rule 6). While the permission prompt is pending (`canRequestPermission`) manual entry stays closed, so it does not flash. A device with no camera shows `common.scan.noCamera`, a refusal shows `common.scan.cameraDenied`, and a camera `onError` opens manual entry. With a camera, each frame goes to `nextAcceptState` in `src/composites/scan-sheet/accept-frames.ts`: only a QR code counts, two consecutive reads of the same value accept it, and an accepted value is not accepted again until the camera loses it. After `holdMs` (150 ms) the sheet calls `onScan`.
6. **Manifest:** each composite folder has a `slots.json` (`composite`, `platforms: ["mobile"]`, `slots`, `variants` as an object keyed by axis), the same shape as `packages/ui-web`. The optional extra key `slotProps` names slots that are render props instead of child parts (`RecordList`); ui-web manifests have no such key. T14: the parity script must treat `slotProps` as optional, and slot names in `slots` are compared as usual. `test/slots.test.ts` checks both sets against one shape. `src/composites/registry.ts` lists them for the test.
7. **Skeletons:** `LoadingSkeleton` is a static block on every device. The founder-approved spec text of DS-011 (amended 2026-10-30) says static always, which is why there is no reduce-motion branch. DS-011 (amended) supersedes the plan's "static when reduce-motion".

Local DB and RLS: n/a, this package reads no data.

## 4. Where the data lives

n/a: no database table. The package holds no state beyond component state (the open/closed toggle of the compact banner, the manual-entry fields of the scan sheet). Nothing reads or writes tenant data, so there is no `org_id` or RLS.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| A dialog or select opens but nothing is drawn | The portal override is missing in Metro, or the content opened inside a native `Modal` that has no `ModalPortalHost` | `apps/mobile/metro.config.js`, `src/portal/portal-host.tsx` | n/a |
| Back closes the whole Modal, not the open dialog | A layer was opened without `useBackClose` | `src/portal/use-back-close.ts` | n/a |
| App crashes on a phone with no camera | `CodeScanner` mounted without `useCameraDevice()` being checked (spike problem) | `src/composites/scan-sheet/scan-sheet.tsx` | n/a |
| Text shows as a key such as `cmd.status.queued` | The route did not call `enterRoute` for that prefix, or the key is missing from the catalogue | `packages/i18n` (see its explainer) | `key`, `locale` |
| `MoneyAmount` qualifier shows `common.state.qualifier.estimated` | The key is missing from the catalogue or the route did not enter `common` | `packages/i18n/locales/en-IN/common.json` | `key` |
| `MoneyAmount` renders nothing and logs "is not a whole number of paise" | A `number` that is not an integer was passed (DS-030); pass integer paise or a `bigint` | the calling screen | n/a |
| `Static class blocks are not enabled` in Jest or Metro | `intl-messageformat` (through `@gearlivo/i18n`) ships `static {}` blocks that the React Native Babel preset does not compile | `babel.config.cjs` | n/a |
| Jest: `Unexpected token 'export'` for a package | The package ships ES modules and is not in the `transformIgnorePatterns` allow-list | `jest.config.cjs` | n/a |
| Jest: `A dynamic import callback was invoked without --experimental-vm-modules` | The bundled i18n loader uses `import()`; tests pass a loader that reads the JSON files | `test/helpers.tsx` | n/a |
| A style is not visible in a Jest test | NativeWind's class engine does not run under Jest | `data-variant` and `data-appearance` markers, workbench | n/a |
| Lint: `disallow literal string` on a prop that holds a key | The prop name is not one of `copyKey`, `titleKey`, `bodyKey`, `actionKey`, `reasonKey`, `errorKey`, `labelKey` | `packages/config/eslint.js` (`copyLintRules`) | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/ui-native test
pnpm --filter @gearlivo/ui-native test -- -t "DST-095"
pnpm --filter @gearlivo/ui-native typecheck
pnpm --filter @gearlivo/ui-native lint
```

Tests call `await` on `render`, `fireEvent`, `act` and `unmount`: React Native Testing Library 14 made them all asynchronous, and an un-awaited `act` silently breaks later tests in the same file.

### Notes for T12 (`apps/mobile`)

1. Add the native modules the kit expects as app dependencies, at these versions: `nativewind` 4.2.7, `tailwindcss` 3.4.19, `react-native-reanimated` 4.8.1, `react-native-worklets` 0.14.1, `react-native-gesture-handler` 3.5.1, `react-native-safe-area-context` 5.11.1, `react-native-svg` 15.16.2, `@gorhom/bottom-sheet` 5.2.14, `@shopify/flash-list` 2.3.3, `react-native-vision-camera` 5.2.5, `react-native-vision-camera-barcode-scanner` 5.2.5, `react-native-nitro-modules` 0.37.2, `react-native-nitro-image` 0.15.2. Autolinking only sees app dependencies.
2. Build rule 2: in `apps/mobile/metro.config.js` add the `@rn-primitives/portal` CommonJS override (a `resolveRequest` that sends `@rn-primitives/portal` to `dist/index.js`) with a comment. Without it every portal is invisible (spike S-6, tested 2026-12-03). This package does not edit the app.
3. Build rule 3: `darkMode: 'class'` in the app's Tailwind config, `presets: [require('nativewind/preset'), require('@gearlivo/tokens/tailwind/preset')]` (the tokens preset is `dist/tailwind/preset.cjs`), a `content` glob that includes `../../packages/ui-native/src/**/*.{ts,tsx}`, and `global.css` built from `@gearlivo/tokens/native/global.css`. Tie the React Navigation theme to the colour scheme.
4. Babel: the `nativewind/babel` preset, plus `@babel/plugin-transform-class-static-block` (7.29.17) because `intl-messageformat` needs it. The Metro build will hit the same error as Jest otherwise.
5. Add the `@gearlivo/i18n/polyfills/hermes` import before the first `t()` call (build rule 5).
6. Wrap the app root once in `CopyProvider` and `AppPortalHost`, and put `ModalPortalHost` directly inside every native `Modal` that opens portal content.
7. `GestureHandlerRootView` and `BottomSheetModalProvider` are not needed for `Sheet` (plain `BottomSheet`), but the root must be wrapped in `GestureHandlerRootView` for gestures to work.
8. Wire haptics: `ScanSheet` takes `onHaptic('light' | 'success')`; the app maps it to its haptics library.
9. Lint: `copyKey`, `titleKey`, `bodyKey`, `actionKey`, `reasonKey`, `errorKey` and `labelKey` are excluded from `i18next/no-literal-string` (`packages/config/eslint.js`), so a screen writes `copyKey="asset.list.empty"` directly. Any other prop that holds copy still fails.
10. The torch control (`ScanSheet.Torch`) is not built: `CodeScanner` in vision-camera-barcode-scanner 5.2.5 exposes no torch prop. It needs `useCamera` and the camera controller, so it waits for the device check on the founder's phone (founder point 10).
11. Jest setup for the app: copy `jest.config.cjs` (preset `@react-native/jest-preset`, the `transformIgnorePatterns` allow-list, the `lucide-react-native` CommonJS `moduleNameMapper`) and `jest.setup.cjs` (gesture-handler, flash-list, reanimated, safe-area, bottom-sheet and vision-camera mocks). Tests that build copy read the catalogue JSON from disk, because the bundled loader uses `import()`.
12. Styling is not verifiable under Jest (NativeWind classes do not run). The T14 visual and axe gates pick it up on the workbench, and T15 on the emulator.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| React Native Reusables | copy-in (no package) | https://reactnativereusables.com/ | Component shapes (Button, Dialog, Select) are copied in and edited; written fresh here, not copied from the spike |
| `@rn-primitives/*` | portal 1.5.3; alert-dialog, dialog, select, slot, switch, types 1.5.2 | https://rn-primitives.vercel.app/ **[unverified: page not fetched, API read from the installed package types]** | `Portal` takes `hostName`; Dialog, AlertDialog and Select register their own `BackHandler` listener; `@rn-primitives/portal` dist is CommonJS with JSX in it |
| NativeWind | 4.2.7 | https://www.nativewind.dev/ | Tailwind classes on native components; needs the Babel preset and a Tailwind 3 config. Class output is not produced under Jest |
| NativeWind v5 | 5.0.0-rc.2 (npm tag `rc`, not `latest`) | https://www.nativewind.dev/ | Still a release candidate on 2026-12-12, so v4.2.7 stays (ADR-0015 says move only when v5 is stable) |
| Tailwind CSS | 3.4.19 | https://v3.tailwindcss.com/ | Preset format used by `@gearlivo/tokens/tailwind/preset` |
| `@gorhom/bottom-sheet` | 5.2.14 | https://gorhom.dev/react-native-bottom-sheet/ | `BottomSheet` with `index`, `snapPoints`, `enablePanDownToClose`, `backgroundComponent`, `backdropComponent`; official Jest mock is `@gorhom/bottom-sheet/mock` (needs an `__esModule` wrapper for the default export); peer: reanimated and gesture-handler |
| FlashList | 2.3.3 | https://shopify.github.io/flash-list/ | v2 needs no `estimatedItemSize`; `getItemType` for mixed rows; Jest set-up file `@shopify/flash-list/jestSetup` |
| react-native-vision-camera | 5.2.5 | https://react-native-vision-camera.com/ | `useCameraDevice('back')` is `undefined` when there is no camera; `useCameraPermission()`; barcode scanning is in the separate `react-native-vision-camera-barcode-scanner` 5.2.5 (`CodeScanner`, `barcodeFormats`, `onBarcodeScanned`) |
| React Native Testing Library | 14.1.1 | https://callstack.github.io/react-native-testing-library/ | `render`, `fireEvent`, `act` and `unmount` are async; built-in matchers (`toBeDisabled`, `toBeExpanded`, `toBeChecked`, `toBeBusy`, `toHaveProp`); needs `test-renderer` 1.3.3 |
| Jest | 29.7.0 with `@react-native/jest-preset` 0.89.0 | https://jestjs.io/docs/configuration | `transformIgnorePatterns` allow-list; `moduleNameMapper` |
| React Native Reanimated | 4.8.1 (worklets 0.14.1) | https://docs.swmansion.com/react-native-reanimated/ | Peer range 0.87 to 0.89 covers RN 0.89; Jest uses `react-native-reanimated/mock` |
| lucide-react-native | 1.89.0 | https://lucide.dev/guide/packages/lucide-react-native | Named icon exports; 1.91.0 was too new for the repo's `minimumReleaseAge` |
| React Native `BackHandler` | RN 0.89.0 | https://reactnative.dev/docs/backhandler | The newest listener runs first; returning `true` stops the default |
