# @gearlivo/mobile: How it works

The staff app: React Native CLI (bare, no Expo), Android only. Hermes and the New Architecture (Fabric, TurboModules) are on. iOS is parked: there is no `ios/` folder, so never run `pod install`.

State of this app: a blank root view that proves the toolchain (client slice 1, task T0). Navigation, auth, scan and the screens come in T12 and T13.

- Application id and namespace: `com.gearlivo.app` (founder point 11). App name: Gearlivo.
- `android/gradle.properties`: `newArchEnabled=true`, `hermesEnabled=true`.
- `metro.config.js`: pnpm and monorepo setup. Metro watches the repo root and resolves from this app's and the root `node_modules`. The `@rn-primitives/portal` CommonJS override (spike build rule 2) is added with `ui-native` in T6.
- `android/app/debug.keystore` is the public React Native template debug key, not a secret. A release key does not exist yet.
- Tests run on Jest with the `react-native` preset and React Native Testing Library (founder point 14), not Vitest.
- Boundaries: imports packages only, never another app, never the sync engine directly (CMT-033). Lint bans `fetch`, `XMLHttpRequest` and `WebSocket`, and turns on the design lints and the "task" copy warning (DS-074).

Pinned versions (2026-12-12, the latest stable `react-native` from the RN CLI `init`): react-native 0.89.0, react 19.3.0, @react-native-community/cli 21.1.2, @react-native/* 0.89.0, Gradle 9.4.1 (wrapper), compileSdk and targetSdk 37, minSdk 24, NDK 28.2.13676358, Kotlin 2.3.21, jest 29.7.0, @testing-library/react-native 14.1.1, test-renderer 1.3.3, @babel/core 7.29.19.

Build and run (debug, Android emulator `Pixel_9_Pro_XL`):

1. `pnpm --filter @gearlivo/mobile start` (Metro).
2. `cd apps/mobile/android && ./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a`
3. `adb install -r app/build/outputs/apk/debug/app-debug.apk`, then open Gearlivo, or `adb shell am start -n com.gearlivo.app/.MainActivity`.
4. On Android, forward Metro with `adb reverse tcp:8081 tcp:8081`.

Check Hermes and Fabric are loaded: `adb logcat --pid=$(adb shell pidof com.gearlivo.app) | grep -E "libhermes|libfabricjni"`.

Test it: `pnpm --filter @gearlivo/mobile test`.
