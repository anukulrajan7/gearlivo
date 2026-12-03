# RESULT: React Native Reusables on bare RN CLI

- **Date:** 2026-10-30 (from file timestamps: app scaffold 15:35, last screenshot 16:12). Screenshots show device clock 4:05 to 4:11. Only this one session has evidence.
- **Time spent:** unknown. The files span about 37 minutes (15:35 to 16:12), but that is not a measure of effort, and no time log exists.
- **Overall:** NOT YET DECIDED (evidence incomplete). No iOS build or screenshot (iOS parked by the founder), no camera scan, no real phone. Android release was run on an emulator on 2026-12-03, partly.
- **Done by:** unknown (no author recorded in the folder).

The first version of this file came from existing evidence only. On 2026-12-03 the Android release APK was run on the emulator (AVD Pixel_9_Pro, Android 17 / API 37, 1280x2856) and the Android cells below were updated; those are marked **emulator**. The emulator was closed from outside twice during the run (the emulator log shows a graceful shutdown request each time; cause not known). The second restart also died, so the run stopped there. S-6 (naive modal), S-8, S-10 to S-14 were NOT run in release; see "Remaining". Code in the app is not counted as proof that it ran. iOS was parked by the founder: every iOS cell stays "Not tested".

## Versions

Resolved from `app/node_modules/*/package.json` (installed versions).

| Package / tool | Version |
|---|---|
| React Native | 0.88.1 (React 19.3.0) |
| Hermes / New Architecture | Config: `hermesEnabled=true`, `newArchEnabled=true` in `android/gradle.properties`. Runtime (Android release, emulator): logcat of the app pid shows `libhermesvm.so`, `libhermes_executor_so` and `libhermesinstancejni_so` loaded, and `libfabricjni_so` + `libturbomodulejsijni_so` registered (see S-1). iOS: Podfile is the stock template, `ios/Pods` does not exist, so `pod install` was never run |
| Tailwind | 3.4.19 (+ tailwindcss-animate 1.0.7) |
| NativeWind | 4.2.7 |
| @rn-primitives packages | portal 1.5.3; alert-dialog, dialog, popover, select, slot, tooltip 1.5.2 (as installed) |
| RNR (CLI or copy-in date) | Copy-in by hand: `components.json` (style new-york) and 12 files in `src/components/ui/`. CLI use is not recorded. Date: about 2026-10-30 |
| react-native-vision-camera | 5.2.4 (+ react-native-vision-camera-barcode-scanner 5.2.4, nitro-modules 0.37.1, nitro-image 0.15.2) |
| Reanimated / worklets | 4.7.1 / 0.13.1 |
| @gorhom/bottom-sheet | 5.2.14 |
| FlashList | 2.3.3 |
| Others | react-native-screens 4.30.1, gesture-handler ^3.4.0, @react-navigation/native-stack ^7.21.0, lucide-react-native ^1.65.0 |
| Xcode / Android Studio / Gradle | unknown (not recorded; no iOS build exists) |
| Devices (model, OS) | unknown. All 24 screenshots are Android (Roboto font, Android back arrow, Android permission dialog, gesture bar). Size 1344x2992. Probably an emulator, but nothing in the images proves it. Android version unknown (older shots). New release run: AVD `Pixel_9_Pro`, Android 17 (API 37), emulator 36.4.9, 1280x2856 |

## What the evidence is

- Only one build exists: `android/app/build/outputs/apk/debug/app-debug.apk`. No `release` output folder.
- Every screenshot is Android and debug. A white bar with a yellow "!" at the bottom of many shots is the React Native dev warning overlay, which only exists in debug (even though `index.js` calls `LogBox.ignoreAllLogs()`).
- A solid red rectangle (about 240x120 px, top-left of content) appears in 05-probe and all later shots, but not in 01-04. It is not part of any screen file I could identify. It looks like a test probe. Cause unknown.

## Criteria

Rule from the README: a criterion passes only on iOS and Android in a release build. So "Partial" below means it worked on Android debug only.

