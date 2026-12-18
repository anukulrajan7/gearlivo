# App shell — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-12). Its ADRs are Accepted (0006, 0007, 0008, 0015, 0016).
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 1 and 9): bottom Scan button slot (SHL-004), compact offline banner on mobile (SHL-025), open-on-phone link and web handover route (SHL-055…057, SHL-S14). Also 2026-10-29 (Wave 7 integration): the link-shell footer of SHL-036 now names its privacy target (LGL-S06, LGL-008) and its badge rules (secure-links LNK-051, LNK-052). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones carry a tag `v1` or `v1.x`.
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SHC-01…SHC-10 and the mobile rows SHL-C1…SHL-C10 (founder decisions H-31 and H-33, and the founder rulings of 2026-10-30, notably ruling 1 on the Scan button). Changed requirements are marked "(amended 2026-10-30, design)"; new requirements SHL-058…SHL-067 carry a tag `v1` or `v1.x`; new tests are SHT-069…SHT-083; the new screen is SHL-S15. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01, new SHL-069 (a reserved slot above the top bar for `SupportSessionBar`, DS-081; test SHT-085; SHL-OQ-14 decided in the next Amended line); [integration queue](../INTEGRATION-QUEUE.md) rows 105 (app-shell part: the payments-and-tax-invoices Finance and Settings entries), 110 (no stale "(default, pending D-n)" tag was left in this file) and 113 (web route `/actions/:actionId/return` for the counter return GP-S14, SHL-068, SHT-084); a route and guard table (§6.1.1); the More, org-switcher and link-shell slot wording checked against design-system; Wave 7 org switcher marked v1.x (D-5, H-31). Changed text is marked "(amended 2026-12-01, integration)". No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01, founder decision on SHL-OQ-14 (accepted default): new SHL-070 (web Settings → Plan and billing, `/settings/plan`, owner only) and SHL-071 (mobile v1: no new More row; Help and support and Service status behind the Help row; About this app at the end of This phone; More → Plan is v1.x); new tests SHT-086 and SHT-087; route row in §6.1.1; SHL-S15 content priority 6. Changed text is marked "(amended 2026-12-01, integration)". No new command, error code or permission key. Status stays Draft.
- **Amended (spike):** 2026-12-03, founder "yes to all" on the walking-skeleton changes: SHL-032 and the SHL-S11 states-matrix cells now delete the whole local database (with `-wal`, `-shm` and OPFS files) at sign-out and end the server session (CMD-029, CMD-056; offline branch pending CMD-OQ-09).
- **PRD IDs owned:** none
- **PRD IDs contributed:** §3.1 (information architecture: navigation, role-based views); FND-05 (the search entry point only; behaviour is owned by `search-and-history`)
- **§5.2 scenarios tested:** none directly. SHT-017 and SHT-018 support "Offline handover submitted twice" and "Vendor link forwarded" by guaranteeing the shell never submits or consumes anything on its own.
- **Research:** [`docs/research/app-shell.md`](../../research/app-shell.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0007 clients and SDK](../../architecture/adr/0007-clients-and-sdk.md) · [0008 realtime and Valkey](../../architecture/adr/0008-realtime-and-valkey.md) · [0015 UI stack and tokens](../../architecture/adr/0015-ui-stack-and-tokens.md) (Accepted) · [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (Accepted)
- **Depends on specs:** [design-system](../design-system/spec.md), [commands-and-sync](../commands-and-sync/spec.md)
- **Platforms:** Mobile (RN CLI) / Web admin / External link page
- **Prefixes:** requirements `SHL-` · tests `SHT-` · screens `SHL-S` · open questions `SHL-OQ-` · copy namespace `shl.`
- **Design system version:** design-system spec, Draft (Wave 1, written in parallel). This spec uses composites by their [_vocabulary.md](../_vocabulary.md) names only.

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; propose them in §5.z.

## 1. Job to be done

Everyone who uses Gearlivo starts in the shell, so it must answer four things in one second: where am I (which organization, which place), what can I do here (my role), can I trust what I see (online, offline, queued), and how do I get to the thing I need.
- A warehouse lead opens the app in a basement with no signal and still sees Today with the next job, a clear "Offline" banner, and a full-width Scan button.
- An owner on a laptop moves between Rentals, Customers and Finance from the sidebar, and presses ⌘K to find a serial.
- A technician sees only the tabs they can read. They get Today and More, with no Due tab, and no dead ends.
- A recipient who taps a link sees a tiny page with the operator's name, one purpose, and nothing else.

"Done" means every screen of every other spec lives in one predictable frame, and the frame never lies about connection, session or permission.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Mobile bottom-tab frame (Today, Due, More), stacks, the Today Scan button, the Due header scan entry, More tab | What Home shows per role → `home-and-reports` |
| Deep and universal links `/q/<public_code>` (routing only) | The public report page behind `/q/<code>` in a browser → `service-and-replacement` |
| Web sidebar, top bar, breadcrumbs, responsive collapse, user menu | ⌘K search behaviour, results, history → `search-and-history` |
| External link shell (frame, security headers, bundle budget, 4 states) | Link issuing, token consumption, OTP rules, expiry → `secure-links`; link page contents → each owning feature spec |
| Global states: offline, re-auth, update-required, held commands, 403/404, error boundary, presence | The outbox screen and rules for queue, retry, discard → [commands-and-sync](../commands-and-sync/spec.md) (`CMD-`); the Uploads screen → [evidence-video-ai](../evidence-video-ai/spec.md) §6 |
| Org switcher (one active org at a time) | Memberships, invites, role matrix, profile and session list → `workspace-and-team` |
| i18n plumbing: locale resolution (English and Hindi at launch on field and link screens), org timezone and INR providers, namespace loading, the logo placements of the web frame, launcher and splash | Copy of other specs (each has its own namespace); the i18n decision → ADR-0016 |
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

**Mobile bottom tabs, v1** (a tab is shown only when the role has read scope for its primary resource; Today and More always) (amended 2026-10-30, design):

| Tab | Gate | owner | operations | warehouse | technician |
|---|---|---|---|---|---|
| Today | always | ● | ● | ● | ● |
| Due | `rental.read` | ● | ● | ○ (read-only) | — |
| More | always | ● | ● | ● | ● |
| **Tab count** | | 3 | 3 | 3 | **2** |

Today is the job runner: the next job, my jobs, things to fix, approvals for those who may approve (home-and-reports HOM-C1), and the Scan button. Due is the read-only due and overdue list (rental-golden-path GP-S06). The Assets, Rentals and Actions tabs move to v1.x (field work only in v1); their gates stay `asset.read`, `rental.read` and `action.read`, and where they sit next to Due is decided when each ships (SHL-OQ-11).

On mobile, no role sees a "create rental" or "reserve" entry (H-10).

**More tab items:**

| Item | Gate | owner | operations | warehouse | technician |
|---|---|---|---|---|---|
| Waiting to send (CMD-S02, with its Uploads section) | always | ● | ● | ● | ● |
| This phone (SHL-S15) | always | ● | ● | ● | ● |
| Customers (v1.x on mobile, after This phone) | `customer.read` | ● | ● | — | — |
| Vendors (v1.x on mobile) | `vendor.read` | ● | ● | — | — |
| Settings (v1.x on mobile) | `org.settings.manage` | ● | — | — | — |
| Profile and language (Profile & sessions of workspace-and-team, with the language switch) | always | ● | ● | ● | ● |
| Help (`HelpLink`) | always | ● | ● | ● | ● |
| Org switcher (v1.x) | ≥ 2 memberships | ● | ● | ● | ● |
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

Sidebar groups (SHL-012): Home · Assets, Rentals, Actions · Customers, Vendors, Finance, Reports · Settings pinned at the bottom with the Help link under it. There are no group headings, and a group with no visible item collapses with its spacing, so a warehouse user sees a short, calm sidebar. Until activation (ONB-004) a "Continue setup · n of 8" row sits above Home (SHL-064).

Web top bar and user menu are the same for all roles (search, sync indicator, user menu; the breadcrumb is the first line of the page header, not part of the top bar). A hidden entry is a UX choice; every route is also guarded (SHL-018) and every read and write is re-checked by sync rules and `can()` (ADR-0006).

## 4. Requirements (EARS)

### 4.1 Mobile navigation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-001 | The mobile app shall present React Navigation bottom tabs in the order Today, Due, More, each with its own native stack. The Assets, Rentals and Actions tabs move to v1.x (SHL-OQ-11). The Home slot is labelled "Today" on mobile (SHL-021). (amended 2026-10-30, design) | ubiquitous | §3.1 | v1 |
| SHL-002 | Where the role has no read scope (`useCan`) for a tab's primary resource (Due: `rental.read`), the mobile app shall hide that tab, and shall show Today and More to every role. (amended 2026-10-30, design) | optional | §3.1, H-9 | v1 |
| SHL-003 | If a user reaches a route outside their read scope (stale navigation state, deep link or notification of a role change), then the app shall show SHL-S09 in the 403 variant and shall not render any part of the destination. | unwanted | §3.1 | v1 |
| SHL-004 | On the Today tab the mobile app shall show a full-width Scan button ("Scan a laptop", at least 56dp high, icon and text) in the thumb zone directly above the tab bar, as the screen's single ink **primary** action (DS-027): Today has no `PrimaryActionBar`, and the Start buttons in its Next job card are secondary (founder ruling 1). It opens the `ScanSheet` in lookup mode (`single`) with the manual serial entry alternative, hides while the on-screen keyboard is open, and works offline. On the Due tab the app shall show a Scan control in the tab header that opens the same `ScanSheet`. The shell's `ScanDock` slot has two appearances: primary on Today only, and secondary on any other screen that mounts it (none in v1), so no screen has two ink primaries. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | §3.4 | v1 |
| SHL-005 | When a user switches tabs, the app shall preserve each tab's stack and scroll position, and when the user taps the active tab it shall pop that stack to its root. | event | §3.1 | v1 |
| SHL-006 | When the app is installed and the user opens `https://<domain>/q/<public_code>`, the OS shall open the staff app through iOS Universal Links and Android App Links, and the app shall resolve the code to the asset detail screen. | event | H-12 | v1 |
| SHL-007 | The app shall resolve `<public_code>` only against the active organization's local replica, and if no match is found, shall show SHL-S13 "not found" with no hint about other organizations or whether the code exists. | ubiquitous | H-12, §5.1 #10 | v1 |
| SHL-008 | When a link or QR opens while the user is signed out, the app shall keep the target, run sign-in, and then continue to the target. | event | H-12 | v1 |
| SHL-009 | When `/q/<public_code>` is opened in a browser without the app, the web host shall serve the public report page owned by `service-and-replacement`, and the shell shall only route to it. | event | H-12 | v1.x |
| SHL-010 | The More tab shall list, in this order and gated per §3.1: Waiting to send (the outbox of CMD-S02, with its Uploads section), This phone (SHL-S15), Profile and language, Help, Org switcher (v1.x, only with ≥ 2 memberships) and Sign out. Customers, Vendors and Settings are not on mobile in v1; when they ship (v1.x) they sit after This phone. (amended 2026-10-30, design) | ubiquitous | §3.1 | v1 |
| SHL-011 | While unsynced or held commands exist, the More tab icon and its "Waiting to send" row shall show the count as text, and the tab's accessibility label shall include it. This badge shall be the only badge in the tab bar. (amended 2026-10-30, design) | state | §3.4 | v1 |

### 4.2 Web navigation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-012 | The web admin shall render a shadcn Sidebar with the items Home, Assets, Rentals, Actions, Customers, Vendors, Finance, Reports, Settings in that order, hiding each item whose gate in §3.1 fails. The items are grouped visually by spacing and a hairline, without group headings: Home · Assets, Rentals, Actions · Customers, Vendors, Finance, Reports · Settings pinned at the bottom, with a Help link (`HelpLink`) under Settings; a group with no visible item collapses with its spacing. Finance lists money that moves; the rules live in Settings, so price policies are at Settings → Rates and deposits (`/settings/rates`, SHL-067). (amended 2026-10-30, design) | ubiquitous | §3.1 | v1 |
| SHL-013 | The web top bar shall contain, in order, the sidebar trigger, a wide global search field ("Search or scan a serial…" with the ⌘K / Ctrl+K hint, 480 px at most; it is a button that opens the search dialog, behaviour owned by `search-and-history`), the sync indicator and the user menu. It shall have no "New" button: each page has its own primary action, and creating from anywhere is in the ⌘K palette. The top bar is the same on every page. (amended 2026-10-30, design) The wide search button and its ⌘K hint are v1.x, and so is the search field in the order above (amended 2026-12-01, review; founder: v1 search is the list searches, SRH-OQ-11); in v1 the top bar holds the sidebar trigger, the sync indicator and the user menu. | ubiquitous | FND-05 | v1 (search button v1.x) |
| SHL-014 | The web admin shall show breadcrumbs on every route below Home, as the first line of the page header (`RecordHeader.Breadcrumb`, DS-069) and no longer in the top bar, built from the route tree. The last crumb is the current page and is not a link. (amended 2026-10-30, design) | ubiquitous | §3.1 | v1 |
| SHL-015 | While the viewport is ≥ lg (1024px), the sidebar shall be expanded at 240 px; between md and lg it shall collapse to a 56 px icon rail in which every item has an accessible name and a visible tooltip (never a tooltip alone); below md it shall become an off-canvas drawer opened from the top bar. From `2xl` (1536px) the content shall be centred at 1440 px (DS-012). (amended 2026-10-30, design) | state | §3.1 | v1 |
| SHL-016 | The shell shall contain no notification bell, inbox, chat, mention or activity-feed element on any platform. | ubiquitous | guardrails §2 | v1 |
| SHL-017 | Rental creation and reservation routes shall exist only in the web admin, and the mobile app shall expose no entry to them. | ubiquitous | H-10 | v1 |
| SHL-018 | When a web route is entered, its `beforeLoad` guard shall check the route's permission with `can()` and, on denial, render SHL-S09 in the 403 variant. The guard is UX only; the server remains the authority. | event | ADR-0006 | v1 |
| SHL-019 | If a URL matches no route, or names a record not present in the user's local replica, then the app shall render the same SHL-S09 404 variant for both cases. | unwanted | §5.1 #10 | v1 |
| SHL-020 | The web user menu shall offer Profile & sessions, Unsynced changes, Org switcher (only with ≥ 2 memberships; v1.x with SHL-022, D-5, H-31) and Sign out. (amended 2026-12-01, integration) | ubiquitous | §3.1 | v1 |
| SHL-021 | The Home route (`/` on web, the Today tab on mobile) shall mount a slot whose content is chosen by `home-and-reports` from the user's permissions, and the shell shall not contain role-specific Home content. (amended 2026-10-30, design) | ubiquitous | §3.1 | v1 |

### 4.3 Organization context

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-022 | Where the user has ≥ 2 organization memberships, the shell shall show the active organization name and an org switcher, and shall keep exactly one organization active at a time. | optional | H-22 | v1.x |
| SHL-023 | When the user switches organization, the app shall run `org.switch` online-only, and if unsynced commands exist for the current organization, shall block the switch with `ORG_SWITCH_BLOCKED` and offer "Sync now". | event | H-22, CMD-031 | v1.x |
| SHL-024 | When `org.switch` succeeds, the SDK shall disconnect, delete the previous organization's local database, cached query results and route state, reconnect with a token for the new organization, and reset navigation to Home, so that no row of the previous organization remains on the device. | event | CMD-027, §9.2 | v1.x |

### 4.4 Global states

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-025 | While the device is offline, the shell shall show the `OfflineBanner` with the copy in [CMD §6](../commands-and-sync/spec.md#6-uiux) below the header on every authenticated screen, non-blocking, and shall announce changes in a polite live region. On mobile the banner shall use the `compact` variant (DS-056): the short message `common.offline.bannerCompact` ("Offline. Scans and handovers save on this phone.") of at most two lines at 360dp in every shipped locale, and a "What works?" toggle that lists what works offline and what needs connection (`common.offline.whatWorksBody`). The web banner is unchanged. The shell has one global banner slot below the header and shows at most one message in it, by priority: update required, then re-auth, then offline, then held commands (SHL-028); a lower message waits until the higher one clears and is never stacked under it. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | §3.4, CMD-005 | v1 |
| SHL-026 | The shell shall show a sync indicator with exactly one state, each with an icon and text, and the indicator shall open the Unsynced changes screen (on mobile, Waiting to send, CMD-S02). The web states are Synced, Syncing, Offline, "N unsynced" and "Sync paused: sign in". On mobile the indicator is a pill-sized control (a `StatusChip` stamp, DS-064) in the Today header and in every flow header, with the states All synced, Sending N…, N waiting, N not accepted (it wins over the others) and Sign in to send; offline with nothing waiting shows Offline (SHL-OQ-13). (amended 2026-10-30, design) | ubiquitous | §3.4, CMD-014 | v1 |
| SHL-027 | If the session expires (`UNAUTHENTICATED`), then the shell shall show the re-auth sheet with the email locked to the current user and an `OtpStep`, shall keep the command queue untouched (CMD-019), and, if the user dismisses it, shall continue read-only with the indicator "Sync paused: sign in". | unwanted | CMD-019 | v1 |
| SHL-028 | If a different user signs in on a device holding another user's queued commands, then the shell shall show the count of held commands only (no content, no actor name), shall state that they upload when the original user signs in, and shall offer discard only to the owner, inside Unsynced changes (CMD-020). | unwanted | CMD-020 | v1.x |
| SHL-029 | If any command or sync call returns `UNSUPPORTED_VERSION`, then the mobile app shall show the update-required screen with a store link and the retained unsynced count, and the web admin shall show a reload prompt; neither shall drop the queue (CMD-024). | unwanted | CMD-024 | v1 |
| SHL-030 | The 403 and 404 screens shall use the same layout, a neutral message, no record type, no identifier and no mention of whether a record exists elsewhere. | ubiquitous | §5.1 #10 | v1 |
| SHL-031 | If a render error occurs, then a root and a per-route error boundary shall show an `ErrorState` with "Try again", "Go to Home" and a copyable reference ID, and shall show no stack trace, query text or personal data. | unwanted | §9.4 | v1 |
| SHL-032 | The shell shall place "Sign out" in More (mobile) and the user menu (web); when unsynced commands exist it shall open the CMD-029 dialog, and otherwise it shall sign out after one confirmation and delete the whole local database (with its `-wal`, `-shm` and OPFS files) and the secure-storage session (CMD-029, CMD-055; amended 2026-12-03, founder, walking-skeleton spike). | event | CMD-029 | v1 |
| SHL-033 | Where a record detail screen is open, the shell shall show ephemeral presence ("Ravi is viewing"; up to 2 names then "+n") only for other users who can read that record, with no text input, no reply and no history. | optional | ARCH §6.3 | v1.x |
| SHL-034 | The presence channel shall be a WebSocket carrying no database data; entries shall expire within 30 seconds, shall never be written to PostgreSQL, and if the channel or Valkey is down, the shell shall hide presence without an error. | unwanted | ADR-0008 | v1.x |

### 4.5 External link shell

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-035 | The external link shell shall be a separate entry bundle with no SDK sync, no local database and no admin code, and the CI build shall fail if its JavaScript exceeds 150 KB gzipped. | ubiquitous | ADR-0007 | v1 |
| SHL-036 | The link shell header shall show only the operator's organization name, a purpose title and the language switch (`LocaleSwitcher`, English and हिन्दी), with no navigation and no product logo; the footer shall show a privacy link and "Powered by Gearlivo". The privacy link opens that organization's recipient privacy notice (LGL-S06, `/privacy/org/:orgRef`, LGL-008). The badge follows secure-links LNK-051 and LNK-052 (plain link to the site with the org's referral code where one exists; always on vendor links; removable on customer links only with `badge_removal`). (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | ubiquitous | §3.1, BIZ-31 | v1 |
| SHL-037 | The link shell shall send `X-Robots-Tag: noindex` and a robots meta tag, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a strict Content-Security-Policy, and shall load no third-party script, font or analytics. | ubiquitous | §9.3 | v1 |
| SHL-038 | The link shell shall render exactly four states: valid, OTP step-up (`OtpStep`), invalid, done. The invalid state shall be the same neutral page for expired, revoked, used and unknown links, and shall not show the organization name. | ubiquitous | §5.1 #10 | v1 |
| SHL-039 | When the link shell is requested with GET, the server shall return static markup with no token-dependent data and shall not consume or count the token; token resolution happens only through `link.resolve` from the page script (rules owned by `secure-links`). | event | §5.2 | v1 |
| SHL-040 | If the link shell has no connection, then it shall show "No connection" with a retry control and shall not queue or retry any action by itself. | unwanted | §3.4 | v1 |

### 4.6 Internationalization plumbing

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-041 | The shell shall resolve the locale as user preference, then organization default (`en-IN`), then `en`. The link shell shall use the recipient's preferred language if one is set, otherwise the organization default, and the recipient can change it with the language switch in the link header (SHL-036). (amended 2026-10-30, design) | ubiquitous | H-8, H-33 #3 | v1 |
| SHL-042 | The shell shall provide an organization timezone provider and an INR formatter provider (integer paise, `en-IN` grouping) that the `OrgDate` and `MoneyAmount` composites consume, and screens shall not format dates or money themselves. | ubiquitous | §10 vocabulary | v1 |
| SHL-043 | The shell shall load string namespaces per route: `shl` at startup and each feature namespace when its route is entered, and if a key is missing in the active locale it shall fall back to `en` and report the key to telemetry. | ubiquitous | H-8 | v1 |
| SHL-044 | The CI shall fail when a `shl.*` key used in code is absent from `en` or any shipped locale file. | ubiquitous | H-8 | v1 |

### 4.7 Accessibility and first run

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SHL-045 | The web admin shall make "Skip to main content" the first focusable element on every route. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-046 | The web admin shall expose the landmarks banner (top bar), navigation named "Primary", navigation named "Breadcrumb" (inside the page header), search, and a single main; the link shell shall expose banner, main and contentinfo. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-047 | When the route changes, the web admin shall update `document.title`, move focus to the main heading, and announce the new page in a polite live region; on mobile the app shall move accessibility focus to the screen header. | event | WCAG 2.1 AA | v1 |
| SHL-048 | Each mobile tab shall have `accessibilityRole="tab"`, a label of the form "Today, tab 1 of 3", a selected state, a visible text label, and a touch target ≥ 48dp; the label shall use the real tab count for the role. (amended 2026-10-30, design) | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-049 | The shell shall respect reduced-motion settings, shall remain usable at 200% text size without clipping, and shall never show navigation state by colour alone. | ubiquitous | WCAG 2.1 AA | v1 |
| SHL-050 | While the first sync has not completed, the shell shall show a `LoadingSkeleton` with "Setting up your workspace…" (on mobile, "Getting your jobs ready · n of N"), shall keep navigation usable, and shall show `ErrorState` with "Try again" if the first sync fails. When the first full checkpoint is reached, Today shall show "Ready to work offline" once, inline; before that checkpoint the app shall make no offline promise. (amended 2026-10-30, design) | state | §3.4, HOM-029 | v1 |
| SHL-051 | The Uploads screen (evidence-video-ai EVD-S03) shall be reached from the **"Uploads" section of Waiting to send** (the Unsynced changes screen, CMD-S02). There is no separate Uploads row in the mobile More tab (SHL-010), and no separate Uploads screen or route in the shell. The user menu on web keeps only Unsynced changes (SHL-020), which also reaches Uploads. (amended 2026-10-30, design) | ubiquitous | §3.1, EVD-S03 | v1 |
| SHL-052 | While the Today, Assets or Actions tab is visible, the mobile app shall show a **Search icon** (with the accessible label `shl.header.search`) in that tab's header, beside the header Scan control where the tab has one (Today's scan is the full-width button of SHL-004, not a header control), which opens the mobile search screen of [search-and-history](../search-and-history/spec.md). The icon shall be at least 44 px, shall work offline against the local index, and shall not appear on More or on stack screens. (amended 2026-10-30, design; amended 2026-12-01, integration) | state | §3.4, SRH | v1.x |
| SHL-053 | The external link bundle (SHL-035) shall load exactly these copy namespaces: `lnk.`, `exn.link.` (extensions link strings), `shl.link.` and `common.`, plus namespaces listed by the secure-links spec (LNK-050). It shall not load the staff `exn.` strings or any other namespace, and the 150 KB budget includes the `exn.link.` strings. | ubiquitous | SHL-035, SHL-038 | v1 |
| SHL-054 | The language picker (in Profile & sessions, owned by workspace-and-team WSP) shall offer all seven locales (H-24): English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, मराठी, বাংলা, each in its own script, and the shell locale resolver (SHL-041) shall accept `en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`. A locale with AI status `below_threshold` still loads the UI. At launch only English and हिन्दी are offered, on field screens and link pages (SHL-059); the other five follow as each ships. (amended 2026-10-30, design) | ubiquitous | H-24 | v1.x |
| SHL-055 | When the app is installed and the user opens `https://<domain>/open/action/<actionId>` (the QR of "Use my phone" in GP-S12), the OS shall open the staff app through iOS Universal Links and Android App Links. If the user is signed out, the app shall keep the target, sign in, and continue (SHL-008). It shall resolve the id only against the active organization's local replica and open the action (SA-S02), and for an `executing` DELIVER open the handover stepper (GP-S07) on its first incomplete step (GP-044, GP-065). If the id is not found or not in the user's scope, it shall show SHL-S14's neutral message, identical for both cases and with no hint about other organizations or whether the id exists (SHL-007, SHL-030). The link carries no token and grants nothing: it is navigation only, and every command is still checked by `can()` on the server. `v1`. | event | H-12, §5.1 #10 | v1 |
| SHL-056 | The web admin shall register the route `/actions/:actionId/handover` for the counter handover (GP-S12). Its `beforeLoad` guard shall require `action.read` and `handover.scanOut` and, on denial, render SHL-S09 in the 403 variant (SHL-018). Its breadcrumb shall read Home > Actions > {action} > Hand over. SHL-017 is unchanged: no web or mobile route creates or reserves a rental other than the web wizard. `v1`. | ubiquitous | §3.1, H-10 | v1 |
| SHL-057 | When `/open/action/<actionId>` is opened in a browser without the app, or on a desktop, the web host shall serve a static neutral page "Open this in the Gearlivo app" with store links and "Sign in on the web", showing no organization name, no action data and no hint that the id exists. The page shall send `X-Robots-Tag: noindex` and `Cache-Control: no-store`, and load no third-party script or font (SHL-037). `v1`. | event | §5.1 #10 | v1 |

### 4.8 Design additions (2026-10-30)

Source: [spec-change-list](../../design/spec-change-list.md) rows SHC-04…SHC-07, SHC-10 and SHL-C5…SHL-C10; layout and look in [web-ia-and-layouts](../../design/web-ia-and-layouts.md) and [mobile-ia-and-patterns](../../design/mobile-ia-and-patterns.md).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| SHL-058 | While a field flow is open (GP-S07, GP-S08, GP-S09, GP-S13, EVD-S01 or the `ScanSheet`), the mobile app shall hide the tab bar, and the flow header shall show a back control, "Step n of N", the sync indicator (SHL-026) and the help control (SHL-061). Back shall never discard saved work (GP-044). `v1`. | state | §3.1 | v1 |
| SHL-059 | The field app shall launch with the locales `en-IN` and `hi-IN`, the secure-link pages with `en-IN` and `hi-IN`, and the office web screens with `en-IN` (H-33 #3). The sign-in screen and Profile shall offer a language switch (English · हिन्दी, each in its own script), and the default shall be Hindi when the device language is Hindi and English otherwise. The other five locales of SHL-054 follow in v1.x. `v1`. | ubiquitous | H-24, H-33 #3 | v1 |
| SHL-060 | The mobile app shall provide the screen "This phone" (SHL-S15) from More, with: scan sounds on or off, vibration on or off, "Upload on Wi-Fi only" (EVD-021), the storage used by evidence, and the status "Ready to work offline" (SHL-050). Scan sounds shall be switchable (DS-025) and shall follow the phone's silent mode. `v1`. | ubiquitous | DS-025, EVD-021 | v1 |
| SHL-061 | Every field flow header shall carry a fixed help control "?" of at least 48dp at the top right that opens a card with a picture and text for the current step. It shall never be needed to finish a step and shall not replace any step control. The card content is owned by the flow's spec. `v1`. | ubiquitous | H-33 | v1 |
| SHL-062 | The Android launcher icon shall be the adaptive icon built from `docs/brand/app-icon-background.svg`, `app-icon-foreground.svg` and `app-icon-monochrome.svg` (themed icon on Android 13+). The splash shall show the static stacked lockup (the `-dark` artwork in the dark theme) while the local database opens. The app chrome shall carry no logo: headers show the screen title. The sign-in lockup is set by workspace-and-team. `v1`. | ubiquitous | H-33 #1 | v1 |
| SHL-063 | The web admin shall support this keyboard model: ⌘K / Ctrl+K opens search and commands; `/` focuses the list's own search box on list pages; `g` then `h`, `a`, `r`, `t`, `c` or `f` goes to Home, Assets, Rentals, Actions, Customers or Finance when that item is in the user's sidebar; ↑ ↓ and Enter move between table rows and open one; ⌘Enter / Ctrl+Enter runs the primary action of the open dialog, form or flow step; Esc closes an overlay and never cancels a flow; `?` opens the shortcut list. There shall be no single-letter command shortcut. Keystrokes arriving less than 30 ms apart are a scanner burst, not shortcuts. When a burst ending in Enter arrives while focus is not in a text field, the app shall open the scanned asset through the same lookup as the search dialog's scan result (CAT-S07, local replica only, SHL-007); inside a flow the burst goes to that flow's `ScanField`. `v1.x` (tag kept consistent with SHL-013, amended 2026-12-01, review). | event | FND-05, DS-036 | v1.x |
| SHL-064 | Until the organization is activated (ONB-004), the web sidebar shall show a quiet row "Continue setup · {done} of {total}" above Home that opens the setup checklist (`/welcome`, ONB-S01). The row carries no badge and disappears at activation. `v1`. | state | ONB-062 | v1 |
| SHL-065 | The web frame shall place the logo as set by DS-073: the Finder-G horizontal lockup 20 px high in the 56 px header row when the sidebar is expanded, the mark alone at 24 px in the icon rail and the narrow top bar, the ink artwork on light and the `-dark` artwork in the dark theme; the organization name sits below the lockup. `v1`. | ubiquitous | H-33 #1 | v1 |
| SHL-066 | When the route changes on web, the frame (sidebar and top bar) shall stay and only the main content shall be replaced. Every detail page shall use the standard page header of `RecordHeader` (breadcrumb, mono ID and title, one solid stamp, meta line, proof line, actions; DS-069). `v1`. | event | §3.1 | v1 |
| SHL-067 | The web admin shall register the route `/settings/rates` (price policies, rental-finance RF-063) under Settings → Rates and deposits. Its `beforeLoad` guard shall require `pricePolicy.manage` and, on denial, render SHL-S09 in the 403 variant (SHL-018). The Finance item shall not list price policies. The guard checks only the permission: who holds it (the owner always; operations only while the org setting "Operations can set rates" is on, workspace-and-team WSP-064/065) comes from `can()`, never from a role name. (amended 2026-12-01, founder #65) `v1`. | ubiquitous | RF-063 | v1 |

### 4.9 Integration additions (2026-12-01)

Source: [integration queue](../INTEGRATION-QUEUE.md) row 113 and [rental-golden-path](../rental-golden-path/spec.md) §5.z ask 19.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| SHL-068 | The web admin shall register the route `/actions/:actionId/return` for the counter return (rental-golden-path GP-S14), the twin of SHL-056. Its `beforeLoad` guard shall require `action.read` and `return.scanIn` and, on denial, render SHL-S09 in the 403 variant (SHL-018); an action id that is not in the user's local replica renders the 404 variant (SHL-019). Its breadcrumb shall read Home > Actions > {action} > Receive return. The guard is UX only: every return command is still checked by `can()` on the server, and the route grants nothing. SHL-017 is unchanged. `v1`. (amended 2026-12-01, integration) | ubiquitous | §3.1, HND-04 | v1 |
| SHL-069 | The web frame and the mobile header shall reserve one slot above the top bar for `SupportSessionBar` (design-system DS-081, platform-admin-and-support ADM-026), outside the scroll container, so the bar never scrolls out of view while a support grant is active. The slot is empty and takes no height when there is no active grant. The shell hosts the slot only; the bar's content, state and actions belong to DS-081 and ADM, and its presence changes no route, tab or permission. SHL-OQ-14 covers the other Wave 7 entries (decided 2026-12-01: SHL-070, SHL-071). `v1`. (amended 2026-12-01, integration) | ubiquitous | BIZ-21 | v1 |
| SHL-070 | The web admin shall register the route `/settings/plan` (and its children `/settings/plan/choose`, `/settings/plan/orders/:orderId`, `/settings/plan/add-ons`, `/settings/plan/usage`) under Settings → Plan and billing, with a `beforeLoad` guard that admits the `owner` role only and answers every other role with the 404 variant of SHL-S09 (SHL-019), because the entry is hidden from them. The screens belong to plans-and-subscription (SUB-S01…S05); the shell registers the route, its breadcrumb and the sidebar entry under Settings. The `PlanBanner` host shall render above the page content on office routes and shall never render on a field flow (handover, return, scan, inspection; DS-052). (amended 2026-12-01, integration; founder-accepted) | ubiquitous | BIZ-09, BIZ-10 | v1 |
| SHL-071 | On mobile in v1 the More tab shall gain no new row for Wave 7 (SHL-010 stays as listed): the Help row shall open a screen that lists "Help and support" and "Service status" (the status page opens in the browser, platform-operations-and-trust OPS-S02), and "About this app" (mobile-release-and-versioning REL-S02) shall be the last row of This phone (SHL-S15). A More → Plan row (owner, read-only) is v1.x. (amended 2026-12-01, integration; founder-accepted) | ubiquitous | §3.1, BIZ-22 | v1 |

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
| Design (2026-10-30) | **No new command, error code or permission key.** New route (not a command): `/settings/rates` (SHL-067, guard `pricePolicy.manage`, owned by rental-finance RF-063). New screen SHL-S15 (This phone). New copy keys: `shl.tab.today`, `shl.tab.due`, `shl.pill.*`, `shl.phone.*`, `shl.help.*`, `shl.focus.*`, `shl.more.waiting`, `shl.more.thisPhone`, `shl.more.profileLanguage`, `shl.more.help`, `shl.nav.setup`, `shl.nav.help`, `shl.nav.shortcuts`, `shl.search.placeholder`, `shl.firstSync.progress`, `shl.firstSync.ready`, `shl.locale.*`. Association files unchanged |
| Integration (2026-12-01) | **No new command, error code or permission key.** New route (not a command): `/actions/:actionId/return` (SHL-068, GP-S14; guard `action.read` and `return.scanIn`, both already in the workspace-and-team matrix). The route and guard table of §6.1.1 lists the payments-and-tax-invoices entries `/finance/tax-invoices` (PTI-S05), Finance → Export for accounting (PTI-S09, a dialog) and `/settings/tax` (PTI-S07); their guards and keys are owned by that spec. No new copy key: the "Receive return" crumb comes from the route's `staticData.crumb` with the rental-golden-path string. Association files unchanged |

### 5.y Design-system requests

| Request | Reason |
|---|---|
| `RecordHeader` slots `.Presence`, `.Breadcrumb` and `.Proof` | SHL-033, SHL-014, SHL-066. **Provided by DS-069** (slots, not a new composite) |
| `LocaleSwitcher` for link pages and the field app | SHL-036, SHL-059. **Provided by design-system E.8** (platforms L and M added, tag `v1` there) |
| `HelpLink` | SHL-012 (sidebar) and the More row Help (SHL-010). Queued in PLAN §3 for a DS row; the shell uses it as already named by platform-admin-and-support. **Provided by DS-082** (design-system, 2026-12-01) (amended 2026-12-01, integration) |
| `ScanDock` appearance | SHL-004: primary on Today only, secondary elsewhere. A shell layout slot, so no DS composite change |
| Mobile sync indicator | SHL-026: drawn as a `StatusChip` stamp (4 px radius, no pill shape, DS-064) with the states All synced, Sending N…, N waiting, N not accepted, Sign in to send, Offline. **Open (checked 2026-12-01):** DS `StatusChip` describes one command's four statuses (`pending`, `queued`, `synced`, `rejected`); it needs a variant for the device-wide summary with a count, or this indicator stays a shell element styled as a stamp from tokens. Recorded as design-system DS-OQ-17 with a proposed default (a `summary` variant of `StatusChip`) (amended 2026-12-01, integration) |
| `OfflineBanner` placement guidance: sticky below header on both platforms | SHL-025 |
| Global banner slot messages other than offline (update required on web, re-auth, held commands; SHL-025, SHL-S08) | **Open (checked 2026-12-01):** DS `OfflineBanner` has the variants `app`, `inline` and `compact` only. Needs a neutral variant for the other messages of the one slot, or a DS rule that the shell uses `Alert` with tokens for them. Recorded as design-system DS-OQ-18 with a proposed default (the shell uses `Alert`) (amended 2026-12-01, integration) |
| Mobile tab bar and header scan control: confirm a DS-owned `TabBar` token set and the RNR tabs mapping | §6.3. **Answered by design-system §2 scope (2026-12-01):** the tab bar and navigation belong to app-shell, so the tab bar is built from React Navigation and RNR primitives with tokens only (24 px icons, DS-066) (amended 2026-12-01, integration) |
| `LinkPageShell` slots `.Brand` (org name), `.Title` (purpose), `.Body`, `.Footer`, `.Neutral` (invalid page) and `.Locale` (`LocaleSwitcher`) | SHL-036, SHL-038. **Provided by design-system** (`LinkPageShell`, DS-033, DS-073); slot names aligned 2026-12-01 (amended 2026-12-01, integration) |
| Sheet/dialog patterns: re-auth sheet (RNR Sheet / shadcn Dialog) using `OtpStep`, and update-required full-screen layout using `ErrorState` | SHL-027, SHL-029 |

### 5.z Cross-spec asks

| To | Ask |
|---|---|
| `asset-catalog` | Expose `asset.public_code` as an indexed, synced column for the QR route (SHL-007). **Open:** CAT-C1 and CAT-C2 move the asset detail screen (CAT-S02) to v1.x on mobile and make the scan result the unit card (CAT-S07), while SHL-006 and SHL-S13 still resolve `/q/<code>` to the asset detail screen (SHL-OQ-12). |
| `secure-links` | Confirm GET-never-consumes with POST `link.resolve` (SHL-039), the `/l/:token` route, and the invalid-page copy `shl.link.invalid.*`. Ship the link pages in English and हिन्दी with the header language switch (SHL-036, SHL-041; secure-links LNK-C1 and SC-LNK-02 are the other side). |
| `service-and-replacement` | Own the `/q/<public_code>` public report page and its interaction with the shell host (SHL-009). |
| `workspace-and-team` | Own Profile & sessions content, `session.revoke`, the permission keys in §5.x, and the sign-in screens, including the language switch on the mobile sign-in screen and in Profile (SHL-059, WSP-C1, WSP-C3). |
| `search-and-history` | Own the ⌘K dialog opened from the top bar (SHL-013), its Recent records before typing, and the scan-burst lookup of SHL-063. |
| `home-and-reports` | Own Home content per role (SHL-021), including Today on mobile (HOM-C1) with the Next job card, whose Start buttons are secondary because the Scan button is Today's primary (SHL-004). |
| `commands-and-sync` | Register `org.switch`, `ORG_SWITCH_BLOCKED`, `NOT_FOUND` (§5.x). Confirm the Unsynced changes screen has a web route `/unsynced`. Copy CMD-C1 ("Waiting to send", "Saved on this phone", "Not accepted") and the entry points of CMD-C3 (the sync indicator and Today's Fix first row) feed SHL-010 and SHL-026. |
| `_vocabulary.md` | No new enum values. Optional: add `shl` copy namespace to the prefixes list in the spec index. |
| `onboarding-and-import` | Expose the setup progress and the activation flag (ONB-001, ONB-004) as a selector for the "Continue setup · {done} of {total}" row (SHL-064); the checklist lives at `/welcome` (ONB-062). |
| `rental-finance` | Own the page at `/settings/rates` (RF-063); the shell registers the route and its guard (SHL-067). |
| `rental-golden-path` | Ask 19 is applied: the shell registers `/actions/:actionId/return` for GP-S14 (SHL-068). GP owns the screen, its crumb string "Receive return" and the commands. (amended 2026-12-01, integration) |
| `payments-and-tax-invoices` | Its app-shell ask is applied as entries under existing items, with no new sidebar item (§6.1.1): Finance → Tax invoices (`/finance/tax-invoices`, PTI-S05), Finance → Export for accounting (PTI-S09, dialog) and Settings → Tax invoices (`/settings/tax`, PTI-S07), consistent with SHL-012 (Finance holds money that moves, Settings holds rules). PTI owns the screens, the guards and the `tax_invoicing` hiding rule (PTI-001). (amended 2026-12-01, integration) |
| `platform-admin-and-support` | Own the `HelpLink` target opened by the sidebar Help link and the More row Help. |
| `design-system` | Provide `RecordHeader.Breadcrumb` (DS-069), the logo placements (DS-073), `LocaleSwitcher` on L and M (E.8) and the `ScanDock` primary appearance rule (DS-027); the DS lint of DS-052 already keeps plan UI off the flows that SHL-058 puts in focus mode. |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and is the navigation frame that every other spec's screens plug into. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SHL-S01 | Mobile app frame (tab bar + header) | M | Root navigator | all | Scan a laptop (Today) / switch tab | App launch | SHL-001…005, 011, 025, 026, 048, 050, 052, 058, 061, 062 |
| SHL-S02 | More tab | M | Last tab, `More` stack | all | Open the chosen item | Tab bar | SHL-010, 011, 022, 051, 059, 060 |
| SHL-S03 | Web app frame (sidebar + top bar) | W | Layout route `/_app` | all | Navigate | Any admin URL | SHL-012…015, 018, 020, 045…047, 056, 063…068 |
| SHL-S04 | Org switcher (v1.x, D-5, H-31) | M, W | More → Org switcher (M); user menu (W) | all with ≥ 2 orgs | Switch organization | More, user menu, org name in header | SHL-022…024 |
| SHL-S05 | External link shell | L | `/l/:token` (link entry bundle) | recipient, vendor (not users) | Per purpose (owned elsewhere) | Emailed or shared link | SHL-035…041, 053 |
| SHL-S06 | Session-expired re-auth sheet | M, W | Overlay, any screen | all | Verify code | `UNAUTHENTICATED` | SHL-027 |
| SHL-S07 | Update required | M, W | Full-screen overlay (M); banner dialog (W) | all | Update app / Reload | `UNSUPPORTED_VERSION`, `client-config` | SHL-029 |
| SHL-S08 | Held commands notice | M, W | Banner on Home + sync indicator | all | Open Unsynced changes | Sign-in of a different user | SHL-028 |
| SHL-S09 | Not available (403 / 404) | M, W | Any unreadable or unknown route | all | Go to Home | Route guard, missing record | SHL-003, 018, 019, 030 |
| SHL-S10 | Error boundary | M, W | Root and per-route | all | Try again | Render error | SHL-031 |
| SHL-S11 | Sign-out placement and confirm | M, W | More (M); user menu (W) | all | Sign out | More, user menu | SHL-032 |
| SHL-S12 | Global status strip (offline banner, sync indicator, presence) | M, W | Below header (banner); top bar (indicator); record header (presence) | all | Open Unsynced changes | Connectivity change, record open | SHL-025, 026, 033, 034, 050 |
| SHL-S13 | QR link resolver | M, L | `/q/:public_code` | staff (M); anyone (browser) | Open asset / (browser: report page) | Universal or App Link, camera scan | SHL-006…009 |
| SHL-S14 | Action link resolver | M, L | `/open/action/:actionId` | staff (M); anyone (browser, neutral page) | Open the action | Universal or App Link from the "Use my phone" QR (GP-S12) | SHL-055, SHL-057, SHL-008 |
| SHL-S15 | This phone | M | More → This phone | all | Switch a setting | More tab | SHL-050, SHL-060 |

The Unsynced changes screen (CMD §6) and Uploads screen (EVD §6) are owned by those specs. The shell only places them (More rows, sync indicator, user menu).

#### 6.1.1 Routes and guards the shell registers (amended 2026-12-01, integration)

Every web route below Home runs the `beforeLoad` guard of SHL-018 (403 variant of SHL-S09 on denial) and the 404 rule of SHL-019 (a record not in the local replica). The guard is UX only; the server and the sync rules stay the authority. Routes of feature screens not listed here are registered by their owning spec under the sidebar item named in its §6, with the same guard pattern.

| Route | Platform | Screen (owner) | Guard | Breadcrumb | Reqs |
|---|---|---|---|---|---|
| `/` | W | Home slot (home-and-reports) | signed in | none | SHL-021 |
| `/q/:public_code` | M, L | SHL-S13 (browser: service-and-replacement) | none; resolves in the active organization's replica only | n/a | SHL-006…009 |
| `/open/action/:actionId` | M, L | SHL-S14 | none; navigation only, grants nothing | n/a | SHL-055, SHL-057 |
| `/l/:token` | L | SHL-S05 (content: owning feature spec) | none; token rules owned by secure-links | n/a | SHL-035…040 |
| `/actions/:actionId/handover` | W | GP-S12 counter handover (rental-golden-path) | `action.read` and `handover.scanOut` | Home > Actions > {action} > Hand over | SHL-056 |
| `/actions/:actionId/return` | W | GP-S14 counter return (rental-golden-path) | `action.read` and `return.scanIn` | Home > Actions > {action} > Receive return | SHL-068 |
| `/settings/rates` | W | Rates and deposits (rental-finance RF-063) | `pricePolicy.manage` | Home > Settings > Rates and deposits | SHL-067 |
| `/settings/plan`, `/settings/plan/choose`, `/settings/plan/orders/:orderId`, `/settings/plan/add-ons`, `/settings/plan/usage` | W | Plan and billing (plans-and-subscription SUB-S01…S05) | `owner` only; other roles get the 404 variant (SHL-019) | Home > Settings > Plan and billing | SHL-070 |
| `/settings/tax` | W | PTI-S07 Settings → Tax invoices (payments-and-tax-invoices) | owned by PTI (owner; hidden while `tax_invoicing` is off, PTI-001) | Home > Settings > Tax invoices | SHL-012, SHL-018 |
| `/finance/tax-invoices`, `/finance/tax-invoices/:id` | W | PTI-S05 Finance → Tax invoices (payments-and-tax-invoices) | owned by PTI (owner; hidden while `tax_invoicing` is off, PTI-001) | Home > Finance > Tax invoices | SHL-012, SHL-018 |
| (dialog, no route) | W | PTI-S09 Finance → Export for accounting (payments-and-tax-invoices) | `export.request` and full `finance.read` (PTI-030) | n/a | SHL-012 |
| `/welcome` | W | ONB-S01 setup checklist (onboarding-and-import) | signed in; reached from the row of SHL-064 | Home > Setup | SHL-064 |
| `/unsynced` | W | CMD-S02 Unsynced changes (commands-and-sync; route to be confirmed, §5.z) | signed in | Home > Unsynced changes | SHL-020, SHL-051 |
| any unmatched path | M, W | SHL-S09, 404 variant | n/a | n/a | SHL-019 |

No route creates or reserves a rental on mobile (SHL-017).

### 6.2 Per-screen spec

**Purpose (all screens):** the shell serves all five operator questions by getting people to the right place; it answers none itself. Where one is named, it is the shell's contribution.

#### SHL-S01 Mobile app frame

- **Purpose:** what is next / what we own. One tap to the three v1 places, and a scan from the first screen.
- **Content priority:** 1) screen content 2) the global banner slot (SHL-025) 3) on Today, the full-width Scan button, the screen's primary; on Due, the Scan control in the header 4) the tab bar. Inside a field flow the tab bar is hidden (SHL-058).
- **Layout (compact, owner on Today, 3 tabs):**

```
+--------------------------------------+
| Today · Thu 30 Oct   (o) All synced  ? |  header: title and date, sync indicator, help
+--------------------------------------+
| (!) Offline. Scans and handovers     |  global banner slot (only when needed, one
|     save on this phone. What works?  |  message at a time)
+--------------------------------------+
|                                      |
|   screen content (Next job card,     |
|   my jobs, quiet rows)               |
|                                      |
+--------------------------------------+
| [        Scan a laptop             ] |  56dp, ink primary, Today only
+--------------------------------------+
| [Today]          [Due]       [More(3)] |  icon + text label, 48dp+
+--------------------------------------+
```

  Technician (2 tabs): `[Today] [More]`, each tab wider; Due does not exist in their navigator. On Due the header is `Due … [ Scan ]` and there is no button above the tab bar. Inside a field flow (GP-S07, GP-S08, GP-S09, GP-S13, EVD-S01, `ScanSheet`) the header is `< Step 2 of 4   (o) 1 waiting  ?` and the tab bar is hidden; the bottom belongs to the step's primary.
- **Scan button (SHL-004):** on Today a full-width button ("Scan a laptop", 56dp, icon and text), directly above the tab bar, in ink. It is the screen's one primary action; the Start buttons in the Next job card are secondary. It opens the same `ScanSheet` as the Due header control, hides while the keyboard is open, and works offline. Other screens show no button.
- **Actions:** primary: Scan a laptop (Today); switch tab elsewhere. Secondary: the Due header Scan control; Search icon (Today, Assets and Actions headers in v1.x; SHL-052). No dangerous actions.
- **Data:** `useCan('rental.read')`; `sdk.sync.status` (SyncAdapter `status`); `selectUnsyncedCount`.

#### SHL-S02 More tab

- **Purpose:** what changed (waiting to send), plus the phone and the account.
- **Content priority:** 1) Waiting to send (count, with its Uploads section) 2) This phone 3) Profile and language 4) Help 5) Switch organization (v1.x) 6) Sign out last, separated.
- **Layout:** a list of `RecordList` rows, 56dp or taller, no section headings in capitals. The header shows user name, role label and active organization name.

