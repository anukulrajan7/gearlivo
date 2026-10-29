# App shell — spec

- **Kind:** Full
- **Status:** Draft
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 1 and 9): bottom Scan button slot (SHL-004), compact offline banner on mobile (SHL-025), open-on-phone link and web handover route (SHL-055…057, SHL-S14). Also 2026-10-29 (Wave 7 integration): the link-shell footer of SHL-036 now names its privacy target (LGL-S06, LGL-008) and its badge rules (secure-links LNK-051, LNK-052). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones carry a tag `v1` or `v1.x`.
- **PRD IDs owned:** none
- **PRD IDs contributed:** §3.1 (information architecture: navigation, role-based views); FND-05 (the search entry point only; behaviour is owned by `search-and-history`)
- **§5.2 scenarios tested:** none directly. SHT-017 and SHT-018 support "Offline handover submitted twice" and "Vendor link forwarded" by guaranteeing the shell never submits or consumes anything on its own.
- **Research:** [`docs/research/app-shell.md`](../../research/app-shell.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0007 clients and SDK](../../architecture/adr/0007-clients-and-sdk.md) · [0008 realtime and Valkey](../../architecture/adr/0008-realtime-and-valkey.md) · [0015 UI stack and tokens](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [design-system](../design-system/spec.md), [commands-and-sync](../commands-and-sync/spec.md)
- **Platforms:** Mobile (RN CLI) / Web admin / External link page
- **Prefixes:** requirements `SHL-` · tests `SHT-` · screens `SHL-S` · open questions `SHL-OQ-` · copy namespace `shl.`
- **Design system version:** design-system spec, Draft (Wave 1, written in parallel). This spec uses composites by their [_vocabulary.md](../_vocabulary.md) names only.

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; propose them in §5.z.

## 1. Job to be done

Everyone who uses Gearlivo starts in the shell, so it must answer four things in one second: where am I (which organization, which place), what can I do here (my role), can I trust what I see (online, offline, queued), and how do I get to the thing I need.
- A warehouse lead opens the app in a basement with no signal and still sees Home, Assets, Rentals and Actions, with a clear "Offline" banner, and scans a QR from the header.
- An owner on a laptop moves between Rentals, Customers and Finance from the sidebar, and presses ⌘K to find a serial.
- A technician sees only the tabs they can read. There is no Rentals tab, and no dead ends.
- A recipient who taps a link sees a tiny page with the operator's name, one purpose, and nothing else.

"Done" means every screen of every other spec lives in one predictable frame, and the frame never lies about connection, session or permission.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Mobile bottom-tab frame, stacks, header scan entry, More tab | What Home shows per role → `home-and-reports` |
| Deep and universal links `/q/<public_code>` (routing only) | The public report page behind `/q/<code>` in a browser → `service-and-replacement` |
| Web sidebar, top bar, breadcrumbs, responsive collapse, user menu | ⌘K search behaviour, results, history → `search-and-history` |
| External link shell (frame, security headers, bundle budget, 4 states) | Link issuing, token consumption, OTP rules, expiry → `secure-links`; link page contents → each owning feature spec |
| Global states: offline, re-auth, update-required, held commands, 403/404, error boundary, presence | The outbox screen and rules for queue, retry, discard → [commands-and-sync](../commands-and-sync/spec.md) (`CMD-`); the Uploads screen → [evidence-video-ai](../evidence-video-ai/spec.md) §6 |
| Org switcher (one active org at a time) | Memberships, invites, role matrix, profile and session list → `workspace-and-team` |
| i18n plumbing: locale resolution, org timezone and INR providers, namespace loading | Copy of other specs (each has its own namespace); the i18n decision → ADR-0016 |
| Route table and permission-based route guards | Permission catalog and role matrix → `workspace-and-team` |
| Sign-out placement | The sign-out dialog and its rules → CMD-029 |
| | Composite visuals and tokens → `design-system` |
| | Notification bell, inbox, chat, activity feed → **never** (guardrails §2) |
| | Notices by email → `notifications` (outbound only) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No new business object exists. The shell holds only navigation state, the active organization, and ephemeral presence. Presence is a transient pointer to one record, never stored. |
| Can people send free-form messages to each other here? | No. Presence shows "Ravi is viewing" with no reply, no mention and no status text. There is no inbox, bell or chat. |
| Would this look at home in a generic project or helpdesk tool? | The frame (tabs, sidebar) is generic by nature. The destinations are not: Assets, Rentals, Actions (typed Smart Actions), and the QR route are rental-domain. There is no board, no ticket list and no unread count. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| A notification bell or "inbox" tab for approvals and alerts | Not built. Approvals are shown as `ApprovalBanner` on the record, and "what is next" is Home/Actions. Tab badges show only the unsynced count, which is sync state, not a message. |
| "X is viewing" growing into live chat or comments | Presence is names only, ephemeral (TTL), no text input, no history (SHL-033, SHL-034). |
| An activity feed on Home or in the shell | Record history is an `ActionTimeline` (events, no input box) on the record, owned by feature specs. The shell has none. |
| An email-style "unsynced" or "held" list that looks like a mailbox | The held-commands notice shows a count only (SHL-028). The list is the CMD outbox, not a feed. |

## 3. Roles and permissions

The shell derives everything from read-scope permissions through `useCan()` (ADR-0006). It never branches on a role name.

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | `asset.read`, `rental.read`, `action.read`, `customer.read`, `vendor.read`, `finance.read`, `report.read`, `org.settings.manage`; own-session actions (`org.switch`, sign out) | Nothing in the shell is withheld |
| `operations` | `asset.read`, `rental.read`, `action.read`, `customer.read`, `vendor.read`, `report.read`; own-session actions | `finance.read` (full ledger), `org.settings.manage` |
| `warehouse` | `asset.read`, `rental.read`, `action.read`; own-session actions | `customer.read` (beyond delivery address on a rental), `vendor.read`, `finance.read`, `report.read`, `org.settings.manage` |
| `technician` | `asset.read`, `action.read` (assigned only); own-session actions | `rental.read`, `customer.read`, `vendor.read`, `finance.read`, `report.read`, `org.settings.manage` |

Keys are proposals, to be added to the workspace-and-team matrix (§5.x). Read scope matches the sync scope in [CMD §3](../commands-and-sync/spec.md#3-roles-and-permissions).

### 3.1 Role × navigation matrix

Legend: **●** shown · **○** shown, read-only content · **—** hidden. "Shown" means the entry exists; what is inside it is owned by the destination spec.

**Mobile bottom tabs** (a tab is shown only when the role has read scope for its primary resource; Home and More always):

| Tab | Gate | owner | operations | warehouse | technician |
|---|---|---|---|---|---|
| Home | always | ● | ● | ● | ● |
| Assets | `asset.read` | ● | ● | ● | ● (assigned scope) |
| Rentals | `rental.read` | ● | ● | ○ (no create) | — |
| Actions | `action.read` | ● | ● | ● | ● (assigned only) |
| More | always | ● | ● | ● | ● |
| **Tab count** | | 5 | 5 | 5 | **4** |

On mobile, no role sees a "create rental" or "reserve" entry (H-10).

**More tab items:**

| Item | Gate | owner | operations | warehouse | technician |
|---|---|---|---|---|---|
| Unsynced changes (CMD outbox) | always | ● | ● | ● | ● |
| Uploads (EVD) | always | ● | ● | ● | ● |
| Customers | `customer.read` | ● | ● | — | — |
| Vendors | `vendor.read` | ● | ● | — | — |
| Settings | `org.settings.manage` | ● | — | — | — |
| Profile & sessions | always | ● | ● | ● | ● |
| Org switcher | ≥ 2 memberships | ● | ● | ● | ● |
| Sign out | always | ● | ● | ● | ● |

**Web sidebar:**

| Item | Gate | owner | operations | warehouse | technician |
|---|---|---|---|---|---|
| Home | always | ● | ● | ● | ● |
| Assets | `asset.read` | ● | ● | ● | ● (assigned scope) |
| Rentals | `rental.read` | ● | ● | ○ | — |
| Actions | `action.read` | ● | ● | ● | ● (assigned only) |
| Customers | `customer.read` | ● | ● | — | — |
| Vendors | `vendor.read` | ● | ● | — | — |
| Finance | `finance.read` | ● | — | — | — |
| Reports | `report.read` | ● | ● | — | — |
| Settings | `org.settings.manage` | ● | — | — | — |
| **Items shown** | | 9 | 7 | 4 | 3 |

Web top bar and user menu are the same for all roles (search, sync indicator, user menu). A hidden entry is a UX choice; every route is also guarded (SHL-018) and every read and write is re-checked by sync rules and `can()` (ADR-0006).

## 4. Requirements (EARS)

### 4.1 Mobile navigation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-001 | The mobile app shall present React Navigation bottom tabs in the order Home, Assets, Rentals, Actions, More, each with its own native stack. | ubiquitous | §3.1 | v1 |
| SHL-002 | Where the role has no read scope (`useCan`) for a tab's primary resource, the mobile app shall hide that tab, and shall show Home and More to every role. | optional | §3.1, H-9 | v1 |
| SHL-003 | If a user reaches a route outside their read scope (stale navigation state, deep link or notification of a role change), then the app shall show SHL-S09 in the 403 variant and shall not render any part of the destination. | unwanted | §3.1 | v1 |
| SHL-004 | While the Home, Assets or Actions tab is visible, the mobile app shall show a Scan control in that tab's header that opens the `ScanSheet`, with a manual serial entry alternative. Where a screen mounts the shell's `ScanDock` slot (Wave 7: HOM-S02 and SA-S01 only), the app shall also show a full-width Scan button, at least 56dp high with icon and text, in the thumb zone directly above the tab bar and below any `PrimaryActionBar`. It opens the same `ScanSheet` (lookup mode, `single`) with the same manual alternative. The dock supplements the header control and never replaces it; it uses the secondary appearance so the screen keeps one primary action (DS-027); it hides while the on-screen keyboard is open; and it works offline. (amended 2026-10-29, Wave 7) | state | §3.4 | v1 |
| SHL-005 | When a user switches tabs, the app shall preserve each tab's stack and scroll position, and when the user taps the active tab it shall pop that stack to its root. | event | §3.1 | v1 |
| SHL-006 | When the app is installed and the user opens `https://<domain>/q/<public_code>`, the OS shall open the staff app through iOS Universal Links and Android App Links, and the app shall resolve the code to the asset detail screen. | event | H-12 | v1 |
| SHL-007 | The app shall resolve `<public_code>` only against the active organization's local replica, and if no match is found, shall show SHL-S13 "not found" with no hint about other organizations or whether the code exists. | ubiquitous | H-12, §5.1 #10 | v1 |
| SHL-008 | When a link or QR opens while the user is signed out, the app shall keep the target, run sign-in, and then continue to the target. | event | H-12 | v1 |
| SHL-009 | When `/q/<public_code>` is opened in a browser without the app, the web host shall serve the public report page owned by `service-and-replacement`, and the shell shall only route to it. | event | H-12 | v1.x |
| SHL-010 | The More tab shall list, in this order and gated per §3.1: Unsynced changes, Uploads, Customers, Vendors, Settings, Profile & sessions, Org switcher (only with ≥ 2 memberships), Sign out. | ubiquitous | §3.1 | v1 |
| SHL-011 | While unsynced or held commands exist, the More tab icon and its "Unsynced changes" row shall show the count as text, and the tab's accessibility label shall include it. This badge shall be the only badge in the tab bar. | state | §3.4 | v1 |

### 4.2 Web navigation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-012 | The web admin shall render a shadcn Sidebar with the items Home, Assets, Rentals, Actions, Customers, Vendors, Finance, Reports, Settings in that order, hiding each item whose gate in §3.1 fails. | ubiquitous | §3.1 | v1 |
| SHL-013 | The web top bar shall contain, in order, the sidebar trigger, breadcrumbs, a global search trigger (⌘K / Ctrl+K opens it; behaviour owned by `search-and-history`), the sync indicator and the user menu. | ubiquitous | FND-05 | v1 |
| SHL-014 | The web admin shall show breadcrumbs on every route below Home, built from the route tree. The last crumb is the current page and is not a link. | ubiquitous | §3.1 | v1 |
| SHL-015 | While the viewport is ≥ lg (1024px), the sidebar shall be expanded; between md and lg it shall collapse to an icon rail with tooltips; below md it shall become an off-canvas drawer opened from the top bar. | state | §3.1 | v1 |
| SHL-016 | The shell shall contain no notification bell, inbox, chat, mention or activity-feed element on any platform. | ubiquitous | guardrails §2 | v1 |
| SHL-017 | Rental creation and reservation routes shall exist only in the web admin, and the mobile app shall expose no entry to them. | ubiquitous | H-10 | v1 |
| SHL-018 | When a web route is entered, its `beforeLoad` guard shall check the route's permission with `can()` and, on denial, render SHL-S09 in the 403 variant. The guard is UX only; the server remains the authority. | event | ADR-0006 | v1 |
| SHL-019 | If a URL matches no route, or names a record not present in the user's local replica, then the app shall render the same SHL-S09 404 variant for both cases. | unwanted | §5.1 #10 | v1 |
| SHL-020 | The web user menu shall offer Profile & sessions, Unsynced changes, Org switcher (only with ≥ 2 memberships) and Sign out. | ubiquitous | §3.1 | v1 |
| SHL-021 | The Home route (`/` on web, the Home tab on mobile) shall mount a slot whose content is chosen by `home-and-reports` from the user's permissions, and the shell shall not contain role-specific Home content. | ubiquitous | §3.1 | v1 |

### 4.3 Organization context

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-022 | Where the user has ≥ 2 organization memberships, the shell shall show the active organization name and an org switcher, and shall keep exactly one organization active at a time. | optional | H-22 | v1.x |
| SHL-023 | When the user switches organization, the app shall run `org.switch` online-only, and if unsynced commands exist for the current organization, shall block the switch with `ORG_SWITCH_BLOCKED` and offer "Sync now". | event | H-22, CMD-031 | v1.x |
| SHL-024 | When `org.switch` succeeds, the SDK shall disconnect, delete the previous organization's local database, cached query results and route state, reconnect with a token for the new organization, and reset navigation to Home, so that no row of the previous organization remains on the device. | event | CMD-027, §9.2 | v1.x |

### 4.4 Global states

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-025 | While the device is offline, the shell shall show the `OfflineBanner` with the copy in [CMD §6](../commands-and-sync/spec.md#6-uiux) below the header on every authenticated screen, non-blocking, and shall announce changes in a polite live region. On mobile the banner shall use the `compact` variant (DS-056): the short message `common.offline.bannerCompact` ("Offline. Scans and handovers save on this phone.") of at most two lines at 360dp in every shipped locale, and a "What works?" toggle that shows the full text. The web banner is unchanged. (amended 2026-10-29, Wave 7) | state | §3.4, CMD-005 | v1 |
| SHL-026 | The shell shall show a sync indicator with exactly one of: Synced, Syncing, Offline, "N unsynced", "Sync paused: sign in". Each shall have an icon and text, and the indicator shall open the Unsynced changes screen. | ubiquitous | §3.4, CMD-014 | v1 |
| SHL-027 | If the session expires (`UNAUTHENTICATED`), then the shell shall show the re-auth sheet with the email locked to the current user and an `OtpStep`, shall keep the command queue untouched (CMD-019), and, if the user dismisses it, shall continue read-only with the indicator "Sync paused: sign in". | unwanted | CMD-019 | v1 |
| SHL-028 | If a different user signs in on a device holding another user's queued commands, then the shell shall show the count of held commands only (no content, no actor name), shall state that they upload when the original user signs in, and shall offer discard only to the owner, inside Unsynced changes (CMD-020). | unwanted | CMD-020 | v1.x |
| SHL-029 | If any command or sync call returns `UNSUPPORTED_VERSION`, then the mobile app shall show the update-required screen with a store link and the retained unsynced count, and the web admin shall show a reload prompt; neither shall drop the queue (CMD-024). | unwanted | CMD-024 | v1 |
| SHL-030 | The 403 and 404 screens shall use the same layout, a neutral message, no record type, no identifier and no mention of whether a record exists elsewhere. | ubiquitous | §5.1 #10 | v1 |
| SHL-031 | If a render error occurs, then a root and a per-route error boundary shall show an `ErrorState` with "Try again", "Go to Home" and a copyable reference ID, and shall show no stack trace, query text or personal data. | unwanted | §9.4 | v1 |
| SHL-032 | The shell shall place "Sign out" in More (mobile) and the user menu (web); when unsynced commands exist it shall open the CMD-029 dialog, and otherwise it shall sign out after one confirmation and delete the local database and queue. | event | CMD-029 | v1 |
| SHL-033 | Where a record detail screen is open, the shell shall show ephemeral presence ("Ravi is viewing"; up to 2 names then "+n") only for other users who can read that record, with no text input, no reply and no history. | optional | ARCH §6.3 | v1.x |
| SHL-034 | The presence channel shall be a WebSocket carrying no database data; entries shall expire within 30 seconds, shall never be written to PostgreSQL, and if the channel or Valkey is down, the shell shall hide presence without an error. | unwanted | ADR-0008 | v1.x |

### 4.5 External link shell

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-035 | The external link shell shall be a separate entry bundle with no SDK sync, no local database and no admin code, and the CI build shall fail if its JavaScript exceeds 150 KB gzipped. | ubiquitous | ADR-0007 | v1 |
| SHL-036 | The link shell header shall show only the operator's organization name and a purpose title, with no navigation; the footer shall show a privacy link and "Powered by Gearlivo". The privacy link opens that organization's recipient privacy notice (LGL-S06, `/privacy/org/:orgRef`, LGL-008). The badge follows secure-links LNK-051 and LNK-052 (plain link to the site with the org's referral code where one exists; always on vendor links; removable on customer links only with `badge_removal`). (amended 2026-10-29, Wave 7) | ubiquitous | §3.1, BIZ-31 | v1 |
| SHL-037 | The link shell shall send `X-Robots-Tag: noindex` and a robots meta tag, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a strict Content-Security-Policy, and shall load no third-party script, font or analytics. | ubiquitous | §9.3 | v1 |
| SHL-038 | The link shell shall render exactly four states: valid, OTP step-up (`OtpStep`), invalid, done. The invalid state shall be the same neutral page for expired, revoked, used and unknown links, and shall not show the organization name. | ubiquitous | §5.1 #10 | v1 |
| SHL-039 | When the link shell is requested with GET, the server shall return static markup with no token-dependent data and shall not consume or count the token; token resolution happens only through `link.resolve` from the page script (rules owned by `secure-links`). | event | §5.2 | v1 |
| SHL-040 | If the link shell has no connection, then it shall show "No connection" with a retry control and shall not queue or retry any action by itself. | unwanted | §3.4 | v1 |

### 4.6 Internationalization plumbing

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-041 | The shell shall resolve the locale as user preference, then organization default (`en-IN`), then `en`, and the link shell shall use the organization default. | ubiquitous | H-8 | v1 |
| SHL-042 | The shell shall provide an organization timezone provider and an INR formatter provider (integer paise, `en-IN` grouping) that the `OrgDate` and `MoneyAmount` composites consume, and screens shall not format dates or money themselves. | ubiquitous | §10 vocabulary | v1 |
| SHL-043 | The shell shall load string namespaces per route: `shl` at startup and each feature namespace when its route is entered, and if a key is missing in the active locale it shall fall back to `en` and report the key to telemetry. | ubiquitous | H-8 | v1 |
| SHL-044 | The CI shall fail when a `shl.*` key used in code is absent from `en` or any shipped locale file. | ubiquitous | H-8 | v1 |

### 4.7 Accessibility and first run

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-045 | The web admin shall make "Skip to main content" the first focusable element on every route. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-046 | The web admin shall expose the landmarks banner (top bar), navigation named "Primary", navigation named "Breadcrumb", search, and a single main; the link shell shall expose banner, main and contentinfo. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-047 | When the route changes, the web admin shall update `document.title`, move focus to the main heading, and announce the new page in a polite live region; on mobile the app shall move accessibility focus to the screen header. | event | WCAG 2.1 AA | v1 |
| SHL-048 | Each mobile tab shall have `accessibilityRole="tab"`, a label of the form "Home, tab 1 of 5", a selected state, a visible text label, and a touch target ≥ 48dp; the label shall use the real tab count for the role. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-049 | The shell shall respect reduced-motion settings, shall remain usable at 200% text size without clipping, and shall never show navigation state by colour alone. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-050 | While the first sync has not completed, the shell shall show a `LoadingSkeleton` with "Setting up your workspace…", shall keep navigation usable, and shall show `ErrorState` with "Try again" if the first sync fails. | state | §3.4 | v1 |
| SHL-051 | The Uploads screen (evidence-video-ai EVD-S03) shall be reached from the **"Uploads" section of Unsynced changes** (CMD-S02). The More row "Uploads" (SHL-010) and the Uploads row in the matrix of §3.1 remain as a **deep link** that opens Unsynced changes scrolled to that section; there is no separate Uploads screen or route in the shell. The user menu on web keeps only Unsynced changes (SHL-020), which also reaches Uploads. | ubiquitous | §3.1, EVD-S03 | v1 |
| SHL-052 | While the Home, Assets or Actions tab is visible, the mobile app shall show a **Search icon** (with the accessible label `shl.header.search`) in that tab's header, beside the Scan control (SHL-004), which opens the mobile search screen of [search-and-history](../search-and-history/spec.md). The icon shall be at least 44 px, shall work offline against the local index, and shall not appear on More or on stack screens. | state | §3.4, SRH | v1.x |
| SHL-053 | The external link bundle (SHL-035) shall load exactly these copy namespaces: `lnk.`, `exn.link.` (extensions link strings), `shl.link.` and `common.`, plus namespaces listed by the secure-links spec (LNK-050). It shall not load the staff `exn.` strings or any other namespace, and the 150 KB budget includes the `exn.link.` strings. | ubiquitous | SHL-035, SHL-038 | v1 |
| SHL-054 | The language picker (in Profile & sessions, owned by workspace-and-team WSP) shall offer all seven locales (H-24): English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, मराठी, বাংলা, each in its own script, and the shell locale resolver (SHL-041) shall accept `en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`. A locale with AI status `below_threshold` still loads the UI. | ubiquitous | H-24 | v1.x |
| SHL-055 | When the app is installed and the user opens `https://<domain>/open/action/<actionId>` (the QR of "Use my phone" in GP-S12), the OS shall open the staff app through iOS Universal Links and Android App Links. If the user is signed out, the app shall keep the target, sign in, and continue (SHL-008). It shall resolve the id only against the active organization's local replica and open the action (SA-S02), and for an `executing` DELIVER open the handover stepper (GP-S07) on its first incomplete step (GP-044, GP-065). If the id is not found or not in the user's scope, it shall show SHL-S14's neutral message, identical for both cases and with no hint about other organizations or whether the id exists (SHL-007, SHL-030). The link carries no token and grants nothing: it is navigation only, and every command is still checked by `can()` on the server. `v1`. | event | H-12, §5.1 #10 | v1 |
| SHL-056 | The web admin shall register the route `/actions/:actionId/handover` for the counter handover (GP-S12). Its `beforeLoad` guard shall require `action.read` and `handover.scanOut` and, on denial, render SHL-S09 in the 403 variant (SHL-018). Its breadcrumb shall read Home > Actions > {action} > Hand over. SHL-017 is unchanged: no web or mobile route creates or reserves a rental other than the web wizard. `v1`. | ubiquitous | §3.1, H-10 | v1 |
| SHL-057 | When `/open/action/<actionId>` is opened in a browser without the app, or on a desktop, the web host shall serve a static neutral page "Open this in the Gearlivo app" with store links and "Sign in on the web", showing no organization name, no action data and no hint that the id exists. The page shall send `X-Robots-Tag: noindex` and `Cache-Control: no-store`, and load no third-party script or font (SHL-037). `v1`. | event | §5.1 #10 | v1 |
## 5. Commands

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `org.switch` | online-only | membership in the target organization (no `can()` key) | Session's active organization changes; the SDK resets local state (SHL-024) | `FORBIDDEN` (not a member), `ORG_SWITCH_BLOCKED`, `UNAUTHENTICATED` | SHL-022, SHL-023, SHL-024 |
| `session.revoke` | online-only | own session, or `member.manage` for others (owned by `workspace-and-team`) | Session ends immediately (ADR-0006) | `FORBIDDEN` | cited only: shown in Profile & sessions (SHL-010) |

Sign-out is a client flow (CMD-029) that also ends the server session when online; it is not a business command. Presence uses WebSocket messages (`presence.join`, `presence.leave`, `presence.heartbeat`), which are not commands and write no database rows.

All commands follow the [Commands & sync spec](../commands-and-sync/spec.md) (`CMD-`). Cited, not restated.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 path registry, online-only | `org.switch` |
| CMD §5.2 error codes | `409 ORG_SWITCH_BLOCKED` ("Sync or discard unsynced changes before switching organization", copy key `shl.org.switchBlocked`) · `404 NOT_FOUND` (generic record or route miss; the body never says why; copy key `shl.notAvailable.body`) |
| workspace-and-team permissions | `asset.read`, `rental.read`, `action.read`, `customer.read`, `vendor.read`, `finance.read`, `report.read`, `org.settings.manage` as the read-scope keys that drive navigation (§3). Role defaults as in §3.1. |
| Server config | A `client-config` read returning `min_app_version` per platform, used for the update-required check before a command is sent (complements CMD-024). |
| Wave 7 (2026-10-29) | **No new command, error code or permission key.** New routes (not commands): `/open/action/:actionId` (SHL-055, SHL-S14; universal and app link, plus the browser neutral page of SHL-057) and the web route `/actions/:actionId/handover` (SHL-056; guard `action.read` and `handover.scanOut`). Association files: add `/open/action/*` to the iOS `apple-app-site-association` and the Android `assetlinks` path list next to `/q/*`. New copy keys: `shl.dock.scan`, `shl.actionLink.*`. The `ScanDock` slot (SHL-004) is a shell layout slot, not a command or a composite |

### 5.y Design-system requests

| Request | Reason |
|---|---|
| `RecordHeader` presence slot (small text variant "X is viewing") | SHL-033. A slot, not a new composite. |
| `OfflineBanner` placement guidance: sticky below header on both platforms | SHL-025 |
| Mobile tab bar and header scan control: confirm a DS-owned `TabBar` token set and the RNR tabs mapping | §6.3. If DS does not own it, it is built from RNR primitives with tokens only. |
| `LinkPageShell` slots: `orgName`, `purposeTitle`, `body`, `footer` | SHL-036, SHL-038 |
| Sheet/dialog patterns: re-auth sheet (RNR Sheet / shadcn Dialog) using `OtpStep`, and update-required full-screen layout using `ErrorState` | SHL-027, SHL-029 |

### 5.z Cross-spec asks

| To | Ask |
|---|---|
| `asset-catalog` | Expose `asset.public_code` as an indexed, synced column for the QR route (SHL-007). |
| `secure-links` | Confirm GET-never-consumes with POST `link.resolve` (SHL-039), the `/l/:token` route, and the invalid-page copy `shl.link.invalid.*`. |
| `service-and-replacement` | Own the `/q/<public_code>` public report page and its interaction with the shell host (SHL-009). |
| `workspace-and-team` | Own Profile & sessions content, `session.revoke`, the permission keys in §5.x, and the sign-in screens. |
| `search-and-history` | Own the ⌘K dialog opened from the top bar (SHL-013). |
| `home-and-reports` | Own Home content per role (SHL-021). |
| `commands-and-sync` | Register `org.switch`, `ORG_SWITCH_BLOCKED`, `NOT_FOUND` (§5.x). Confirm the Unsynced changes screen has a web route `/unsynced`. |
| `_vocabulary.md` | No new enum values. Optional: add `shl` copy namespace to the prefixes list in the spec index. |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and is the navigation frame that every other spec's screens plug into. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SHL-S01 | Mobile app frame (tab bar + header) | M | Root navigator | all | Switch tab / Scan | App launch | SHL-001…005, 011, 025, 048 |
| SHL-S02 | More tab | M | Tab 5, `More` stack | all | Open the chosen item | Tab bar | SHL-010, 011, 022 |
| SHL-S03 | Web app frame (sidebar + top bar) | W | Layout route `/_app` | all | Navigate | Any admin URL | SHL-012…015, 018, 020, 045…047 |
| SHL-S04 | Org switcher | M, W | More → Org switcher (M); user menu (W) | all with ≥ 2 orgs | Switch organization | More, user menu, org name in header | SHL-022…024 |
| SHL-S05 | External link shell | L | `/l/:token` (link entry bundle) | recipient, vendor (not users) | Per purpose (owned elsewhere) | Emailed or shared link | SHL-035…040 |
| SHL-S06 | Session-expired re-auth sheet | M, W | Overlay, any screen | all | Verify code | `UNAUTHENTICATED` | SHL-027 |
| SHL-S07 | Update required | M, W | Full-screen overlay (M); banner dialog (W) | all | Update app / Reload | `UNSUPPORTED_VERSION`, `client-config` | SHL-029 |
| SHL-S08 | Held commands notice | M, W | Banner on Home + sync indicator | all | Open Unsynced changes | Sign-in of a different user | SHL-028 |
| SHL-S09 | Not available (403 / 404) | M, W | Any unreadable or unknown route | all | Go to Home | Route guard, missing record | SHL-003, 018, 019, 030 |
| SHL-S10 | Error boundary | M, W | Root and per-route | all | Try again | Render error | SHL-031 |
| SHL-S11 | Sign-out placement and confirm | M, W | More (M); user menu (W) | all | Sign out | More, user menu | SHL-032 |
| SHL-S12 | Global status strip (offline banner, sync indicator, presence) | M, W | Below header (banner); top bar (indicator); record header (presence) | all | Open Unsynced changes | Connectivity change, record open | SHL-025, 026, 033, 034, 050 |
| SHL-S13 | QR link resolver | M, L | `/q/:public_code` | staff (M); anyone (browser) | Open asset / (browser: report page) | Universal or App Link, camera scan | SHL-006…009 |
| SHL-S14 | Action link resolver | M, L | `/open/action/:actionId` | staff (M); anyone (browser, neutral page) | Open the action | Universal or App Link from the "Use my phone" QR (GP-S12) | SHL-055, SHL-057, SHL-008 |

The Unsynced changes screen (CMD §6) and Uploads screen (EVD §6) are owned by those specs. The shell only places them (More rows, sync indicator, user menu).

### 6.2 Per-screen spec

**Purpose (all screens):** the shell serves all five operator questions by getting people to the right place; it answers none itself. Where one is named, it is the shell's contribution.

#### SHL-S01 Mobile app frame

- **Purpose:** what is next / what we own. One tap to the four work areas.
- **Content priority:** 1) screen content 2) `OfflineBanner` when offline 3) tab bar 4) header Scan, and on HOM-S02 and SA-S01 the bottom Scan dock directly above the tab bar (SHL-004).
- **Layout (compact, owner with 5 tabs):**