| ID | Pass / fail | iOS | Android | Evidence (screenshot, log, note) |
|---|---|---|---|---|
| S-1 | Partial | Not tested | Pass on Android (emulator, release + debug shot) | Release APK installs and runs (evidence/10-release-home.png). Runtime proof from `logcat --pid`: `libhermesvm.so`, `libhermestooling.so`, `libhermes_executor_so`, `libhermesinstancejni_so` loaded; `libfabricjni_so`, `libturbomodulejsijni_so` registered by jni_lib_merge. That shows the Hermes engine and the Fabric/TurboModule libraries are loaded; it does not by itself show every view goes through Fabric (RN 0.88 has no legacy renderer to fall back to, inferred). Not done: `global.nativeFabricUIManager` read from JS. iOS: no Pods, no build |
| S-2 | Partial | Not tested | Pass on Android (emulator, release) | **Release:** `adb shell cmd uimode night yes` while the app was open (same pid 13488 before and after): screen re-themed to dark with "scheme: dark" (17-release-dark-os.png); `night no` restored light without restart. Header bar stays white in dark (still not linked to React Navigation theme). **Older debug evidence:** `className` styling visible in 01 and 02. Dark: 06-debug-dark.png shows "scheme: dark" but colours stay light (not themed) with `darkMode` unset or media. After `tailwind.config.js` was changed to `darkMode: 'class'` (file time 16:06:11), 06-debug-dark-class.png re-themes. 06b-debug-live-toggle-to-light.png returns to light without restart. How the scheme was switched (OS setting or other) is not shown. Header bar stays white in dark (React Navigation theme not linked) |
| S-3 | Partial | Not tested | Pass on Android (emulator, release) | Release: 11-release-components.png shows all 10 swatches and `bg-primary text-primary-foreground` in light; 17-release-dark-os.png shows them switched in dark. Earlier debug: 02-debug-components.png shows swatches for all 10 names (background, foreground, primary, primary-foreground, muted, border, ring, success, danger, warning) and `bg-primary text-primary-foreground` resolving. 06-debug-dark-class.png shows them switching. `global.css` + `tailwind.config.js` hold the mapping (HSL channels) |
| S-4 | Partial | Not tested | Pass on Android (emulator, release) for what was opened | Release shots: Button variants, Badge, Card, Input, Skeleton (11); Select list opens (12-release-select.png, no item picked in release); Popover (13-release-popover.png, content shown near the bottom of the screen); Dialog (14); AlertDialog (15); Tooltip on long press (16, shows "Tooltip content"). Input typing and Select item pick not exercised in release. Select list is narrow and left-aligned, not as wide as the trigger (same as debug). Note: the old debug "04c-debug-popover.png" shows the AlertDialog, not the Popover |
| S-5 | Partial | Not tested | Partial (emulator, release: over content only) | Release: Select, Popover, Dialog, AlertDialog, Tooltip render above page content and Dialog/AlertDialog dim it (12 to 16). Above the camera preview: not run (camera screen not opened in this run; emulator camera preview not checked) |
| S-6 | Partial | Not tested | Partial (emulator; release only for local host and form sheet) | **Release:** RN Modal with the nested `PortalHost`: Select list shows inside the modal (20-release-local-modal-select.png). Form sheet screen with the root host: Dialog shows above the dimmed sheet (23-release-formsheet-dialog.png) and Select list shows (24-release-formsheet-select.png). Not run in release: RN Modal with root host only (the failing case), Dialog/Popover inside the local Modal, the full-screen `modal` presentation. 22-release-formsheet.png is the form sheet itself. **Debug (older):** RN `Modal` with only the root host: Dialog logs "D+" but is not visible (07b-naive-modal-dialog.png). Workaround: a second `<PortalHost name="modal">` inside the Modal and `portalHost="modal"` on the content: Dialog and Select show (07c, 07d). `react-native-screens` modal and form sheet: Dialog shows using the root host (08b, 08d; the form sheet in 08d is under the dim overlay but the dialog is above it). Workaround time unknown. Tooltip and Popover in these cases not shown |
| S-7 | Not tested | Not tested | Not tested | No scan screenshot or log. `CameraScreen.tsx` uses `CodeScanner`, but no evidence it ran. No Code 128 or QR read shown |
| S-8 | Partial | Not tested | Partial (debug only; not re-run in release) | 09-camera-ask.png, 09b-camera-perm-dialog.png (system dialog "Allow GearSpike to take pictures..."), 09c-camera-denied.png (message, "Serial number" and "Reason for manual entry" inputs, "Open settings" button). The inputs are only fields; no submit was tested |
| S-9 | Partial | Not tested | Partial (emulator) | Compared 11-release-components.png with 02-debug-components.png by eye: same swatches, buttons, badges, card, input, skeleton and Select; no styling difference seen in the screens that were compared. The debug warning bar and red rectangle (see Problems 5) are absent in release. Not compared: Dialog/Select/Modal screens side by side, dark mode in debug vs release at pixel level, camera, list, sheet, fonts screens |
| S-10 | Not tested | Not tested | Not tested | `ListScreen.tsx` exists; no screenshot, no release build, no mid-range phone |
| S-11 | Not tested | Not tested | Not tested | `FontsIntlScreen.tsx` exists; no screenshot. `assets/fonts/` exists but is EMPTY (checked 2026-12-03): no Inter, Noto Sans Devanagari or JetBrains Mono files are bundled, so this screen cannot test those fonts until they are added. The Android screens use the default Roboto font, not Inter |
| S-12 | Not tested | Not tested | Not tested | Test code exists in `FontsIntlScreen.tsx`; no output captured |
| S-13 | Not tested | Not tested | Not tested | `SheetScreen.tsx` exists; no screenshot |
| S-14 | Not tested | Not tested | Not tested | `AccessibilityInfo` calls exist in code; no result captured |
| S-15 | Not tested | Not tested | Not tested | No Storybook in `package.json` or `src/` |