```
+--------------------------------------+
| More                                 |
| Ravi K. · Warehouse · Acme Rentals   |
+--------------------------------------+
|  Waiting to send               (3) > |
|  This phone                        > |
|  Profile and language              > |
|  Help                              > |
|  Switch organization               > |  v1.x, only with 2+ orgs
|  Sign out                            |
+--------------------------------------+
```

- **Actions:** primary: none (navigation list). Sign out opens SHL-S11. Customers, Vendors and Settings are not on mobile in v1.
- **Data:** `useCan`, `selectMemberships`, `selectUnsyncedCount`.

#### SHL-S03 Web app frame

- **Purpose:** where am I and where can I go.
- **Content priority:** 1) main content, led by the page header (breadcrumb first) 2) sidebar 3) search 4) sync indicator 5) user menu.
- **Layout (xl):**

```
+-----------+------------------------------------------------------+
| [G]earlivo|  [=] [ Search or scan a serial…  ⌘K ] (v1.x) (o) Synced [RK v]
| Acme Rentals v ---------------------------------------------------|
| Setup 3/8 |  (!) Banner slot (only when needed; one message)     |
|-----------|------------------------------------------------------|
| > Home    |                                                      |
|   Assets  |  Rentals / R-1042           (breadcrumb, page header) |
|   Rentals |  <h1> R-1042  Northwind Tech [Active]   Ravi is viewing|
|   Actions |  meta line · proof line     [Change dates] [Hand over] |
|           |  ...main content...                                  |
|   Customers                                                      |
|   Vendors |                                                      |
|   Finance |                                                      |
|   Reports |                                                      |
|-----------|                                                      |
|   Settings|                                                      |
|   Help    |                                                      |
+-----------+------------------------------------------------------+
 ^ Skip to main content (first focus, visible on focus)
```

  The row "Setup 3/8" stands for "Continue setup · 3 of 8", shown above Home until activation (SHL-064).
  lg: same, sidebar expanded (≥ 1024) at 240 px. md (768–1023): 56 px icon rail, every item with an accessible name and a visible tooltip. Below md: sidebar hidden; `[=]` opens a drawer. From 2xl (≥ 1536) the content is centred at 1440. The sidebar groups its items by spacing and a hairline with no headings (SHL-012).