```
+--------------------------------------+
| Assets                    [ Scan ]   |  header: title left, Scan right
+--------------------------------------+
| (!) Offline: you can scan, hand over |  OfflineBanner (only when offline)
|     and inspect. Reservations,       |
|     approvals and payments need      |
|     connection.                      |
+--------------------------------------+
|                                      |
|            screen content            |
|                                      |
+--------------------------------------+
| [Home] [Assets] [Rentals] [Actions] [More(3)] |
|  Home   Assets   Rentals   Actions    More    |  icon + text label, 48dp+
+--------------------------------------+
```

  Technician (4 tabs): `[Home] [Assets] [Actions] [More]`, each tab wider. Rentals does not exist in their navigator.
- **Scan dock (Wave 7, SHL-004):** on HOM-S02 and SA-S01 a full-width Scan button (56dp, icon and text, secondary appearance) sits directly above the tab bar, below any `PrimaryActionBar`; it opens the same `ScanSheet` as the header control. Other screens show no dock.
- **Actions:** primary: switch tab. Secondary: Scan and Search icon (Home, Assets, Actions headers only; SHL-004, SHL-052), and the Scan dock where a screen mounts it. No dangerous actions.
- **Data:** `useCan('asset.read' | 'rental.read' | 'action.read')`; `sdk.sync.status` (SyncAdapter `status`); `selectUnsyncedCount`.

