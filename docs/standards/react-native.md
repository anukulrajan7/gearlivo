# React Native standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** `apps/mobile`, `packages/ui-native`, `packages/sdk/native`
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (Areas 2, 3 and 6)
- **Related:** [README](README.md) · [react-web.md](react-web.md) (holds the `STD-SDK` rules) · [typescript.md](typescript.md) · [shared-conventions.md](shared-conventions.md) · [security.md](security.md) · [testing.md](testing.md)

Levels: **MUST**, **SHOULD**, **AVOID**. A tag `(default, pending STD-OQ-nn)` means the research default applies until the founder answers.
The mobile half of ADR-0015 (RN Reusables on RN CLI) is **Proposed** and waits for `spikes/rn-reusables-cli/RESULT.md`. ADR-0013 and ADR-0016 are also Proposed. Nothing here overrides an Accepted ADR, `AGENTS.md` or H-decisions.

## 1. Platform and performance

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-01 | MUST | Target the New Architecture only (RN CLI, Hermes). Before adding a native library, check it supports the New Architecture and write a spike `RESULT.md`. | New Arch is default since RN 0.76; ADR-0007. | CI build with `newArchEnabled=true`; dependency-add checklist |
| STD-RN-02 | MUST | Measure performance in release builds, never in dev mode. | Dev mode adds checks that slow the JS thread. | Nightly release-build perf check **[proposal]**; review |
| STD-RN-03 | MUST | No `console.log` in release bundles. Use the logger wrapper (`warn` and `error` only). | `console.log` is a known bottleneck. | `transform-remove-console` in the production Babel env; lint `no-console` |
| STD-RN-04 | MUST | Animations use the native driver or UI-thread work. No JS-thread-driven gesture animation. | RN performance docs. Reanimated is **[unverified]**, not in an ADR. | Review checklist |
| STD-RN-05 | SHOULD | React Compiler on mobile only after the RNR/NativeWind spike passes. *(default, pending STD-OQ-06)* | Babel/Metro ordering risk with NativeWind. | Spike `RESULT.md` |

## 2. SDK and data

Follow all `STD-SDK-01..07` in [react-web.md](react-web.md). Mobile adds:

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-06 | MUST | Only `packages/sdk/native` imports `@powersync/react-native` and `@op-engineering/op-sqlite`. Open one PowerSync DB instance per file, once at app start, inside the adapter. | PowerSync docs; ADR-0012 `SyncAdapter`. | Lint (`no-restricted-imports`, STD-SDK-01) |
| STD-RN-07 | MUST | Offline writes are queued commands. The UI shows `Queued`, then `Synced` or `Rejected`. A rejected command is a per-item result, never a thrown error in the screen. | ADR-0004; the batch endpoint returns 2xx with per-command results *(default, pending STD-OQ-05)*. | Integration test "batch with one invalid command still completes the queue" |

## 3. Offline and stale UI

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-08 | MUST | Never show a queued custody or money change as confirmed. | PRD §9.4, ADR-0004. | One `StatusChip` story per command status; Maestro offline handover flow |
| STD-RN-09 | MUST | Every screen handles loading, empty, error, offline, stale and permission-denied with `LoadingSkeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`, `StaleLabel`. | Spec §6.4 states matrix. | On-device Storybook states; review |
| STD-RN-10 | MUST | Online-only actions (reservation, approval, payment, role change) are disabled offline with a `DisabledReason`. | ADR-0004. | Maestro flow in airplane mode |
| STD-RN-11 | MUST | Mobile has no rental-creation or reservation screens in P0. Mobile does field work. | H-10. | Review checklist |

## 4. Lists

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-12 | MUST | Data lists use `FlashList` (or `FlatList`) with a stable `keyExtractor`, light memoized rows, and a stable `renderItem`. No `ScrollView` plus `.map` for data. | RN list docs; ADR-0015. FlashList tuning options **[unverified]**. | Custom lint or review; Maestro scroll flow on a 5k-row seed |
| STD-RN-13 | MUST | Rows arrive already ordered and filtered from the SDK query. Never sort or filter in JS. | ARCHITECTURE §8. | Lint (`no-restricted-syntax` warn) |
| STD-RN-14 | SHOULD | Fixed-height rows with `getItemLayout` (FlatList), small thumbnails. | Less layout work. | Review checklist |