- **Actions:** primary: navigate. The search field (v1.x; absent in v1, amended 2026-12-01, review) opens the SRH dialog; it is not a "New" button, and the top bar has none. User menu: Profile & sessions, Unsynced changes, Switch organization, Sign out. Keyboard: `?` opens the shortcut list (SHL-063).
- **Data:** `useCan`, `sdk.sync.status`, router matches for breadcrumbs, the setup progress selector (ONB).

#### SHL-S04 Org switcher

- **Purpose:** which business am I looking at.
- **Content priority:** 1) active org (checked) 2) other orgs by name 3) blocked reason if any.
- **Layout:** mobile bottom sheet list; web dialog from the sidebar header or the user menu. One radio-style row per org.
- **Actions:** primary: select an org → `org.switch`. While running: "Switching…". Blocked: `DisabledReason` "Sync or discard unsynced changes first" plus "Sync now". On the field app the switcher offers no "New workspace" (creating a workspace is web only, workspace-and-team WSP-063); on web it may link to `/workspace/new` (WSP-056). (amended 2026-12-01, integration)
- **Data:** `selectMemberships`; command `org.switch`.

#### SHL-S05 External link shell

- **Purpose:** a minimal frame so a recipient trusts the page and finds one task.
- **Content priority:** 1) purpose title 2) body (from the owning spec) 3) org name 4) footer.
- **Layout (360–480px column):**