#### SHL-S02 More tab

- **Purpose:** what changed (unsynced), plus account.
- **Content priority:** 1) Unsynced changes (count) 2) Uploads 3) Customers, Vendors 4) Settings 5) Profile & sessions, Org switcher 6) Sign out last, separated.
- **Layout:** a grouped list (`RecordList` rows). Header shows user name, role label and active organization name.

```
+--------------------------------------+
| More                                 |
| Ravi K. · Warehouse · Acme Rentals   |
+--------------------------------------+
| WORK                                 |
|  Unsynced changes              (3) > |
|  Uploads                           > |
|  Customers                         > |  owner, operations
|  Vendors                           > |  owner, operations
| ORGANIZATION                         |
|  Settings                          > |  owner
|  Switch organization               > |  only with 2+ orgs
| ACCOUNT                              |
|  Profile & sessions                > |
|  Sign out                            |
+--------------------------------------+
```

- **Actions:** primary: none (navigation list). Sign out opens SHL-S11.
- **Data:** `useCan`, `selectMemberships`, `selectUnsyncedCount`.

#### SHL-S03 Web app frame

- **Purpose:** where am I and where can I go.
- **Content priority:** 1) main content 2) breadcrumbs 3) sidebar 4) search 5) sync indicator 6) user menu.
- **Layout (xl):**