## 5. Composition, tokens and accessibility

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-15 | MUST | Build screens from design-system composites by their spec names, implemented over RN Reusables + NativeWind. For gaps (table, sheet, date picker, toast) use the design-system Appendix D substitutes. No unmapped custom UI. | ADR-0015 (Proposed); same names as web. | Review checklist; Storybook |
| STD-RN-16 | MUST | Composites are presentational: only `tokens` and `contracts` types, never `sdk` or `db`. | DS-045. | Lint (`no-restricted-imports`) |
| STD-RN-17 | SHOULD | NativeWind classes come from tokens only: no raw hex, no arbitrary values, 8px grid. | DS-008, DS-010. NativeWind v4 pin comes from ADR-0015, not verified. | Grep/Tailwind lint for `#[0-9a-f]{3,6}` and `[` in `ui-native` |
| STD-RN-18 | MUST | Every interactive element has `accessibilityRole`, `accessibilityLabel` and `accessibilityState`. RNR composites own these props so screens inherit them. | RN accessibility docs. | Composite stories; `eslint-plugin-react-native-a11y` **[unverified]** |
| STD-RN-19 | MUST | Touch targets are at least 48dp. | DS-035. | Storybook on-device check |
| STD-RN-20 | MUST | Status is icon plus text, never colour alone. Announce changes with live regions. | PRD §9.4. | `StatusChip` owns it; review |
| STD-RN-21 | MUST | Test with TalkBack and VoiceOver before each release. VoiceOver needs a real device. | RN docs. | Release checklist |
| STD-RN-22 | MUST | WCAG 2.1 AA contrast in light and dark; honour reduced motion and 200% font scale. | DS-005, DS-011, DS-038. | CI contrast script; visual tests |
| STD-RN-23 | MUST | No board or kanban views. | AGENTS.md; DS-043. | Review checklist |

## 6. i18n

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-24 | MUST | Same as web: keys `<pfx>.<screen>.<element>`, ICU only, no literals, all 7 locales (H-24), per-script Noto fonts loaded on demand. | ADR-0016 (Proposed). | `no-literal-string` lint; CI catalogue check; pseudo-locale |
| STD-RN-25 | MUST | Money via `MoneyAmount`, dates via `OrgDate`. Hermes `Intl` (`en-IN`, `timeZone`) is **[unverified]** until the spike; polyfills may be needed. | ADR-0016. | Lint; TZ tests (`UTC`, `Pacific/Kiritimati`) |

## 7. Camera and uploads

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-26 | SHOULD | Camera screens ask permission with `useCameraPermission` and set `isActive` only while focused (focus advice **[unverified]**). | vision-camera quickstart. | Review checklist |
| STD-RN-27 | MUST | Handle camera permission denied with the `common.scan.cameraDenied` state and a non-camera fallback (`ScanSheet` manual entry). | Spec §6.4. | Maestro flow with permission denied |
| STD-RN-28 | MUST | Strip EXIF/GPS before upload. | ARCHITECTURE §9.4. | Integration test; review |
| STD-RN-29 | MUST | Large video uses R2 multipart with persisted upload state, resumed from the last confirmed part, and background transfer. The library is chosen by spike; this standard names none. | ADR-0013 (Proposed, spike `rn-multipart-upload`). **[unverified]** | Spike `RESULT.md`; Maestro upload-resume flow |

## 8. Locators

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-RN-30 | MUST | Maestro flows select by accessibility label or text first. Add `testID` only when no label works, named `<screen>.<element>`. Never use `testID` for copy. Final policy after a Maestro spike. | H-11. How Maestro matches on RN is **[unverified]**. | Flows in `apps/mobile/.maestro/`; review |

## 9. Open items

- `STD-OQ-06` React Compiler (RN-05).
- `STD-OQ-05` Batch rejection model (RN-07).
- Spikes: `rn-reusables-cli`, `rn-multipart-upload`, Hermes `Intl`.