```
+------------------------------+
| Acme Rentals    [EN | हिन्दी]|  org name and language switch (banner)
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
- **Layout:** the lowest-priority message of the one global banner slot (SHL-025), shown only when no update, re-auth or offline message is showing, and never stacked under one: "N unsynced changes from another user are held on this device. They upload when that user signs in again." Action "View" opens Unsynced changes (owner sees "Discard" there).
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
- **Parts:** (a) the one global banner slot (SHL-025: update required, re-auth, offline, held commands, one at a time); (b) sync indicator (icon + text; web: Synced / Syncing / Offline / N unsynced / Sync paused: sign in; mobile pill: All synced / Sending N… / N waiting / N not accepted / Sign in to send, SHL-026); (c) presence line in `RecordHeader`; (d) first-sync `LoadingSkeleton` "Setting up your workspace…". `StaleLabel` is placed by feature screens, not here.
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

#### SHL-S15 This phone

- **Purpose:** what this phone does for me: settings that belong to the device and not to the account.
- **Content priority:** 1) "Ready to work offline" status (SHL-050) 2) Scan sounds 3) Vibration 4) Upload on Wi-Fi only (EVD-021) 5) Storage used by photos 6) About this app (SHL-071; amended 2026-12-01, integration).
- **Layout:** a single-column list of 56dp rows, each a `Switch` with its effect in words beside it.

```
+--------------------------------------+
| < This phone                         |
| Ready to work offline                |  status, from the local checkpoint
| Scan sounds            [on ]         |
|   A short tone when a scan is read.  |
| Vibration              [on ]         |
| Upload on Wi-Fi only   [off]         |
|   Photos wait for Wi-Fi before upload|
| Photos on this phone: 120 MB         |
+--------------------------------------+
```

- **Actions:** primary: none (settings list). Secondary: the switches. No dangerous actions.
- **Data:** local device settings; storage used from the evidence store (EVD). No command.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Bottom tab bar | n/a | React Navigation `createBottomTabNavigator` with custom `tabBar` styled from tokens | n/a | One native stack per tab; hidden inside field flows (SHL-S01, SHL-058) |
| Header scan control (Due tab) | n/a | RNR `Button` (icon + text) in stack header right | `ScanSheet` | Due tab only (SHL-004); manual alternative inside the sheet |
| Sidebar | shadcn `Sidebar` (`collapsible="icon"` md–lg, `offcanvas` below md) | n/a | n/a | SHL-S03 |
| Top bar | shadcn `SidebarTrigger`, `Button` styled as a search field (v1.x), `DropdownMenu` | n/a | n/a | No breadcrumb and no "New" button (SHL-013) |
| Breadcrumbs | shadcn `Breadcrumb` | n/a | `RecordHeader.Breadcrumb` | First line of the page header, from TanStack Router `staticData.crumb` (SHL-014) |
| Global search trigger | shadcn `Button` + `Kbd` hint, opens `CommandDialog` | n/a | `ScanField` inside results (SRH) | Behaviour owned by SRH |
| Sync indicator | shadcn `Badge` + `Popover` | RNR `Badge` in header | `StatusChip` | Icon + text; mobile pill states of SHL-026 (a stamp, DS-064) |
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
| Today Scan button | n/a | RNR `Button` (primary, ink), full width, 56dp, above the tab bar | `ScanSheet` | Today only; the `ScanDock` slot is secondary on any other screen that mounts it (SHL-004) |
| Compact offline banner | n/a | RNR `Alert` + disclosure `Button` | `OfflineBanner` (`compact`) | SHL-025, DS-056 |
| Action link resolver | static neutral page (browser) | screen with `LoadingSkeleton`, `EmptyState` | `EmptyState`, `ErrorState` | SHL-S14 |
| Skip link, landmarks | native HTML | n/a | n/a | SHL-045, 046 |
| Help control "?" | n/a | RNR `Button` (icon only, 48dp) in every flow header | none | Opens a card with picture and text (SHL-061) |
| Language switch | `LocaleSwitcher` in the link header only (L, in `LinkPageShell.Locale`); office web is English at launch, so no web sign-in switch in v1 | `LocaleSwitcher` (sign-in, Profile) | `LocaleSwitcher` | English and हिन्दी at launch (SHL-059); DS tags it `v1` on L and M, `v1.x` on W (amended 2026-12-01, integration) |
| This phone list | n/a | RNR `Switch` rows | none | SHL-S15 |
| Logo | `<img>` of the brand SVG | launcher and splash assets | none | SHL-065, SHL-062; ink only, never recoloured |
| Continue setup row | shadcn `SidebarMenuButton` | n/a | none | Until activation (SHL-064) |
| Help link | shadcn `SidebarMenuButton` | RNR list row (More) | `HelpLink` | SHL-012, SHL-010 |
| Shortcut sheet | shadcn `Dialog` + `Kbd` | n/a | none | `?` (SHL-063) |
| Page header | `RecordHeader` | n/a | `RecordHeader` | Breadcrumb, ID and title, one stamp, meta, proof, actions (SHL-066) |

Screen coverage of the rows above:

| Screen | Rows used |
|---|---|
| SHL-S01 | Bottom tab bar, Header scan control (Due tab), Today Scan button, Help control, Offline banner, Compact offline banner, Sync indicator, First-sync loading, Logo (launcher and splash only, SHL-062) |
| SHL-S02 | More list, Sync indicator (count), Org switcher entry |
| SHL-S03 | Sidebar, Top bar, Breadcrumbs, Global search trigger, Sync indicator, User menu, Skip link, Offline banner, Logo, Continue setup row, Help link, Shortcut sheet, Page header |
| SHL-S04 | Org switcher |
| SHL-S05 | Link shell frame, Language switch (slots `.Brand`, `.Title`, `.Body`, `.Footer`, `.Neutral`, `.Locale`) |
| SHL-S06 | Re-auth sheet |
| SHL-S07 | Update required |
| SHL-S08 | Held commands banner |
| SHL-S09 | 403 / 404 |
| SHL-S10 | Error boundary |
| SHL-S11 | Sign-out confirm |
| SHL-S12 | Offline banner, Sync indicator, Presence line, First-sync loading |
| SHL-S13 | QR resolver |
| SHL-S14 | Action link resolver |
| SHL-S15 | This phone list |

### 6.4 States matrix

Cells give a copy key or behaviour. `n/a` where not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SHL-S01 | Skeleton in content (first sync: `shl.firstSync.progress`); tabs usable | Today empty state (HOM) | n/a | Tabs + content | n/a | Mobile: compact banner `common.offline.bannerCompact` with "What works?" (list `common.offline.whatWorksBody`; web text `shl.offline.banner`); tabs stay; the Today Scan button still works | n/a | More badge shows count | Badge cleared | n/a | n/a | Tab not rendered (SHL-002) | Scan (button and header control) disabled while camera permission denied: `shl.scan.denied` | S10 boundary |
| SHL-S02 | Rows render at once (local) | Only always-on rows | n/a | Role-gated rows | n/a | Org switch row: `shl.needsConnection` | n/a | Count on Unsynced row | Count 0 | n/a | n/a | Row not rendered | Org switch blocked: `shl.org.switchBlocked` | S10 |
| SHL-S03 | Frame renders; content skeleton | n/a | n/a | Sidebar by role | n/a | Banner + indicator "Offline" | n/a | Indicator "N unsynced" | Indicator "Synced" | n/a | n/a | Item not rendered | Item for unmet gate never shown | S10 (route level) |
| SHL-S04 | `shl.org.switching` | n/a (shown only with ≥ 2 orgs) | n/a | Org list, active checked | n/a | Rows disabled: `shl.needsConnection` | `shl.org.switching` | n/a | Switch done; Home | `FORBIDDEN` → `shl.org.notMember` | n/a | Not rendered with 1 org | `ORG_SWITCH_BLOCKED` → `shl.org.switchBlocked` + "Sync now" | `shl.error.generic` + retry |
| SHL-S05 | `shl.link.loading` | n/a | n/a | Valid body (owner spec) | n/a | `shl.link.offline` + Retry | Button pending (owner spec) | n/a (no queue) | Done state | `LINK_INVALID` → `shl.link.invalid.title` | n/a | n/a | OTP lockout copy (LNK) | `shl.error.generic` |
| SHL-S06 | `shl.reauth.verifying` | n/a | n/a | Sheet with OTP | n/a | Verify disabled: `shl.needsConnection` | `shl.reauth.verifying` | Queue kept: `shl.reauth.savedOnDevice` | Sheet closes; indicator "Syncing" | Wrong code → `shl.reauth.wrongCode` | n/a | n/a | Resend cooldown: `shl.reauth.resendIn` | `shl.error.generic` |
| SHL-S07 | n/a | n/a | n/a | Update message | n/a | Store link still opens when online; offline shows `shl.needsConnection` | n/a | `shl.update.keptChanges` | n/a | n/a | n/a | n/a | n/a | Store link fails → `shl.update.storeError` |
| SHL-S08 | n/a | n/a | n/a | `shl.held.banner` (count) | n/a | Same | n/a | n/a | Banner removed when count is 0 | n/a | n/a | Discard visible to owner only (in CMD screen) | n/a | n/a |
| SHL-S09 | n/a | n/a | n/a | 403: `shl.notAvailable.403`; 404: `shl.notAvailable.404` | n/a | Same (decided locally) | n/a | n/a | n/a | `FORBIDDEN` / `NOT_FOUND` → `shl.notAvailable.*` | n/a | This screen is the hidden-permission fallback | n/a | n/a |
| SHL-S10 | n/a | n/a | n/a | `shl.error.title` + reference | n/a | Same | `shl.error.retrying` | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| SHL-S11 | n/a | n/a | n/a | `shl.signOut.confirm` | n/a | Allowed offline (local delete); server session ends at expiry, WSP-029 (CMD-056; amended 2026-12-03, founder, walking-skeleton spike) | `shl.signOut.working` | CMD-029 dialog if queued | Signed out | n/a | n/a | n/a | n/a | `shl.error.generic` |
| SHL-S12 | Indicator "Syncing"; first sync skeleton `shl.firstSync` (mobile: `shl.firstSync.progress`) | n/a | n/a | Indicator states | Indicator "Syncing" until fresh | `shl.offline.banner`; presence hidden | "Syncing" (mobile: "Sending N…" `shl.pill.sending`) | "N unsynced" (mobile: "N waiting" `shl.pill.waiting`) | "Synced" (mobile: "All synced" `shl.pill.synced`) | mobile: "N not accepted" `shl.pill.notAccepted` | n/a | Presence shows only readable users | n/a | First sync failed: `shl.firstSync.failed` + retry |
| SHL-S13 | `shl.qr.resolving` | n/a | n/a | Redirect to asset | n/a | Works from local replica | n/a | n/a | n/a | n/a | n/a | Asset not in scope → `shl.qr.notFound` | n/a | `shl.qr.notFound` + "Enter serial" |
| SHL-S14 | `shl.actionLink.resolving` | n/a | n/a | Redirect to the action or stepper | n/a | Works from the local replica | n/a | n/a | n/a | not found or not in scope → `shl.actionLink.notFound` (same text) | n/a | n/a | n/a | `shl.actionLink.notFound` + "Go to Home" |
| SHL-S15 | n/a | n/a | n/a | Settings list with current values | n/a | Works (local settings; the status row reads the local checkpoint) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | S10 boundary |

### 6.5 Copy

Namespace `shl.`. Rules: sentence case; state only verified facts; no concatenation; 40% expansion allowed.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| shl.tab.today | Today | Mobile tab label and screen title (the Home slot, SHL-021) | 10 | |
| shl.tab.due | Due | Mobile tab label | 10 | |
| shl.tab.assets | Assets | Tab label (v1.x on mobile) | 10 | |
| shl.tab.rentals | Rentals | Tab label (v1.x on mobile) | 10 | |
| shl.tab.actions | Actions | Tab label (v1.x on mobile; typed work items, not "tasks") | 10 | |
| shl.tab.more | More | Tab label | 10 | |
| shl.tab.a11y | {name}, tab {index} of {total} | Accessibility label | 40 | `{name}`, `{index}`, `{total}` |
| shl.tab.more.a11y | {name}, tab {index} of {total}, {count, plural, one {# change waiting to send} other {# changes waiting to send}} | More tab with the waiting count | 80 | plural `{count}` |
| shl.nav.home | Home | Sidebar | 16 | |
| shl.nav.assets | Assets | Sidebar | 16 | |
| shl.nav.rentals | Rentals | Sidebar | 16 | |
| shl.nav.actions | Actions | Sidebar | 16 | |
| shl.nav.customers | Customers | Sidebar | 16 | |
| shl.nav.vendors | Vendors | Sidebar | 16 | |
| shl.nav.finance | Finance | Sidebar (owner) | 16 | |
| shl.nav.reports | Reports | Sidebar | 16 | |
| shl.nav.settings | Settings | Sidebar | 16 | |
| shl.nav.settingsGeneral | General | Sidebar section under Settings (added 2026-12-18, WSP-S09) | 7 | |
| shl.nav.settingsApprovals | Approvals | Sidebar section under Settings (added 2026-12-18, WSP-S10) | 9 | |
| shl.nav.settingsTeam | Team | Sidebar section under Settings (added 2026-12-18, WSP-S06) | 4 | |
| shl.nav.settingsSections | Settings sections | Sidebar list label (added 2026-12-18) | 17 | |
| shl.nav.primary | Primary | aria-label of main navigation | 16 | |
| shl.nav.breadcrumb | Breadcrumb | aria-label | 16 | |
| shl.nav.skip | Skip to main content | Skip link | 30 | |
| shl.header.scan | Scan | Header control, always with icon | 10 | |
| shl.header.search | Search | Top bar trigger label on web; accessible label of the mobile header Search icon (SHL-052); shortcut hint is separate | 12 | |
| shl.search.placeholder | Search or scan a serial… | Placeholder and visible text of the wide search field on web (SHL-013); the ⌘K hint is separate. v1.x (amended 2026-12-01, review) | 30 | |
| shl.more.unsynced | Unsynced changes | Web user menu row; the mobile row is `shl.more.waiting` | 24 | |
| shl.more.waiting | Waiting to send | More row (CMD-C1; the outbox, with its Uploads section) | 24 | |
| shl.more.thisPhone | This phone | More row (SHL-S15) | 16 | |
| shl.more.profileLanguage | Profile and language | More row | 24 | |
| shl.more.help | Help | More row | 12 | |
| shl.more.profile | Profile & sessions | Web user menu row (Profile & sessions) | 24 | |
| shl.more.switchOrg | Switch organization | More row | 24 | |
| shl.more.signOut | Sign out | More row | 16 | |
| shl.offline.banner | Offline: you can scan, hand over and inspect. Reservations, approvals and payments need connection. | Verbatim from CMD §6 | 110 | |
| shl.needsConnection | Needs connection | Disabled-reason text (CMD-005) | 20 | |
| shl.sync.synced | Synced | Sync indicator | 12 | |
| shl.sync.syncing | Syncing… | Sync indicator | 12 | |
| shl.sync.offline | Offline | Sync indicator | 12 | |
| shl.sync.unsynced | {count, plural, one {# unsynced} other {# unsynced}} | Sync indicator; opens Unsynced changes | 16 | plural `{count}` |
| shl.sync.paused | Sync paused: sign in | Sync indicator | 24 | |
| shl.pill.synced | All synced | Mobile sync indicator (SHL-026) | 16 | |
| shl.pill.sending | Sending {count}… | Mobile sync indicator | 20 | `{count}` |
| shl.pill.waiting | {count, plural, one {# waiting} other {# waiting}} | Mobile sync indicator; opens Waiting to send | 16 | plural `{count}` |
| shl.pill.notAccepted | {count, plural, one {# not accepted} other {# not accepted}} | Mobile sync indicator; wins over the others | 20 | plural `{count}` |
| shl.pill.signIn | Sign in to send | Mobile sync indicator | 20 | |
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
| shl.firstSync.progress | Getting your jobs ready · {done} of {total} | Mobile first sync (SHL-050) | 44 | `{done}`, `{total}` |
| shl.firstSync.ready | Ready to work offline | Shown once on Today at the first full checkpoint, and as the status row of This phone | 30 | |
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
| shl.dock.scan | Scan a laptop | Label of the Today Scan button, always with icon (SHL-004); the Due header control keeps `shl.header.scan` | 20 | |
| shl.actionLink.resolving | Opening the action… | S14 | 30 | |
| shl.actionLink.notFound | We can't open that action. Check you are signed in to the right workspace. | S14, same text for not found and not allowed; no organization name | 90 | |
| shl.actionLink.webTitle | Open this in the Gearlivo app | Browser neutral page (SHL-057) | 40 | |
| shl.actionLink.webBody | Install the app and sign in to continue your handover. | Browser neutral page | 70 | |
| shl.actionLink.store | Get the app | Store link | 16 | |
| shl.actionLink.signInWeb | Sign in on the web | Link | 24 | |
| shl.nav.setup | Continue setup · {done} of {total} | Sidebar row until activation (SHL-064) | 30 | `{done}`, `{total}` |
| shl.nav.help | Help | Sidebar link under Settings (SHL-012) | 12 | |
| shl.nav.shortcuts | Keyboard shortcuts | Title of the `?` sheet (SHL-063) | 24 | |
| shl.help.open | Help for this step | Accessible name of the "?" control (SHL-061) | 24 | |
| shl.help.close | Close | Closes the help card | 12 | |
| shl.focus.step | Step {n} of {total} | Field flow header (SHL-058) | 20 | `{n}`, `{total}` |
| shl.focus.back | Back | Field flow header back control | 12 | |
| shl.phone.title | This phone | Screen title (SHL-S15) | 16 | |
| shl.phone.sounds | Scan sounds | Switch label | 16 | |
| shl.phone.soundsHelp | A short tone when a scan is read. | Effect in words beside the switch | 40 | |
| shl.phone.vibration | Vibration | Switch label | 16 | |
| shl.phone.vibrationHelp | A short buzz when a scan is read. | Effect in words beside the switch | 40 | |
| shl.phone.wifiOnly | Upload on Wi-Fi only | Switch label (EVD-021) | 24 | |
| shl.phone.wifiOnlyHelp | Photos wait for Wi-Fi before they upload. | Effect in words beside the switch | 50 | |
| shl.phone.storage | Photos on this phone: {size} | Storage used by evidence | 40 | `{size}` formatted |
| shl.locale.label | Language | Accessible name of the language switch (SHL-059) | 16 | |
| shl.locale.en | English | Shown in its own script; not translated | 12 | |
| shl.locale.hi | हिन्दी | Shown in its own script; not translated | 12 | |

### 6.6 Accessibility checklist

Global rules (SHL-045…049) apply to all screens. Per screen:

- **SHL-S01**
  - [ ] Focus order: header title, sync indicator, help, banner, content, the Today Scan button, tab bar left to right.
  - [ ] Keyboard (external keyboard on tablets): tab bar reachable, arrow keys move between tabs.
  - [ ] `accessibilityLabel` per tab "Today, tab 1 of 3"; Scan label "Scan a laptop"; More includes the waiting count.
  - [ ] Offline banner changes announced politely.
  - [ ] Touch targets ≥ 48dp for tabs; the Today Scan button is ≥ 56dp.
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
  - [ ] Icon-only rail items have an accessible name and a visible tooltip (never a tooltip alone).
  - [ ] Targets ≥ 32px (DS-035).
  - [ ] Route change: title, focus to `h1`, polite announcement (SHL-047).
  - [ ] Drawer below md traps focus and restores it on close.
  - [ ] Sync state shown as icon + text.
- **SHL-S04**
  - [ ] Focus lands on the active org row when opened; Escape / back closes and restores focus.
  - [ ] Rows are radio items with names; disabled reason is associated through `aria-describedby`.
  - [ ] Result ("Switched to …") announced politely.
  - [ ] Targets ≥ 48dp (M), ≥ 32px (W).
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
  - [ ] Targets ≥ 48dp / ≥ 32px (Verify 48px).
- **SHL-S07**
  - [ ] Focus on the heading; primary button reachable first.
  - [ ] Version numbers are text, not images.
  - [ ] Web dialog is an `AlertDialog` (role alertdialog).
- **SHL-S08**
  - [ ] Banner has role status; count is part of the text.
  - [ ] "View" ≥ 48dp / ≥ 32px.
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
  - [ ] The Today Scan button comes after the content in focus order and before the tab bar; its label is "Scan a laptop" and it is ≥ 56dp.
  - [ ] The compact offline banner announces once per transition; the "What works?" toggle has `accessibilityState.expanded` and does not announce on toggle.
- **SHL-S01 (design additions)**
  - [ ] In a field flow the tab bar is absent; the header has a back control, "Step n of N" (read as "Step 2 of 4"), the sync indicator and "?" in that focus order.
  - [ ] "?" is ≥ 48dp with the accessible name "Help for this step"; the card it opens traps focus, closes with Back, and returns focus to "?".
  - [ ] The sync indicator reads its state in words, never an icon alone, and a change is announced once, politely.
- **SHL-S14**
  - [ ] Resolving state announced; on failure focus moves to the message and "Go to Home".
  - [ ] The browser page has one main landmark, store links and a sign-in link with visible text, and no data.
  - [ ] Targets ≥ 48dp / ≥ 32px.
- **SHL-S15**
  - [ ] Each row is one switch with a label and its effect in words; state is read as "on" or "off".
  - [ ] Rows are ≥ 56dp; 200% text wraps; the status "Ready to work offline" is text, not an icon alone.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web 2xl ≥1536 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|---|
| SHL-S01 | n/a | n/a | n/a | n/a | n/a | n/a | 2–3 tabs, labels one line, tab height grows at large text; the Scan button stays 56dp | 2–3 tabs; tablets (≥ 600dp) may show labels beside icons |
| SHL-S02 | n/a | n/a | n/a | n/a | n/a | n/a | Single column list | Same; max width 560dp centred on tablets |
| SHL-S03 | Expanded sidebar 240px, breadcrumb on the first line of the page header | Expanded sidebar 240px, content centred at 1440 | Expanded sidebar | Icon rail 56px, tooltips | Drawer from top-bar trigger; breadcrumb in the page header truncates to parent + current | n/a | n/a | n/a |
| SHL-S04 | Dialog 420px | As xl | Dialog | Dialog | Full-height sheet | n/a | Bottom sheet, full width | Bottom sheet |
| SHL-S05 | n/a | n/a | n/a | n/a | n/a | Single column, max 480px, centred; padding 16px | n/a | n/a |
| SHL-S06 | Dialog 420px | As xl | Dialog | Dialog | Full-screen dialog | n/a | Bottom sheet 70% | Bottom sheet |
| SHL-S07 | Dialog | As xl | Dialog | Dialog | Full-screen dialog | n/a | Full screen | Full screen |
| SHL-S08 | Banner full content width | As xl | Same | Same | Same, wraps | n/a | Wraps to 3 lines | Wraps to 2 lines |
| SHL-S09 | Centred in main | As xl | Same | Same | Same | n/a | Centred | Centred |
| SHL-S10 | Centred in main (route) or full viewport (root) | As xl | Same | Same | Same | n/a | Full screen | Full screen |
| SHL-S11 | AlertDialog 420px | As xl | Same | Same | Full-width dialog | n/a | Bottom sheet dialog | Same |
| SHL-S12 | Indicator shows icon + text | As xl | Icon + text | Icon + text | Icon only with `aria-label`; text in the popover | n/a | Banner wraps; indicator in the header as a pill with icon and short text | Icon + text |
| SHL-S13 | n/a (browser shows report page) | n/a | n/a | n/a | n/a | Report page is a link page (owner spec) | Centred message | Same |
| SHL-S14 | n/a (browser: centred neutral page) | n/a | n/a | n/a | n/a | Neutral page is a link-shell page (360–480) | Centred message | Same |
| SHL-S15 | n/a | n/a | n/a | n/a | n/a | n/a | Single column list | Same; max width 560dp centred on tablets |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SHL-S01 | Yes (local replica) | Online-only actions inside tabs (owner specs) | full | full | full | full (2 tabs: Today and More) |
| SHL-S02 | Yes | Org switcher (v1.x), Profile & sessions (session list) | full | full | full | full |
| SHL-S03 | Yes (local replica) | Org switch, session list | full | full (no Finance, Settings) | read-only nav (4 items; Rentals read-only) | read-only nav (3 items) |
| SHL-S04 | Visible; switch needs connection | Switch organization | full | full | full | full |
| SHL-S05 | No (needs connection) | Every action (link API) | n/a | n/a | n/a | n/a |
| SHL-S06 | Appears only after a failed request; verify needs connection | Verify code | full | full | full | full |
| SHL-S07 | Yes (message); update needs connection | Update, Reload | full | full | full | full |
| SHL-S08 | Yes | None | full | full | full | full |
| SHL-S09 | Yes (decided locally) | None | full | full | full | full |
| SHL-S10 | Yes | None | full | full | full | full |
| SHL-S11 | Yes (local delete; the server session ends at expiry when offline, CMD-056) | Server session end (online only) | full | full | full | full |
| SHL-S12 | Yes | None | full | full | full | full (presence shows only readable users) |
| SHL-S13 | Yes (local lookup) | None | full | full | full | disabled (reason: not in your assigned scope shows `shl.qr.notFound`) |
| SHL-S14 | Yes (local lookup); the browser page needs a connection | None | full | full | full (assigned action only; otherwise the neutral message) | full (assigned INSPECT/REPAIR only; otherwise the neutral message) |
| SHL-S15 | Yes (local settings) | None | full | full | full | full |

Roles' "full" for shell screens means the role can use the screen; the gating inside is in §3.1.

### 6.9 Instrumentation

No personal data. Events: `shell.tab_viewed {tab}`, `shell.scan_opened {from_tab}`, `shell.org_switched`, `shell.reauth_shown`, `shell.reauth_completed`, `shell.update_required_shown`, `shell.not_available_shown {variant}`, `shell.error_boundary_shown {route_id}`, `link.shell_loaded {purpose, state}`, `shell.scan_dock_used {screen}`, `shell.action_link_opened {result}`, `shell.locale_changed {to}`, `shell.help_opened {flow, step}`, `shell.shortcut_sheet_opened`. These support the activation funnel (time to first scan or first handover) in PRD §8.1.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SHT-001 | e2e-mobile | **Given** an owner **when** the app opens **then** the tabs are Today, Due, More in order, each opening its own stack, and no Assets, Rentals or Actions tab exists in v1. (amended 2026-10-30, design) | SHL-001 |
| SHT-002 | integration | **Given** each of the 4 roles **when** the tab list is computed from `useCan` stubs **then** it equals the §3.1 matrix (owner 3, operations 3, warehouse 3, technician 2: Due needs `rental.read`). (amended 2026-10-30, design) | SHL-002 |
| SHT-003 | e2e-mobile | **Given** a technician **when** the app opens **then** no Due tab exists, and the tabs have the labels "Today, tab 1 of 2" and "More, tab 2 of 2". (amended 2026-10-30, design) | SHL-002, SHL-048 |
| SHT-004 | e2e-mobile | **Given** a technician **when** a stale navigation state or deep link targets the Due route **then** SHL-S09 (403) shows and no rental data renders. (amended 2026-10-30, design) | SHL-003 |
| SHT-005 | e2e-mobile | **Given** the Today tab **when** it is shown **then** a full-width "Scan a laptop" button of at least 56dp sits directly above the tab bar as the screen's only ink primary action (the Start buttons of the Next job card are secondary), it opens the `ScanSheet` in lookup `single` mode with a manual serial option, works offline and hides while the keyboard is open, and Today has no header Scan control; **given** the Due tab **then** its header has a Scan control that opens the same sheet and no button sits above the tab bar; **given** More **then** neither exists. (amended 2026-10-30, design) | SHL-004 |
| SHT-006 | e2e-mobile | **Given** an owner with a scrolled Due list and a record opened from it **when** the user switches to More and returns **then** the Due stack and scroll are preserved; **when** the active tab is tapped **then** the stack pops to its root. (amended 2026-12-01, integration: the Assets tab is v1.x) | SHL-005 |
| SHT-007 | e2e-mobile | **Given** the app installed **when** `https://<domain>/q/<code>` of a known asset is opened (iOS and Android) **then** the app opens the asset detail screen. | SHL-006 |
| SHT-008 | integration | **Given** a code absent from the local replica and a code present only in another organization **when** each is resolved **then** both show the same `shl.qr.notFound` message with no cross-org hint. | SHL-007, SHL-030 |
| SHT-009 | e2e-mobile | **Given** a signed-out user **when** a QR link opens **then** sign-in runs and afterwards the app lands on the asset. | SHL-008 |
| SHT-010 | e2e-web | **Given** a browser with no app **when** `/q/<code>` is opened **then** the public report page loads (stubbed) and no staff data or admin bundle loads. | SHL-009, SHL-035 |
| SHT-011 | e2e-mobile | **Given** each role **when** More opens **then** its rows are Waiting to send, This phone, Profile and language, Help and Sign out in that order, with Org switcher only with ≥ 2 memberships (v1.x); and no Customers, Vendors, Settings or separate Uploads row exists. (amended 2026-10-30, design) | SHL-010 |
| SHT-012 | unit | **Given** 3 unsynced commands **when** the More badge selector runs **then** it returns count 3 as text, and the tab label contains "3 changes waiting to send"; **given** none, no badge. (amended 2026-10-30, design) | SHL-011 |
| SHT-013 | e2e-web | **Given** each role **when** the sidebar renders **then** items and order match the §3.1 web table (owner 9, operations 7, warehouse 4, technician 3), grouped by spacing and a hairline with no group headings, Settings pinned at the bottom with a Help link under it, an empty group collapsed, and no price-policy entry under Finance. (amended 2026-10-30, design) | SHL-012 |
| SHT-014 | e2e-web | **Given** an authenticated page **when** the top bar is inspected **then** it holds the sidebar trigger, a wide search field "Search or scan a serial…" with the ⌘K hint, the sync indicator and the user menu, and holds no breadcrumb and no "New" button; ⌘K and Ctrl+K open the search dialog. (amended 2026-10-30, design) The search field and the ⌘K shortcut are v1.x: in v1 the top bar holds the sidebar trigger, the sync indicator and the user menu (amended 2026-12-01, founder: v1 search is the list searches, SRH-OQ-11). | SHL-013 |
| SHT-015 | e2e-web | **Given** `/rentals/R-1042` **when** it loads **then** the first line of the page header (`RecordHeader.Breadcrumb`) reads Home > Rentals > R-1042, the top bar holds no breadcrumb, and the last crumb is not a link. (amended 2026-10-30, design) | SHL-014 |
| SHT-016 | e2e-web | **Given** viewports 1536, 1280, 1024, 800 and 600 **when** the page loads **then** the sidebar is expanded at 240 px at 1536, 1280 and 1024, a 56 px icon rail at 800 in which every item has an accessible name and a visible tooltip, and a drawer opened by the trigger at 600; at 1536 the content is centred at 1440. (amended 2026-10-30, design) | SHL-015 |
| SHT-017 | integration | **Given** the web and mobile shells **when** the DOM/tree is scanned for bell, inbox, chat, mention or feed elements and route names **then** none exist. | SHL-016 |
| SHT-018 | e2e-mobile | **Given** an owner **when** every mobile screen and route is enumerated **then** there is no rental-create or reserve route, and the web has `/rentals/new`. | SHL-017 |
| SHT-019 | e2e-web | **Given** a technician **when** `/finance` or `/rentals` is opened by URL **then** SHL-S09 (403) shows; **given** an owner **then** `/finance` loads. | SHL-018 |
| SHT-020 | e2e-web | **Given** `/assets/does-not-exist` and `/assets/<id in another org>` **when** each loads **then** the rendered 404 markup is identical, with no identifier echoed. | SHL-019, SHL-030 |
| SHT-021 | e2e-web | **Given** the user menu **when** opened **then** it shows Profile & sessions, Unsynced changes, Sign out, and (v1.x) Org switcher only with ≥ 2 memberships; **given** a v1 build **then** no Org switcher entry shows. (amended 2026-12-01, integration) | SHL-020 |
| SHT-022 | integration | **Given** each role **when** Home mounts **then** the shell mounts the `home-and-reports` slot (Today on mobile) and contains no role-specific Home markup of its own. (amended 2026-10-30, design) | SHL-021 |
| SHT-023 | e2e-mobile | **Given** a user with 2 memberships **when** More opens **then** the active org name and "Switch organization" show; **given** 1 membership **then** neither switcher nor row shows. | SHL-022 |
| SHT-024 | integration | **Given** 2 unsynced commands **when** `org.switch` is sent **then** `ORG_SWITCH_BLOCKED` returns, the switch does not happen and "Sync now" is offered; **given** the device is offline **then** the control is disabled with "Needs connection". | SHL-023 |
| SHT-025 | integration | **Given** a successful `org.switch` from A to B **when** the SDK finishes **then** org A rows, caches and route state are gone, a new sync token carries org B, and navigation is at Home. | SHL-024 |
| SHT-026 | e2e-mobile | **Given** the device goes offline **when** any tab is open **then** the `OfflineBanner` shows the CMD §6 text under the header; **when** online returns it disappears; changes are announced politely. | SHL-025 |
| SHT-027 | unit | **Given** each combination of connection, queue count and auth state **when** the indicator selector runs **then** on web exactly one of Synced, Syncing, Offline, "N unsynced", "Sync paused: sign in" returns, each with icon and text (the mobile states are SHT-082). (amended 2026-10-30, design) | SHL-026 |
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
| SHT-040 | e2e-web | **Given** `/l/<token>` in each state **when** rendered **then** the header holds only the org name, the purpose title and the language switch (English, हिन्दी) with no navigation and no product logo, and the footer holds Privacy and "Powered by Gearlivo". **Amended 2026-10-29, Wave 7:** the Privacy link opens `/privacy/org/<orgRef>` of the link's organization, and the badge is the plain link of LNK-051. | SHL-036, SHL-038 |
| SHT-041 | integration | **Given** a request to the link shell **when** headers are checked **then** `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and a CSP with `default-src 'none'`, `script-src 'self'`, `frame-ancestors 'none'` are present, and the page loads no third-party request. | SHL-037 |
| SHT-042 | e2e-web | **Given** links that are expired, revoked, used and unknown **when** each is opened **then** the invalid page is byte-identical in text and omits the org name. | SHL-038 |
| SHT-043 | integration | **Given** a GET (a bot that does not run scripts) to a valid link **when** it completes **then** the response contains no token-dependent data and `use_count` is unchanged; only `link.resolve` from the script resolves it. | SHL-039 |
| SHT-044 | e2e-web | **Given** the link page with the network cut **when** it loads or an action runs **then** "No connection" with Retry shows and nothing is queued. | SHL-040 |
| SHT-045 | unit | **Given** user locale `hi-IN`, none, and an org default `en-IN` **when** the locale resolver runs **then** results are `hi-IN`, `en-IN`, and `en` for an unknown locale; the link shell uses the recipient's preferred language when set, else the org default (SHT-081). (amended 2026-10-30, design) | SHL-041 |
| SHT-046 | unit | **Given** org timezone `Asia/Kolkata` and paise 15000000 **when** `OrgDate` and `MoneyAmount` consume the providers **then** the date uses the org zone and the amount shows ₹1,50,000. | SHL-042 |
| SHT-047 | integration | **Given** a route entry **when** it loads **then** `shl` is already loaded and the feature namespace loads on entry; a missing key falls back to English and is reported once. | SHL-043 |
| SHT-048 | unit | **Given** the copy lint **when** a `shl.*` key used in code is missing from `en` **then** CI fails. | SHL-044 |
| SHT-049 | a11y | **Given** any admin route **when** Tab is pressed first **then** "Skip to main content" is focused and activates focus on main; axe reports zero violations. | SHL-045 |
| SHT-050 | a11y | **Given** the web frame and the link shell **when** the accessibility tree is read **then** landmarks match SHL-046 (one main, named navs, search; banner, main, contentinfo on the link shell). | SHL-046 |
| SHT-051 | a11y | **Given** a route change on web **when** it completes **then** `document.title` changes, focus is on the `h1`, and the live region announces it; on mobile, accessibility focus moves to the header. | SHL-047 |
| SHT-052 | a11y | **Given** the mobile tab bar **when** inspected **then** each tab has role tab, the label "Name, tab n of N", a selected state, a visible text label and a target ≥ 48dp. | SHL-048 |
| SHT-053 | visual | **Given** the shell at 200% text, dark mode and reduced motion **when** rendered **then** nothing clips, tab labels stay visible, state uses icon + text, and no transition animates. | SHL-049 |
| SHT-054 | e2e-mobile | **Given** a new install **when** the first sync runs **then** "Setting up your workspace…" (mobile: "Getting your jobs ready · n of N") shows with tabs usable; **given** it fails **then** `ErrorState` with Try again shows. (amended 2026-10-30, design) | SHL-050 |
| SHT-055 | visual | **Given** the layouts in §6.2 **when** screenshots are taken at the §6.7 breakpoints **then** they match the baselines (2xl, xl, lg, md, <md, link 360, mobile compact). (amended 2026-10-30, design) | SHL-012, SHL-015 |
| SHT-056 | integration | **Given** a signed-in user of org A **when** a request or local query is made after an org switch **then** every query key and request carries org B and a stale org-A cache is never read. | SHL-024 |
| SHT-057 | e2e-mobile | **Given** the More tab **when** "Waiting to send" is opened **then** its "Uploads" section shows on the same screen; **and** More has no separate Uploads row and no route named Uploads exists in the shell's route list; **and** the web user menu reaches Uploads through Unsynced changes. (amended 2026-10-30, design) | SHL-051 |
| SHT-058 | e2e-mobile | **Given** (v1.x) the Today, Assets and Actions tabs **when** each is shown **then** the header has a Search icon (44 px, label "Search"), beside the header Scan control where the tab has one, that opens the search screen, also when offline; on Today the scan stays the full-width button; **and** More has neither. (amended 2026-12-01, integration) | SHL-052 |
| SHT-059 | integration | **Given** the link bundle build **when** CI lists the loaded copy namespaces **then** they are `lnk.`, `exn.link.`, `shl.link.`, `common.` (plus listed purpose namespaces), no staff `exn.` key is present, and the size is at most 150 KB gzipped. | SHL-053 |
| SHT-060 | unit | **Given** (v1.x) each of the seven locale codes and an unknown one **when** the language picker and resolver run **then** all seven are offered in their own script and resolve, and the unknown one falls back per SHL-041. | SHL-054 |
| SHT-061 | e2e-mobile | **Given** the Today tab for warehouse, technician, operations and owner **when** it is shown **then** the full-width Scan button of at least 56dp sits above the tab bar as the screen's only ink primary, opens the `ScanSheet` in lookup `single` mode with manual entry, works offline and hides while the keyboard is open. **Given** the Due header control and More **then** the button does not exist. **Given** a fixture screen that mounts the `ScanDock` slot in its secondary appearance (v1.x) **then** the dock is an outline button and the screen keeps exactly one ink primary of its own. (amended 2026-10-30, design) | SHL-004 |
| SHT-062 | a11y | **Given** Today with a screen reader and at 200% text **when** the screen is walked **then** the Scan button is reached after the content, labelled "Scan a laptop", still ≥ 56dp, and does not cover the last list row. (amended 2026-10-30, design) | SHL-004 |
| SHT-063 | e2e-mobile | **Given** the app offline at 360dp in `en-IN`, `ta-IN` and `te-IN` **when** any tab is open **then** the compact banner shows at most two lines and "What works?" expands the list of what works offline and what needs connection (`common.offline.whatWorksBody`); one announcement per transition; the web banner is unchanged. | SHL-025, DS-056 |
| SHT-064 | e2e-mobile | **Given** the app installed **when** `https://<domain>/open/action/<actionId>` of an `executing` DELIVER is opened (iOS and Android) **then** the app opens the handover stepper on the first incomplete step; **given** signed out **then** sign-in runs and the app lands on the target; **given** an id not in the replica, one in another organization and one outside the user's scope **then** the three results are identical `shl.actionLink.notFound` with no organization name; and the link contains no token. | SHL-055 |
| SHT-065 | e2e-web | **Given** each role **when** `/actions/:actionId/handover` is opened **then** owner and operations load GP-S12, warehouse loads it only for an assigned action, a technician and a user without `handover.scanOut` see SHL-S09 (403), and the breadcrumb reads Home > Actions > {action} > Hand over. | SHL-056, SHL-018 |
| SHT-066 | e2e-web | **Given** a browser without the app **when** `/open/action/<actionId>` is opened for a real and for an unknown id **then** the same static neutral page shows with store links and "Sign in on the web", no organization name or action data, `X-Robots-Tag: noindex` and `Cache-Control: no-store`, and no third-party request. | SHL-057, SHL-037 |
| SHT-067 | integration | **Given** a user of org A and an action id of org B **when** `/open/action/<id>` resolves **then** the result is identical to an unknown id (SHL-S14 not found), and the replica holds no row of org B. | SHL-055, SHL-024 |
| SHT-068 | visual | **Given** SHL-S01 with the Today Scan button and the compact banner, and SHL-S14 **when** snapshots are taken at compact, regular, 200% text, dark mode and reduced motion **then** nothing clips and state uses icon + text. (amended 2026-10-30, design) | SHL-004, SHL-025, SHL-055 |
| SHT-069 | e2e-mobile | **Given** a delivery in progress (GP-S07) **when** the flow opens **then** the tab bar is hidden, the header shows a back control, "Step n of N", the sync indicator and "?", and no Today Scan button shows; **when** the user presses back mid-step **then** the saved scans and photos are kept; **given** GP-S08, GP-S09, GP-S13, EVD-S01 and the `ScanSheet` **then** the same holds. | SHL-058 |
| SHT-070 | integration | **Given** a field build with the device language Hindi, English and French **when** it first opens **then** the locale is `hi-IN`, `en-IN` and `en-IN`; the sign-in screen and Profile show "English" and "हिन्दी" each in its own script; **given** an office web session **then** only `en-IN` is offered; **given** a link page **then** it offers English and हिन्दी. | SHL-059 |
| SHT-071 | e2e-mobile | **Given** More → This phone **when** it opens **then** it lists scan sounds, vibration, Upload on Wi-Fi only, storage used by photos and the status "Ready to work offline" (or "Getting your jobs ready · n of N" before the first checkpoint); each switch carries its effect in words, scan sounds follow the phone's silent mode, and the screen works offline. | SHL-060 |
| SHT-072 | e2e-mobile | **Given** each field flow header **when** it renders **then** a "?" control of at least 48dp sits at the top right with the accessible name "Help for this step", it opens a card with a picture and text, the step can be finished without opening it, and closing returns focus to "?". | SHL-061 |
| SHT-073 | integration | **Given** the Android build **when** its resources are inspected **then** the adaptive icon layers come from `app-icon-background.svg`, `app-icon-foreground.svg` and `app-icon-monochrome.svg`, the splash is the static stacked lockup (`-dark` in the dark theme) with no animation, and no screen header carries a logo. | SHL-062 |
| SHT-074 | e2e-web | **Given** a signed-in user **when** `g` then `r` is typed outside a text field **then** Rentals opens, and `g` then `f` does nothing for a user without Finance; `/` focuses the list's search box; `?` opens the shortcut list; ⌘Enter runs the primary of an open dialog; Esc closes it without cancelling a flow; and a single letter alone triggers no command. | SHL-063 |
| SHT-075 | e2e-web | **Given** focus is not in a text field **when** a serial arrives as keystrokes less than 30 ms apart ending in Enter **then** the asset opens through the lookup of the search dialog and no `g` shortcut fires; **given** focus in a flow's `ScanField` **then** the burst goes to the field; **given** a serial of another organization **then** the result is the neutral not-found message of SHL-007. | SHL-063, SHL-007 |
| SHT-076 | e2e-web | **Given** a workspace that is not activated **when** the sidebar renders **then** the row "Continue setup · n of 8" shows above Home and opens the checklist at `/welcome`; **given** activation (ONB-004) **then** the row is gone; the row has no badge. | SHL-064 |
| SHT-077 | visual | **Given** the web frame in light and dark at xl, md and below md **when** screenshots and computed sizes are checked **then** the horizontal lockup is 20 px high with the sidebar expanded, the mark alone is 24 px in the rail and the narrow top bar, the `-dark` artwork shows in dark, and the organization name sits below the lockup. | SHL-065 |
| SHT-078 | e2e-web | **Given** navigation from Rentals to a rental and on to Hand over **when** each route loads **then** the sidebar and top bar are not remounted, only the main content changes, and the rental page uses the standard page header (breadcrumb, mono ID and title, one stamp, meta line, proof line, actions). | SHL-066 |
| SHT-079 | e2e-web | **Given** each role **when** `/settings/rates` is opened **then** an owner loads it, and operations, warehouse and technician see SHL-S09 (403); **and** the Finance item lists no price-policy entry. | SHL-067, SHL-018 |
| SHT-080 | e2e-web | **Given** an offline device that also holds another user's commands **when** the shell renders **then** only the offline banner shows and the held notice waits; **given** an update-required state with the device offline **then** only the update message shows; **given** re-auth and offline together **then** only re-auth shows; when the higher message clears the next one appears, and two banners are never stacked. | SHL-025 |
| SHT-081 | e2e-web | **Given** a link whose recipient has a preferred language `hi-IN`, one with none and an org default `en-IN`, and one with an unknown language **when** each opens **then** the page shows Hindi, English and English, the header switch lists English and हिन्दी, switching changes the page language without reloading the token or consuming the link, and the invalid page keeps the same switch with no organization name. | SHL-036, SHL-041 |
| SHT-082 | unit | **Given** each combination of connection, queue and auth state on mobile **when** the pill selector runs **then** exactly one of All synced, Sending N…, N waiting, N not accepted, Sign in to send, Offline returns, "N not accepted" wins over the others, each has an icon and text, and tapping it opens Waiting to send. | SHL-026 |
| SHT-083 | e2e-mobile | **Given** a new install on a slow connection **when** the first sync is in progress **then** "Getting your jobs ready · n of N" shows and no offline promise is made; **when** the first full checkpoint is reached **then** Today shows "Ready to work offline" once, inline, and This phone shows the same status; **given** a later launch **then** it is not shown again. | SHL-050 |
| SHT-084 | e2e-web | **Given** each role and an `executing` RETURN **when** `/actions/:actionId/return` is opened **then** owner and operations load GP-S14, warehouse loads it only for an assigned action, a technician and a user without `return.scanIn` see SHL-S09 (403), an id of another organization or not in the replica shows the 404 variant with no identifier echoed, the breadcrumb reads Home > Actions > {action} > Receive return, and the sidebar and top bar are not remounted on entry. (amended 2026-12-01, integration) | SHL-068, SHL-018, SHL-019 |
| SHT-085 | e2e-web | **Given** an active support grant and a long scrolling page **when** the page is scrolled and the viewport is resized across xl, md and below md **then** `SupportSessionBar` stays in the slot above the top bar and never scrolls away, the sidebar and top bar are not remounted when it appears or ends, and with no active grant the slot has zero height. (amended 2026-12-01, integration) | SHL-069 |
| SHT-086 | e2e-web | **Given** each role **when** `/settings/plan` is opened **then** an owner loads Plan and billing under Settings with the breadcrumb "Home > Settings > Plan and billing"; operations, warehouse and technician see the 404 variant and no sidebar entry; and **given** a handover flow open **then** `PlanBanner` never renders on it. (amended 2026-12-01, integration) | SHL-070 |
| SHT-087 | e2e-mobile | **Given** each role **when** More opens **then** the rows are exactly those of SHL-010 (no Plan, Settings or Status row); **when** Help opens **then** it lists "Help and support" and "Service status"; **when** This phone opens **then** "About this app" is its last row. (amended 2026-12-01, integration) | SHL-071 |