```
+-----------+------------------------------------------------------+
| [G] Acme  |  [=] Rentals > R-1042      [ Search  ⌘K ] (o) Synced [RK v]
| Rentals v |------------------------------------------------------|
|-----------| (!) Offline banner (only when offline)               |
| > Home    |------------------------------------------------------|
|   Assets  |  <h1> Rental R-1042 </h1>        Ravi is viewing     |
|   Rentals |  ...main content...                                  |
|   Actions |                                                      |
|   Customers                                                      |
|   Vendors |                                                      |
|   Finance |                                                      |
|   Reports |                                                      |
|-----------|                                                      |
|   Settings|                                                      |
+-----------+------------------------------------------------------+
 ^ Skip to main content (first focus, visible on focus)
```

  lg: same, sidebar expanded (≥ 1024). md (768–1023): icon rail with tooltips. Below md: sidebar hidden; `[=]` opens a drawer.
- **Actions:** primary: navigate. Search trigger opens the SRH dialog. User menu: Profile & sessions, Unsynced changes, Switch organization, Sign out.
- **Data:** `useCan`, `sdk.sync.status`, router matches for breadcrumbs.

#### SHL-S04 Org switcher

- **Purpose:** which business am I looking at.
- **Content priority:** 1) active org (checked) 2) other orgs by name 3) blocked reason if any.
- **Layout:** mobile bottom sheet list; web dialog from the sidebar header or the user menu. One radio-style row per org.
- **Actions:** primary: select an org → `org.switch`. While running: "Switching…". Blocked: `DisabledReason` "Sync or discard unsynced changes first" plus "Sync now".
- **Data:** `selectMemberships`; command `org.switch`.

#### SHL-S05 External link shell

- **Purpose:** a minimal frame so a recipient trusts the page and finds one task.
- **Content priority:** 1) purpose title 2) body (from the owning spec) 3) org name 4) footer.
- **Layout (360–480px column):**

```
+------------------------------+
| Acme Rentals                 |  org name (banner)
| Confirm you received this    |  purpose title
+------------------------------+
|                              |
|   body: state-specific       |
|   valid / otp / done         |
|                              |
+------------------------------+
| Privacy · Powered by Gearlivo|  contentinfo
+------------------------------+

Invalid state: no org name
+------------------------------+
| This link isn't working      |
| It may have expired or been  |
| used. Ask the sender for a   |
| new one.                     |
| Privacy · Powered by Gearlivo|
+------------------------------+
```

- **Actions:** one primary action per purpose, owned by the feature spec. No navigation.
- **Data:** none from the SDK. `link.resolve`, `link.otp.request`, `link.otp.verify` (reserved names, owner `secure-links`).

#### SHL-S06 Session-expired re-auth sheet

- **Purpose:** keep the queue safe while the user proves identity again.
- **Content priority:** 1) why 2) locked email 3) `OtpStep` 4) "Not now (read only)".
- **Layout:** mobile bottom sheet covering 70% of height; web centred dialog. Copy: "Sign in again to sync. Your changes are saved on this device."
- **Actions:** primary: Verify. Secondary: Send new code, Not now. If a different email is attempted, the sign-in screen (owned by `workspace-and-team`) takes over and SHL-S08 may follow.
- **Data:** the auth client; `selectUnsyncedCount`.

#### SHL-S07 Update required

- **Purpose:** unblock the user without losing work.
- **Layout (mobile):** full screen `ErrorState` variant: title, one line, current vs required version, primary "Update", and "N changes saved on this device will upload after you update." Web: blocking dialog "A new version is available" with "Reload".
- **Actions:** primary: Update (store deep link) / Reload. No secondary.
- **Data:** `client-config.min_app_version`; `UNSUPPORTED_VERSION`.

#### SHL-S08 Held commands notice

- **Purpose:** what changed on this device that is not mine.
- **Layout:** a banner under the header (same slot as `OfflineBanner`, stacks below it): "N unsynced changes from another user are held on this device. They upload when that user signs in again." Action "View" opens Unsynced changes (owner sees "Discard" there).
- **Actions:** primary: View. Count only, no names or content.

#### SHL-S09 Not available (403 / 404)

- **Purpose:** a safe dead end.
- **Layout:** centred `ErrorState`. 403: "You don't have access to this page." 404: "We can't find that." Both: primary "Go to Home". Identical structure and no identifier echoed.
- **Rule:** a missing record and an out-of-scope record both render the 404 variant (SHL-019). The 403 variant appears only for a route the user's role can never open (for example `/finance`), where no record is involved.

#### SHL-S10 Error boundary

- **Layout:** `ErrorState` with "Something went wrong", "Try again", "Go to Home", and "Reference: <id>" with a copy control. Per-route boundary keeps the frame (tabs/sidebar) alive; the root boundary replaces the whole app.

#### SHL-S11 Sign-out placement and confirm

- **Layout:** the last row in More / last item in the user menu. No unsynced commands: a `ConfirmDangerous` ("Sign out of Gearlivo? Local data on this device will be removed."). Unsynced commands: the blocking CMD-029 dialog (count; "Sync now" or "Sign out and discard"; confirmation step), cited not restated.

#### SHL-S12 Global status strip

- **Purpose:** can I trust this screen right now.
- **Parts:** (a) `OfflineBanner`; (b) sync indicator (icon + text: Synced / Syncing / Offline / N unsynced / Sync paused: sign in); (c) presence line in `RecordHeader`; (d) first-sync `LoadingSkeleton` "Setting up your workspace…". `StaleLabel` is placed by feature screens, not here.
- **Actions:** tapping the indicator opens Unsynced changes.

#### SHL-S13 QR link resolver

- **Purpose:** from a physical QR to the asset in one step.
- **Flow (app):** open `/q/<code>` → (signed in?) → lookup `asset.public_code` in the local replica → found: replace route with asset detail; not found: "We can't find that code in <org name>. Check the label or enter the serial." with "Enter serial" (manual path, `ScanField`). The text never says whether the code exists elsewhere.
- **Flow (browser):** the host serves the public report page owned by `service-and-replacement`.
- **Data:** `selectAssetByPublicCode`.

#### SHL-S14 Action link resolver

- **Purpose:** from the "Use my phone" QR on a desk screen to the same handover on the phone in one step.
- **Flow (app):** open `/open/action/<actionId>` → (signed in?) → look up the action in the local replica → found and in scope: replace the route with the action (SA-S02), or the handover stepper for an `executing` DELIVER; otherwise show "We can't open that action. Check you are signed in to the right workspace." with "Go to Home". The message is the same for not found and not allowed, and never names an organization.
- **Flow (browser):** a static page "Open this in the Gearlivo app" with store links and "Sign in on the web". No data, no organization name (SHL-057).
- **Data:** `selectActionById` (local replica). No command.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Bottom tab bar | n/a | React Navigation `createBottomTabNavigator` with custom `tabBar` styled from tokens | n/a | One native stack per tab (SHL-S01) |
| Header scan control | n/a | RNR `Button` (icon + text) in stack header right | `ScanSheet` | Manual alternative inside the sheet |
| Sidebar | shadcn `Sidebar` (`collapsible="icon"` md–lg, `offcanvas` below md) | n/a | n/a | SHL-S03 |
| Top bar | shadcn `SidebarTrigger`, `Breadcrumb`, `Button`, `DropdownMenu` | n/a | n/a | |
| Breadcrumbs | shadcn `Breadcrumb` | n/a | n/a | From TanStack Router `staticData.crumb` |
| Global search trigger | shadcn `Button` + `Kbd` hint, opens `CommandDialog` | n/a | `ScanField` inside results (SRH) | Behaviour owned by SRH |
| Sync indicator | shadcn `Badge` + `Popover` | RNR `Badge` in header | `StatusChip` | Icon + text |
| User menu | shadcn `DropdownMenu` + `Avatar` | n/a (More tab) | n/a | |
| More list | n/a | RNR `Card`/list rows | `RecordList` | |
| Offline banner | shadcn `Alert` role=status | RNR `Alert` | `OfflineBanner` | |
| Held commands banner | shadcn `Alert` | RNR `Alert` | `OfflineBanner` (variant style) | Count only |
| Org switcher | shadcn `Dialog` + `RadioGroup` | RNR `Sheet`/`Dialog` + list | `DisabledReason` | |
| Re-auth sheet | shadcn `Dialog` | RNR bottom `Sheet` | `OtpStep` | |
| Update required | shadcn `AlertDialog` | full-screen view | `ErrorState` | |
| 403 / 404 | route component | screen component | `ErrorState` | |
| Error boundary | TanStack Router `errorComponent` | React error boundary per stack screen | `ErrorState` | |
| Sign-out confirm | shadcn `AlertDialog` | RNR `AlertDialog` | `ConfirmDangerous` | CMD-029 dialog for unsynced |
| First-sync loading | shadcn `Skeleton` | RNR `Skeleton` | `LoadingSkeleton` | |
| Presence line | text in header slot | text in header slot | `RecordHeader` slot | §5.y |
| Link shell frame | plain HTML + CSS (no shadcn runtime beyond tokens) | n/a | `LinkPageShell`, `OtpStep` | Separate bundle ≤ 150 KB gz |
| QR resolver | n/a (browser: public report page) | screen with `LoadingSkeleton`, `EmptyState` | `ScanField` | |
| Bottom Scan dock | n/a | RNR `Button` (icon + text), full width, 56dp, above the tab bar | `ScanSheet` | HOM-S02 and SA-S01 only (SHL-004) |
| Compact offline banner | n/a | RNR `Alert` + disclosure `Button` | `OfflineBanner` (`compact`) | SHL-025, DS-056 |
| Action link resolver | static neutral page (browser) | screen with `LoadingSkeleton`, `EmptyState` | `EmptyState`, `ErrorState` | SHL-S14 |
| Skip link, landmarks | native HTML | n/a | n/a | SHL-045, 046 |

