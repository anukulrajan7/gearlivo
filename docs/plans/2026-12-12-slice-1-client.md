# Plan: first build slice, client side (Approved specs only)

> **Status 2026-12-17:** T0 to T7, T9, T10, T11 and T14 are merged (PRs #10 to #14). The web half of T15 is done: the end-to-end web proof, the en-XA screen checks (DST-077 start), the `useBlocker` test (CTT-045) and the traceability check (`tests/e2e-web/traceability/`, deferred IDs listed with reasons). T8, T12 and T13 and the Maestro half of T15 are parked by founder decision. See [web-app explainer](../explainers/web-app.md).

- **Date:** 2026-12-12
- **Status:** Working plan. Written by a planning agent (opus). It is not a spec: requirement text lives in the specs.
- **Specs in scope (Approved):** [app-shell](../specs/app-shell/spec.md) and [design-system](../specs/design-system/spec.md) (both 2026-12-12), plus the client halves of [commands-and-sync](../specs/commands-and-sync/spec.md), [workspace-and-team](../specs/workspace-and-team/spec.md) and [asset-catalog](../specs/asset-catalog/spec.md).
- **ADRs:** 0003 (Turborepo), 0004 (PowerSync, two write paths, amendment 2026-12-03), 0006 (identity), 0007 (clients and SDK), 0015 (UI stack, mobile half chosen 2026-12-12), 0016 (i18n). All Accepted.
- **Server half:** [slice-1-server](2026-12-08-slice-1-server.md), merged. This plan reuses its format.
- **Out of scope:** every screen or route whose content belongs to a Draft spec (home-and-reports, rental-golden-path, smart-actions, secure-links, onboarding-and-import, evidence-video-ai, search-and-history, plans, legal, platform-admin). iOS is parked: mobile is built and checked on the Android emulator only.
- **Spike rule:** lessons from [rn-reusables-cli RESULT](../../spikes/rn-reusables-cli/RESULT.md) ("Founder verdict") and [walking-skeleton RESULT](../../spikes/walking-skeleton/RESULT.md) are designed in. Spike code is re-implemented, never copied.

## 0. What this slice proves

One thin path through every client layer, on web and on Android:

```
web:     sign in (code) -> create workspace -> add model -> add asset -> list / detail -> invite member -> change role / remove
android: sign in (code or magic link) -> accept invite -> Today -> Scan (manual entry) -> unit card -> More -> Profile and language -> sign out (local DB wiped)
both:    PowerSync replica (read) -> SDK query + selector -> composite -> online-only command with command_id -> status -> row back in replica
```

The proof is the end-to-end run in T15: an owner on web and a warehouse member on the emulator, the role change that removes rows from the phone (CMD-028, `secure_delete`), and the sign-out scan (CMT-029).

The offline queue and its uploader are built and tested in the SDK, but no production command in this slice is `offline-capable` (all 20 in `packages/contracts/src/registry.ts` are `online-only`). The queue is proven with the server's test-only fixture command `test.effect.offline` (T9). Its first real user is the handover in rental-golden-path.

## 1. Requirement IDs

### app-shell (SHL)
- **In:**
  - SHL-001, 002: tab gating computed for the full matrix (Today, Due, More); the app registers only Today and More in this slice (founder point 3).
  - SHL-003, 004 (Today Scan button; the Due header scan comes with Due), 005, 006 (Android App Links only), 007, 008.
  - SHL-010: rows Waiting to send, This phone, Profile and language, Sign out. 011.
  - SHL-012: the sidebar shows only items whose route exists in this slice (Home, Assets, Settings > Team). 013 (v1 part: trigger, sync indicator, user menu). 014, 015, 016, 018, 019.
  - SHL-020: Profile & sessions and Sign out (founder point 8 on Unsynced changes). 021 (empty Home slot).
  - SHL-025, 026, 027, 029 (426 path and `client-config`), 030, 031, 032.
  - SHL-041, 042, 043, 044, 045, 046 (web frame), 047, 048, 049, 050, 059.
  - SHL-060: scan sounds, vibration and "Ready to work offline" only.
  - SHL-062, 065, 066, 069 (empty slot, zero height).
- **Deferred:**
  - 009, 035–040, 053, 057: link shell and public pages (secure-links, service-and-replacement are Draft).
  - 013 search button, 022–024, 028, 033, 034, 052, 054, 063: v1.x.
  - 017: true by construction (no rental route); SHT-018 runs when `/rentals/new` exists.
  - 051, and the Wi-Fi and storage rows of 060: evidence-video-ai (Draft).
  - 055, 056, 058, 061, 068: smart-actions and rental-golden-path (Draft).
  - 064: onboarding-and-import (Draft). 067: rental-finance (Draft). 070: plans-and-subscription (Draft).
  - 071 and the Help row of 010: their targets live in Draft specs (founder point 9).

### design-system (DS)
- **In:**
  - DS-001–012 (DS-009: Inter, JetBrains Mono and Noto Sans Devanagari only; other Noto scripts ship with their locales).
  - DS-013–019, 020 + 071 (read-only `ActionTimeline` for asset history, ordered by `occurred_at`; the `custody` variant waits for GP), 021, 022, 025–031 (`DateRangeField` waits for GP), 034–045.
  - DS-049: `OtpInput` only. DS-051: `LocaleSwitcher` on M only (office web is English, H-33 #3).
  - DS-056–059, 061–067, 069 (`.Breadcrumb`, `.Status`; `.Proof`, `.Presence` stay empty), 070, 073, 075 (logic; camera on a real phone, founder point 10), 076.
  - DS-074: the "task" copy-lint warning only.
  - DS-OQ-17 default (`StatusChip` variant `summary`) and DS-OQ-18 default (`Alert` for the other banner messages).
- **Deferred:**
  - 023, 024, 032, 033, 048, 050, 052–055, 060, 068, 077–086: no consumer in this slice, or their consumer spec is Draft.
  - 046, 047, 072: design review, already done or per screen.
  - The R-5 Hindi word-list sign-off (DS-074): founder point 6.

### commands-and-sync (CMD), client half
- **In:**
  - CMD-001 (client envelope), 002, 005, 006, 007 (queue proven with the fixture command), 014, 015, 016 (composite behaviour only), 018, 019, 020 (SDK holds per user; UI is v1.x), 024 (client).
  - CMD-027, 028 (device side), 029, 030, 033–039, 041, 043, 044, 045, 047–050.
  - CMD-052: "Remove from phone" only, since SA-S02 is Draft. 053 (wording), 054 (More and sync pill entries), 055, 056 (client).
- **Deferred:**
  - 040 perf on the reference phone: needs a real 4 GB phone.
  - 042, 046: v1.x. 022: server and GP. The Today "Fix first" entry of 054: home-and-reports.
  - Maestro runs of CMT-037, 040, 041, 043, 050 with real queued items wait for the first offline-capable command. Until then they are screen tests with a fake SDK.

### workspace-and-team (WSP), UI half
- **In:**
  - WSP-001–005 (client), 006 + 057 (S04), 009–016 (S06, S07, S08), 026 (S11 profile and language), 029 (client), 031, 033 (remove and demote), 034, 035, 036.
  - WSP-047: checkbox only, as on the server. 056 and 063: need T4a.
  - WSP-058: stores the choice; routing waits for ONB (founder point 4). 061, 062.
  - WSP-012: neutral invalid-invite page.
- **Deferred:**
  - S09, S10 (020–025, 037, 054, 064, 065 UI): next client slice. The server is done, but they are not needed to prove the stack.
    - Built 2026-12-18 (branch `web-settings-s09-s10`): S09 and S10 for 020–025, 037, 053–055. Holidays and the business contact fields are not on S09; 064 and 065 (rates switch, RF-S01) are not built.
  - 027 (v1.x). 028: revoke-all action on S08, next slice. 017, 018 display: Draft specs.
  - 044, 045 banners: SUB. 048–052: LGL (Draft).

### asset-catalog (CAT), UI half
- **In:**
  - CAT-S01: 032, 033. Filters: state, category, model, grade, custodian type, warranty window, text search. Derived-label filters wait for rentals.
  - CAT-S02: 034–037. "Next step" shows the fallback text until smart-actions ships; there are no finance slots.
  - CAT-S03: 007–015 client, 046, 051.
  - CAT-S04, S05: 001–006.
  - CAT-S07 on mobile: 028, 029, 030, 052. The card always takes the "no job" branch until smart-actions ships (founder point 7). The SHL-OQ-12 default applies: `/q/` opens the unit card.
  - CAT-042, 045.
- **Deferred:**
  - S06 labels (026, 027; needs the DS-060 engine choice) and S08 retire, lost and found (020–024, 044): next client slice.
  - 016 photos (EVD). 031 public page (SVC). 038 technician scope (smart-actions; today the technician syncs no assets, which fails closed). 047 (vendors). 049 (HOM). 050 label-code entry. 053 (v1.x).

## 2. Package names, layout and dependency direction

```
packages/
  tokens/     @gearlivo/tokens     DTCG source, Style Dictionary build, contrast script, state map (Appendix B data)
  i18n/       @gearlivo/i18n       locales/<locale>/<prefix>.json, i18next factory, locale resolver, money + org-date formatters, pseudo-locale, polyfill entry for Hermes
  ui-web/     @gearlivo/ui-web     shadcn primitives (copy-in, Radix, Tailwind 4) + composites, each with a slots manifest
  ui-native/  @gearlivo/ui-native  RNR primitives (copy-in, NativeWind v4) + composites, PortalHost context, slots manifest
  sdk/        @gearlivo/sdk        "."  core: SyncAdapter, commands, queue, uploader, status, auth session, queries, selectors, useCan logic
                                   "./react"  hooks on useSyncExternalStore
                                   "./web"     @powersync/web + wa-sqlite (OPFS)
                                   "./native"  @powersync/react-native + op-sqlite (SQLCipher) + secure storage
apps/
  web/        @gearlivo/web        Vite + React 19 + TanStack Router (file routes), admin SPA only (no /l/ bundle yet)
  mobile/     @gearlivo/mobile     RN CLI, Android only, React Navigation (bottom tabs + native stacks)
  workbench/  @gearlivo/workbench  Storybook (React + Vite) for ui-web; parity script; axe and visual gates
tests/
  client-sync/  Node: sdk core + a test-only @powersync/node adapter against the real API + PowerSync
  e2e-web/      Playwright
  e2e-mobile/   Maestro flows + adb scripts (raw file scans)
```

Dependency direction (lint and dependency-cruiser, extending `packages/config/src/boundaries.ts`):

```
domain <- contracts <- sdk(core) <- sdk/react  <- apps/web, apps/mobile
                       sdk/web, sdk/native      (the only files that import @powersync/*, wa-sqlite, op-sqlite, secure storage)
tokens <- ui-web, ui-native, apps, workbench
i18n   <- ui-web, ui-native, apps, workbench     (i18n imports no @gearlivo package)
contracts (types and zod form schemas) <- ui-*, apps
```

- `sdk` never imports `db`, `ui-*` or `i18n` (STD-SDK-03, ARCHITECTURE §3).
- `ui-*` never import `sdk`, `db`, `domain` or call `fetch` (DS-045, STD-WEB-17, STD-RN-16).
- Apps import `domain` for types only: `can()` reaches the UI through `useCan()` (STD-SDK-07).
- Apps never import each other. `apps/web` never imports `react-native`.
- Screens and selectors never import the sync engine (CMD-033).
- ui-web and ui-native also import `@gearlivo/i18n`. Design-system ask #2 names `packages/i18n`, but ADR-0015 says "tokens and contracts types only" (founder point 1).
- The state map lives in `tokens` as platform-neutral data (role, lucide icon name, copy key). Both UI packages read it.

## 3. Rules for every task

- **Spec gate:** a task touches only the IDs listed for it. A screen of a Draft spec is not stubbed with invented content. Its slot stays empty or the route is not registered.
- **Tests first:** named `"<ID>: …"` (STD-TEST), written first and seen to fail. Selector and SDK tests import no React (STD-TEST-40). Playwright uses `getByRole` (STD-TEST-41). Maestro selects by label or text (STD-RN-30).
- **Writes:**
  - Every write goes through an SDK command function: `command_id` (UUIDv7, the CMD-OQ-03 default) is created once per user action and reused on retry. `payload_hash` comes from `domain.payloadHash`.
  - Staff commands go to `POST /v1/commands/batch`. `org.create` and `member.acceptInvite` go to `POST /account/commands`.
  - The UI shows `pending` until 2xx, and `synced` only when the replica holds the result rows (CMD-014).
- **Reads:** SQL on the local replica through `SyncAdapter.watch`. Filter and sort in SQL (STD-SDK-04, DS-021). Selectors are pure and memoized.
- **Copy:** keys only (`<pfx>.<screen>.<element>`), ICU, no literals (DS-039). Money via `MoneyAmount`, dates via `OrgDate` (SHL-042).
- **Mobile build rules (spike verdict, all six):**
  1. A nested `PortalHost` inside a native `Modal`, with the host name passed by context.
  2. The `@rn-primitives/portal` CommonJS override in `metro.config.js`, with a comment.
  3. `darkMode: 'class'`, and the React Navigation theme tied to the colour scheme.
  4. `BackHandler` / `onRequestClose` closes the top layer first.
  5. `Intl.PluralRules` and `Intl.RelativeTimeFormat` polyfilled on Hermes.
  6. `useCameraDevice()` checked, with the manual path when it is missing.
- **Local DB:** opened with `PRAGMA secure_delete=ON` on both platforms (founder decision 2026-12-10). On mobile it is encrypted with SQLCipher (CMD-030). The session credential lives in OS secure storage on mobile and in an HttpOnly cookie on web, never in the DB (CMD-055). Sign-out deletes the DB with `-wal`, `-shm` or OPFS files (CMD-029).
- **Performance:** measured in release builds only (STD-RN-02). Maestro runs on an `e2e` variant: release JS, debuggable, so adb can pull files.
- **Android emulator:** the API is at `10.0.2.2`. A dev-only network security config allows cleartext. Do not run `pod install` or touch `ios/`.
- **Docs:** every new package has a "How it works" README (H-30). ARCHITECTURE §3 gets the new packages in T0, after founder point 1.

## 4. Tasks

### T0: client scaffold (one agent, runs first)

- **Files:**
  - Skeletons of `packages/{tokens,i18n,ui-web,ui-native,sdk}` and `apps/{web,mobile,workbench}`, with `package.json`, tsconfig and README.
  - `tests/{client-sync,e2e-web,e2e-mobile}` skeletons.
  - Boundary rules and ESLint config for the new packages.
  - Lints: raw colour, spacing grid, `i18next/no-literal-string`, lucide-only icons, overlap names, tracking and case on copy text, third-party font hosts, "task" warning, `fetch` banned in `apps/*` and `ui-*`.
  - `apps/mobile`: RN CLI template, Android only, New Architecture and Hermes on, applicationId per founder point 11.
  - ARCHITECTURE §3 tree update.
- **Tests first:**
  - Planted violations for each new boundary: ui→sdk, ui→db, apps→apps, a screen importing `@powersync/*` (CMT-033, DST-060), `fetch` in a screen (STD-SDK-01).
  - Lint fixtures: DST-009, 011, 052 (lint part), 055, 057, 079, 081, 094.
- **Done when:**
  - `turbo build typecheck lint test` is green.
  - `apps/web` serves a blank page.
  - The debug APK installs on the emulator, and logcat shows Hermes and Fabric loaded (the S-1 method).

### Wave 1 (parallel, after T0)

| Lane | Task | Files | Tests first |
|---|---|---|---|
| 1 | **T1 tokens** | `packages/tokens/src/{primitive,semantic,component}/*.json` (Radix Colors v3, Ink + Indigo), `contrast.pairs.json`, `state-map.json`, `build/` (Style Dictionary v4; Terrazzo if DTCG fails, recorded in the PR), `scripts/contrast.ts`; outputs `css/tokens.css`, `tailwind/theme.css` (TW4), `tailwind/preset.cjs` (TW3), `native/global.css`, `native/theme.ts`, types | DST-001, 002, 003, 006, 007, 008, 074, 076, 082, 083, 084, 086 |
| 2 | **T2 i18n** | `packages/i18n`: `locales/en-IN/{common,shl,wsp,cat,cmd}.json` for this slice's keys; `hi-IN` for the field-app and sign-in keys, marked draft; i18next + i18next-icu factory; locale resolver; per-route namespace loader with `en` fallback and a report hook; `formatPaise` (BigInt, `en-IN`, Latin digits); `formatOrgDate` (org IANA zone); `en-XA` generator; catalogue check script; `polyfills/hermes.ts` | SHT-045, 046, 047 (unit), 048, 070 (resolver); DST-052 (generator ≥ 40%), 100; DST-039 and 040 formatter cases |
| 3 | **T3 sdk core** | `packages/sdk/src/core/`: `sync-adapter.ts` (`connect`, `watch`, `enqueueCommand`, `status`, `disconnect`); `fake-adapter.ts`; `commands/{envelope,client,queue,uploader,status}.ts`; `auth/{session,credential-port,device-id}.ts`; `clock-offset.ts`; `queries/*.sql.ts`; `selectors/*.selector.ts` (tabs, sidebar, web indicator, mobile pill, More badge, outbox sections and ages, asset list, asset detail, `assetByScanInput`, unit card, banner priority); `can.ts`; `src/react/*` | CMT-001 (hash equals `domain.payloadHash`), 002, 014 (fake adapter), 018, 033, 036 (merge within 1 s), 038, 041 (unit); SHT-002, 012, 027, 080 (priority selector), 082; CTT-029 order (unit); STD-TEST-40 |
| 4 | **T4a server gaps: auth and account reads** | `apps/api`: web session as an HttpOnly, Secure, SameSite cookie on code and link verify when `platform=web`, accepted by `/auth/token` and `/auth/sign-out`; CORS credentials for the web origin; `GET /account/me` (user, active membership, pending invites for the verified email only); `GET /account/invites/:token` preview (org name, role, inviter; neutral answer for an invalid token); `GET /client-config` (`min_app_version` per platform); a dev-only SMTP `EmailPort` to Mailpit for e2e | CMT-055 and 056 (cookie halves); WST-012 (API half), WST-063 (API half) with a two-org negative; 401, 403 and 429 per new route (STD-TEST-26) |
| 5 | **T4b server gaps: sync streams** | `packages/db/sync/sync-config.yaml`: `org_basics` (name, timezone, lifecycle state) for every role including technician (SHL-042, DS ask 6); `me` (own member row: name, locale, role); `invites_owner` (pending invites, no token hash). Each in `tests/sync-leak` | CMT-027, 028 per new stream; WST-014 and 046 sync halves for invites; widening, wrong-key, expired and no-claim tokens; raw SQLite + WAL scan with a positive control |

T3 design rules:
- The uploader drains only `command_queue` (ADR-0004 amendment), in per-device creation order. It retries 5xx, 429 and network errors with backoff and jitter, and honours `Retry-After`. It never retries other 4xx. On 401 it refreshes once and retries once, and the 401 is not a rejection.
- Queued commands carry `actor_id`. Another user's commands are held, never uploaded (CMD-020).
- A 426 sets an app-wide `updateRequired` state and keeps the queue.

T4a and T4b change auth and sync-read code. Both need founder review (founder point 2).

### Wave 2 (parallel, after the Wave 1 lanes each depends on)

| Lane | Task | Needs | Files | Tests first |
|---|---|---|---|---|
| 1 | **T5 ui-web composites** | T1, T2 | `packages/ui-web`: primitives (Button, Input, Label, Select, Checkbox, RadioGroup, Dialog, AlertDialog, Sheet, DropdownMenu, Tooltip, Sidebar, Table, Alert, Skeleton, InputOTP, Card, Badge); composites `StateBadge`, `StatusChip` (+ `summary`), `OfflineBanner` (`app`), `StaleLabel`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `DisabledReason`, `ConfirmDangerous`, `RecordHeader` (+ `.Breadcrumb`), `DetailLayout`, `PrimaryActionBar` (+ `.Status`), `DataTable` (manual), `ActionTimeline` (read-only), `MoneyAmount`, `OrgDate`, `OtpInput`; one `slots.json` per composite | DST-014, 016, 017, 018, 020, 021, 022, 024, 025, 026, 035, 036, 037, 039, 040, 055, 058, 085, 087, 088, 090 (web), 091, 092 (ordering part); CMT-034 (web) |
| 2 | **T6 ui-native composites** | T1, T2 | `packages/ui-native`: RNR primitives (Button, Text, Input, Select, Dialog, AlertDialog, Switch, Card, Badge, Skeleton) + `@gorhom/bottom-sheet` wrapper; `portal/` (PortalHost context, rule 1); composites `StateBadge`, `StatusChip` (+ `summary`), `OfflineBanner` (`compact`), `EmptyState`, `ErrorState`, `LoadingSkeleton` (static), `DisabledReason`, `ConfirmDangerous` (Back closes it, rule 4), `PrimaryActionBar`, `AssetCard` (unit-card use, `mono-xl` last 4), `RecordList` (FlashList), `ScanSheet` (`lookup`, `single`, manual entry, camera behind `useCameraDevice`, consecutive-frame accept), `OtpInput`, `LocaleSwitcher`, `MoneyAmount`, `OrgDate`; `slots.json` | DST-019, 020, 022, 033 (component level), 035, 039 (RNTL), 095 (frame-accept logic, unit); CMT-034 (mobile); DST-090 (mobile) |
| 3 | **T7 sdk/web adapter** | T3, T4a | `packages/sdk/src/web/`: PowerSync web DB on OPFS (wa-sqlite), `secure_delete`, `fetchCredentials` from `/auth/token` with cookie credentials, sign-out that deletes OPFS files, connectivity source | CMT-029 and 055 web halves (OPFS raw scan with a positive control, run in a real browser), CMD-047 connectivity events |
| 4 | **T8 sdk/native adapter** | T3 | `packages/sdk/src/native/`: PowerSync RN DB on op-sqlite with SQLCipher (key in Keystore), `secure_delete`, credential in secure storage, sign-out deletes the DB, `-wal` and `-shm`, NetInfo connectivity | CMT-030 (file unreadable without the key), CMT-055 (credential not in the DB files), CMT-029 (adb raw scan with a positive control); run on the emulator |
| 5 | **T9 client-sync integration** | T3, T4a, T4b | `tests/client-sync`: sdk core + a test-only `@powersync/node` adapter against the docker stack (API, PG17, PowerSync, Valkey, Mailpit) | CMT-001, 014 (real), 018 (with the `test.effect.offline` fixture and a 503 proxy), 027, 028 (role downgrade empties rows; SQLite + WAL scan for `secure_delete`), 055; CTT-029 (300 ms p95, 5,000 units), 030 + SHT-008, 033 (100 ms p95), 034, 036, 037 |

T8 risk: op-sqlite with SQLCipher was never built in a spike, and op-sqlite 19.x was outside the PowerSync RN peer range (walking-skeleton). If SQLCipher fails, stop and raise it (founder point 10). Do not ship an unencrypted DB.

### Wave 3 (apps; after Wave 2)

| Lane | Task | Needs | Screens and files | Tests first |
|---|---|---|---|---|
| 1 | **T10 web frame + auth + team** | T5, T7 | `apps/web/src/routes/`: `/_app` layout (SHL-S03: sidebar, top bar with sync indicator CMD-S09 and user menu, skip link, landmarks, title and focus on route change, the one global banner slot, the empty `SupportSessionBar` slot, logo DS-073), guards and the 403/404 page (SHL-S09), root and per-route error boundaries (SHL-S10), re-auth dialog (SHL-S06, CMD-S06), update-required dialog (SHL-S07), sign-out (SHL-S11); `/sign-in` (WSP-S01/S02, one page); `/auth/link` landing; `/workspace/new` (WSP-S04); `/invite/$token` (WSP-S05); `/settings/team` (S06, S07 dialog); `/settings/team/$memberId` (S08); `/account` (S11 profile; office web is English only) | WST-074, 062 (the `/workspace/new` half), 063, 036, 011, 012, 037, 034 (remove, demote), 039, 067 (no LGL part); SHT-015 (asset crumb), 016, 019 (with `/settings/team`; `/finance` and `/rentals` join later), 020, 021, 028, 029, 032, 033, 034, 049, 050 (frame), 051, 053, 078 (asset pages), 080, 085 (zero height); CMT-044; DST-004, 010, 012, 037, 044, 046, 050, 058 |
| 2 | **T11 web catalog screens** | T10 frame merged | `/assets` (CAT-S01, DataTable, filters in `validateSearch`), `/assets/$assetId` (S02), `/assets/new` and `/assets/$assetId/edit` (S03, serial hint from the replica), `/assets/models` and `/assets/models/$modelId` (S04, S05) | CTT-035 (without the rental case), 046, 047, 048, 049 (the rows that exist), 050 (design review); DST-014; CMD-005 and 006 on web (offline disable, pending label) |
| 3 | **T12 mobile frame + auth + More** | T6, T8 | `apps/mobile/src/`: navigation (tabs from `selectTabs`; Today and More), app frame (SHL-S01: header, sync pill, compact offline banner, first-sync states SHL-050), Sign in, Check your email (WSP-S01/S02 mobile), magic-link App Link `/auth/link`, invite-first (WSP-063), Accept invite (S05, `/invite/` link), More (SHL-S02), Waiting to send (CMD-S02 + CMD-S03 "Remove from phone"), This phone (SHL-S15 subset), Profile and language (S11 + LocaleSwitcher), sign-out dialogs (SHL-S11, CMD-S08), re-auth sheet, update-required screen, 403/404, error boundary, adaptive icon and splash (SHL-062), bundled fonts, Hermes polyfills | SHT-001 (Today, More), 003, 011 (slice rows), 026, 035, 052, 054, 063, 071 (subset), 083; WST-030, 073, 075, 076; CMT-029 (Android), 045, 047, 048, 049; DST-005 (Android), 013, 045, 047, 051, 059, 073; screen tests with a fake SDK for CMT-037, 038, 039, 043, 053 |
| 4 | **T13 mobile scan + unit card + QR link** | T12 frame merged | Today Scan button (SHL-004), `ScanSheet` lookup, unit card (CAT-052), App Link `/q/:code` with the signed-out continuation (SHL-006–008), not-found (SHL-S13, `shl.qr.notFound`) | SHT-005 and 061 (Today part), 007 (via an adb intent), 009, 062; CTT-031, 043 (S07), 057 (no-job branch), 058; DST-031, 033, 095 (manual and logic parts) |
| 5 | **T14 workbench gates** | T5, T6 | `apps/workbench`: a story per composite state, Storybook keyboard tests, `@axe-core/playwright` light and dark, visual baselines (self-hosted, DS-OQ-10 default), `en-XA` overflow, parity script over both `slots.json` sets | DST-023, 048, 049, 053, 056, 063 (`OtpInput` only), 090 (parity) |

T12 done-when (added 2026-12-12 from the T2 review): on a Hermes Android build, `new Intl.PluralRules('hi').select(0)` and `new Intl.RelativeTimeFormat('en-IN').format(-1, 'day')` work after `@gearlivo/i18n/polyfills/hermes` loads (spike S-12 risk; T2 proved it only in Node).

### Wave 4

- **T15 slice proof and review (one agent, then reviewers):**
  - The end-to-end script from §0: Playwright (owner, web) plus Maestro (warehouse, emulator) against one docker stack.
  - Proves the role-change wipe (CMD-028 on device), the sign-out raw scan (CMT-029) and the `en-XA` and `hi-IN` snapshots of the screens in this slice (DST-077 starts here; the "ten busiest screens" list waits for those screens).
  - Then `gearlivo-reviewer` per PR and a traceability check: every In ID above has a named test or a named design-review checklist.

## 5. Test strategy per layer

| Layer | Tool | What it covers |
|---|---|---|
| tokens, i18n, sdk core | Vitest (no React, fake `SyncAdapter`, fixed `Clock` and `IdGenerator`, `TZ=UTC` and `TZ=Pacific/Kiritimati`, STD-TEST-32) | token graph and contrast; resolver and formatters; envelope, status machine, uploader backoff, selectors |
| ui-web | Vitest + Testing Library (or Vitest browser mode, verify) + Storybook interaction tests + `@axe-core/playwright` | composite behaviour, keyboard maps, axe light and dark |
| ui-native | Jest (`react-native` preset) + React Native Testing Library (founder point 14) | roles, labels, announcements, slots |
| sdk adapters | real browser (Playwright) for web; emulator + adb for native | OPFS and SQLite raw scans with positive controls, SQLCipher, secure storage |
| client-sync | Vitest + docker stack + `@powersync/node` | real envelope, real replica timing (CMD-014), role downgrade, query perf on 5,000 units |
| apps/web | Playwright against the docker stack, OTP read from Mailpit | screen IDs and SHT/WST/CTT e2e-web rows above |
| apps/mobile | Maestro on the `e2e` variant, Android emulator (AVD from the spike, Pixel 9 Pro, API 37), adb for deep links and file pulls | SHT/WST/CTT e2e-mobile rows above. TalkBack pass R-1 is manual. VoiceOver is parked with iOS |

## 6. Blockers

- **Founder point 1** (packages/i18n and the ui → i18n import) blocks T0's boundary file.
- **T4a and T4b** block the pending-invite cards (WSP-056, 063), the invite preview (S05), web sign-in (cookie) and the technician's org timezone. T10 and T12 can build everything else first.
- **op-sqlite + SQLCipher** (T8) is unproven. A failure blocks CMD-030 and needs a founder decision.
- **Android App Links** need `assetlinks.json` on the real domain with the signing-cert fingerprint (founder point 11). Until then the emulator tests use adb intents with an unverified link.

## 7. Founder points

**Decided by the founder, 2026-12-12:** point 1 approved (`packages/i18n`, `ui-* → i18n`, state map as data in `tokens`; ADR-0015 amended). Point 2 approved in full, including the technician `org_basics` row. Point 11: Android `applicationId` is `com.gearlivo.app`; hostnames and `assetlinks.json` wait for the deploy work. Points 3–9 and 12–14: every default in this section is accepted as written (Hindi ships as drafts behind a flag). Point 10 stays open until the founder's phone is available.


1. **New package `packages/i18n`.** It is named in design-system ask #2. Approve it, the import `ui-* → i18n` (ADR-0015 says "tokens and contracts types only"), and the state map as data in `tokens`. ARCHITECTURE §3 is updated in T0.
2. **Server gaps (T4a, T4b).** They need review as security code:
   - the web HttpOnly cookie and CSRF stance (SameSite plus an origin check);
   - `GET /account/me` and the invite preview;
   - `client-config`;
   - three new sync streams. Giving the technician the org row widens today's "technician syncs nothing". Is that OK?
3. **Navigation in a partial product.** The app registers only the tabs and sidebar items whose content is Approved: Today and More; Home, Assets and Settings > Team. The gating selectors are tested against the full §3.1 matrix (SHT-002, 013 as unit tests). The e2e forms of SHT-001 and SHT-013 run in full when Due, Rentals and the others ship. Confirm.
4. **WSP-058 after "Create workspace".** ONB-S01 (`/welcome`) is Draft. Default: land on `/` (the empty Home slot) with an `EmptyState` linking to Models and Add asset.
5. **WSP-047 Terms checkbox.** It needs a Terms link, and LGL is Draft. The workspace can be built but not opened to the public (same as the server plan, §4).
6. **Hindi at launch (SHL-059).** This slice writes `hi-IN` drafts for the field-app and sign-in keys. Who translates, and when do the R-5 checks with warehouse staff happen? Until then, ship `en-IN` only behind a flag?
7. **Unit card without jobs.** CAT-052 needs the smart-actions selector (Draft), so every scan shows "Not on your jobs today." Adopt the SHL-OQ-12 default: `/q/` opens the unit card.
8. **Web "Unsynced changes"** (SHL-020, `/unsynced`) conflicts with CMD §6.1 ("web has no outbox in P0"). Default: no entry in this slice.
9. **Help row, "Service status" and "About this app"** have targets in Draft specs. Deferred.
10. **Device checks** needing the founder's phone: camera scan (S-7, DS-075), the outbox at 60 fps on a 4 GB phone (CMD-040), and SQLCipher if the emulator build passes but a device fails. iOS stays parked.
11. **Identity and domains:**
    - Android `applicationId` (hard to change after release; the name is provisional, BRAND §8).
    - The web and API hostnames for a same-site cookie.
    - Where `assetlinks.json` is served (deploy stack, PR #10).
12. **Mailpit** as the dev and e2e mail sink (never in production). The real sender waits for notifications.
13. **Open-question defaults this plan uses:**
    - CMD-OQ-03: UUIDv7. CMD-OQ-06: 10 minutes.
    - SHL-OQ-03: update-required blocks. SHL-OQ-13: "Offline" state.
    - DS-OQ-02: system theme only. DS-OQ-07: no toast. DS-OQ-10: self-hosted snapshots.
14. **Test runner on mobile:** Jest with the `react-native` preset for ui-native and screen tests. The rest of the repo stays on Vitest.

## 8. Library versions to verify at implementation time

Check each against its official docs and changelog before installing. The spike numbers are where to start, not facts.

| Area | Libraries | Seen in a spike |
|---|---|---|
| Web app | React 19, react-dom, Vite, `@vitejs/plugin-react`, TanStack Router (+ file-route plugin), TanStack Table, react-hook-form, `@hookform/resolvers` (zod 4 support), Tailwind CSS 4, shadcn CLI and Radix primitives, Sonner (only if a toast is ever needed) | none |
| Mobile app | React Native and `@react-native-community/cli`, Hermes, React Navigation 7 (bottom-tabs, native-stack), react-native-screens, safe-area-context, gesture-handler, Reanimated + worklets, NativeWind 4.x + Tailwind 3.4, RNR (copy-in) and `@rn-primitives/*`, `@gorhom/bottom-sheet`, FlashList, react-native-vision-camera + barcode scanner + nitro-modules, `@react-native-community/netinfo`, a secure-storage library (for example react-native-keychain), a splash library, haptics and sound libraries (DS-025) | RN 0.88.1 (React 19.3.0), NativeWind 4.2.7, Tailwind 3.4.19, `@rn-primitives` 1.5.2–1.5.3, vision-camera 5.2.4, Reanimated 4.7.1, worklets 0.13.1, bottom-sheet 5.2.14, FlashList 2.3.3, screens 4.30.1, gesture-handler ^3.4.0, native-stack ^7.21.0, lucide-react-native ^1.65.0. Also check NativeWind v5 status (ADR-0015 says move if stable) |
| Sync and storage | `@powersync/web`, `@powersync/react-native`, `@powersync/common`, `@powersync/node` (tests), wa-sqlite build, op-sqlite with SQLCipher (peer range), PowerSync Service image | Service 1.29.1; web 2.7.0, react-native 2.4.1, common 2.5.0, node 1.3.1; op-sqlite 18.2.5 (19.x outside the peer range); wa-sqlite 2.0.10 |
| Tokens and icons | Style Dictionary v4 (DTCG; Terrazzo fallback), `@radix-ui/colors` v3, lucide-react, lucide-react-native | none (verify item 10) |
| i18n | i18next, react-i18next, i18next-icu + intl-messageformat, `@formatjs/intl-pluralrules` and `@formatjs/intl-relativetimeformat` (with locale data), eslint-plugin-i18next, i18next-parser or i18next-cli | Hermes on Android: `en-IN` grouping and `timeZone` work; PluralRules and RelativeTimeFormat are missing |
| Fonts | Inter (variable for web, static 400/500/600 for mobile), JetBrains Mono, Noto Sans Devanagari 400/600; record source and OFL licence | Inter, JetBrains Mono and Noto Devanagari bundled in the spike APK, with source and licence not recorded |
| Tests and gates | Vitest, Testing Library, Jest + React Native Testing Library, Storybook (React + Vite) + test runner, `@axe-core/playwright`, Playwright, Maestro CLI, Mailpit image, Android emulator system image | Vitest 5.1.2 and Vite 8.4.0 are already in the root `package.json` |
