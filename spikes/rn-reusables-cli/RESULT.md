# RESULT: React Native Reusables on bare RN CLI

- **Date:** 2026-10-30 (from file timestamps: app scaffold 15:35, last screenshot 16:12). Screenshots show device clock 4:05 to 4:11. Only this one session has evidence.
- **Time spent:** unknown. The files span about 37 minutes (15:35 to 16:12), but that is not a measure of effort, and no time log exists.
- **Overall:** DECIDED by the founder on 2026-12-12 on the Android emulator evidence below: **React Native Reusables + NativeWind on bare RN CLI** ships (see "Founder verdict"). Before that it read: NOT YET DECIDED (evidence incomplete). No iOS build or screenshot (iOS parked by the founder), no camera scan (the emulator has no usable camera), no real phone. Android release was run on an emulator on 2026-12-03, in two sessions.
- **Done by:** unknown (no author recorded in the folder).

The first version of this file came from existing evidence only. On 2026-12-03 the Android release APK was run on the emulator (AVD Pixel_9_Pro, Android 17 / API 37, 1280x2856) and the Android cells below were updated; those are marked **emulator**. In the first session the emulator was closed from outside twice. In the second session (same day, later) it stayed up for the whole run and was shut down by `adb emu kill` at the end. Code in the app is not counted as proof that it ran. iOS was parked by the founder: every iOS cell stays "Not tested". Second-session evidence: `evidence/25` to `evidence/47` (`NN-release-*.png`, `NN-debug-*.png`).

## Founder verdict (2026-12-12)

The founder accepted the Android-only evidence and chose the ADR-0015 mobile half: **React Native Reusables + NativeWind v4 (Tailwind 3) on bare RN CLI.** iOS stays parked. The fallback (NativeWind + thin wrappers over `@rn-primitives`) is not started.

Workarounds from this spike that become build rules:

1. Portals inside a native `Modal`: a nested `PortalHost`, with the host name passed to every portal component by React context (not by hand).
2. Keep the `@rn-primitives/portal` CommonJS override in `metro.config.js`, with a comment saying why (without it every portal draws nothing).
3. `darkMode: 'class'` in the NativeWind Tailwind config, and the React Navigation theme linked to the colour scheme.
4. Back key: composites that open portal content inside a Modal handle `BackHandler` / `onRequestClose` so Back closes the open layer first.
5. `Intl.PluralRules` and `Intl.RelativeTimeFormat` are polyfilled on Hermes (ADR-0016).
6. The scan screen checks `useCameraDevice()` and shows the manual path when there is no camera.

