---
paths:
  - "apps/mobile/**"
  - "packages/ui-native/**"
---

# React Native rules

Full text: [`docs/standards/react-native.md`](../../docs/standards/react-native.md). SDK rules are in [`react-web.md`](../../docs/standards/react-web.md) (`STD-SDK-*`) and apply here too. Spec gate first: no screen code before the spec is Approved and its ADRs Accepted.

Top MUSTs:

- **STD-RN-01** New Architecture only; spike `RESULT.md` before adding a native library.
- **STD-RN-02** Measure performance in release builds, never dev.
- **STD-RN-03** No `console.log` in release bundles.
- **STD-SDK-01** No `fetch`, SQL, Hono client or PowerSync in UI; `packages/sdk` hooks only.
- **STD-RN-06** Only `packages/sdk/native` imports PowerSync and op-sqlite; one DB instance.
- **STD-RN-07** Offline writes are queued commands: `Queued`, then `Synced` or `Rejected`.
- **STD-RN-08** Never show a queued custody or money change as confirmed.
- **STD-RN-09** Handle loading, empty, error, offline, stale and permission-denied on every screen.
- **STD-RN-10** Online-only actions are disabled offline with a `DisabledReason`.
- **STD-RN-11** No rental creation or reservation screens on mobile in P0 (H-10).
- **STD-RN-12** Lists use FlashList with stable keys and light rows; no `ScrollView` plus `.map`.
- **STD-RN-13** Rows come ordered from the SDK query; no JS sort or filter.
- **STD-RN-15** Use design-system composites by spec name over RN Reusables and NativeWind.
- **STD-RN-16** Composites are presentational: no `sdk`, no `db`.
- **STD-RN-18..20** `accessibilityRole`, label and state on every interactive element; 48dp targets; status is icon plus text.
- **STD-RN-23** No board or kanban views.
- **STD-RN-24** No string literals; keys `<pfx>.<screen>.<element>`; 7 locales.
- **STD-RN-27..29** Camera-denied state; strip EXIF/GPS; video uses resumable multipart (library via spike).
- **STD-RN-30** Maestro: accessibility label or text first, `testID` only as fallback.

Compiler stance (default, pending STD-OQ-06): not on for mobile until the RNR/NativeWind spike passes.