## "Verify in spike" answers

| # | Question | Answer |
|---|---|---|
| 1 | RNR components that exist / are missing | Copied in and used: Button, Text, Card, Badge, Input, Select, Dialog, AlertDialog, Popover, Tooltip, Skeleton, plus icon helper. Popover and Tooltip not seen working. Table, Sheet, Toast, Combobox, Date picker, Switch, Checkbox, Radio, Tabs, Accordion, Progress were not added, so their existence was not checked. Unanswered |
| 2 | NativeWind dark-mode form; oklch | Evidence (Android release, emulator): with `darkMode: 'class'` the app followed the OS night setting live (`cmd uimode night yes/no`, same process). Earlier, Android debug: with `darkMode: 'class'` the theme follows `useColorScheme()` and switches live (06-debug-dark-class, 06b). With the earlier setting it did not re-theme (06-debug-dark). Cause of the earlier failure not recorded. The dark block in `global.css` is written as `.dark:root`. oklch: not tested (HSL channels only) |
| 3 | NativeWind v5 / Tailwind 4 | Not tested. The spike used NativeWind 4.2.7 with Tailwind 3.4.19 |
| 4 | tabular-nums with Inter on Android | Not tested |
| 5 | FlashList v2 on New Architecture | Not tested (installed 2.3.3 only) |
| 6 | bottom-sheet v5 on New Architecture | Not tested (installed 5.2.14 only) |
| 7 | toast library | Not tested. No toast library in `package.json` |
| 8 | on-device Storybook | Not tested |
| 9 | Hermes Intl | Not tested. No captured output on either OS |
| 10 | Style Dictionary DTCG build | Not tested |
| 11 | Reduced-motion API | Not run (emulator closed before). Code uses `AccessibilityInfo.isReduceMotionEnabled` and `reduceMotionChanged`, but no result was captured |

## Problems found and workarounds

1. **Portal under a native `Modal` (Android debug).** Symptom: Dialog opens (state log shows "D+") but is invisible (07b). Cause: the root `PortalHost` sits under the native modal window. Workaround: a named `PortalHost` inside the Modal plus the `portalHost` prop on each content component (07c, 07d). Time taken: unknown. Note: every portal component must receive the prop, so wrappers should pass it by context.
2. **`@rn-primitives/portal` forced to its CommonJS build in `metro.config.js`** (custom `resolveRequest` to `dist/index.js`). No comment records why. From the package: its `exports` map sends `import` to `dist/index.mjs` and `require` to `dist/index.js`, and the portal keeps its state in a module-level zustand store (`usePortal`, `dist/index.js` line 45). Inference, NOT verified by a rebuild: Metro can load the package twice, once as ESM and once as CJS, giving two stores, so a `Portal` writes to one store and `PortalHost` reads the other and nothing shows. Forcing one build gives one store. The release APK works with the override, so it is carried into release. A debug rebuild without the override was not done (emulator closed; rebuild skipped).
3. **Dark mode did not re-theme at first** (06-debug-dark). Fixed by `darkMode: 'class'` in `tailwind.config.js`. React Navigation header stays light in dark (06-debug-dark-class).
4. **Select dropdown width/position** is narrower than the trigger and anchored left (03, 07d). Cosmetic. Cause not investigated.
5. **Red rectangle** (05-probe onward, debug only): a flat red box about 240x120 px at the left edge, over the ScreensFormSheet button in 05-probe.png. No code in `App.tsx`, `index.js` or `src/` draws it (searched for red colours and any probe view), and it does not appear in any release screenshot of this run, so it is not in the shipped app code. Most likely a temporary test view in the debug session that was later removed (inference; cause not proven).
7. **Emulator closed by something outside this run, twice**, so the release run is partial. Nothing in the spike app is known to cause it.
8. **No font files** in `assets/fonts/`, so S-11 cannot pass as built.
9. **Back key behaviour (note):** pressing Back with a Select list open inside the RN Modal closed the whole Modal instead of only the list (seen while testing; screenshot not kept).
6. `ios/Pods` is missing, so the iOS half was never attempted past scaffolding.

- **Popover near the screen edge (main session, from 13-release-popover.png):** opened from a trigger low on the screen, the Popover sits against the bottom edge and under the gesture bar instead of flipping above its trigger. Check collision and safe-area settings before using it in composites.