Not proven, carried as build-time checks (each is checked when the first composite that needs it is built, on the emulator, and recorded in that PR): verify-in-spike items 1 (components not added), 2 (oklch), 3 (NativeWind v5), 7 (toast), 8 (Storybook), 10 (Style Dictionary DTCG); S-7 camera scan and S-10 on a real 4 GB phone; all of iOS.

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
| S-5 | Partial | Not tested | Partial (emulator, release: over content only) | Release: Select, Popover, Dialog, AlertDialog, Tooltip render above page content and Dialog/AlertDialog dim it (12 to 16); Dialog also shows above the bottom sheet (44) and the form sheet (23). Above the camera preview: NOT testable on this emulator. With the camera permission granted (`pm grant`), opening the Camera screen in release crashed the app: logcat of the app pid shows `JavascriptException: Error: No Camera device available!` thrown from `CodeScanner` (vision-camera finds no device on the AVD). The screen has no no-device fallback, so a device without a camera kills the app (see Problems) |
| S-6 | Partial (Android only; workaround needed) | Not tested | Pass with workaround (emulator, release) | **Release, second session.** RN `Modal` with only the root host: Dialog logs "D+" but nothing is drawn (25-release-naive-modal-dialog.png shows the modal screen with no dialog), Select logs "S+" and no list is drawn (26). So the failing case is confirmed in release. RN `Modal` with the nested host `modal`: Dialog opens (27-release-local-modal-dialog.png shows the dialog title, body text and Close above the dimmed modal), Popover content shows (28), Select list shows (29). AlertDialog in the local Modal and Tooltip: not run. Full-screen `modal` screen (`presentation: 'modal'`) with the root host: Dialog shows dimming the whole screen (30-release-fullscreen-modal-dialog.png), Select list opens and an item pick is stored ("picked: rented"; 31 shows the list). On Android this `modal` screen looks like a normal stack screen with a back arrow (inference: not a separate window, which fits the root host working). Earlier release run: form sheet Dialog and Select (23, 24), local Modal Select (20). **Debug (older):** see 07b to 07d, 08b, 08d. One odd state: right after the naive-Modal test, a first try in the local Modal showed AlertDialog and Popover content that I had not opened; after a force-stop the same steps behaved normally. Cause not known (inference: portal entries from the naive Modal stayed in the root store). The workaround is the nested `PortalHost` plus the `portalHost` prop on every portal component |
| S-7 | Not tested | Not tested | Not tested | No scan screenshot or log. `CameraScreen.tsx` uses `CodeScanner`, but no evidence it ran. No Code 128 or QR read shown |
| S-8 | Partial (Android only) | Not tested | Pass on Android (emulator, release) | Release: 32-release-camera-ask.png ("camera permission: not-determined", Allow camera button), 33-release-camera-perm-dialog.png (system dialog "Allow GearSpike to take pictures and record video?" with While using the app / Only this time / Don't allow). After the first Don't allow the screen shows the manual path (34-release-camera-denied.png: "Camera access is denied. Enter the serial manually.", Serial number and Reason inputs, Open settings) but the status label still reads "not-determined" (Android lets the app ask again). After a second Allow then Don't allow it reads "denied", also after leaving and re-entering the screen (UI tree). Typing into both inputs works (35 shows SN12345 and damaged_label). There is no submit button, so "working manual path" means the fields only. Earlier debug: 09 to 09c |
| S-9 | Partial (Android only) | Not tested | Pass for the screens compared (emulator) | Compared by eye, same screen types in debug and release: Components (02 vs 11), Dialog over Components (04 vs 14), local Modal with Select open (07d vs 29), camera denied (09c vs 34). Colours, borders, radii, button and badge styles, Select list width (narrow, left-anchored in both) and the portal dim overlay look the same. Layout differs only where the two emulators differ (debug shots 1344x2992, release 1280x2856: the swatch row wraps differently). Absent in release: the debug warning bar and the red rectangle. Not compared: List, Sheet, FontsIntl (no debug shot exists). Not a pixel comparison. A fresh debug build in the second session (46, 47) also shows no red rectangle and no warning bar, so the old red box came from that earlier session (inference) |
| S-10 | Rough only (emulator) | Not tested | Rough: janky but unreliable (emulator, release) | 1,000 FlashList rows (Card + Badge + icon) rendered; after 25 scripted swipes the list was at "Laptop 288" (37-release-list-scrolled.png shows Card rows with an icon, name and Available/Rented/Repair badges; 36 is the top of the list, not inspected). `dumpsys gfxinfo com.gearspike` after `reset`: 249 frames, 46 janky (18.47%), 50th percentile 18 ms, 90th 85 ms, 95th 113 ms, 99th 150 ms, slow UI thread 17, slow issue-draw-commands 45. This is an emulator with injected swipes, not a 4 GB phone, so it says nothing firm about real devices. It is a number to beat, not a verdict. The first row render and scrolling worked on FlashList 2.3.3 with the New Architecture |
| S-11 | Partial (Android only) | Not tested | Pass on Android (emulator, release) | **Correction to the first version of this file:** the fonts ARE bundled. They are in `app/android/app/src/main/assets/fonts/` (Inter.ttf 856 KB, JetBrainsMono.ttf 183 KB, NotoSansDevanagari.ttf 627 KB, dated 2026-10-30) and are inside both APKs (`unzip -l` shows `assets/fonts/*.ttf`). The empty folder I checked, `app/assets/fonts/`, is not the one Android reads. No download and no rebuild were needed or done. Their source and licence were not recorded; both Inter and JetBrains Mono are single variable-style files, not static weights (inference from sizes). 38-release-fontsintl-top.png shows: Latin line, two Devanagari lines not clipped, a mono serial with slashed zeros (JetBrains Mono look), and the tabular-nums column right-aligned with every digit the same width while the proportional column below it differs. Roboto digits are already tabular, so that difference suggests Inter loaded (inference). Bold/medium weights of the custom fonts not tested |
| S-12 | Partial: plural rules and RelativeTimeFormat missing | Not tested | Partial (emulator, release) | Hermes Android output (38, 39, 40): `Intl.NumberFormat('en-IN', INR).format(150000)` gives `₹1,50,000.00` (pass); 12345678.9 gives `₹1,23,45,678.90`; `hi-IN` gives `₹1,50,000.00`; `(1234567).toLocaleString('en-IN')` gives `12,34,567`. `DateTimeFormat` with `timeZone: 'Asia/Kolkata'` gives `31 Oct 2026, 1:30:00 am IST` and with `America/New_York` gives `Oct 30, 2026, 4:00:00 PM EDT`, both with the device zone first at Asia/Kolkata and then switched to America/New_York (40 shows resolved zone America/New_York and the same strings); the zone was restored afterwards. **Fail:** `new Intl.PluralRules('en')` and `('hi')` throw `TypeError: undefined cannot be used as a constructor` (Intl.PluralRules is undefined), and so does `Intl.RelativeTimeFormat`. A polyfill (for example `@formatjs/intl-pluralrules` with locale data) or non-Intl plural logic is needed for ADR-0016 |
| S-13 | Partial (Android only) | Not tested | Pass on Android (emulator, release) | Sheet screen: "Open sheet" slides up a bottom sheet with handle (42-release-sheet-open.png). Select inside the sheet opens its list above the sheet (43), an item pick is stored ("picked: rented"), and a Dialog opened from inside the sheet shows above it with the page dimmed (44). All use the ROOT host, no nested host. Popover, AlertDialog and Tooltip inside the sheet: not run. Inference: gorhom v5 does not use a native Modal here, so the root host stays on top |
| S-14 | Partial (Android only) | Not tested | Pass on Android (emulator, release) | The FontsIntl screen reads `AccessibilityInfo.isReduceMotionEnabled` and `reduceMotionChanged`. Original values recorded first: `animator_duration_scale` unset (null), `transition_animation_scale` 1.0, `window_animation_scale` 1.0. After setting all three to 0 the label changed from "reduceMotion: false" to "reduceMotion: true" within 2 s without leaving the screen (41-release-reduced-motion-on.png). After restore (animator key deleted, the others set to 1.0) it read false again. The code then renders a plain `View` instead of the animated `Skeleton` when true; the still image cannot show animation, so "static skeleton" is from the code, not from the screenshot |
| S-15 | Not tested | Not tested | Not tested | No Storybook in `package.json` or `src/` |

## "Verify in spike" answers

| # | Question | Answer |
|---|---|---|
| 1 | RNR components that exist / are missing | Copied in and used: Button, Text, Card, Badge, Input, Select, Dialog, AlertDialog, Popover, Tooltip, Skeleton, plus icon helper. Popover and Tooltip not seen working. Table, Sheet, Toast, Combobox, Date picker, Switch, Checkbox, Radio, Tabs, Accordion, Progress were not added, so their existence was not checked. Unanswered |
| 2 | NativeWind dark-mode form; oklch | Evidence (Android release, emulator): with `darkMode: 'class'` the app followed the OS night setting live (`cmd uimode night yes/no`, same process). Earlier, Android debug: with `darkMode: 'class'` the theme follows `useColorScheme()` and switches live (06-debug-dark-class, 06b). With the earlier setting it did not re-theme (06-debug-dark). Cause of the earlier failure not recorded. The dark block in `global.css` is written as `.dark:root`. oklch: not tested (HSL channels only) |
| 3 | NativeWind v5 / Tailwind 4 | Not tested. The spike used NativeWind 4.2.7 with Tailwind 3.4.19 |
| 4 | tabular-nums with Inter on Android | Works (emulator, release): digits line up in the `tabular-nums` column and differ from the proportional column in the same font (38). Inter was bundled from `android/app/src/main/assets/fonts/` |
| 5 | FlashList v2 on New Architecture | 2.3.3 renders and scrolls 1,000 Card rows on the New Architecture (emulator, release). Frame stats are poor on the emulator (18% janky) and not conclusive; see S-10 |
| 6 | bottom-sheet v5 on New Architecture | 5.2.14 opens, shows content, and a root-host Select and Dialog work inside it (emulator, release). Pan-to-close and snap gestures not exercised |
| 7 | toast library | Not tested. No toast library in `package.json` |
| 8 | on-device Storybook | Not tested |
| 9 | Hermes Intl | Android (emulator, release): en-IN currency grouping, `timeZone` and `toLocaleString('en-IN')` correct. `Intl.PluralRules` and `Intl.RelativeTimeFormat` are missing (undefined). iOS not tested |
| 10 | Style Dictionary DTCG build | Not tested |
| 11 | Reduced-motion API | React Native `AccessibilityInfo.isReduceMotionEnabled()` plus the `reduceMotionChanged` event work on Android (emulator): they follow the animator-duration scale and update live. The animation library's own hook was not tested. iOS not tested |

## Problems found and workarounds

1. **Portal under a native `Modal` (Android debug).** Symptom: Dialog opens (state log shows "D+") but is invisible (07b). Cause: the root `PortalHost` sits under the native modal window. Workaround: a named `PortalHost` inside the Modal plus the `portalHost` prop on each content component (07c, 07d). Time taken: unknown. Note: every portal component must receive the prop, so wrappers should pass it by context.
2. **`@rn-primitives/portal` forced to its CommonJS build in `metro.config.js`** (custom `resolveRequest` to `dist/index.js`). No comment records why. **Tested 2026-12-03 (debug, emulator, Metro with `--reset-cache`, override commented out):** the app builds and loads with no Metro error (only the "transform cache was reset" warning); Home and Components render; but Select (state log "S+", 46-debug-noOverride-select.png shows no list) and Dialog ("D+", 47-debug-noOverride-dialog.png shows no dialog) draw nothing. So without the override every portal is silently invisible. This fits the suspected cause (module loaded twice, once as ESM and once as CJS, so `Portal` and `PortalHost` use two separate zustand stores; from the package `exports` map and `dist/index.js` line 45); that cause itself is still an inference, I did not check the two module instances. Not tested without the override: the RN Modal case. The override is restored (md5 identical to the original). Keep the override, with a comment, or fix by one import form. Time to find: about 5 minutes once a debug APK was installed
3. **Dark mode did not re-theme at first** (06-debug-dark). Fixed by `darkMode: 'class'` in `tailwind.config.js`. React Navigation header stays light in dark (06-debug-dark-class).
4. **Select dropdown width/position** is narrower than the trigger and anchored left (03, 07d). Cosmetic. Cause not investigated.
5. **Red rectangle** (05-probe onward, debug only): a flat red box about 240x120 px at the left edge, over the ScreensFormSheet button in 05-probe.png. No code in `App.tsx`, `index.js` or `src/` draws it (searched for red colours and any probe view), and it does not appear in any release screenshot of this run, so it is not in the shipped app code. Most likely a temporary test view in the debug session that was later removed (inference; cause not proven).
7. **Emulator closed by something outside this run, twice**, so the release run is partial. Nothing in the spike app is known to cause it.
8. **(Withdrawn) "No font files"**: wrong. The fonts are in `android/app/src/main/assets/fonts/` and in both APKs. I had looked at the empty `app/assets/fonts/`.
9. **Back key behaviour (confirmed in release, 2026-12-03):** with a Select list open inside the RN Modal (nested host), Back closes the whole Modal, not just the list. Also Back with an invisible Dialog open in the naive Modal closed the Modal. The portal content does not take the Back key. Needs a `BackHandler` or `onRequestClose` plan in composites
6. `ios/Pods` is missing, so the iOS half was never attempted past scaffolding.

- **Popover near the screen edge (main session, from 13-release-popover.png):** opened from a trigger low on the screen, the Popover sits against the bottom edge and under the gesture bar instead of flipping above its trigger. Check collision and safe-area settings before using it in composites.


- **Camera screen crashes when the device has no camera (release, emulator).** Symptom: opening Camera with permission granted kills the app ("GearSpike keeps stopping"). Cause (logcat of the app pid): `Error: No Camera device available!` thrown by `CodeScanner` as a JS exception. Workaround: check `useCameraDevice()` for undefined and show the manual path. Not fixed in the spike.
- **Intl.PluralRules / RelativeTimeFormat undefined on Hermes Android** (S-12). Workaround: polyfill or avoid them.
- **Emulator storage:** the old 284 MB debug APK (four ABIs) failed with INSTALL_FAILED_INSUFFICIENT_STORAGE (about 670 MB free on /data). I rebuilt an arm64-only debug APK (`./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a --offline`, 32 s, 89 MB); the file `android/app/build/outputs/apk/debug/app-debug.apk` is now that one.
- **Debug build asks for "nearby devices" permission on launch** (seen twice). Dev tooling; not checked further.
- **Test-process notes:** the S-8 permission dialog and a crash dialog are system or other-app windows, so I took screenshots only when the spike had focus. Two screenshots that showed another app were deleted, and one UI dump ran against another app's screen by mistake after a double Back left the spike (about 12 text lines were printed, nothing saved, `/sdcard/ui.xml` deleted). Screenshot 44 had a notification icon from another app in the status bar; the main session cropped the status bar off before committing. A capture guard now checks focus before each shot.

## Recommendation

- ADR-0015 mobile half: **No recommendation.** ADR-0015 is already Accepted with "RNR + NativeWind, or the written fallback", and this spike must say which one ships. The evidence is incomplete (no iOS, no release, no camera scan), so that choice cannot be made yet. Android debug results so far are encouraging for RNR + NativeWind on RN CLI, with one known workaround (nested `PortalHost` for native `Modal`).
- Changes needed to the design-system spec: none yet. DS-OQ-03 stays Open. DS-047 is not met (most "verify in spike" items are unanswered). Appendix D inventory not verified for the missing components.
- Follow-up spikes: finish this spike (see below). Do not start the fallback spike on this evidence.

## Remaining to reach a verdict

### Done on 2026-12-03 (Android release APK, emulator)

First session: S-1 runtime proof, S-2 dark follows OS, S-3, S-4, S-5 over content, S-6 local host + form sheet, S-9 partial comparison (`evidence/10` to `24`). Second session: S-6 all cases, S-8, S-9 (compared screens), S-10 rough, S-11, S-12, S-13, S-14, plus the Metro override test (`evidence/25` to `47`).

### Still to do

- Android: S-5 over the camera preview and S-7 (scan QR and Code 128) need a real phone or an emulator with a working camera; fix the no-camera crash first. S-4 Select pick and Input typing in the Components screen in release; S-6 AlertDialog/Tooltip in the local Modal; S-10 on a 4 GB phone; S-15 Storybook; verify-in-spike items 1 (other components), 2 (oklch), 3, 7, 8, 10.
- iOS: everything (parked by the founder).
- Polyfill for `Intl.PluralRules` / `RelativeTimeFormat`, a comment or fix for the portal override, a Back-key plan for portals inside a Modal.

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