Screen coverage of the rows above:

| Screen | Rows used |
|---|---|
| SHL-S01 | Bottom tab bar, Header scan control, Bottom Scan dock, Offline banner, Compact offline banner, Sync indicator, First-sync loading |
| SHL-S02 | More list, Sync indicator (count), Org switcher entry |
| SHL-S03 | Sidebar, Top bar, Breadcrumbs, Global search trigger, Sync indicator, User menu, Skip link, Offline banner |
| SHL-S04 | Org switcher |
| SHL-S05 | Link shell frame |
| SHL-S06 | Re-auth sheet |
| SHL-S07 | Update required |
| SHL-S08 | Held commands banner |
| SHL-S09 | 403 / 404 |
| SHL-S10 | Error boundary |
| SHL-S11 | Sign-out confirm |
| SHL-S12 | Offline banner, Sync indicator, Presence line, First-sync loading |
| SHL-S13 | QR resolver |
| SHL-S14 | Action link resolver |

### 6.4 States matrix

Cells give a copy key or behaviour. `n/a` where not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SHL-S01 | Skeleton in content; tabs usable | Home empty state (HOM) | n/a | Tabs + content | n/a | Mobile: compact banner `common.offline.bannerCompact` with "What works?" (full text `shl.offline.banner`); tabs stay; the Scan dock still works | n/a | More badge shows count | Badge cleared | n/a | n/a | Tab not rendered (SHL-002) | Scan (header and dock) disabled while camera permission denied: `shl.scan.denied` | S10 boundary |
| SHL-S02 | Rows render at once (local) | Only always-on rows | n/a | Role-gated rows | n/a | Org switch row: `shl.needsConnection` | n/a | Count on Unsynced row | Count 0 | n/a | n/a | Row not rendered | Org switch blocked: `shl.org.switchBlocked` | S10 |
| SHL-S03 | Frame renders; content skeleton | n/a | n/a | Sidebar by role | n/a | Banner + indicator "Offline" | n/a | Indicator "N unsynced" | Indicator "Synced" | n/a | n/a | Item not rendered | Item for unmet gate never shown | S10 (route level) |
| SHL-S04 | `shl.org.switching` | n/a (shown only with ≥ 2 orgs) | n/a | Org list, active checked | n/a | Rows disabled: `shl.needsConnection` | `shl.org.switching` | n/a | Switch done; Home | `FORBIDDEN` → `shl.org.notMember` | n/a | Not rendered with 1 org | `ORG_SWITCH_BLOCKED` → `shl.org.switchBlocked` + "Sync now" | `shl.error.generic` + retry |
| SHL-S05 | `shl.link.loading` | n/a | n/a | Valid body (owner spec) | n/a | `shl.link.offline` + Retry | Button pending (owner spec) | n/a (no queue) | Done state | `LINK_INVALID` → `shl.link.invalid.title` | n/a | n/a | OTP lockout copy (LNK) | `shl.error.generic` |
| SHL-S06 | `shl.reauth.verifying` | n/a | n/a | Sheet with OTP | n/a | Verify disabled: `shl.needsConnection` | `shl.reauth.verifying` | Queue kept: `shl.reauth.savedOnDevice` | Sheet closes; indicator "Syncing" | Wrong code → `shl.reauth.wrongCode` | n/a | n/a | Resend cooldown: `shl.reauth.resendIn` | `shl.error.generic` |
| SHL-S07 | n/a | n/a | n/a | Update message | n/a | Store link still opens when online; offline shows `shl.needsConnection` | n/a | `shl.update.keptChanges` | n/a | n/a | n/a | n/a | n/a | Store link fails → `shl.update.storeError` |
| SHL-S08 | n/a | n/a | n/a | `shl.held.banner` (count) | n/a | Same | n/a | n/a | Banner removed when count is 0 | n/a | n/a | Discard visible to owner only (in CMD screen) | n/a | n/a |
| SHL-S09 | n/a | n/a | n/a | 403: `shl.notAvailable.403`; 404: `shl.notAvailable.404` | n/a | Same (decided locally) | n/a | n/a | n/a | `FORBIDDEN` / `NOT_FOUND` → `shl.notAvailable.*` | n/a | This screen is the hidden-permission fallback | n/a | n/a |
| SHL-S10 | n/a | n/a | n/a | `shl.error.title` + reference | n/a | Same | `shl.error.retrying` | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| SHL-S11 | n/a | n/a | n/a | `shl.signOut.confirm` | n/a | Allowed offline (local delete); server revoke on next online | `shl.signOut.working` | CMD-029 dialog if queued | Signed out | n/a | n/a | n/a | n/a | `shl.error.generic` |
| SHL-S12 | Indicator "Syncing"; first sync skeleton `shl.firstSync` | n/a | n/a | Indicator states | Indicator "Syncing" until fresh | `shl.offline.banner`; presence hidden | "Syncing" | "N unsynced" | "Synced" | n/a | n/a | Presence shows only readable users | n/a | First sync failed: `shl.firstSync.failed` + retry |
| SHL-S13 | `shl.qr.resolving` | n/a | n/a | Redirect to asset | n/a | Works from local replica | n/a | n/a | n/a | n/a | n/a | Asset not in scope → `shl.qr.notFound` | n/a | `shl.qr.notFound` + "Enter serial" |
| SHL-S14 | `shl.actionLink.resolving` | n/a | n/a | Redirect to the action or stepper | n/a | Works from the local replica | n/a | n/a | n/a | not found or not in scope → `shl.actionLink.notFound` (same text) | n/a | n/a | n/a | `shl.actionLink.notFound` + "Go to Home" |

### 6.5 Copy