Test coverage required by the template:
- Happy paths: SHT-001, 007, 013, 028.
- Failure paths: SHT-004, 008, 019, 031, 034, 043.
- Offline behaviour: SHT-024, 026, 044, 054, 071, 080.
- Revoked permission: SHT-004, 019, 030 (held commands after a user change), 037, 084.
- Tenant isolation: SHT-008, 025, 037, 056, 084.
- UI states from §6.4: S01 SHT-001/026/054, S02 SHT-011, S03 SHT-013/016/084, S04 SHT-023/024/025, S05 SHT-040/042/044, S06 SHT-028/029, S07 SHT-031/032, S08 SHT-030, S09 SHT-004/020/033, S10 SHT-034, S11 SHT-035, S12 SHT-026/027/036/038/054, S13 SHT-007/008/009, S14 SHT-064/066/067, S15 SHT-071.

Tools: Vitest, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SHL-OQ-01 | Should `operations` see Settings (a limited subset such as notification templates and branding), or owner only? | Owner only in P0; custom roles (CFG-02) can grant `org.settings.manage` | Decided 2026-10-28: answered by workspace-and-team (WSP): operations sees no Settings, only a read-only Team list. |
| SHL-OQ-02 | Should `warehouse` see Reports (for example a dispatch list)? | Hidden; Home shows what warehouse needs | Answered by home-and-reports §5.z: **no**, Home carries what warehouse needs (recorded 2026-12-01, integration) |
| SHL-OQ-03 | Should update-required block the whole app or allow read-only browsing? | Block; the queue is kept | |
| SHL-OQ-04 | Strip the token from the address bar after the link page loads (`history.replaceState`)? It reduces leakage by screenshots but breaks reload. | Do not strip; rely on `no-referrer` and single use (decide with `secure-links`) | |
| SHL-OQ-05 | Can a recipient choose a language on the link page, or is it the organization default only? | Organization default only in P0; Hindi ships with the org setting | **Answered 2026-10-30 (SHC-09, H-33 #3):** the link shell uses the recipient's preferred language if set, else the organization default, with a language switch (English, हिन्दी) in the header (SHL-036, SHL-041) |
| SHL-OQ-06 | Should presence be switchable off per organization (privacy)? | On; owner can disable in Settings in P1 | |
| SHL-OQ-07 | Does a technician's Assets tab show "assigned only" assets, or all assets with a read-only view? | Assigned only (matches sync scope in CMD §3) | Answered by the workspace-and-team matrix: `asset.read` for a technician is scoped to assets on actions assigned to them. Applies to the web sidebar Assets item; the mobile Assets tab is v1.x (recorded 2026-12-01, integration) |
| SHL-OQ-08 | Privacy page URL and owner for the link-shell footer. | Static page on the product domain, owned by the founder | Answered 2026-10-29 by privacy-terms-and-data-lifecycle LGL-008: the footer links the organization's recipient privacy notice LGL-S06 |
| SHL-OQ-09 | Should switching organization keep a per-organization local database (fast switch) or wipe and resync? | Wipe and resync (SHL-024); revisit if switches are common | |
| SHL-OQ-10 | Should the Scan dock also appear on the Assets tab? | No in Wave 7 (only HOM-S02 and SA-S01, UX review rec. 9). Revisit with field feedback | **Decided 2026-10-30 (SHL-C2, founder ruling 1):** the Scan button is Today's ink primary, and the `ScanDock` slot is secondary on any other screen that mounts it. The Assets tab is v1.x |
| SHL-OQ-11 | Where do the Assets, Rentals and Actions tabs sit next to Due when they ship in v1.x, and how many tabs is too many on a phone? | Undecided; the v1 bar is Today, Due, More (SHL-001). Decide with field feedback when the first of them ships | |
| SHL-OQ-12 | SHL-006 and SHL-S13 resolve `/q/<code>` to the asset detail screen, but CAT-C1 and CAT-C2 make the mobile scan result the unit card (CAT-S07) and move CAT-S02 to v1.x. What does the QR link open on mobile in v1? | Open the unit card (CAT-S07 result) with its one primary from the user's own jobs; not applied here until the asset-catalog writer confirms | |
| SHL-OQ-13 | The mobile pill (SHL-026) lists All synced, Sending N…, N waiting, N not accepted and Sign in to send, but has no state for offline with nothing waiting. | Keep "Offline" for that case, as on web; confirm with the mobile designer | |
| SHL-OQ-14 | Wave 7 specs asked app-shell for entries that are not applied yet: plans-and-subscription (Settings → Plan and billing on web; More → Plan, owner, read-only on mobile; a `PlanBanner` host), platform-admin-and-support ("Help and support"; its `SupportSessionBar` slot is now applied as SHL-069), platform-operations-and-trust ("Service status" in Help and More), mobile-release-and-versioning ("About this app" under More → Settings) and product-telemetry (usage-data link in Settings → Privacy, v1.x). The mobile ones conflict with the founder-accepted v1 More list (SHL-010, SHL-C3), which has no Settings or Plan row. (added 2026-12-01, integration) | Web: add Settings → Plan and billing to §6.1.1 and §6.3 when those specs are next integrated (the `PlanBanner` host stays off field flows, DS-052). Mobile v1: no new More row; "Service status" and "Help and support" sit behind the Help row, "About this app" sits at the end of This phone (SHL-S15), and More → Plan is v1.x | Decided (founder, 2026-12-01): proposed default |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §3 item 2. Founder decision 2026-12-18: the proposed default is accepted (Decided). The Decision cell above is unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| SHL-OQ-12 | Decided 2026-12-18 (founder: all defaults accepted): on mobile, keep the default above (the unit card, as slice-1 client plan §7 point 7 already applies). On the web, `/q/:code` sends signed-in staff with `asset.read` to `/assets/:assetId` (CAT-S02); anyone else sees the neutral page "Nothing to show for this label" (the SVC-003 text) with a quiet "Staff sign in" that continues to the unit after sign-in (SHL-008) | The web has the asset detail; the public report page (SRV-01) is v1.x, so a stranger who scans a label sees nothing |

## 9. Traceability

Requirements SHL-001…071 each map to at least one test in SHT-001…087 (integration 2026-12-01: SHL-070 by SHT-086; SHL-071 by SHT-087; SHL-068 by SHT-084; SHL-069 by SHT-085; SHL-051…054 by SHT-057…060; Wave 7: SHL-004 by SHT-005, SHT-061, SHT-062; SHL-025 by SHT-026, SHT-063; SHL-055 by SHT-064, SHT-067, SHT-068; SHL-056 by SHT-065; SHL-057 by SHT-066; design round 2026-10-30: SHL-058 by SHT-069, SHL-059 by SHT-070, SHL-060 by SHT-071, SHL-061 by SHT-072, SHL-062 by SHT-073, SHL-063 by SHT-074 and SHT-075, SHL-064 by SHT-076, SHL-065 by SHT-077, SHL-066 by SHT-078, SHL-067 by SHT-079; amended SHL-025 also by SHT-080, SHL-036 and SHL-041 by SHT-081, SHL-026 by SHT-082, SHL-050 by SHT-083) (§7 "Proves" column). Every test proves at least one requirement. Screens SHL-S01…S15 appear in §6.3 (as regions or elements), §6.4, §6.6, §6.7 and §6.8. No requirement is verified by design review only; layout details of §6.2 wireframes are checked by SHT-055 (visual).