## Recommendation

- ADR-0015 mobile half: **No recommendation.** ADR-0015 is already Accepted with "RNR + NativeWind, or the written fallback", and this spike must say which one ships. The evidence is incomplete (no iOS, no release, no camera scan), so that choice cannot be made yet. Android debug results so far are encouraging for RNR + NativeWind on RN CLI, with one known workaround (nested `PortalHost` for native `Modal`).
- Changes needed to the design-system spec: none yet. DS-OQ-03 stays Open. DS-047 is not met (most "verify in spike" items are unanswered). Appendix D inventory not verified for the missing components.
- Follow-up spikes: finish this spike (see below). Do not start the fallback spike on this evidence.

## Remaining to reach a verdict

### Done on 2026-12-03 (Android release APK, emulator, partial)

S-1 runtime proof, S-2 dark follows OS, S-3, S-4 (all nine components opened), S-5 over content, S-6 local host + form sheet, S-9 partial comparison. Evidence: `evidence/10` to `evidence/24` (`NN-release-*.png`).

### Still to run on the emulator (Android only; iOS parked)

A. In release: S-6 naive Modal (root host only) and Dialog/Popover in local Modal and in the full-screen `modal` screen; S-8 camera denied path; S-10 List (scroll 1,000 rows, `dumpsys gfxinfo` frames); S-11 after fonts are added to `assets/fonts/`; S-12 Intl screen output (en-IN INR, Asia/Kolkata with device in another zone via `adb shell service call` or settings, plurals en and hi); S-13 Sheet screen with Select inside; S-14 reduced motion (`settings put global animator_duration_scale 0`). S-5 over the camera preview only if the emulator shows one.
B. Release-vs-debug comparison of the same screens.
C. Rebuild debug without the portal CJS override to confirm the inference in Problems 2.

### Original list (kept)

Run these when memory is free (another agent was using it).

1. Android release build: in `spikes/rn-reusables-cli/app`, run `cd android && ./gradlew assembleRelease` (the release signing in `app/build.gradle` may need the debug keystore; check line ~100). Install on an Android emulator with `adb install -r app/build/outputs/apk/release/app-release.apk`. Repeat S-2 (dark toggle: `adb shell cmd uimode night yes` / `no`), S-3, S-4, S-6 (naive and local Modal), S-9 (compare with the debug shots). Save screenshots with `adb exec-out screencap -p > evidence/NN-release-....png`.
2. iOS simulator: `cd ios && bundle install && RCT_NEW_ARCH_ENABLED=1 bundle exec pod install`, then `npx react-native run-ios --simulator "iPhone 16"` (debug) and `npx react-native run-ios --mode Release`. Repeat S-1 to S-6 and S-8 (sim ok). Toggle dark with `xcrun simctl ui booted appearance dark`.
3. Capture the unrun screens in debug and release on both OSes: FontsIntl (S-11, S-12, S-14; check en-IN INR shows `₹1,50,000.00`), Sheet (S-13), List (S-10 is sim-only for a rough look; the mid-range phone is the real test). Also finish S-4 evidence for Popover and Tooltip, and S-6 for those two.
4. Record the Android and iOS runtime check that New Architecture and Hermes are on (Metro log or `global.HermesInternal`, `global.nativeFabricUIManager`).
5. Find out why the portal CJS override in `metro.config.js` was needed: remove it, rebuild debug, note the error.
6. S-15 (optional): add on-device Storybook in a dev-only flavour, render one story.
7. Fill the unanswered "verify in spike" items 1 to 11 and update this file.

### Needs the founder's real phone

1. S-7 camera scan (the simulator has no real camera): install the Android release APK and an iOS build (iPhone, signed with the founder's Apple team) on real phones. Open Camera, tap Allow, point at one printed QR and one Code 128 label. Expect text result, haptic, and (if built) sound. Screenshot or screen-record.
2. S-5: open the Dialog and Select above the live camera preview on both phones (use the PortalDemos buttons on the Camera screen) and take screenshots.
3. S-8 on a real device: on first prompt choose "Don't allow" (Android: twice), confirm the manual serial + reason fields show.
4. S-10: on a mid-range Android (about 4 GB RAM), release build, open List (1,000 rows), scroll fast for 10 seconds, note visible jank. Optionally enable "Profile GPU rendering" and record dropped frames.
5. S-11/S-12: on the phone set a different time zone (for example New York); open FontsIntl; check Devanagari is not clipped and numerals align.
6. S-14: toggle the OS "Remove animations" (Android) / "Reduce Motion" (iOS) and confirm the screen reports it.

## Cleanup

- [ ] Spike code is not copied into `apps/mobile`
- [ ] `node_modules` and build outputs are not committed