Namespace `shl.`. Rules: sentence case; state only verified facts; no concatenation; 40% expansion allowed.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| shl.tab.home | Home | Tab label | 10 | |
| shl.tab.assets | Assets | Tab label | 10 | |
| shl.tab.rentals | Rentals | Tab label | 10 | |
| shl.tab.actions | Actions | Tab label (typed work items, not "tasks") | 10 | |
| shl.tab.more | More | Tab label | 10 | |
| shl.tab.a11y | {name}, tab {index} of {total} | Accessibility label | 40 | `{name}`, `{index}`, `{total}` |
| shl.tab.more.a11y | {name}, tab {index} of {total}, {count, plural, one {# unsynced change} other {# unsynced changes}} | More tab with unsynced count | 80 | plural `{count}` |
| shl.nav.home | Home | Sidebar | 16 | |
| shl.nav.assets | Assets | Sidebar | 16 | |
| shl.nav.rentals | Rentals | Sidebar | 16 | |
| shl.nav.actions | Actions | Sidebar | 16 | |
| shl.nav.customers | Customers | Sidebar | 16 | |
| shl.nav.vendors | Vendors | Sidebar | 16 | |
| shl.nav.finance | Finance | Sidebar (owner) | 16 | |
| shl.nav.reports | Reports | Sidebar | 16 | |
| shl.nav.settings | Settings | Sidebar | 16 | |
| shl.nav.primary | Primary | aria-label of main navigation | 16 | |
| shl.nav.breadcrumb | Breadcrumb | aria-label | 16 | |
| shl.nav.skip | Skip to main content | Skip link | 30 | |
| shl.header.scan | Scan | Header control, always with icon | 10 | |
| shl.header.search | Search | Top bar trigger label on web; accessible label of the mobile header Search icon (SHL-052); shortcut hint is separate | 12 | |
| shl.more.unsynced | Unsynced changes | More row | 24 | |
| shl.more.uploads | Uploads | More row | 16 | |
| shl.more.profile | Profile & sessions | More row | 24 | |
| shl.more.switchOrg | Switch organization | More row | 24 | |
| shl.more.signOut | Sign out | More row | 16 | |
| shl.offline.banner | Offline: you can scan, hand over and inspect. Reservations, approvals and payments need connection. | Verbatim from CMD §6 | 110 | |
| shl.needsConnection | Needs connection | Disabled-reason text (CMD-005) | 20 | |
| shl.sync.synced | Synced | Sync indicator | 12 | |
| shl.sync.syncing | Syncing… | Sync indicator | 12 | |
| shl.sync.offline | Offline | Sync indicator | 12 | |
| shl.sync.unsynced | {count, plural, one {# unsynced} other {# unsynced}} | Sync indicator; opens Unsynced changes | 16 | plural `{count}` |
| shl.sync.paused | Sync paused: sign in | Sync indicator | 24 | |
| shl.org.title | Switch organization | Dialog / sheet title | 24 | |
| shl.org.active | {orgName} (current) | Active row | 50 | `{orgName}` |
| shl.org.switching | Switching to {orgName}… | Pending label | 50 | `{orgName}` |
| shl.org.switchBlocked | Sync or discard unsynced changes before switching organization. | Reason for `ORG_SWITCH_BLOCKED` | 80 | |
| shl.org.notMember | You are not a member of that organization. | `FORBIDDEN` on `org.switch` | 60 | |
| shl.org.syncNow | Sync now | Button in blocked state | 16 | |
| shl.reauth.title | Sign in again to sync | Sheet title | 30 | |
| shl.reauth.body | Your session expired. Your changes are saved on this device. | | 80 | |
| shl.reauth.savedOnDevice | {count, plural, one {# change is saved on this device.} other {# changes are saved on this device.}} | | 70 | plural `{count}` |
| shl.reauth.verifying | Checking code… | Pending label | 20 | |
| shl.reauth.wrongCode | That code isn't right. Check it and try again. | | 60 | |
| shl.reauth.resendIn | Send a new code in {seconds}s | Cooldown | 30 | `{seconds}` |
| shl.reauth.notNow | Not now (read only) | Secondary | 24 | |
| shl.held.banner | {count, plural, one {# unsynced change from another user is held on this device.} other {# unsynced changes from another user are held on this device.}} They upload when that user signs in again. | Count only (CMD-020) | 130 | plural `{count}` |
| shl.held.view | View | Banner action | 10 | |
| shl.update.title | Update Gearlivo to continue | Update-required title | 36 | |
| shl.update.body | This version is no longer supported. Installed: {current}. Required: {required}. | | 90 | `{current}`, `{required}` |
| shl.update.keptChanges | {count, plural, one {# change is saved on this device and will upload after you update.} other {# changes are saved on this device and will upload after you update.}} | | 100 | plural `{count}` |
| shl.update.cta | Update | Button | 10 | |
| shl.update.reload | Reload | Web button | 10 | |
| shl.update.webTitle | A new version is available | Web dialog | 36 | |
| shl.update.storeError | Couldn't open the store. Search for Gearlivo and update. | | 70 | |
| shl.notAvailable.403 | You don't have access to this page. | | 50 | |
| shl.notAvailable.404 | We can't find that. | Same text for missing and out-of-scope | 30 | |
| shl.notAvailable.body | Check the link, or go back to Home. | | 50 | |
| shl.notAvailable.home | Go to Home | Button | 16 | |
| shl.error.title | Something went wrong | | 30 | |
| shl.error.generic | We couldn't do that. Try again. | | 40 | |
| shl.error.retry | Try again | Button | 16 | |
| shl.error.retrying | Trying again… | Pending | 20 | |
| shl.error.reference | Reference: {id} | Copyable; no personal data | 40 | `{id}` |
| shl.signOut.confirm | Sign out of Gearlivo? Data stored on this device will be removed. | `ConfirmDangerous` body | 80 | |
| shl.signOut.working | Signing out… | | 20 | |
| shl.firstSync | Setting up your workspace… | First sync | 36 | |
| shl.firstSync.failed | We couldn't load your workspace. | | 50 | |
| shl.presence.one | {name} is viewing | Ephemeral | 40 | `{name}` |
| shl.presence.two | {name1} and {name2} are viewing | | 50 | |
| shl.presence.many | {name1}, {name2} and {count, plural, one {# other} other {# others}} are viewing | | 60 | plural `{count}` |
| shl.scan.denied | Camera access is off. Enter the serial instead. | Scan disabled reason | 60 | |
| shl.qr.resolving | Opening asset… | | 20 | |
| shl.qr.notFound | We can't find that code in {orgName}. Check the label or enter the serial. | No cross-org hint | 90 | `{orgName}` |
| shl.qr.enterSerial | Enter serial | Manual alternative | 16 | |
| shl.link.loading | Loading… | Link shell | 16 | |
| shl.link.offline | No connection. Check your network and try again. | | 60 | |
| shl.link.retry | Try again | | 16 | |
| shl.link.invalid.title | This link isn't working | Neutral | 36 | |
| shl.link.invalid.body | It may have expired or been used already. Ask the sender for a new link. | Same for expired, revoked, used, unknown | 90 | |
| shl.link.done.title | All done | Generic done title; owner specs may override body | 20 | |
| shl.link.footer.privacy | Privacy | Footer link | 16 | |
| shl.link.footer.powered | Powered by Gearlivo | Footer | 30 | |
| shl.dock.scan | Scan | Bottom Scan dock label, always with icon (same text as `shl.header.scan`) | 10 | |
| shl.actionLink.resolving | Opening the action… | S14 | 30 | |
| shl.actionLink.notFound | We can't open that action. Check you are signed in to the right workspace. | S14, same text for not found and not allowed; no organization name | 90 | |
| shl.actionLink.webTitle | Open this in the Gearlivo app | Browser neutral page (SHL-057) | 40 | |
| shl.actionLink.webBody | Install the app and sign in to continue your handover. | Browser neutral page | 70 | |
| shl.actionLink.store | Get the app | Store link | 16 | |
| shl.actionLink.signInWeb | Sign in on the web | Link | 24 | |

### 6.6 Accessibility checklist

Global rules (SHL-045…049) apply to all screens. Per screen:

- **SHL-S01**
  - [ ] Focus order: header title, Scan, banner, content, tab bar left to right.
  - [ ] Keyboard (external keyboard on tablets): tab bar reachable, arrow keys move between tabs.
  - [ ] `accessibilityLabel` per tab "Home, tab 1 of 5"; Scan label "Scan"; More includes the unsynced count.
  - [ ] Offline banner changes announced politely.
  - [ ] Touch targets ≥ 48dp for tabs and Scan.
  - [ ] Colours from tokens; the selected tab uses icon weight and text, not colour alone.
  - [ ] Reduced motion: no animated tab transitions.
  - [ ] Text 200%: labels wrap or truncate with a full-text accessibility label; the bar grows in height.
  - [ ] Scanning has a manual alternative (SHL-004).
- **SHL-S02**
  - [ ] Focus order follows the list; Sign out is last.
  - [ ] Each row has a label and role button; count is part of the label.
  - [ ] Row height ≥ 48dp.
  - [ ] 200% text wraps.
- **SHL-S03**
  - [ ] First focus is the skip link; second is the sidebar trigger / first nav item.
  - [ ] Every sidebar item, the search trigger, the sync indicator and the user menu are keyboard reachable; ⌘K / Ctrl+K opens search; Escape closes menus and returns focus to the trigger.
  - [ ] Landmarks: banner, nav "Primary", nav "Breadcrumb", search, main.
  - [ ] Current page: `aria-current="page"` on sidebar item and last crumb.
  - [ ] Icon-only rail items have tooltips and `aria-label`.
  - [ ] Targets ≥ 24px, primary nav rows 44px.
  - [ ] Route change: title, focus to `h1`, polite announcement (SHL-047).
  - [ ] Drawer below md traps focus and restores it on close.
  - [ ] Sync state shown as icon + text.
- **SHL-S04**
  - [ ] Focus lands on the active org row when opened; Escape / back closes and restores focus.
  - [ ] Rows are radio items with names; disabled reason is associated through `aria-describedby`.
  - [ ] Result ("Switched to …") announced politely.
  - [ ] Targets ≥ 48dp (M), 44px (W).
- **SHL-S05**
  - [ ] Landmarks: banner, main, contentinfo; one `h1` (purpose title).
  - [ ] Focus goes to `h1` on state change.
  - [ ] Works with keyboard only; no focus traps; links have visible focus.
  - [ ] Contrast checked at 360px; text zoom 200% without horizontal scroll.
  - [ ] Language attribute set from locale.
  - [ ] OTP field has a label and an error association (OtpStep).
- **SHL-S06**
  - [ ] Dialog/sheet traps focus; first focus is the code field; email read-only but readable.
  - [ ] Wrong code is associated to the field; announced politely.
  - [ ] Not now is a real button; the sheet is dismissible by Escape / swipe.
  - [ ] Targets ≥ 48dp / 44px.
- **SHL-S07**
  - [ ] Focus on the heading; primary button reachable first.
  - [ ] Version numbers are text, not images.
  - [ ] Web dialog is an `AlertDialog` (role alertdialog).
- **SHL-S08**
  - [ ] Banner has role status; count is part of the text.
  - [ ] "View" ≥ 48dp / 44px.
  - [ ] Not conveyed by colour alone (icon + text).
- **SHL-S09**
  - [ ] Focus to heading; "Go to Home" is the first action.
  - [ ] Same structure for 403 and 404 (no timing or layout difference).
- **SHL-S10**
  - [ ] Focus to heading; Try again first.
  - [ ] Reference ID is selectable text with a copy button and a label.
  - [ ] Announced as an alert.
- **SHL-S11**
  - [ ] Confirm dialog focuses the safe option (Cancel); Sign out is a named destructive button.
  - [ ] Count is read out in the CMD-029 dialog.
- **SHL-S12**
  - [ ] Offline banner role status, polite; not repeated on each route change.
  - [ ] Sync indicator has a text label for every state; changes announced politely, throttled to one announcement per state change.
  - [ ] Presence text is not announced as an alert; it is a polite update at most once per change.
  - [ ] First-sync skeleton has an accessible "Setting up your workspace" label.
- **SHL-S13**
  - [ ] Resolving state announced; on failure focus moves to the message and "Enter serial".
  - [ ] Manual alternative to scanning is present.
  - [ ] Targets ≥ 48dp.
- **SHL-S01 (Wave 7 additions)**
  - [ ] The Scan dock comes after the content and the `PrimaryActionBar` in focus order and before the tab bar; its label is "Scan" and it is ≥ 56dp.
  - [ ] The compact offline banner announces once per transition; the "What works?" toggle has `accessibilityState.expanded` and does not announce on toggle.
- **SHL-S14**
  - [ ] Resolving state announced; on failure focus moves to the message and "Go to Home".
  - [ ] The browser page has one main landmark, store links and a sign-in link with visible text, and no data.
  - [ ] Targets ≥ 48dp / 44px.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| SHL-S01 | n/a | n/a | n/a | n/a | n/a | 4–5 tabs, labels one line, tab height grows at large text | 4–5 tabs; tablets (≥ 600dp) may show labels beside icons |
| SHL-S02 | n/a | n/a | n/a | n/a | n/a | Single column list | Same; max width 560dp centred on tablets |
| SHL-S03 | Expanded sidebar 256px, breadcrumbs full | Expanded sidebar | Icon rail 56px, tooltips | Drawer from top-bar trigger; breadcrumbs truncate to parent + current | n/a | n/a | n/a |
| SHL-S04 | Dialog 420px | Dialog | Dialog | Full-height sheet | n/a | Bottom sheet, full width | Bottom sheet |
| SHL-S05 | n/a | n/a | n/a | n/a | Single column, max 480px, centred; padding 16px | n/a | n/a |
| SHL-S06 | Dialog 420px | Dialog | Dialog | Full-screen dialog | n/a | Bottom sheet 70% | Bottom sheet |
| SHL-S07 | Dialog | Dialog | Dialog | Full-screen dialog | n/a | Full screen | Full screen |
| SHL-S08 | Banner full content width | Same | Same | Same, wraps | n/a | Wraps to 3 lines | Wraps to 2 lines |
| SHL-S09 | Centred in main | Same | Same | Same | n/a | Centred | Centred |
| SHL-S10 | Centred in main (route) or full viewport (root) | Same | Same | Same | n/a | Full screen | Full screen |
| SHL-S11 | AlertDialog 420px | Same | Same | Full-width dialog | n/a | Bottom sheet dialog | Same |
| SHL-S12 | Indicator shows icon + text | Icon + text | Icon + text | Icon only with `aria-label`; text in the popover | n/a | Banner wraps; indicator in header as icon + count | Icon + text |
| SHL-S13 | n/a (browser shows report page) | n/a | n/a | n/a | Report page is a link page (owner spec) | Centred message | Same |
| SHL-S14 | n/a (browser: centred neutral page) | n/a | n/a | n/a | Neutral page is a link-shell page (360–480) | Centred message | Same |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SHL-S01 | Yes (local replica) | Online-only actions inside tabs (owner specs) | full | full | full | full (4 tabs) |
| SHL-S02 | Yes | Org switcher, Profile & sessions (session list) | full | full (no Settings) | full (no Customers, Vendors, Settings) | full (no Customers, Vendors, Settings) |
| SHL-S03 | Yes (local replica) | Org switch, session list | full | full (no Finance, Settings) | read-only nav (4 items; Rentals read-only) | read-only nav (3 items) |
| SHL-S04 | Visible; switch needs connection | Switch organization | full | full | full | full |
| SHL-S05 | No (needs connection) | Every action (link API) | n/a | n/a | n/a | n/a |
| SHL-S06 | Appears only after a failed request; verify needs connection | Verify code | full | full | full | full |
| SHL-S07 | Yes (message); update needs connection | Update, Reload | full | full | full | full |
| SHL-S08 | Yes | None | full | full | full | full |
| SHL-S09 | Yes (decided locally) | None | full | full | full | full |
| SHL-S10 | Yes | None | full | full | full | full |
| SHL-S11 | Yes (local delete; server revoke later) | Server session end | full | full | full | full |
| SHL-S12 | Yes | None | full | full | full | full (presence shows only readable users) |
| SHL-S13 | Yes (local lookup) | None | full | full | full | disabled (reason: not in your assigned scope shows `shl.qr.notFound`) |
| SHL-S14 | Yes (local lookup); the browser page needs a connection | None | full | full | full (assigned action only; otherwise the neutral message) | full (assigned INSPECT/REPAIR only; otherwise the neutral message) |

Roles' "full" for shell screens means the role can use the screen; the gating inside is in §3.1.

### 6.9 Instrumentation

No personal data. Events: `shell.tab_viewed {tab}`, `shell.scan_opened {from_tab}`, `shell.org_switched`, `shell.reauth_shown`, `shell.reauth_completed`, `shell.update_required_shown`, `shell.not_available_shown {variant}`, `shell.error_boundary_shown {route_id}`, `link.shell_loaded {purpose, state}`, `shell.scan_dock_used {screen}`, `shell.action_link_opened {result}`. These support the activation funnel (time to first scan or first handover) in PRD §8.1.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SHT-001 | e2e-mobile | **Given** an owner **when** the app opens **then** the tabs are Home, Assets, Rentals, Actions, More in order, each opening its own stack. | SHL-001 |
| SHT-002 | integration | **Given** each of the 4 roles **when** the tab list is computed from `useCan` stubs **then** it equals the §3.1 matrix (owner 5, operations 5, warehouse 5, technician 4). | SHL-002 |
| SHT-003 | e2e-mobile | **Given** a technician **when** the app opens **then** no Rentals tab exists, and the remaining tabs have labels "tab 1 of 4" … "tab 4 of 4". | SHL-002, SHL-048 |
| SHT-004 | e2e-mobile | **Given** a technician **when** a stale navigation state or deep link targets a Rentals route **then** SHL-S09 (403) shows and no rental data renders. | SHL-003 |
| SHT-005 | e2e-mobile | **Given** Home, Assets and Actions **when** each header is inspected **then** a Scan control exists and opens the `ScanSheet` with a manual serial option; Rentals and More have none. | SHL-004 |
| SHT-006 | e2e-mobile | **Given** a scrolled Assets list and an open asset **when** the user switches tabs and returns **then** the stack and scroll are preserved; **when** the active tab is tapped **then** the stack pops to its root. | SHL-005 |
| SHT-007 | e2e-mobile | **Given** the app installed **when** `https://<domain>/q/<code>` of a known asset is opened (iOS and Android) **then** the app opens the asset detail screen. | SHL-006 |
| SHT-008 | integration | **Given** a code absent from the local replica and a code present only in another organization **when** each is resolved **then** both show the same `shl.qr.notFound` message with no cross-org hint. | SHL-007, SHL-030 |
| SHT-009 | e2e-mobile | **Given** a signed-out user **when** a QR link opens **then** sign-in runs and afterwards the app lands on the asset. | SHL-008 |
| SHT-010 | e2e-web | **Given** a browser with no app **when** `/q/<code>` is opened **then** the public report page loads (stubbed) and no staff data or admin bundle loads. | SHL-009, SHL-035 |
| SHT-011 | e2e-mobile | **Given** each role **when** More opens **then** its rows match the §3.1 More table and order, and Org switcher appears only with ≥ 2 memberships. | SHL-010 |
| SHT-012 | unit | **Given** 3 unsynced commands **when** the More badge selector runs **then** it returns count 3 as text, and the tab label contains "3 unsynced changes"; **given** none, no badge. | SHL-011 |
| SHT-013 | e2e-web | **Given** each role **when** the sidebar renders **then** items and order match the §3.1 web table (owner 9, operations 7, warehouse 4, technician 3). | SHL-012 |
| SHT-014 | e2e-web | **Given** an authenticated page **when** the top bar is inspected **then** it holds the sidebar trigger, breadcrumbs, search trigger, sync indicator and user menu; ⌘K and Ctrl+K open the search dialog. | SHL-013 |
| SHT-015 | e2e-web | **Given** `/rentals/R-1042` **when** it loads **then** breadcrumbs read Home > Rentals > R-1042 and the last crumb is not a link. | SHL-014 |
| SHT-016 | e2e-web | **Given** viewports 1280, 1024, 800 and 600 **when** the page loads **then** the sidebar is expanded at 1280 and 1024, an icon rail with tooltips at 800, and a drawer opened by the trigger at 600. | SHL-015 |
| SHT-017 | integration | **Given** the web and mobile shells **when** the DOM/tree is scanned for bell, inbox, chat, mention or feed elements and route names **then** none exist. | SHL-016 |
| SHT-018 | e2e-mobile | **Given** an owner **when** every mobile screen and route is enumerated **then** there is no rental-create or reserve route, and the web has `/rentals/new`. | SHL-017 |
| SHT-019 | e2e-web | **Given** a technician **when** `/finance` or `/rentals` is opened by URL **then** SHL-S09 (403) shows; **given** an owner **then** `/finance` loads. | SHL-018 |
| SHT-020 | e2e-web | **Given** `/assets/does-not-exist` and `/assets/<id in another org>` **when** each loads **then** the rendered 404 markup is identical, with no identifier echoed. | SHL-019, SHL-030 |
| SHT-021 | e2e-web | **Given** the user menu **when** opened **then** it shows Profile & sessions, Unsynced changes, Sign out, and Org switcher only with ≥ 2 memberships. | SHL-020 |
| SHT-022 | integration | **Given** each role **when** Home mounts **then** the shell mounts the `home-and-reports` slot and contains no role-specific Home markup of its own. | SHL-021 |
| SHT-023 | e2e-mobile | **Given** a user with 2 memberships **when** More opens **then** the active org name and "Switch organization" show; **given** 1 membership **then** neither switcher nor row shows. | SHL-022 |
| SHT-024 | integration | **Given** 2 unsynced commands **when** `org.switch` is sent **then** `ORG_SWITCH_BLOCKED` returns, the switch does not happen and "Sync now" is offered; **given** the device is offline **then** the control is disabled with "Needs connection". | SHL-023 |
| SHT-025 | integration | **Given** a successful `org.switch` from A to B **when** the SDK finishes **then** org A rows, caches and route state are gone, a new sync token carries org B, and navigation is at Home. | SHL-024 |
| SHT-026 | e2e-mobile | **Given** the device goes offline **when** any tab is open **then** the `OfflineBanner` shows the CMD §6 text under the header; **when** online returns it disappears; changes are announced politely. | SHL-025 |
| SHT-027 | unit | **Given** each combination of connection, queue count and auth state **when** the indicator selector runs **then** exactly one of Synced, Syncing, Offline, "N unsynced", "Sync paused: sign in" returns, each with icon and text. | SHL-026 |
| SHT-028 | e2e-web | **Given** queued commands and an expired session **when** a request returns 401 **then** the re-auth dialog shows with the email locked, the queue is intact, and after OTP the queue uploads under the same user. | SHL-027 |
| SHT-029 | e2e-web | **Given** the re-auth dialog **when** the user chooses "Not now" **then** the app stays readable, the indicator reads "Sync paused: sign in", and writes are disabled with a reason. | SHL-027 |
| SHT-030 | e2e-mobile | **Given** user A's 2 queued commands **when** user B signs in **then** the banner shows "2 unsynced changes from another user are held" with no names or content; the Discard control is visible only to an owner in Unsynced changes. | SHL-028 |
| SHT-031 | e2e-mobile | **Given** a command returning `426 UNSUPPORTED_VERSION` **when** it is sent **then** the update-required screen shows with the store link and the retained count; the queue is unchanged after relaunch. | SHL-029 |
| SHT-032 | e2e-web | **Given** `UNSUPPORTED_VERSION` on web **when** it occurs **then** the "A new version is available" dialog with "Reload" shows and the queue is retained. | SHL-029 |
| SHT-033 | integration | **Given** the 403 and 404 screens **when** their rendered output is compared **then** they share layout and neutral copy, with no record type, ID or existence hint. | SHL-030 |
| SHT-034 | integration | **Given** a screen that throws in render **when** it mounts **then** the per-route boundary shows `ErrorState` with Try again, Go to Home and a reference ID, the frame stays, and no stack or personal data appears; a root-level throw shows the root boundary. | SHL-031 |
| SHT-035 | e2e-mobile | **Given** no unsynced commands **when** Sign out is tapped **then** a single confirmation shows and the local DB and queue are deleted; **given** 2 unsynced **then** the CMD-029 blocking dialog shows first. | SHL-032 |
| SHT-036 | e2e-web | **Given** two users on the same rental **when** user B opens it **then** user A sees "Ravi is viewing" within 5 seconds, and after B leaves it disappears within 30 seconds; there is no text input. | SHL-033, SHL-034 |
| SHT-037 | integration | **Given** a user who cannot read a record **when** another user views it **then** the first user receives no presence entry for it. | SHL-033 |
| SHT-038 | integration | **Given** the WebSocket and Valkey are down **when** a detail screen opens **then** no presence appears, no error shows, and no presence row exists in PostgreSQL. | SHL-034 |
| SHT-039 | integration | **Given** the link entry build **when** CI measures it **then** JS ≤ 150 KB gzipped, with no SDK, local DB or admin module in the bundle graph; exceeding the budget fails the build. | SHL-035 |
| SHT-040 | e2e-web | **Given** `/l/<token>` in each state **when** rendered **then** the header holds only the org name and purpose title with no navigation, and the footer holds Privacy and "Powered by Gearlivo". **Amended 2026-10-29, Wave 7:** the Privacy link opens `/privacy/org/<orgRef>` of the link's organization, and the badge is the plain link of LNK-051. | SHL-036, SHL-038 |
| SHT-041 | integration | **Given** a request to the link shell **when** headers are checked **then** `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a CSP with `default-src 'none'`, `script-src 'self'`, `frame-ancestors 'none'` are present, and the page loads no third-party request. | SHL-037 |
| SHT-042 | e2e-web | **Given** links that are expired, revoked, used and unknown **when** each is opened **then** the invalid page is byte-identical in text and omits the org name. | SHL-038 |
| SHT-043 | integration | **Given** a GET (a bot that does not run scripts) to a valid link **when** it completes **then** the response contains no token-dependent data and `use_count` is unchanged; only `link.resolve` from the script resolves it. | SHL-039 |
| SHT-044 | e2e-web | **Given** the link page with the network cut **when** it loads or an action runs **then** "No connection" with Retry shows and nothing is queued. | SHL-040 |
| SHT-045 | unit | **Given** user locale `hi-IN`, none, and an org default `en-IN` **when** the locale resolver runs **then** results are `hi-IN`, `en-IN`, and `en` for an unknown locale; the link shell uses the org default. | SHL-041 |
| SHT-046 | unit | **Given** org timezone `Asia/Kolkata` and paise 15000000 **when** `OrgDate` and `MoneyAmount` consume the providers **then** the date uses the org zone and the amount shows ₹1,50,000. | SHL-042 |
| SHT-047 | integration | **Given** a route entry **when** it loads **then** `shl` is already loaded and the feature namespace loads on entry; a missing key falls back to English and is reported once. | SHL-043 |
| SHT-048 | unit | **Given** the copy lint **when** a `shl.*` key used in code is missing from `en` **then** CI fails. | SHL-044 |
| SHT-049 | a11y | **Given** any admin route **when** Tab is pressed first **then** "Skip to main content" is focused and activates focus on main; axe reports zero violations. | SHL-045 |
| SHT-050 | a11y | **Given** the web frame and the link shell **when** the accessibility tree is read **then** landmarks match SHL-046 (one main, named navs, search; banner, main, contentinfo on the link shell). | SHL-046 |
| SHT-051 | a11y | **Given** a route change on web **when** it completes **then** `document.title` changes, focus is on the `h1`, and the live region announces it; on mobile, accessibility focus moves to the header. | SHL-047 |
| SHT-052 | a11y | **Given** the mobile tab bar **when** inspected **then** each tab has role tab, the label "Name, tab n of N", a selected state, a visible text label and a target ≥ 48dp. | SHL-048 |
| SHT-053 | visual | **Given** the shell at 200% text, dark mode and reduced motion **when** rendered **then** nothing clips, tab labels stay visible, state uses icon + text, and no transition animates. | SHL-049 |
| SHT-054 | e2e-mobile | **Given** a new install **when** the first sync runs **then** "Setting up your workspace…" shows with tabs usable; **given** it fails **then** `ErrorState` with Try again shows. | SHL-050 |
| SHT-055 | visual | **Given** the layouts in §6.2 **when** screenshots are taken at the §6.7 breakpoints **then** they match the baselines (xl, lg, md, <md, link 360, mobile compact). | SHL-012, SHL-015 |
| SHT-056 | integration | **Given** a signed-in user of org A **when** a request or local query is made after an org switch **then** every query key and request carries org B and a stale org-A cache is never read. | SHL-024 |
| SHT-057 | e2e-mobile | **Given** the More tab **when** "Uploads" is tapped **then** Unsynced changes opens scrolled to its "Uploads" section; **and** no route named Uploads exists in the shell's route list; **and** the web user menu reaches Uploads through Unsynced changes. | SHL-051 |
| SHT-058 | e2e-mobile | **Given** the Home, Assets and Actions tabs **when** each is shown **then** the header has a Search icon (44 px, label "Search") beside Scan that opens the search screen, also when offline; **and** More has neither. | SHL-052 |
| SHT-059 | integration | **Given** the link bundle build **when** CI lists the loaded copy namespaces **then** they are `lnk.`, `exn.link.`, `shl.link.`, `common.` (plus listed purpose namespaces), no staff `exn.` key is present, and the size is at most 150 KB gzipped. | SHL-053 |
| SHT-060 | unit | **Given** each of the seven locale codes and an unknown one **when** the language picker and resolver run **then** all seven are offered in their own script and resolve, and the unknown one falls back per SHL-041. | SHL-054 |
| SHT-061 | e2e-mobile | **Given** the Home tab for warehouse and technician (HOM-S02) and the Actions tab (SA-S01) **when** each is shown **then** a full-width Scan dock of at least 56dp sits above the tab bar and below any primary action, the header Scan control is still present, both open the `ScanSheet` in lookup `single` mode with manual entry, the dock works offline and hides while the keyboard is open, and the screen still has exactly one primary action. **Given** HOM-S01, Assets, Rentals and More **then** no dock exists. | SHL-004 |
| SHT-062 | a11y | **Given** SA-S01 and HOM-S02 with a screen reader and at 200% text **when** the screen is walked **then** the dock is reached after the content, labelled "Scan", still ≥ 56dp, and does not cover the last list row. | SHL-004 |
| SHT-063 | e2e-mobile | **Given** the app offline at 360dp in `en-IN`, `ta-IN` and `te-IN` **when** any tab is open **then** the compact banner shows at most two lines and "What works?" expands the full text; one announcement per transition; the web banner is unchanged. | SHL-025, DS-056 |
| SHT-064 | e2e-mobile | **Given** the app installed **when** `https://<domain>/open/action/<actionId>` of an `executing` DELIVER is opened (iOS and Android) **then** the app opens the handover stepper on the first incomplete step; **given** signed out **then** sign-in runs and the app lands on the target; **given** an id not in the replica, one in another organization and one outside the user's scope **then** the three results are identical `shl.actionLink.notFound` with no organization name; and the link contains no token. | SHL-055 |
| SHT-065 | e2e-web | **Given** each role **when** `/actions/:actionId/handover` is opened **then** owner and operations load GP-S12, warehouse loads it only for an assigned action, a technician and a user without `handover.scanOut` see SHL-S09 (403), and the breadcrumb reads Home > Actions > {action} > Hand over. | SHL-056, SHL-018 |
| SHT-066 | e2e-web | **Given** a browser without the app **when** `/open/action/<actionId>` is opened for a real and for an unknown id **then** the same static neutral page shows with store links and "Sign in on the web", no organization name or action data, `X-Robots-Tag: noindex` and `Cache-Control: no-store`, and no third-party request. | SHL-057, SHL-037 |
| SHT-067 | integration | **Given** a user of org A and an action id of org B **when** `/open/action/<id>` resolves **then** the result is identical to an unknown id (SHL-S14 not found), and the replica holds no row of org B. | SHL-055, SHL-024 |
| SHT-068 | visual | **Given** SHL-S01 with the dock (HOM-S02 and SA-S01) and the compact banner, and SHL-S14 **when** snapshots are taken at compact, regular, 200% text, dark mode and reduced motion **then** nothing clips and state uses icon + text. | SHL-004, SHL-025, SHL-055 |
Test coverage required by the template:
- Happy paths: SHT-001, 007, 013, 028.
- Failure paths: SHT-004, 008, 019, 031, 034, 043.
- Offline behaviour: SHT-024, 026, 044, 054.
- Revoked permission: SHT-004, 019, 030 (held commands after a user change), 037.
- Tenant isolation: SHT-008, 025, 037, 056.
- UI states from §6.4: S01 SHT-001/026/054, S02 SHT-011, S03 SHT-013/016, S04 SHT-023/024/025, S05 SHT-040/042/044, S06 SHT-028/029, S07 SHT-031/032, S08 SHT-030, S09 SHT-004/020/033, S10 SHT-034, S11 SHT-035, S12 SHT-026/027/036/038/054, S13 SHT-007/008/009, S14 SHT-064/066/067.

Tools: Vitest, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SHL-OQ-01 | Should `operations` see Settings (a limited subset such as notification templates and branding), or owner only? | Owner only in P0; custom roles (CFG-02) can grant `org.settings.manage` | Decided 2026-10-28: answered by workspace-and-team (WSP): operations sees no Settings, only a read-only Team list. |
| SHL-OQ-02 | Should `warehouse` see Reports (for example a dispatch list)? | Hidden; Home shows what warehouse needs | |
| SHL-OQ-03 | Should update-required block the whole app or allow read-only browsing? | Block; the queue is kept | |
| SHL-OQ-04 | Strip the token from the address bar after the link page loads (`history.replaceState`)? It reduces leakage by screenshots but breaks reload. | Do not strip; rely on `no-referrer` and single use (decide with `secure-links`) | |
| SHL-OQ-05 | Can a recipient choose a language on the link page, or is it the organization default only? | Organization default only in P0; Hindi ships with the org setting | |
| SHL-OQ-06 | Should presence be switchable off per organization (privacy)? | On; owner can disable in Settings in P1 | |
| SHL-OQ-07 | Does a technician's Assets tab show "assigned only" assets, or all assets with a read-only view? | Assigned only (matches sync scope in CMD §3) | |
| SHL-OQ-08 | Privacy page URL and owner for the link-shell footer. | Static page on the product domain, owned by the founder | Answered 2026-10-29 by privacy-terms-and-data-lifecycle LGL-008: the footer links the organization's recipient privacy notice LGL-S06 |
| SHL-OQ-09 | Should switching organization keep a per-organization local database (fast switch) or wipe and resync? | Wipe and resync (SHL-024); revisit if switches are common | |
| SHL-OQ-10 | Should the Scan dock also appear on the Assets tab? | No in Wave 7 (only HOM-S02 and SA-S01, UX review rec. 9). Revisit with field feedback | |

## 9. Traceability

Requirements SHL-001…057 each map to at least one test in SHT-001…068 (SHL-051…054 by SHT-057…060; Wave 7: SHL-004 by SHT-005, SHT-061, SHT-062; SHL-025 by SHT-026, SHT-063; SHL-055 by SHT-064, SHT-067, SHT-068; SHL-056 by SHT-065; SHL-057 by SHT-066) (§7 "Proves" column). Every test proves at least one requirement. Screens SHL-S01…S14 appear in §6.3 (as regions or elements), §6.4, §6.6, §6.7 and §6.8. No requirement is verified by design review only; layout details of §6.2 wireframes are checked by SHT-055 (visual).
