# Mobile release and versioning — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01, queue #105: `platform_app_update` is registered as a platform notice in notifications Appendix A.2 (no opt-out, no quiet hours, recipients as OPS-027). Changed text is marked "(amended 2026-12-01, integration)". No requirement changes. Status stays Draft.
- **Amended after 2026-12-03 (founder, launch re-plan):** launch moved from 2026-12-29 to mid-January 2027 (re-planned 2026-12-03, founder); the go/no-go and the first-build dates in REL-035, RLT-035 and the dates table are now relative to launch and marked "to re-date". Changed text is marked "(amended 2026-12-03, founder, launch re-plan)". No requirement changes. Status stays Draft.
- **PRD IDs owned:** none assigned yet. [COVERAGE.md](../COVERAGE.md) has no row for this spec; the integrator assigns it in Wave 7 synthesis.
- **PRD IDs contributed:** §9.2 (mobile builds through CI, store release), §9.4 (offline behaviour must survive an app update), SHL-029 and CMD-024 / CMD-049 (version policy behind the update-required screen)
- **§5.2 scenarios tested:** none directly. RLT-016 and RLT-027 reuse #2 (duplicate offline handover) across an app update.
- **Research:** [`docs/research/mobile-release-and-versioning.md`](../../research/mobile-release-and-versioning.md), non-overlap verdict CLEAR
- **ADRs:** [0007 clients and SDK](../../architecture/adr/0007-clients-and-sdk.md) (no OTA) · [0004 PowerSync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0011 hosting and operations](../../architecture/adr/0011-hosting-and-operations.md) (mobile builds through CI). No new ADR. REL-021 (Play in-app updates) needs a native-library spike first.
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [platform-operations-and-trust](../platform-operations-and-trust/spec.md), [notifications](../notifications/spec.md), [onboarding-and-import](../onboarding-and-import/spec.md) (demo workspace). Wave 7 specs being written alongside, referenced by name only: `privacy-terms-and-data-lifecycle` (account-deletion flow and web page, privacy policy), `platform-admin-and-support`, `plans-and-subscription`, `product-telemetry`.
- **Platforms:** Mobile (RN CLI, Android) · Web admin (read of version config only)
- **Prefixes:** requirements `REL-` · tests `RLT-` · screens `REL-S` · open questions `REL-OQ-` · copy namespace `rel.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; proposals are in [§5.z](#5z-cross-spec-asks).

Tags: **v1** = needed for the first sellable launch. **v1.x** = after launch. Every requirement has a test; some tests are `review` (checked against a named checklist) because they prove a Play Console state that code cannot see.

## 1. Job to be done

A solo founder must put an Android app on Google Play, keep it working for operators whose phones update late, and never strand a handover that is queued on a phone. There is no over-the-air update (ADR-0007), so a bad build lives on devices until the owner updates it, and the server must keep serving old builds for weeks.

"Done" means:
- A personal Play developer account has passed the closed-test gate (at least 12 testers opted in for 14 days in a row) and the app is in production.
- Every release is built, signed and uploaded by CI, from a tag, and the same file moves from internal to closed to production.
- A phone that is too old sees a clear "update" screen, keeps its saved work, and the server knows which versions it still has to serve.
- Crashes are reported without personal data, and each rollout step waits for a crash gate.
- If Play slips, the web admin launches first and the app stays with pilots on the closed track (cto-review §8.6).

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Play developer account, closed test (12 testers x 14 days), production application, store listing, Data safety form, account-deletion link | The deletion flow itself, the privacy policy text, retention → `privacy-terms-and-data-lifecycle` |
| CI build, signing, versioning, upload and promotion | Web admin deploys, server deploys and rollback → [platform-operations-and-trust](../platform-operations-and-trust/spec.md) (OPS-016) |
| `min_app_version`, recommended version, the forced-update behaviour and the soft prompt | Layout of the blocking update screen → app-shell (SHL-S07, CMD-S07); this spec supplies its rules and copy |
| API and sync compatibility window, expand/contract, contract snapshots | The `schema_version` rules per command → commands-and-sync (CMD-024); migration rules → STD-DB-30..38 |
| Release channels (internal, closed, production), staged rollout gates, hotfix path | Open testing track (not used) |
| Crash reporting and release health with Sentry | Product analytics → `product-telemetry` |
| The closed test as the pilot channel; web-first fallback | Pilot onboarding and concierge setup → `platform-admin-and-support` |
| iOS: out for v1, a v1.x note | An iOS build, TestFlight, App Store account |
| Over-the-air JS updates | Not allowed (ADR-0007). Adding `expo-updates` is an ADR change |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes, but none is a product object. Release records, version config and crash reports are engineering artefacts. The only user-visible objects are an update prompt and an About screen. |
| Can people send free-form messages to each other here? | No. Tester feedback is collected outside the product (email or a messaging group, per Play's own guidance). Crash reports go to Sentry and carry no user text. |
| Would this look at home in a generic project or helpdesk tool? | Release and version management is generic engineering. It has no ticket, task or chat shape. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "In-app feedback or bug-report form" | Not built. Testers use Play's feedback and the founder's channel outside the product. |
| "What's new" message board for users | Release notes are the Play listing's "What's new" text only. |
| "Admin screen to compose update messages" | The update prompt copy is fixed (§6.5). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| Platform operator (the founder; not an org role) | No `can()` keys. Owns the Play account, the upload key, the service account and `min_app_version` through CI and scripts | Hand Play or signing credentials to an agent |
| owner, operations, warehouse, technician | None. All see the update prompt and the About screen | Change version settings |
| Recipient of `platform_app_update` notices | Members holding `org.settings.manage` (same rule as OPS-027) | Reply to the notice |
| Play reviewer account (REL-008) | Signs in to a demo workspace only | Reach any real org |

Server checks are in §4 (REL-019). A hidden prompt is not a version check.

## 4. Requirements (EARS)

### 4.1 Google Play account, listing and policy forms

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-001 | The founder shall create a personal Play Console developer account (one-time US$25 fee) with a government ID and a card in his legal name, shall verify the developer email address, and shall complete the Android device verification in the Play Console mobile app. Account creation shall start in the same week as the legal check (B1), because the 14-day clock cannot start before the account and app setup are ready. | event | v1 | §9.2 |
| REL-002 | Before the first upload, the team shall fix the Android package name in the release config and in the release log. Because a package name is permanent and cannot be reused, it shall be chosen only after the brand and domain check, and CI shall fail if the built `applicationId` differs from the recorded one. | ubiquitous | v1 | §9.2 |
| REL-003 | The system shall run a closed test on Play with at least 20 testers invited by email list or Google Group, so that at least 12 stay opted in continuously for 14 days. The founder shall log the opted-in count on the day the closed release goes live, then on day 7 and day 14 (Play Console, Test and release, Testing, Closed testing, Testers), and shall tell testers to stay opted in and where to send feedback. A tester who opts out before 14 days does not count. | ubiquitous | v1 | §9.2 |
| REL-004 | When at least 12 testers have been opted in for 14 days, the founder shall apply in Play Console, Dashboard, **Apply for production**, answering the three parts (closed test, app, production readiness) from the release log and the Testing feedback summary. If Google asks for more testing, the closed test continues and the date moves. The founder shall not start the production rollout before the legal check (B1) has cleared in writing. | event | v1 | §9.2 |
| REL-005 | The store listing shall be complete in English (United States): app name of at most 30 characters, short description of at most 80, full description of at most 4,000, an icon and phone screenshots. The text shall live in the repo (`apps/mobile/store/en-US/`), shall state only verified features, and shall not mention iOS, AI features that are off, certifications, or a price. A CI check shall enforce the limits and a list of banned claims. | ubiquitous | v1 | §9.2 |
| REL-006 | The system shall have a completed Data safety form before the first closed-test release (only apps used on the internal track alone are exempt), matching Appendix B, the privacy policy and the real SDK list. CI shall compare the Android manifest permissions and the dependency list with the last reviewed set, and fail the release until Appendix B is re-reviewed when either changes. | ubiquitous | v1 | §9.4 |
| REL-007 | The app shall offer an in-app path to delete the account and its data, and the Data safety form shall point to a public web page for the same request. That page (owned by `privacy-terms-and-data-lifecycle`) shall load without sign-in, state what is deleted and what is kept and for how long, and keep a stable URL. The release checklist shall verify both before every closed or production submission. | ubiquitous | v1 | §9.4 |
| REL-008 | While a Play review is open, the system shall let the reviewer sign in without reading an inbox: a single allowlisted reviewer email whose fixed code works only during a review window opened by the founder, only for a demo workspace with synthetic data, rate-limited, with every use audited and alerted at P3. The code and email shall be stored as secrets, rotated for each submission, and the credentials entered in Play Console, App content, App access. | state | v1 | §9.4 |
| REL-009 | Every release build shall target the Android API level that Play currently requires for new apps and updates (API 36 from 31 August 2026, unless an extension applies). CI shall fail a build below the constant `MIN_TARGET_SDK`, and the constant shall be reviewed on 1 September each year. | ubiquitous | v1 | §9.2 |

### 4.2 Build, signing and upload in CI

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-010 | The system shall build release artifacts only in GitHub Actions, only from a protected tag `mobile-v<semver>` (a suffix `-rc.<n>` marks a release candidate) on `main`, after lint, typecheck and tests are green. A release build from a laptop shall not be uploaded. | ubiquitous | v1 | ADR-0011 |
| REL-011 | The system shall build an Android App Bundle with `npx react-native build-android --mode=release`, signed with an upload key (RSA 2048 bits or more) and shall use Play App Signing, where Google holds the app signing key. The keystore shall be held as a CI environment secret limited to protected tags, with two encrypted offline copies; its passwords shall be stored apart from it; no keystore shall be in git. If the upload key is lost or leaked, the founder shall ask Google to reset it. The founder adds credentials; an agent never holds them. | ubiquitous | v1 | §9.2 |
| REL-012 | The system shall set `versionName` to the semver of the tag and `versionCode` to a strictly increasing integer from CI (10,000 plus the workflow run number), always below 2,100,000,000. One artifact shall be built once and promoted through every track without rebuilding; its SHA-256 and the commit SHA shall be written to the release log. | ubiquitous | v1 | §9.2 |
| REL-013 | Before upload, CI shall check: New Architecture on (STD-RN-01); no `console` output in the release bundle (STD-RN-03); not debuggable; Hermes on; `org.gradle.configureondemand` absent; target API (REL-009); the permission and dependency diff (REL-006). It shall create the Sentry release `gearlivo-android@<versionName>+<versionCode>` and upload source maps and the R8 mapping file. | ubiquitous | v1 | STD-RN-01, STD-RN-03 |
| REL-014 | CI shall upload with a Play service account limited to this app, using fastlane `supply` (AAB, track, rollout, release status). The service-account key shall be a CI environment secret. Promotion from one track to the next shall be a manually started workflow that waits for the founder's approval and attaches the filled release checklist (Appendix C). | event | v1 | ADR-0011 |
| REL-015 | Before each promotion to closed and to production, the founder shall run the checklist in Appendix C on a real low-end Android phone with TalkBack on: the golden path including an offline handover, camera permission denied, airplane mode, sign-out with unsynced commands, and an **upgrade from the previous build** installed from Play. The result is stored with the release log. | event | v1 | STD-RN-21 |
| REL-016 | When the app is updated over an older build, the system shall migrate the local database and keep every queued command, its `command_id` and its `schema_version`, so the queue uploads once and only once after the update. | event | v1 | CMD-014, CMD-049 |

### 4.3 Minimum version and the forced-update screen

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-017 | The `client-config` read shall return, per platform key (only `android` has an entry), `min_app_version`, `recommended_app_version`, `store_url` and `updated_at`. It shall need no sign-in and shall return no organization data. Values live in server configuration and change only through `scripts/release/set-min-version`, which records who, when and why in the release log and refuses a lower value without a stated reason. | ubiquitous | v1 | SHL-029 |
| REL-018 | When the app launches, comes to the foreground (at most once an hour) or is about to upload a command batch, it shall compare its `versionName` with the cached `client-config`. If it is below `min_app_version`, the app shall show the blocking update-required screen (SHL-S07, CMD-S07): saved changes are safe, the number of unsynced commands, an "Update app" button that opens the Play listing, and no way to discard the queue (CMD-049). If the store cannot be opened, the screen shall show the listing URL as text. While offline the app shall use the last cached config; the server stays the authority (REL-019). | event | v1 | SHL-029, CMD-049 |
| REL-019 | The app shall send `X-App-Platform`, `X-App-Version` and `X-App-Build` on every request. If a mobile request carries a version below `min_app_version`, or no version header, then the server shall answer `426 UNSUPPORTED_VERSION` and shall not issue a PowerSync token, but shall still answer `client-config` and sign-out. The web admin is exempt and gets the reload prompt of SHL-029. A `503 MAINTENANCE_MODE` is never read as an unsupported version. | unwanted | v1 | CMD-024, SHL-029 |
| REL-020 | While the installed version is below `recommended_app_version` and not below `min_app_version`, the app shall show a dismissible update sheet (REL-S01) at most once every 3 days, never during a handover, return or inspection flow, and never together with the blocking screen. | state | v1 | — |
| REL-021 | Where Play in-app updates are enabled, the app shall use the Play Core flexible flow for the recommended version and the immediate flow for the minimum version, falling back to the store link (REL-018). | optional | v1.x | — |
| REL-022 | The system shall raise `min_app_version` only when all hold: (a) a reason exists (a `contract` migration, a breaking sync change, or a security fix); (b) at least 8 weeks (the support window) have passed since the build that replaces the old shape reached 100% in production; (c) at least 95% of the devices that called the API in the last 14 days (counted by the version header) are already at or above the new value; (d) the owners of the remaining devices were sent a `platform_app_update` notice at least 14 days earlier; and (e) at least 4 weeks have passed since the last raise. For a security fix, (b), (c) and (e) may be waived with a written note, and (d) shall be sent at once. `scripts/release/min-version-check` shall evaluate these. | state | v1 | CMD-024 |

### 4.4 API and sync compatibility window

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-023 | The system shall keep every API, command and sync change **additive** for every supported build: new optional fields, new endpoints, new tables and columns; no removal, rename or type change. Where a command payload cannot stay additive, the command's `schema_version` may be bumped **at most once per command type in any 8-week window**, so that CMD-024 (current and previous) always covers the whole support window. The app shall read tolerantly: unknown fields are ignored and an unknown enum value shows as a neutral "Unknown" state with its actions disabled. | ubiquitous | v1 | CMD-024, STD-DB-32 |
| REL-024 | At each mobile release tag the system shall store a contract snapshot (`contracts/released/<versionName>.json`: API schemas, command schemas with `schema_version`, the client sync schema, and sample requests). CI shall replay the samples of every supported build against the current API and sync config, and fail on any break. A snapshot is dropped only after `min_app_version` passes it. | ubiquitous | v1 | STD-DB-33 |
| REL-025 | Every migration with `-- phase: contract` shall list `min_app_version: <x.y.z>` in its header (STD-DB-33), and the deploy job shall refuse to run it while the production `min_app_version` is lower. A `contract` migration shall not ship in the same release as the code that stops using the old shape. | unwanted | v1 | STD-DB-33, OPS-016 |
| REL-026 | The system shall deploy a sync or schema change in this order: source schema, backend, sync configuration, wait until reprocessing finishes, then publish the app that needs it. Renames and structure changes shall use versioned streams or a client `schema_version` connection parameter so that each supported build gets the shape it expects; that parameter shapes data only and shall never grant access (access comes from JWT claims; sync rules stay security code with a leak test). An old stream is removed only after `min_app_version` passes it. | ubiquitous | v1 | STD-DB-37, ADR-0004 |
| REL-027 | If a command was queued on an older build, then it shall keep the `schema_version` it was created with and upload after the update when that version is still current or previous; a command older than the maximum offline age (CMD-OQ-02) shall be rejected `COMMAND_EXPIRED` (CMD-023); a version older than previous shall get `426` with the queue left intact (CMD-049). | unwanted | v1 | CMD-023, CMD-024, CMD-049 |

### 4.5 Release channels and rollout

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-028 | The system shall use three channels: **internal** (every tag build, founder and one or two devices), **closed** (the 12 or more testers who double as pilots; promoted by hand after the checklist) and **production** (after Google grants access). Open testing is not used. The same artifact (REL-012) moves between them. | ubiquitous | v1 | ADR-0011 |
| REL-029 | When a production release is an update, the system shall roll out at 10%, hold at least 24 hours, 50%, hold at least 24 hours, then 100%. It shall advance only if the release's crash-free sessions in Sentry are at least 99.5% (with at least 20 sessions, otherwise it holds), no new crash group appears on scan, handover, return or inspection screens, no P1 is open, and the server error rate is normal. Otherwise it shall halt the rollout and release a fix with a higher `versionCode`; Play cannot roll an installed build back, so a dangerous build is also handled by REL-022. The first production release is not staged (Play stages updates only), so it shall be the build proven in the closed test. A hotfix may skip the holds with a written note. `scripts/release/rollout-gate` shall evaluate the gate. | state | v1 | §9.2 |

### 4.6 Crash reporting with Sentry

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-030 | The app shall report JavaScript and native crashes to Sentry with `sendDefaultPii` off, the release name from REL-013, an opaque org id, the app version and the command `schema_version`. A `beforeSend` scrubber shall remove request bodies, command payloads, breadcrumbs with database values, emails, names, serials and free text (STD-SEC-07). Performance tracing is off at v1. | ubiquitous | v1 | STD-SEC-07, OPS-021 |
| REL-031 | Each build's source maps and native mapping shall be uploaded in CI, and a CI step shall trigger a test crash on the internal build and confirm that Sentry shows a symbolicated stack for both the JavaScript and the native frame. | ubiquitous | v1 | §9.2 |
| REL-032 | The system shall turn on Sentry release health so each release shows crash-free sessions and users, and shall alert at P2 when crash-free sessions fall below 99% over one hour with at least 20 sessions (OPS-020 routing). | state | v1 | §9.2 |
| REL-033 | The app shall have an About screen (REL-S02) showing the version, build number and the last time the version config was checked, with a "Copy app details" action that copies those values and the operating system version, and no personal data. | ubiquitous | v1 | — |

### 4.7 Pilot channel, fallback and iOS

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| REL-034 | The closed test shall double as the pilot channel: pilot staff join the closed-test tester list and use the same production backend. Because the closed track runs the real service, the privacy policy, the Terms and the Data safety form (REL-006) shall be live **before** the first outside tester joins. Recruiting people outside the founder's circle is "outward" under the legal check (B1); the founder shall record in the release log whether private testing with friends is allowed before B1 clears, and real customer pilots wait for B1. Pilots shall be installed from Play and not as side-loaded APKs, because developer verification extends to all certified devices in 2027. | ubiquitous | v1 | §9.2 |
| REL-035 | If the Play production listing is not approved by the launch date, then the web admin shall launch publicly and the app shall stay on the closed track for pilots. The go/no-go, about 3 weeks before launch (to re-date; was 2026-12-08) (amended 2026-12-03, founder, launch re-plan), shall check the tester count and the production-access date, and the web admin shall support the counter handover (GP-S12) so the golden path does not need the app. | unwanted | v1 | cto-review §8.6 |
| REL-036 | The system shall not build, sign or list an iOS app in v1: no iOS target in CI, no Apple account, no TestFlight. `client-config` shall be keyed by platform so an `ios` entry can be added; the web admin shall work on a phone browser. Before any iOS release the team shall check Apple's account-deletion rule and review rules, and write an ADR for the build and release pipeline. | ubiquitous | v1.x | cto-review §7 Q1 |

## 5. Commands

This spec adds **no** `can()`-guarded product command. The release flow uses CI workflows and scripts run by the platform operator. It extends one existing read.

| Item | Path | Permission | Effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `client-config` (read, registered by app-shell) | link-api style, no sign-in | none | Returns per-platform `min_app_version`, `recommended_app_version`, `store_url`, `updated_at` | none | REL-017 |
| Any mobile request with version headers | all | n/a | Version check at the server | `426 UNSUPPORTED_VERSION` (exists) | REL-019 |
| `scripts/release/set-min-version` | operator, CI | n/a | Changes config; writes the release log | n/a | REL-017, REL-022 |
| `scripts/release/min-version-check` | CI | n/a | Evaluates REL-022 (a)–(e) | n/a | REL-022 |
| `scripts/release/rollout-gate` | CI | n/a | Reads Sentry release health; returns advance, hold or halt | n/a | REL-029 |
| `scripts/release/snapshot` and `contract-diff` | CI | n/a | Writes and compares contract snapshots | n/a | REL-023, REL-024 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 | `client-config` gains fields `recommended_app_version`, `store_url`, `updated_at`, keyed by platform. No new command. |
| CMD §5.2 errors | None new. REL-019 reuses `426 UNSUPPORTED_VERSION` and `503 MAINTENANCE_MODE` (added by platform-operations-and-trust). |
| Permission keys | None. |
| Notice types (notifications Appendix A.2, platform notices) | `platform_app_update` (org-scoped platform notice, recipients as OPS-027, fields: `current_min`, `new_min`, `effective_date`, `store_url`) (amended 2026-12-01, integration). |
| Request headers | `X-App-Platform`, `X-App-Version`, `X-App-Build` on every mobile request (all endpoints). |

### 5.y Design-system requests

- `UpdateSheet`: a variant of the existing sheet (the re-auth sheet pattern of SHL-027) with a title, one line and two buttons. No new composite if DS agrees.

### 5.z Cross-spec asks

- **app-shell:** (1) use the REL-018 rules and the copy `rel.update.required.body` in SHL-S07 / CMD-S07; (2) add "About this app" at the end of More → This phone (SHL-071) and show REL-S01 outside any flow; (3) send the version headers from the SDK.
- **commands-and-sync:** (1) amend CMD-024 with the rule "at most one `schema_version` bump per command type in 8 weeks" (REL-023) or, if the founder prefers, accept all versions in the window (REL-OQ-05); (2) add the version headers to the pipeline docs; (3) extend `client-config`.
- **workspace-and-team:** the reviewer login of REL-008 (an allowlisted email with a fixed code during a review window, demo workspace only) needs a rule in the sign-in section; the in-app "Delete account" path must be listed in the Profile screen.
- **privacy-terms-and-data-lifecycle:** provide the public deletion URL and the privacy policy URL by closed-test day 0; the Data safety answers in Appendix B must match its data inventory.
- **onboarding-and-import:** the demo workspace (ONB-007..012) must be usable by the reviewer account with synthetic data and no real contact details.
- **platform-operations-and-trust:** `503 MAINTENANCE_MODE` is not an unsupported version; `platform_app_update` follows OPS-027; alerts for crash-free sessions follow OPS-020.
- **notifications:** add `platform_app_update`. Done in Appendix A.2 (amended 2026-12-01, integration).
- **plans-and-subscription / product-telemetry:** none, but telemetry must not duplicate Sentry crash data.
- **launch-scope / WAVE-7-DECISIONS (founder docs):** the Play calendar in Appendix A should replace the single "closed test 14 days" line in G1.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites and the [app-shell](../app-shell/spec.md) navigation. The blocking update-required screen is owned by app-shell (SHL-S07 / CMD-S07); this spec supplies its rules (REL-018) and copy. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| REL-S01 | Update recommended (sheet) | M | Over any screen except a handover, return or inspection flow | all | Update | Launch or foreground, when below `recommended_app_version` | REL-020 |
| REL-S02 | About this app | M | More → This phone → About this app (last row; SHL-071, amended 2026-12-01) | all | Copy app details | More tab | REL-033 |

The blocking screen is SHL-S07 / CMD-S07 (REL-018, REL-019).

### 6.2 Per-screen spec

**REL-S01 Update recommended**
- **Purpose:** "what changed": a better version exists and why updating is safe.
- **Content priority:** 1 title; 2 one line saying saved changes stay on the phone; 3 buttons.
- **Layout:** a bottom sheet, text then two stacked buttons, full width.
- **Actions:** primary "Update" opens the Play listing (REL-018 fallback applies); secondary "Not now" closes it for 3 days.
- **Data:** cached `client-config`; no command.

**REL-S02 About this app**
- **Purpose:** lets a user (or the founder over the phone) read exactly which build they have.
- **Content priority:** 1 version and build; 2 oldest supported version; 3 last update check; 4 "Copy app details".
- **Layout:** a simple list, one item per row.
- **Actions:** one primary, "Copy app details", which shows a "Copied" toast.
- **Data:** build constants, cached `client-config`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Update sheet | n/a | RNR `Sheet` | `UpdateSheet` (variant, §5.y) | Same pattern as the re-auth sheet |
| Buttons | n/a | RNR `Button` | `PrimaryActionBar` | One primary |
| About list | n/a | list rows (RNR `Text`, `Button`) | `RecordList` rows | Static values |
| Copied toast | n/a | RNR toast | — | DS Appendix D substitute if needed |
| REL-S01, REL-S02 | both screens are covered by this table | | | |

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| REL-S01 | n/a (cached config) | n/a | n/a | the sheet | n/a | shown only from cached config; "Update" still opens the store | n/a | n/a | n/a | n/a | n/a | n/a (all roles) | hidden during a handover, return or inspection | `rel.update.storeUnavailable` |
| REL-S02 | n/a | n/a | n/a | the list | "Last update check" shows its age | works; the check time stays old | n/a | n/a | n/a | n/a | n/a | n/a (all roles) | n/a | n/a |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `rel.update.recommended.title` | A new version is available | S01 title | 40 | — |
| `rel.update.recommended.body` | Update for the latest fixes. Your saved changes stay on this phone. | S01 body | 100 | — |
| `rel.update.recommended.update` | Update | S01 primary | 20 | — |
| `rel.update.recommended.later` | Not now | S01 secondary | 20 | — |
| `rel.update.storeUnavailable` | Google Play is not available on this phone. Install the update from {url}. | Store cannot open | 120 | `url` |
| `rel.update.required.body` | This version is too old to sync. {count, plural, one {Your # saved change is} other {Your # saved changes are}} safe on this phone. Update to send {count, plural, one {it} other {them}}. | Blocking screen body (used by SHL-S07) | 200 | `count` |
| `rel.about.title` | About this app | S02 title | 30 | — |
| `rel.about.version` | Version {version} ({build}) | S02 row | 40 | `version`, `build` |
| `rel.about.minVersion` | Oldest supported version: {version} | S02 row | 50 | `version` |
| `rel.about.lastCheck` | Update check: {time} | S02 row | 40 | `time` |
| `rel.about.copy` | Copy app details | S02 primary | 30 | — |
| `rel.about.copied` | Copied | S02 toast | 20 | — |
| `rel.notice.appUpdate` | From {effectiveDate}, versions older than {newMin} will need an update to keep syncing. Saved changes are never lost. Update from {storeUrl}. | `platform_app_update` notice body (typed fields only) | 250 | `effectiveDate`, `newMin`, `storeUrl` |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi).

### 6.6 Accessibility checklist

For REL-S01 and REL-S02 (and the blocking screen's rules):
- [ ] Focus order is defined (title, body, primary, secondary).
- [ ] Every action is reachable by keyboard (web n/a) and by TalkBack swipe.
- [ ] Accessible names: `accessibilityLabel` on both buttons and on the copy action.
- [ ] Status changes are announced in a polite live region (the "Copied" toast).
- [ ] Touch targets ≥ 48dp.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone.
- [ ] Reduced motion is respected (the sheet does not slide with motion on).
- [ ] Text scales to 200% without clipping.
- [ ] Errors are associated with their fields (n/a).
- [ ] Scanning has a manual alternative (n/a).
- [ ] A signature has a typed-name alternative (n/a).

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| REL-S01 | n/a | n/a | n/a | n/a | n/a | sheet full width, buttons stacked | same, 480dp max width |
| REL-S02 | n/a | n/a | n/a | n/a | n/a | list, full width | list, full width |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| REL-S01 | Yes, from the cached config | Update (needs Play) | full | full | full | full |
| REL-S02 | Yes | none | full | full | full | full |

### 6.9 Instrumentation (optional)

None in this spec. Version adoption is counted from the request headers on the server (REL-022), not from client events.

## 7. Acceptance tests

Types: `unit`, `integration`, `e2e-web`, `e2e-mobile`, `a11y`, `ci` (a pipeline check), `review` (checked against a named checklist or Play Console screen, with the evidence stored in the release log).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| RLT-001 | review | **Given** the release log **when** reviewed **then** it holds the dated Play account creation, identity and developer-email verification and the device verification, before the first closed release. Checklist: Appendix C, "Account". | REL-001 |
| RLT-002 | ci | **Given** the recorded package name **when** a build has a different `applicationId` **then** CI fails. | REL-002 |
| RLT-003 | review | **Given** the closed test **when** day 14 arrives **then** the log shows at least 20 invited, and at least 12 opted in continuously on days 0, 7 and 14 (Play Console, Closed testing, Testers screenshot). | REL-003 |
| RLT-004 | review | **Given** day 14 with at least 12 testers **when** the founder applies at Dashboard, Apply for production **then** the three answers are saved, are consistent with the Testing feedback summary, and the production rollout was not started before B1 cleared. Checklist: Appendix C, "Production". | REL-004 |
| RLT-005 | ci | **Given** the listing files **when** the check runs **then** name ≤ 30, short ≤ 80, full ≤ 4,000 characters, and it fails on "iOS", "App Store", "certified" or an AI claim while AI is off. | REL-005 |
| RLT-006 | ci | **Given** a PR that adds an SDK or an Android permission **when** CI runs **then** the release is blocked until Appendix B is re-reviewed (a changed hash file) and, at closed-test time, a review confirms the Console form matches it. | REL-006 |
| RLT-007 | e2e-mobile | **Given** a signed-in user **when** they open Profile and choose Delete account **then** the deletion flow of `privacy-terms-and-data-lifecycle` starts; **and** the public URL entered in Play Console returns 200 without sign-in and contains what is deleted, what is kept and the timing. | REL-007 |
| RLT-008 | integration | **Given** the reviewer email inside an open review window **when** it signs in with the fixed code **then** only the demo workspace opens and the use is audited; a different email with the same code fails; outside the window the code fails; the sixth try in an hour is rate-limited. | REL-008 |
| RLT-009 | ci | **Given** `MIN_TARGET_SDK` **when** the built manifest targets a lower API **then** CI fails. | REL-009 |
| RLT-010 | ci | **Given** a branch or an unprotected tag **when** the release workflow starts **then** it refuses before building. | REL-010 |
| RLT-011 | ci | **Given** the repo and CI **when** the secret scan runs **then** no keystore or password is in git; the AAB is signed with the recorded upload-key fingerprint; a run without the secret fails. | REL-011 |
| RLT-012 | unit | **Given** the version script **when** it runs for runs 1, 2 and 10,000 **then** `versionCode` strictly increases and stays below 2,100,000,000; **and** the artifact SHA-256 in the closed and production release records are equal. | REL-012 |
| RLT-013 | ci | **Given** a built AAB **when** the gate job inspects it **then** New Architecture is on, there is no `console` call, it is not debuggable, Hermes is on, and the Sentry release with maps exists; a build that violates any of these fails. | REL-013 |
| RLT-014 | ci | **Given** a green build **when** upload runs **then** it uses the service account; promotion to the next track does not start without the founder's approval and an attached checklist. | REL-014 |
| RLT-015 | review | **Given** the previous build installed from Play on a low-end phone with TalkBack **when** the Appendix C checklist is run and the new build is installed over it **then** every item passes and the evidence is filed in the release log. | REL-015 |
| RLT-016 | e2e-mobile | **Given** build N-1 with 3 queued commands (one an offline handover) **when** the phone is updated to N and goes online **then** the queue is intact and uploads once, producing exactly one handover (PRD §5.2 #2). | REL-016 |
| RLT-017 | integration | **Given** the config **when** `client-config` is fetched without sign-in **then** it returns the Android values and no organization data and an `ios` request returns no entry; **and** `set-min-version` records who and why and refuses a lower value without a reason. | REL-017 |
| RLT-018 | e2e-mobile | **Given** an installed version below `min_app_version` with 2 saved changes **when** the app launches, comes to the foreground or is about to upload **then** the blocking screen shows the count and "Update app", offers no discard, and is unchanged after a relaunch; with the store disabled it shows the URL as text. | REL-018 |
| RLT-019 | integration | **Given** a mobile request with an old version, and another with no version header **when** sent **then** both get `426 UNSUPPORTED_VERSION` and no PowerSync token; `client-config` and sign-out still work for a user whose membership was just revoked; a web request is not blocked; and a `503 MAINTENANCE_MODE` response does not show the update screen. | REL-019 |
| RLT-020 | e2e-mobile | **Given** an installed version between minimum and recommended **when** the app opens **then** the sheet shows once, "Not now" hides it for 3 days, it is not shown during a handover, and it does not show together with the blocking screen. | REL-020 |
| RLT-021 | e2e-mobile | **Given** the Play Core flows enabled (v1.x) **when** the version is below recommended or minimum **then** the flexible and immediate flows start respectively, and the store link is used if they fail. | REL-021 |
| RLT-022 | unit | **Given** a table of cases (8 weeks passed or not, 94% or 96% adoption, notice sent 13 or 14 days ago, 3 or 5 weeks since the last raise, a security waiver) **when** `min-version-check` runs **then** it returns allow or deny exactly per REL-022 (a)–(e). | REL-022 |
| RLT-023 | ci | **Given** the contract diff tool **when** a PR removes, renames or retypes a field **then** it fails; an added optional field passes; a second `schema_version` bump for one command type inside 8 weeks fails. **And** (unit) a response with an unknown field and an unknown enum value renders a neutral state with actions disabled. | REL-023 |
| RLT-024 | ci | **Given** snapshots for the three newest supported builds **when** a change breaks the oldest one's sample requests **then** the compatibility job fails; after `min_app_version` passes that build its snapshot is dropped and the job passes. | REL-024 |
| RLT-025 | ci | **Given** a `contract` migration with `min_app_version: 1.3.0` **when** the production value is 1.2.0 **then** the deploy job refuses; at 1.3.0 or higher it runs; a PR that combines the contract migration with the code removal fails the OPS-016 CI check. | REL-025 |
| RLT-026 | integration | **Given** the client schema of the oldest supported build and a new sync config **when** it syncs **then** it receives its expected tables; the per-role sync leak test still passes; and a tampered `schema_version` parameter cannot widen the rows a user receives. | REL-026 |
| RLT-027 | integration | **Given** a command created with the previous `schema_version` **when** it uploads after an update **then** it is accepted; one created two versions back gets `426` with the queue intact; one older than the maximum offline age gets `COMMAND_EXPIRED`. | REL-027 |
| RLT-028 | review | **Given** the release log for a release **when** reviewed **then** the same artifact SHA appears on internal, closed and production, in that order, and open testing was never used. Checklist: Appendix C, "Release". | REL-028 |
| RLT-029 | unit | **Given** Sentry figures for cases (99.6% with 50 sessions; 99.4%; 99.9% with 10 sessions; a new golden-path crash group; an open P1) **when** `rollout-gate` runs **then** it returns advance, halt, hold, halt and halt respectively; and the first production release is configured at 100%, not staged. | REL-029 |
| RLT-030 | integration | **Given** a mobile error that includes an email, a serial and a command payload **when** it is captured **then** the Sentry event contains none of them, `sendDefaultPii` is false, the release name matches `gearlivo-android@<versionName>+<versionCode>`, and tracing is off. | REL-030 |
| RLT-031 | ci | **Given** the internal build **when** the CI step triggers a JavaScript and a native test crash **then** the Sentry issue shows readable source lines for both. | REL-031 |
| RLT-032 | review | **Given** the Sentry project **when** reviewed **then** release health is on, the dashboard shows crash-free sessions and users per release, and the P2 alert rule exists with the 99% and 20-session thresholds. Checklist: Appendix C, "Monitoring". | REL-032 |
| RLT-033 | e2e-mobile | **Given** the About screen **when** "Copy app details" is tapped **then** the clipboard holds version, build and Android version and nothing personal, and the "Copied" toast is announced by TalkBack. | REL-033 |
| RLT-034 | review | **Given** the pilot start **when** reviewed **then** the privacy policy, Terms and Data safety form were live before the first outside tester joined, the B1 position on private testing is recorded, and every tester installed from Play, not an APK. Checklist: Appendix C, "Pilots". | REL-034 |
| RLT-035 | e2e-web | **Given** no mobile app **when** a user runs the golden path on the web admin including the counter handover (GP-S12) **then** it completes; and the go/no-go record for the go/no-go date (about 3 weeks before launch, to re-date) (amended 2026-12-03, founder, launch re-plan) exists. | REL-035 |
| RLT-036 | ci | **Given** the repo **when** the check runs **then** there is no iOS target, scheme or Apple credential; `client-config` has no `ios` entry; and the web admin loads and signs in at a phone viewport in WebKit. | REL-036 |
| RLT-037 | unit | **Given** an API response with an extra field and a new enum value **when** the SDK parses it **then** parsing succeeds and the UI maps the enum to the neutral "Unknown" state. (Tolerant reader.) | REL-023 |
| RLT-038 | a11y | **Given** REL-S01, REL-S02 and the blocking screen **when** a TalkBack and font-scale 200% pass runs **then** there are no blockers: focus order, names, 48dp targets and contrast pass. | REL-018, REL-020, REL-033 |
| RLT-039 | e2e-mobile | **Given** the phone is offline with a cached `min_app_version` above its version **when** the app opens **then** the blocking screen shows from the cache; with a cached value that allows it, work continues and the server's `426` later takes over. (Offline.) | REL-018, REL-019 |
| RLT-040 | integration | **Given** two orgs **when** `client-config` is read by a signed-out client and by a user of each org **then** the response is identical and contains no org field. (Tenant isolation.) | REL-017 |

Tests cover: the happy path and failure paths (RLT-018, 019, 029), offline behaviour (RLT-016, 039), a revoked permission (RLT-019), tenant isolation (RLT-040), the §5.2 scenario #2 across an update (RLT-016) and the UI states of §6.4 (RLT-020, 033, 038).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| REL-OQ-01 | Package name. It is permanent. What is the final brand and domain? | Decide after the trademark and domain check (cto-review risk 4). Do not upload before it. | |
| REL-OQ-02 | Personal or organization developer account? A personal account has the 12 x 14 rule and shows the developer email on Google Play. An organization account needs a D-U-N-S number and a legal entity. | Personal (decided in the brief). Revisit when the legal entity exists. | |
| REL-OQ-03 | May the founder recruit outside testers (not family) for the closed test before the legal check (B1) clears? | Only friends who agree to test with synthetic data, no real operator data, until B1 clears. | |
| REL-OQ-04 | Length of the support window. | 8 weeks after the replacing build reaches 100% (REL-022). | |
| REL-OQ-05 | Keep CMD-024 as "current and previous" with the bump limit (REL-023), or change it to "all versions in the window"? | Keep CMD-024 and add the bump limit. | |
| REL-OQ-06 | Crash gate numbers: 99.5% crash-free sessions to advance, 99% to alert, 20 sessions minimum. With a handful of pilot users, are these meaningful? | Use them, plus "no crash on golden-path screens", and hold longer when sessions are few. | |
| REL-OQ-07 | How does the Play reviewer sign in? A fixed code for one allowlisted email on a demo workspace (REL-008) is a controlled exception to email-code sign-in. | Adopt REL-008. Ask the founder to confirm. | |
| REL-OQ-08 | Staged rollout steps: 10%, 50%, 100% with 24-hour holds, or fewer steps while there are few users? | 10%, 50%, 100% as written; the percentage of a small user base is rounded by Play, so also watch absolute numbers. | |
| REL-OQ-09 | Play in-app updates (REL-021): worth a native library after launch? | Decide after a spike; the store link is enough for v1. | |
| REL-OQ-10 | Hindi store listing and screenshots (launch language D-4)? | English listing at launch; Hindi after launch. | |
| REL-OQ-11 | Where does `min_app_version` live: environment config or a platform table? | A platform table outside org RLS (needs the platform-data decision in `platform-admin-and-support`); until then, environment config. | |
| REL-OQ-12 | Does the first closed-test build need to be feature-complete? Play asks whether testers used all features. | Start the clock with the walking skeleton, ship newer builds to the closed track during the 14 days, and describe this honestly in the application. | |

## 9. Traceability

All 36 requirements (REL-001…036) are proven by at least one test (RLT-001…040). Every test proves at least one requirement. Every screen (REL-S01, REL-S02) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8. Tags: 34 requirements are v1 and 2 are v1.x (REL-021, REL-036).

## Appendix A: Release timeline (days from the first signed build to production)

**First signed build (D0)** = the first AAB signed with the upload key and accepted by Play on the Internal track.

| Day | Step | Notes |
|---|---|---|
| Before D0 | Account created, identity and device verified (REL-001); package name fixed (REL-002); upload key and CI ready (REL-011); recruit about 20 testers now | Start in the same week as the legal check (B1) |
| **D0** | First signed AAB on Internal; installed from Play on a real phone | Internal testing is exempt from the Data safety form |
| D0 to D4 | Finish app setup: privacy policy URL, Data safety (Appendix B), account-deletion URL (REL-007), content rating, target audience, store listing (REL-005), reviewer access (REL-008) | Closed testing can start once app setup is complete |
| **D4** | Closed release live; all testers invited with the opt-in link | Pre-collect emails so they opt in on D4 |
| D4 to D6 | At least 12 testers opted in; the 14-day clock runs | Opt-outs reset a tester's clock |
| **D18** | 14 days with at least 12 continuous: **Apply for production** (Dashboard) | Do not start the rollout before B1 clears |
| D18 to D25 | Google review: usually 7 days or less | Can take longer |
| **D25** | Production access granted: release 1.0.0 at 100% (first release is not staged) | Plan |
| D28 | Plan plus a 3-day buffer | Use this for dates |
| D35 and later | Google asks for more testing | Keep the closed test running |

**Summary:** best case 19 days, plan **25 days**, with buffer 28 days, worst case 35 days or more.

**Mapped to the founder's dates:** for a production release at launch (mid-January 2027 (re-planned 2026-12-03, founder)) (amended 2026-12-03, founder, launch re-plan), D0 must be on or before about 25 days before launch with no buffer (about 28 days with the 3-day buffer) (to re-date). The go/no-go, about 3 weeks before launch (to re-date), therefore needs at least 12 testers opted in by that date, which matched cto-review §8.6. Recommended: cut the first signed build soon after the walking-skeleton checkpoint (2026-11-20, missed) (amended 2026-12-03, founder, launch re-plan), so that the planned production date falls about 10 days before launch (about 1 week with buffer) and leaves a week to fix a rejection (to re-date). If it still slips, the web admin launches on the launch date and the app stays on the closed track (REL-035).

## Appendix B: Data safety draft (confirm in Play Console against the real SDK list)

Collected means sent off the device (SDKs count). Sentry, Cloudflare R2 and Resend process data on our behalf, so Play treats them as service providers and not as sharing; the privacy policy still names them.

| Play data type | Collected? | Why | Notes |
|---|---|---|---|
| Name | Yes | Profile display name; customer and recipient names typed by staff | Required for the app to work |
| Email address | Yes | Sign-in; customer contact emails typed by staff | |
| Phone number | Yes | Customer and recipient phone numbers typed by staff | Operator-entered business contacts |
| User IDs | Yes | Org and user identifiers | |
| Photos | Yes | Handover and inspection evidence | Location data is stripped before upload (STD-RN-28) |
| Videos | No at v1 | Video is a later release | Re-review when video ships |
| Approximate or precise location | No | Not requested; confirm no location permission in the manifest | |
| Contacts, SMS, call log | No | Not requested | |
| App interactions | Yes | First-party product events without personal data | Per `product-telemetry` |
| Crash logs and diagnostics | Yes | Sentry | Personal data off (REL-030) |
| Device or other IDs | Yes | A device identifier used to order and de-duplicate uploads | |
| Financial info | Review | Staff record manual payments and deposits of the operator's customers | Confirm the closest category with the Console help; no card numbers are handled |
| Encrypted in transit | Yes | TLS | |
| Data deletion | Yes | In-app path and public URL (REL-007) | |

## Appendix C: Release checklist (stored with the release log)

**Account (once):** Play account, identity, developer email and device verified · package name recorded · upload key fingerprint recorded.
**Release (every promotion):** same artifact SHA as the previous track · `versionCode` higher than any uploaded · contract snapshot stored · Sentry release and maps present · `min_app_version` unchanged or changed per REL-022.
**Device pass (low-end phone, TalkBack on, previous build installed from Play first):** sign in · scan · offline handover queued · airplane mode on and off · camera permission denied path · sign-out with unsynced commands · golden path · update over the previous build keeps the queue · About screen shows the new version.
**Monitoring:** release health on · crash alert rule exists · error rate dashboard open.
**Production:** account deletion in the app and at the web URL · privacy policy URL · Data safety matches Appendix B · reviewer access valid · application answers saved · B1 cleared before rollout start.
**Pilots:** policy and Terms live before the first outside tester · all testers installed from Play · feedback channel stated.
