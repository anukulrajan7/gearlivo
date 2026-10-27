# Workspace & team — spec

- **Kind:** Full
- **Status:** Draft
- **Date:** 2026-10-27
- **PRD IDs owned:** FND-01, FND-02, CFG-01
- **PRD IDs contributed:** ACT-04 (approval points and thresholds), FND-06 (audit events for membership, roles, settings), §9.2 identity and tenant isolation
- **§5.2 scenarios tested:** none directly. WST-016 supports CMD-021 (permission revoked while commands are queued).
- **Research:** [`docs/research/workspace-and-team.md`](../../research/workspace-and-team.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md)
- **Platforms:**
  - Web admin: full.
  - Mobile: sign in, create workspace, accept invite, profile and sessions.
- **Prefixes:** requirements `WSP-` · tests `WST-` · screens `WSP-S` · open questions `WSP-OQ-` · copy namespace `wsp.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). This spec is the **single writer of the default role × permission matrix** ([Appendix A](#appendix-a-default-role--permission-matrix)).

## 1. Job to be done

An owner of a 300-laptop rental business signs up on their phone, names the company, and invites a warehouse lead, two delivery staff and a technician. Each person should see only what their job needs, from the first minute.

Later the owner changes working hours for Diwali, raises the amount above which deposit deductions need approval, and removes a staff member who left. That person's phone must stop seeing company data immediately.

Today this means shared spreadsheet logins and WhatsApp groups nobody can remove people from.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Email OTP and magic-link sign-in (Better Auth, system email via Resend) | Passwords, SSO, passkeys → open question WSP-OQ-01 |
| Create workspace: name, INR, timezone, business contact | Demo workspace → [onboarding-and-import](../onboarding-and-import/spec.md) (H-14) |
| Invite, accept, resend, revoke invite; change role; remove member; leave org | Custom roles → outline `policies-templates-and-custom-roles` (CFG-02, P1) |
| Last-owner protection and ownership transfer | Branches and per-branch permissions → outline `branches-and-stock-locations` (FND-08, P2) |
| Org settings: general, working hours, holidays, approval points and thresholds | Business policy rules and SLA → outline `policies-templates-and-custom-roles` (ACT-08) |
| Profile, own sessions, owner revoking a member's sessions | Org switcher UI → [app-shell](../app-shell/spec.md) (this spec owns membership data) |
| Default role × permission matrix (Appendix A) | Billing for the Gearlivo subscription → not in product scope yet |
| Audit events for every membership, role, settings and session change | The history UI → `search-and-history` (FND-06 owner) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: orgs, members and settings. They are **account administration**, not work items. Nothing here can be assigned, tracked or discussed. |
| Can people send free-form messages to each other here? | No. Invites are system emails with fixed wording. There is no message field on an invite. |
| Would this look at home in a generic project or helpdesk tool? | Membership screens exist in every SaaS. The overlap risk is only if teams get chat, mentions or task assignment, and none exist here. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "Team" page grows a feed, chat or @mentions | Team page = member list + role + status only. No feed, no messaging. |
| Invite email gets a personal note field | Fixed system template with org name and inviter name only (verified facts). |
| Member detail shows a "to-do" list | It shows a **count** of open typed Smart Actions assigned to them, linking to the Actions list filter. There is no task object. |
| Approval settings become a workflow builder | Fixed approval points per command type, with on/off and an amount threshold. No chains or custom steps. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| Any signed-in user | `org.create`, `org.switch`, `member.leave`, `profile.update`, `session.revoke` (own sessions) | Anything inside an org they don't belong to |
| `owner` | `member.manage` (invite, resend, revoke invite, change role, remove), `org.settings.manage`, `approvalPolicy.manage`, `session.revokeOthers` | Remove or demote the **last** owner (WSP-016) |
| `operations` | Read the team list (names, roles, status) | Invite, change roles, settings, approval policy |
| `warehouse` | Own profile and sessions | Team list, settings |
| `technician` | Own profile and sessions | Team list, settings |

**All** default permissions for every spec are in [Appendix A](#appendix-a-default-role--permission-matrix). A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Sign-in

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-001 | When a user enters a well-formed email, the system shall send a 6-digit one-time code and a magic link (system email), both valid for 10 minutes and single-use. | event | FND-01, §9.2 |
| WSP-002 | The system shall respond identically whether or not the email already has an account, so that sign-in does not reveal which emails exist. | ubiquitous | §9.4 |
| WSP-003 | If more than 5 codes are requested for one email within an hour, or 5 wrong codes are entered for one code, then the system shall respond `429 RATE_LIMITED` with `Retry-After`, and invalidate the current code after the 5th wrong attempt. | unwanted | §9.4 |
| WSP-004 | When a code or magic link is verified, the system shall create a database session (ADR-0006) bound to the device and platform. A first-time email gets a user record with no org membership. | event | §9.2 |
| WSP-005 | If a code or link is expired, already used, or wrong, then the system shall reject it with `OTP_INVALID`, without saying which of the three it was. | unwanted | §9.4 |

### 4.2 Workspace

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-006 | When a signed-in user creates a workspace with a name, timezone (default `Asia/Kolkata`) and business contact email, the system shall create an organization with currency INR and make that user its `owner`. | event | FND-01 |
| WSP-007 | The system shall create each organization with its own `org_id`, under which every row is isolated by forced row-level security (CMD-032). A new organization sees no data from any other. | ubiquitous | FND-01, §9.2 |
| WSP-008 | The system shall allow one user to be a member of several organizations, with exactly one active organization per session (H-22). | ubiquitous | §9.2 |

### 4.3 Members and invites

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-009 | When an owner invites an email with a role (`owner`, `operations`, `warehouse`, `technician`), the system shall create a pending invite and send a system email containing a single-use invite link that expires after 7 days (WSP-OQ-02). | event | FND-02 |
| WSP-010 | If the invited email already has an active membership in this organization, then the system shall reject the invite with `ALREADY_MEMBER`. | unwanted | FND-02 |
| WSP-011 | When an invite link is accepted, the system shall require the user to be signed in with the **invited** email, and then create the membership with the invited role. Otherwise it shall reject with `INVITE_EMAIL_MISMATCH`. | event | FND-02, §9.2 |
| WSP-012 | If an invite link is expired, revoked or already used, then the system shall show "This invite is no longer valid" and reveal no organization data. | unwanted | §9.4 |
| WSP-013 | The system shall list pending invites with email, role, inviter and expiry, and let an owner resend (at most 3 times per invite) or revoke each one. | ubiquitous | FND-02 |
| WSP-014 | When an owner changes a member's role, the system shall apply the new permissions from that member's next request, and change their sync scope within the sync-token lifetime (CMD-028). | event | FND-02, §9.2 |
| WSP-015 | When an owner removes a member, or a member leaves, the system shall end the membership and revoke all of that member's sessions **for this organization** immediately. It shall stop their sync for this organization (CMD-028), and reject any of their commands that are still queued with `FORBIDDEN` (CMD-021). | event | FND-02, §9.2 |
| WSP-016 | If a role change, removal or leave would leave the organization with no active `owner`, then the system shall reject it with `LAST_OWNER`. | unwanted | FND-02 |
| WSP-017 | The system shall keep a removed member's name on every historical record they authored, labelled "Former member". It shall never delete or reassign their history. | ubiquitous | FND-06, §5.1 #3 |
| WSP-018 | When a member who has open assigned Smart Actions is removed, the system shall keep those actions assigned and flag them as "Assignee no longer in team" for reassignment. It shall not reassign them automatically. | event | ACT-03 |
| WSP-019 | The system shall decide every permission check from the default role × permission matrix (Appendix A) held in code (`packages/domain`), plus the attribute rules of the owning spec. Each role shall see only the data and actions that matrix permits. | ubiquitous | FND-02 |

### 4.4 Organization settings

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-020 | When a user with `org.settings.manage` updates the organization name, business contact, timezone, working hours per weekday, or holiday dates, the system shall save the change and write an audit event with the old and new values. | event | CFG-01, FND-06 |
| WSP-021 | When the organization timezone changes, the system shall apply it to display, due-time defaults and reminders from then on, and shall **not** change any stored contractual calendar date (rental start and end dates). | event | CFG-01, §5.1 #8 |
| WSP-022 | The system shall expose working hours and holidays to other specs as the org calendar used for default due times and reminder scheduling. | ubiquitous | CFG-01 |
| WSP-023 | The system shall provide a fixed set of approval points, each with on/off and an optional amount threshold in paise: deposit adjustment, charge/fee, cancellation after reservation, replacement, extension, vendor cost over estimate. Deposit adjustment is always on. | ubiquitous | ACT-04, CFG-01 |
| WSP-024 | The system shall enforce separation of duties for every approval point: the proposer can never approve their own proposal. No setting can turn this off. | ubiquitous | ACT-04 |
| WSP-025 | When the approval policy changes, the system shall save a new policy version. Each proposal records the policy version it was evaluated under, and later changes do not alter decisions already made. | event | ACT-04, FND-06 |

### 4.5 Profile and sessions

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-026 | The system shall let every user edit their display name and preferred language from the 7 supported locales (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`; H-24). | ubiquitous | §2.2 |
| WSP-027 | The system shall list a user's own active sessions with device name, platform, sign-in time and last activity (no location), and let them revoke any session other than the current one. | ubiquitous | §9.4 |
| WSP-028 | When an owner revokes all sessions of a member, the system shall end those sessions immediately, without removing the membership. | event | §9.4 |
| WSP-029 | If a session expires from inactivity (WSP-OQ-03), then the system shall require sign-in again, and the device's queued commands follow CMD-019. | unwanted | §9.2 |

### 4.6 Audit, isolation and authorization

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-030 | The system shall write an append-only audit event, with actor, time and before/after, for: workspace creation, invite sent/resent/revoked/accepted, role change, member removal or leave, settings change, approval-policy change, session revocation, and denied attempts at any of these. | ubiquitous | FND-06, §9.4 |
| WSP-031 | If any request targets an invite, membership, setting or session of an organization other than the session's active organization, then the system shall respond `404 NOT_FOUND`, revealing nothing. | unwanted | §9.2 |
| WSP-032 | The system shall check `member.manage`, `org.settings.manage`, `approvalPolicy.manage` and `session.revokeOthers` on the server for every command in this spec, whatever the UI shows. | ubiquitous | FND-02 |

### 4.7 UI behaviour

| ID | Requirement | Type | PRD |
|---|---|---|---|
| WSP-033 | When a user is about to remove a member, demote an owner, change the timezone or turn off an approval point, the UI shall use `ConfirmDangerous` with the specific consequence text from §6.5. | event | §3.4 |
| WSP-034 | The code input shall support platform one-time-code autofill (iOS `oneTimeCode`, Android SMS-retriever-free autofill from email apps, and web `autocomplete="one-time-code"`), and announce errors in a polite live region. | ubiquitous | §9.4 |
| WSP-035 | While a user has no organization membership, the app shall show only "Create a workspace" and "Waiting for an invite? Ask your admin to invite \<email\>". | state | FND-01 |
| WSP-036 | The settings screens shall be hidden from users without `org.settings.manage`. The team list shall be read-only for `operations`, and hidden for `warehouse` and `technician`. | ubiquitous | FND-02 |
| WSP-037 | Where separation of duties is shown in approval settings, the UI shall show it as a locked "Always on" row with the reason "The person who proposes can never approve". | optional | ACT-04 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). All are **online-only**.

| Command | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|
| `org.create` | signed in | New org; caller is `owner` | `VALIDATION_FAILED` | WSP-006, WSP-007 |
| `member.invite` | `member.manage` | Pending invite + system email | `ALREADY_MEMBER`, `VALIDATION_FAILED`, `RATE_LIMITED` | WSP-009, WSP-010 |
| `member.resendInvite` | `member.manage` | New expiry; email re-sent | `INVITE_INVALID`, `RATE_LIMITED` | WSP-013 |
| `member.revokeInvite` | `member.manage` | Invite revoked | `INVITE_INVALID` | WSP-013 |
| `member.acceptInvite` | invite token + signed-in email match | Membership created | `INVITE_INVALID`, `INVITE_EMAIL_MISMATCH` | WSP-011, WSP-012 |
| `member.changeRole` | `member.manage` | Role updated | `LAST_OWNER`, `NOT_FOUND` | WSP-014, WSP-016 |
| `member.remove` | `member.manage` | Membership ended; sessions revoked | `LAST_OWNER`, `NOT_FOUND` | WSP-015..018 |
| `member.leave` | own membership | Membership ended | `LAST_OWNER` | WSP-015, WSP-016 |
| `org.settings.update` | `org.settings.manage` | Settings saved + audit | `VALIDATION_FAILED` | WSP-020..022 |
| `approvalPolicy.update` | `approvalPolicy.manage` | New policy version | `VALIDATION_FAILED` | WSP-023..025 |
| `profile.update` | own profile | Name/language saved | `VALIDATION_FAILED` | WSP-026 |
| `session.revoke` | own session, or `session.revokeOthers` | Session(s) ended | `NOT_FOUND` | WSP-027, WSP-028 |

Sign-in endpoints (`auth.code.request`, `auth.code.verify`, `auth.magicLink.verify`) are Better Auth routes outside the command pipeline. They are unauthenticated and rate-limited (WSP-001..005).

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `org.create`, `member.resendInvite`, `member.revokeInvite`, `member.acceptInvite`, `member.remove`, `member.leave`, `org.settings.update`, `approvalPolicy.update`, `profile.update`, `session.revoke`. (`member.invite` and `member.changeRole` are already registered.) |
| CMD §5.2 errors | `409 LAST_OWNER` (`wsp.error.lastOwner`) · `409 ALREADY_MEMBER` (`wsp.error.alreadyMember`) · `410 INVITE_INVALID` (`wsp.error.inviteInvalid`) · `403 INVITE_EMAIL_MISMATCH` (`wsp.error.inviteEmailMismatch`) · `422 OTP_INVALID` (`wsp.error.codeInvalid`) · `404 NOT_FOUND` (shared with app-shell's request) |
| Permission keys | `member.manage`, `org.settings.manage`, `approvalPolicy.manage`, `session.revokeOthers`, plus the full Appendix A matrix |

### 5.y Design-system requests

- `OtpInput`: a variant of the shadcn `InputOTP` (web) and RNR equivalent, with one-time-code autofill and live-region errors. If RNR lacks it, add it to the design-system gap table.
- `WeekHoursEditor`: a per-weekday open/close time grid (keyboard-operable). Built from existing primitives (Switch + time selects); no new composite if DS agrees.

### 5.z Cross-spec asks

- **smart-actions:** consume "Assignee no longer in team" (WSP-018) as a derived flag; show it in the Actions list and on Home.
- **home-and-reports:** an exception row for actions whose assignee was removed.
- **notifications:** use the org calendar (WSP-022) for reminder timing; invites and codes use `notice.type = otp` / a new `member_invite` type. **Vocabulary ask:** add `member_invite` to `notice.type`.
- **search-and-history:** render "Former member" (WSP-017) for actors without an active membership.
- **app-shell:** the org switcher reads memberships from this spec; SHL-OQ-01 (does operations see Settings?) is answered here as **no**: operations gets a read-only Team list only.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Settings live under **Settings** in the web sidebar (owner) and **More → Settings** on mobile (owner, read-only on mobile in P0). Profile & sessions live in the user menu (web) and **More → Profile & sessions** (mobile).

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| WSP-S01 | Sign in | W, M | `/sign-in`; app launch when signed out | anyone | Send code | Launch, sign-out, session expiry | WSP-001..003 |
| WSP-S02 | Enter code | W, M | `/sign-in/code`; magic link `/auth/link/:token` | anyone | Verify | From S01; email link | WSP-004, WSP-005, WSP-034 |
| WSP-S03 | No workspace yet | W, M | `/welcome` | signed in, 0 memberships | Create a workspace | After first sign-in | WSP-035 |
| WSP-S04 | Create workspace | W, M | `/welcome/create` | signed in | Create workspace | S03; org switcher "New workspace" | WSP-006..008 |
| WSP-S05 | Accept invite | W, M | `/invite/:token` (universal link) | invitee | Join \<org\> | Invite email | WSP-011, WSP-012 |
| WSP-S06 | Team | W | `/settings/team` | owner (full), operations (read-only) | Invite member | Sidebar → Settings → Team | WSP-013, WSP-036 |
| WSP-S07 | Invite member (dialog) | W | over S06 | owner | Send invite | S06 | WSP-009, WSP-010 |
| WSP-S08 | Member detail | W | `/settings/team/:memberId` | owner | Change role | S06 row | WSP-014..018, WSP-028 |
| WSP-S09 | Settings: General & hours | W | `/settings/general` | owner | Save changes | Sidebar → Settings | WSP-020..022 |
| WSP-S10 | Settings: Approvals | W | `/settings/approvals` | owner | Save policy | Settings tabs | WSP-023..025, WSP-037 |
| WSP-S11 | Profile & sessions | W, M | `/account`; More → Profile & sessions | everyone | Save profile | User menu; More tab | WSP-026..029 |

### 6.2 Per-screen spec

#### WSP-S01 Sign in / WSP-S02 Enter code

- **Purpose:** the gateway to everything else.
- **Content priority:**
  1. Product name and purpose line
  2. Email field
  3. Primary "Send code"
  4. Neutral note "We'll email you a 6-digit code"
  5. Legal footer
- **On S02:**
  1. "Code sent to \<email\>"
  2. `OtpInput` (6 cells)
  3. Primary "Verify"
  4. "Resend code" (disabled with a countdown)
  5. "Use a different email"
- **Data:** none. Better Auth endpoints only.

```
Mobile S01                         Mobile S02
┌──────────────────────────┐      ┌──────────────────────────┐
│  Gearlivo                │      │  ← Back                  │
│  Run your rental fleet   │      │  Enter the code          │
│                          │      │  Sent to a@acme.in       │
│  Work email              │      │  ┌─┐┌─┐┌─┐ ┌─┐┌─┐┌─┐    │
│  [ a@acme.in          ]  │      │  └─┘└─┘└─┘ └─┘└─┘└─┘    │
│                          │      │  (error text, live)      │
│  [   Send code   ]       │      │  [     Verify     ]      │
│  We'll email a 6-digit   │      │  Resend in 0:42          │
│  code. No password.      │      │  Use a different email   │
└──────────────────────────┘      └──────────────────────────┘
```

#### WSP-S03 No workspace yet / WSP-S04 Create workspace

- **Purpose:** first-run fork (FND-01).
- **S03 content:**
  1. "You're not in a workspace yet"
  2. Primary "Create a workspace"
  3. "Waiting for an invite? Ask your admin to invite \<email\>"
  4. Sign out
- **S04 fields** (single column):
  1. Business name (required)
  2. Timezone (searchable select, default Asia/Kolkata)
  3. Business contact email (prefilled with the user's email)
  4. Business phone (optional)
  5. Currency shown read-only as "Indian rupee (₹), more later"
- **Primary:** "Create workspace". On success, go to Home; onboarding takes over.

#### WSP-S05 Accept invite

- **Purpose:** join an organization from an emailed link.
- **Content:**
  1. "\<Inviter\> invited you to \<Org\> as \<Role\>"
  2. What the role can do (2–3 plain lines from Appendix A)
  3. Primary "Join \<Org\>"
  4. Signed in as \<email\>, with "Not you? Switch account"
- **Email mismatch:** an error state explaining which email the invite was sent to (masked: `a•••@acme.in`), with "Sign in with that email".
- **Invalid:** a neutral page (WSP-012) using `EmptyState`.

#### WSP-S06 Team / WSP-S07 Invite member

- **Purpose:** who is in the team, and their role (FND-02).
- **Content priority:**
  1. Members `DataTable`: name, email, role `StateBadge`-style label, status (active / invited / former), last active, open assigned actions count
  2. Pending invites section
  3. Primary "Invite member"
- **Filters:** role, status. Sorting and filtering happen server-side.
- **Operations** see the same table without actions (read-only).
- **S07 dialog:**
  1. Email
  2. Role radio group, each role with a one-line description
  3. Primary "Send invite"
  4. Note "They'll get an email from Gearlivo; the link works for 7 days"

```
Web S06 (lg+)
┌ Settings ─────────────────────────────────────────────────────────────┐
│ General · Team · Approvals                          [ + Invite member ] │
│ Members (6)                     Role ▾  Status ▾                       │
│ ┌──────────────┬─────────────────┬────────────┬─────────┬──────┬─────┐ │
│ │ Name         │ Email           │ Role       │ Status  │ Last │ Open│ │
│ │ Priya Rao    │ priya@acme.in   │ Owner      │ Active  │ 2m   │ 0   │ │
│ │ Arjun K      │ arjun@acme.in   │ Warehouse  │ Active  │ 1h   │ 4 ⚑ │ │
│ └──────────────┴─────────────────┴────────────┴─────────┴──────┴─────┘ │
│ Pending invites (1)                                                    │
│ sana@acme.in · Technician · expires 3 Nov · Resend · Revoke            │
└────────────────────────────────────────────────────────────────────────┘
```

#### WSP-S08 Member detail

- **Purpose:** change role, see sessions, remove.
- **Content:**
  1. `RecordHeader`: name, email, role, status
  2. Role select + "Save role"
  3. Open assigned actions: a count linking to the Actions list filtered by assignee, with the "Assignee no longer in team" flag if removed
  4. Sessions list + "Sign out of all devices"
  5. Danger zone: "Remove from team"
- **Last-owner guard:** the role select and Remove are disabled with `DisabledReason` "\<Org\> needs at least one owner".

#### WSP-S09 Settings: General & hours

- **Sections:**
  1. Business details (name, contact email, phone)
  2. Timezone (change → `ConfirmDangerous`)
  3. Working hours (`WeekHoursEditor`)
  4. Holidays (date list: add/remove, each with a name)
- **Primary:** "Save changes" (sticky `PrimaryActionBar`). Unsaved changes trigger a navigation guard.

#### WSP-S10 Settings: Approvals

- **Purpose:** decide what needs a second person (ACT-04).
- **Content:** a fixed list of approval points. Each row shows: name, one-line explanation, Switch, threshold (`MoneyAmount` input, optional), and "Policy version N, changed by X on D".
- **Locked rows:**
  - "Deposit adjustment: always on"
  - "Separation of duties: always on" with its reason (WSP-037)
- **Primary:** "Save policy" (creates a new version).

```
Web S10
┌ Approvals ──────────────────────────────────────────────── v3 · Priya · 21 Oct ┐
│ Separation of duties   The person who proposes can never approve   🔒 Always on │
│ Deposit adjustment     Deducting from a customer's deposit          🔒 Always on │
│ Charges and fees       Late fees, damage charges                   [■] ≥ ₹ [500] │
│ Cancel after reserve   Cancelling a reserved rental                [■]           │
│ Replacement            Sending a replacement device                [■]           │
│ Extension              Extending rental dates                      [□]           │
│ Vendor cost over est.  Repair cost above the vendor's estimate     [■] ≥ ₹ [0]   │
│                                                         [ Save policy ]          │
└──────────────────────────────────────────────────────────────────────────────────┘
```

#### WSP-S11 Profile & sessions

- **Content:**
  1. Display name
  2. Language: a picker with the 7 locales, each shown in its own script (English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, मराठी, বাংলা). Changing it re-renders immediately; stored data is unchanged
  3. Sessions list: this device first, labelled "This device"; each other session has "Sign out"
  4. Sign out (CMD-029 dialog)
- **Mobile:** a single scrolling screen under More.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Email field, form fields | `Input`, `Label`, `Form` (react-hook-form + zod) | `Input`, `Label` | — | Errors associated with fields |
| Code entry | `InputOTP` | RNR input group (gap → DS) | `OtpInput` (DS request §5.y) | Autofill one-time-code |
| Primary buttons | `Button` | `Button` | `PrimaryActionBar` | One primary per screen |
| Timezone select | `Command` + `Popover` (combobox) | Native picker sheet | — | Searchable |
| Members table | TanStack Table + `Table` | — (web only) | `DataTable` | Server-side sort and filter |
| Role choice | `RadioGroup` | `RadioGroup` | — | Each option has a description |
| Role / status label | `Badge` | `Badge` | `StateBadge` | Text + icon, never colour alone |
| Settings tabs | `Tabs` | — | — | Web only |
| Working hours | `Switch` + `Select` | — | `WeekHoursEditor` (DS request) | Keyboard-operable |
| Holidays | `Calendar` in `Popover` + list | — | `DateRangeField` (single-date mode) | Org timezone |
| Threshold amount | `Input` (numeric) | — | `MoneyAmount` (input variant) | Paise underneath |
| Locked policy rows | `Switch` disabled + `Tooltip` | — | `DisabledReason` | Reason visible as text, not only in a tooltip |
| Confirmations | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Consequence text |
| Sessions list | `Card` list | `RecordList` | — | "This device" first |
| Empty, invalid, error | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton` | — |
| Page header | — | — | `RecordHeader` (S08) | — |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ S11 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| WSP-S01 | Button spinner "Sending…" | form | n/a | form | n/a | `OfflineBanner`; Send disabled `common.needsConnection` | "Sending…" | n/a (online-only) | → S02 | `RATE_LIMITED` → `wsp.signin.tooMany` | n/a | n/a | Send until email valid | `wsp.error.generic` |
| WSP-S02 | "Verifying…" | 6 empty cells | n/a | — | n/a | Verify disabled | "Verifying…" | n/a | → S03 / Home | `OTP_INVALID` → `wsp.error.codeInvalid`; `RATE_LIMITED` → `wsp.signin.tooMany` | n/a | n/a | Resend with countdown | `wsp.error.generic` |
| WSP-S03 | skeleton | `wsp.welcome.title` | n/a | n/a | n/a | Create disabled | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `wsp.error.generic` |
| WSP-S04 | — | form with defaults | n/a | form | n/a | Create disabled | "Creating…" | n/a | → Home | `VALIDATION_FAILED` per field | n/a | n/a | Create until name valid | `wsp.error.generic` |
| WSP-S05 | skeleton | n/a | n/a | invite card | n/a | Join disabled | "Joining…" | n/a | → Home of org | `INVITE_INVALID` → `wsp.invite.invalid`; `INVITE_EMAIL_MISMATCH` → `wsp.error.inviteEmailMismatch` | n/a | n/a | n/a | `wsp.error.generic` |
| WSP-S06 | table skeleton | owner only (1 row) + `wsp.team.inviteHint` | `wsp.team.noMatch` | table | `StaleLabel` | read-only + banner | n/a | n/a | n/a | n/a | n/a | hidden for warehouse, technician | Invite hidden for operations | `ErrorState` |
| WSP-S07 | n/a | form | n/a | form | n/a | Send disabled | "Sending…" | n/a | toast `wsp.invite.sent` | `ALREADY_MEMBER` → `wsp.error.alreadyMember` | n/a | owner only | Send until email + role valid | `wsp.error.generic` |
| WSP-S08 | skeleton | n/a | n/a | detail | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.member.saved` | `LAST_OWNER` → `wsp.error.lastOwner`; `NOT_FOUND` → `common.notAvailable` | n/a | owner only | Role/Remove disabled for last owner `wsp.member.lastOwnerReason` | `ErrorState` |
| WSP-S09 | skeleton | defaults | n/a | form | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.settings.saved` | `VALIDATION_FAILED` per field | n/a | owner only | Save until changed | `ErrorState` |
| WSP-S10 | skeleton | default policy v1 | n/a | list | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.approvals.saved` | `VALIDATION_FAILED` | n/a | owner only | Locked rows `wsp.approvals.sodReason` | `ErrorState` |
| WSP-S11 | skeleton | one session ("This device") | n/a | profile + sessions | n/a | profile read-only; Sign out per CMD-029 | "Saving…" / "Signing out…" | n/a | toast `wsp.profile.saved` | `NOT_FOUND` → session already gone (silent refresh) | n/a | n/a | Revoke disabled on "This device" `wsp.sessions.thisDeviceReason` | `ErrorState` |

All commands in this spec are online-only, so the `Queued` column is `n/a` throughout.

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU |
|---|---|---|---|---|
| `wsp.signin.title` | Sign in to Gearlivo | S01 heading | 40 | — |
| `wsp.signin.emailLabel` | Work email | Field label | 30 | — |
| `wsp.signin.send` | Send code | Primary | 20 | — |
| `wsp.signin.note` | We'll email you a 6-digit code. No password needed. | Neutral for new and existing users (WSP-002) | 80 | — |
| `wsp.signin.tooMany` | Too many attempts. Try again in {minutes, plural, one {# minute} other {# minutes}}. | Rate limit | 80 | `minutes` |
| `wsp.code.title` | Enter the code | S02 heading | 30 | — |
| `wsp.code.sentTo` | Sent to {email} | Under heading | 60 | `email` |
| `wsp.code.verify` | Verify | Primary | 15 | — |
| `wsp.code.resendIn` | Resend in {seconds}s | Countdown | 25 | `seconds` |
| `wsp.code.resend` | Resend code | Link | 20 | — |
| `wsp.code.otherEmail` | Use a different email | Link | 30 | — |
| `wsp.error.codeInvalid` | That code didn't work. Check the latest email or request a new code. | Doesn't say why (WSP-005) | 90 | — |
| `wsp.welcome.title` | You're not in a workspace yet | S03 | 40 | — |
| `wsp.welcome.create` | Create a workspace | Primary | 25 | — |
| `wsp.welcome.waitInvite` | Waiting for an invite? Ask your admin to invite {email}. | S03 helper | 80 | `email` |
| `wsp.create.title` | Create your workspace | S04 | 30 | — |
| `wsp.create.name` | Business name | Field | 25 | — |
| `wsp.create.timezone` | Timezone | Field; helper explains contract dates | 20 | — |
| `wsp.create.timezoneHelp` | Used for due dates, reminders and working hours. | Helper | 70 | — |
| `wsp.create.currency` | Currency: Indian rupee (₹) | Read-only line | 40 | — |
| `wsp.create.submit` | Create workspace | Primary | 25 | — |
| `wsp.invite.card` | {inviter} invited you to {org} as {role}. | S05 | 90 | `inviter`, `org`, `role` |
| `wsp.invite.join` | Join {org} | Primary | 30 | `org` |
| `wsp.invite.invalid` | This invite is no longer valid. Ask your admin for a new one. | Neutral (WSP-012) | 80 | — |
| `wsp.error.inviteEmailMismatch` | This invite was sent to {maskedEmail}. Sign in with that email to join. | Mismatch | 90 | `maskedEmail` |
| `wsp.team.title` | Team | S06 | 15 | — |
| `wsp.team.invite` | Invite member | Primary | 20 | — |
| `wsp.team.inviteHint` | Invite your warehouse, delivery and repair staff. Each sees only what their role needs. | First run | 110 | — |
| `wsp.team.noMatch` | No members match these filters | Filtered empty | 40 | — |
| `wsp.team.pending` | Pending invites ({count}) | Section | 30 | `count` |
| `wsp.team.formerMember` | Former member | Actor label (WSP-017) | 20 | — |
| `wsp.team.assigneeGone` | Assignee no longer in team | Flag (WSP-018) | 35 | — |
| `wsp.invite.dialogTitle` | Invite a team member | S07 | 30 | — |
| `wsp.invite.roleOwner` | Owner: everything, including money, settings and team | Role description | 70 | — |
| `wsp.invite.roleOperations` | Operations: rentals, customers, actions and deposits | Role description | 70 | — |
| `wsp.invite.roleWarehouse` | Warehouse: dispatch, returns and handovers | Role description | 70 | — |
| `wsp.invite.roleTechnician` | Technician: inspections and repairs assigned to them | Role description | 70 | — |
| `wsp.invite.note` | They'll get an email from Gearlivo. The link works for 7 days. | Helper | 70 | — |
| `wsp.invite.sent` | Invite sent to {email} | Toast | 50 | `email` |
| `wsp.error.alreadyMember` | {email} is already in this workspace. | Error | 60 | `email` |
| `wsp.member.saveRole` | Save role | Button | 15 | — |
| `wsp.member.remove` | Remove from team | Danger button | 25 | — |
| `wsp.member.removeConfirm` | Remove {name}? They'll be signed out of {org} on all devices right away. Their past work stays in history. Their {count, plural, one {# open action stays} other {# open actions stay}} assigned until you reassign. | `ConfirmDangerous` | 220 | `name`, `org`, `count` |
| `wsp.member.lastOwnerReason` | {org} needs at least one owner. Make someone else owner first. | `DisabledReason` | 80 | `org` |
| `wsp.error.lastOwner` | This would leave the workspace without an owner. | Error | 60 | — |
| `wsp.member.saved` | Changes saved | Toast | 20 | — |
| `wsp.member.signOutAll` | Sign out of all devices | Button | 30 | — |
| `wsp.settings.saved` | Settings saved | Toast | 20 | — |
| `wsp.settings.timezoneConfirm` | Change timezone to {tz}? Due times and reminders will use the new timezone. Rental start and end dates stay the same. | `ConfirmDangerous` (WSP-021) | 160 | `tz` |
| `wsp.settings.hours` | Working hours | Section | 20 | — |
| `wsp.settings.holidays` | Holidays | Section | 15 | — |
| `wsp.approvals.title` | Approvals | S10 | 15 | — |
| `wsp.approvals.version` | Version {n} · {name} · {date} | Header meta | 50 | `n`, `name`, `date` |
| `wsp.approvals.sodReason` | The person who proposes can never approve. | Locked row (WSP-037) | 60 | — |
| `wsp.approvals.alwaysOn` | Always on | Locked label | 15 | — |
| `wsp.approvals.offConfirm` | Turn off approval for {point}? Staff with permission can then do this without a second person. | `ConfirmDangerous` | 130 | `point` |
| `wsp.approvals.saved` | Approval policy saved as version {n} | Toast | 45 | `n` |
| `wsp.profile.title` | Profile & sessions | S11 | 25 | — |
| `wsp.profile.saved` | Profile saved | Toast | 20 | — |
| `wsp.sessions.thisDevice` | This device | Session label | 15 | — |
| `wsp.sessions.thisDeviceReason` | Use Sign out to end this session. | `DisabledReason` | 45 | — |
| `wsp.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

### 6.6 Accessibility checklist

| Check | S01 | S02 | S03 | S04 | S05 | S06 | S07 | S08 | S09 | S10 | S11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined (first field focused on load) | ✓ | ✓ (first OTP cell) | ✓ | ✓ | ✓ (primary) | ✓ (heading → Invite → table) | ✓ (trapped in dialog) | ✓ | ✓ | ✓ | ✓ |
| Keyboard path (web): all actions without a mouse | ✓ | ✓ (paste fills all cells) | ✓ | ✓ | ✓ | ✓ (row → Enter opens) | ✓ (Esc closes) | ✓ | ✓ (hours grid arrow keys) | ✓ (Switch via Space) | ✓ |
| Accessible names / labels | ✓ | ✓ ("Digit 1 of 6") | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (locked rows: "Always on, cannot be changed") | ✓ |
| Polite live region for status and errors | ✓ | ✓ (WSP-034) | n/a | ✓ | ✓ | ✓ (toasts) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (role/status labels have text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ (no shake on error; text only) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ | ✓ (cells wrap to two rows) | ✓ | ✓ | ✓ | ✓ (table scrolls horizontally) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | ✓ | ✓ | n/a | ✓ | n/a | n/a | ✓ | ✓ | ✓ | ✓ | ✓ |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| WSP-S01/S02 | Centered card 400px | same | same | full width, 16px padding | n/a | full width, keyboard-aware | full width |
| WSP-S03/S04 | Centered card 480px | same | same | full width | n/a | single column, sticky primary | single column |
| WSP-S05 | Centered card 480px | same | same | full width | n/a | full width | full width |
| WSP-S06 | Table, all columns | hides "Last active" | hides "Email" (shown under name) | stacked rows (card list) | n/a | n/a (web only) | n/a |
| WSP-S07 | Dialog 480px | same | same | full-screen sheet | n/a | n/a | n/a |
| WSP-S08 | Two columns (details · sessions) | same | one column | one column | n/a | n/a | n/a |
| WSP-S09 | Form 720px max, hours grid 7 rows | same | same | hours grid as a list per day | n/a | n/a | n/a |
| WSP-S10 | List 880px max | same | threshold below the switch | stacked rows | n/a | n/a | n/a |
| WSP-S11 | Two columns | same | one column | one column | n/a | one column | one column |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| WSP-S01 | No | Send code | full | full | full | full |
| WSP-S02 | No | Verify, Resend | full | full | full | full |
| WSP-S03 | Read only | Create a workspace | full | full | full | full |
| WSP-S04 | No | Create workspace | full | full | full | full |
| WSP-S05 | No | Join | full | full | full | full |
| WSP-S06 | Read (synced copy) | Invite, Resend, Revoke | full | read-only | hidden | hidden |
| WSP-S07 | No | Send invite | full | hidden | hidden | hidden |
| WSP-S08 | Read | Save role, Remove, Sign out all | full | hidden | hidden | hidden |
| WSP-S09 | Read | Save changes | full | hidden | hidden | hidden |
| WSP-S10 | Read | Save policy | full | hidden | hidden | hidden |
| WSP-S11 | Read | Save profile, Sign out session | full | full | full | full |

### 6.9 Instrumentation

`workspace_created`, `invite_sent`, `invite_accepted` (time from invite), `member_removed`, `approval_policy_changed`. These feed activation (PRD §8.1). No emails or names in events.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| WST-001 | integration | **Given** a well-formed email **when** a code is requested **then** one system email with a 6-digit code and a magic link is queued, both expiring in 10 minutes. Using either one twice fails the second time. | WSP-001 |
| WST-002 | integration | **Given** one existing and one unknown email **when** codes are requested for both **then** the HTTP status, body and timing class are identical. | WSP-002 |
| WST-003 | integration | **Given** 5 code requests in an hour **when** a 6th is made **then** `429` with `Retry-After`. **Given** 5 wrong codes **when** the right code is then entered **then** it fails (invalidated). | WSP-003 |
| WST-004 | integration | **Given** a valid code for a first-time email **when** it is verified **then** a user exists with zero memberships and one DB session tagged with device and platform. | WSP-004 |
| WST-005 | integration | **Given** an expired code, a used code and a wrong code **when** each is verified **then** each returns `OTP_INVALID` with the same message. | WSP-005 |
| WST-006 | integration | **Given** a signed-in user **when** they create "Acme Rentals" with timezone Asia/Kolkata **then** an org with INR exists and the user is its only `owner`. | WSP-006 |
| WST-007 | integration | **Given** orgs A and B **when** a user of A queries every table **then** zero rows of B are returned, even with the `org_id` filter removed (RLS). | WSP-007 |
| WST-008 | integration | **Given** a user in orgs A and B **when** they switch to B **then** the session's active org is B and commands with `org_id` = A get `ORG_MISMATCH`. | WSP-008 |
| WST-009 | integration | **Given** an owner **when** they invite `sana@acme.in` as technician **then** a pending invite exists with a 7-day expiry and one system email is queued. | WSP-009 |
| WST-010 | integration | **Given** an active member `arjun@acme.in` **when** they are invited again **then** `ALREADY_MEMBER`. **Given** a member of another org **when** invited **then** the invite succeeds. | WSP-010 |
| WST-011 | e2e-web | **Given** an invite to sana@ **when** the link is opened signed in as ravi@ **then** `INVITE_EMAIL_MISMATCH` with the masked email. **When** opened as sana@ **then** a technician membership is created. | WSP-011 |
| WST-012 | e2e-web | **Given** expired, revoked and used invite links **when** each is opened **then** the neutral invalid page shows, with no org name in the HTML or API response. | WSP-012 |
| WST-013 | integration | **Given** a pending invite **when** it is resent 3 times **then** each succeeds. The 4th returns `RATE_LIMITED`. **When** it is revoked **then** the link is invalid. | WSP-013 |
| WST-014 | integration | **Given** a warehouse member with a synced device **when** they are made technician **then** their next request uses technician permissions, and rentals leave their device within the token lifetime. | WSP-014 |
| WST-015 | integration | **Given** a member with 2 active sessions in org A and 1 in org B **when** removed from A **then** both A sessions end immediately, the B session is untouched, and sync of A data stops. | WSP-015 |
| WST-016 | integration | **Given** a member with 3 queued commands **when** removed, and the commands later upload **then** each is rejected `FORBIDDEN` and audited. | WSP-015, WSP-032 |
| WST-017 | integration | **Given** a sole owner **when** they demote themselves, remove themselves, or leave **then** each returns `LAST_OWNER`. **Given** two owners **then** one may leave. | WSP-016 |
| WST-018 | integration | **Given** a removed member who recorded 5 handovers **when** those handovers' history is read **then** the actor shows their name with "Former member", and no history row was changed or deleted. | WSP-017 |
| WST-019 | integration | **Given** a member assigned 2 open actions **when** removed **then** both actions stay assigned and carry the "Assignee no longer in team" flag. | WSP-018 |
| WST-020 | unit | **Given** the Appendix A matrix in `packages/domain` **when** `can(role, key)` is evaluated for every role × key **then** results equal the matrix exactly (generated table test). | WSP-019 |
| WST-021 | integration | **Given** an owner **when** they change hours, holidays and contact **then** settings are saved, and audit events hold the old and new values. | WSP-020, WSP-030 |
| WST-022 | integration | **Given** a rental 1–30 Nov **when** the timezone changes from Asia/Kolkata to Asia/Dubai **then** the rental dates remain 1–30 Nov, and new reminders are scheduled in Asia/Dubai. | WSP-021 |
| WST-023 | unit | **Given** working hours Mon–Sat 09:00–18:00 and a holiday on 1 Nov **when** the org calendar computes the next working slot after Fri 17:30 **then** it returns Sat 09:00, skipping the holiday. | WSP-022 |
| WST-024 | integration | **Given** the approval policy **when** an attempt is made to turn off deposit adjustment **then** it is rejected `VALIDATION_FAILED`. Other points toggle, and thresholds are saved in paise. | WSP-023 |
| WST-025 | integration | **Given** any approval point **when** the proposer tries to approve their own proposal **then** `FORBIDDEN`, under every policy configuration. | WSP-024 |
| WST-026 | integration | **Given** policy v2 and a pending proposal evaluated under v2 **when** v3 is saved **then** the proposal still records v2, and approved decisions are unchanged. | WSP-025 |
| WST-027 | e2e-mobile | **Given** a user **when** they change their display name **then** it shows across the app. **When** they pick తెలుగు **then** the whole UI switches to Telugu and serials and amounts stay in Latin digits. | WSP-026 |
| WST-028 | e2e-web | **Given** a user signed in on 3 devices **when** they open Sessions **then** 3 rows show, without location, the current one labelled "This device" and not revocable. Revoking another ends it on the next request. | WSP-027 |
| WST-029 | integration | **Given** a member with 2 sessions **when** an owner uses "Sign out of all devices" **then** both sessions end and the membership remains. | WSP-028 |
| WST-030 | e2e-mobile | **Given** an idle session past the inactivity limit **when** the app opens **then** sign-in is required, and queued commands are kept (CMD-019). | WSP-029 |
| WST-031 | integration | **Given** each auditable change in WSP-030, including a denied invite by an operations user **when** the audit log is read **then** one append-only entry exists per change, and `UPDATE`/`DELETE` on the audit log fails. | WSP-030 |
| WST-032 | integration | **Given** a user active in org A **when** they request org B's invite, member, settings or session IDs **then** `404 NOT_FOUND`, with no B data in the body. | WSP-031 |
| WST-033 | integration | **Given** operations, warehouse and technician users **when** each sends every command in §5 that needs an owner permission **then** each gets `FORBIDDEN`. | WSP-032 |
| WST-034 | e2e-web | **Given** an owner **when** they remove a member, demote an owner, change timezone and turn off an approval point **then** each shows `ConfirmDangerous` with the §6.5 consequence text before anything is sent. | WSP-033 |
| WST-035 | a11y | **Given** S02 on web, iOS and Android **when** a code arrives **then** autofill offers it, pasting 6 digits fills all cells, and a wrong code is announced by the screen reader. | WSP-034 |
| WST-036 | e2e-mobile | **Given** a signed-in user with 0 memberships **when** the app opens **then** only S03 shows, with "Create a workspace" and the invite helper containing their email. | WSP-035 |
| WST-037 | e2e-web | **Given** each role **when** it opens Settings and Team **then** the owner sees all, operations sees a read-only Team list only, and warehouse and technician see neither. | WSP-036 |
| WST-038 | a11y | **Given** S10 **when** it is navigated by keyboard and screen reader **then** the separation-of-duties and deposit rows are announced as "Always on, cannot be changed" with the reason text visible. | WSP-037 |
| WST-039 | a11y | **Given** every WSP screen **when** axe runs and text is scaled to 200% **then** there are no violations and no clipped text. | WSP-033, WSP-034, WSP-036 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| WSP-OQ-01 | Add passwords, Google sign-in or passkeys in P0? | No. Email code + magic link only; passkeys P1. | |
| WSP-OQ-02 | Invite link lifetime | 7 days | |
| WSP-OQ-03 | Session inactivity limit | 30 days on mobile, 7 days on web | |
| WSP-OQ-04 | Can operations invite warehouse and technician staff? | No in P0 (owner only) | |
| WSP-OQ-05 | Settings on mobile | Read-only in P0; editing is web only | |
| WSP-OQ-06 | Business phone required at workspace creation? | Optional | |
| WSP-OQ-07 | Max members per org on the Starter plan (PRD §7.1: up to 3 users) | Enforce later with plan limits; not in this spec | |

## 9. Traceability

All 37 requirements (WSP-001…037) are proven by at least one test (WST-001…039). Every test proves at least one requirement. Every screen (WSP-S01…S11) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

## Appendix A: Default role × permission matrix

The **single source** for default permissions (WSP-019). Implemented in `packages/domain/permissions.ts`; the UI (`useCan`) and server (`can()`) read the same table.

Legend:
- `yes`: allowed.
- `no`: denied.
- `scoped: <rule>`: allowed only under the attribute rule, checked in `can()`.
- **Owner spec**: where the command or read scope is defined.

Separation of duties applies to every `*.approve` key: the proposer can never approve their own proposal (WSP-024).

### A.1 Read scope (drives navigation and sync)

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `asset.read` | yes | yes | yes | scoped: assets on actions assigned to them | app-shell / asset-catalog |
| `rental.read` | yes | yes | yes (read-only; no create) | no | app-shell / rental-golden-path |
| `action.read` | yes | yes | yes | scoped: assigned to them | app-shell / smart-actions |
| `customer.read` | yes | yes | scoped: recipient name + delivery address on their actions | no | app-shell / customers |
| `vendor.read` | yes | yes | no | no | app-shell / vendors |
| `finance.read` | yes (full ledger) | scoped: rental-level amounts | no | no | app-shell / rental-finance |
| `report.read` | yes | yes | no | no | app-shell / home-and-reports |
| `evidence.view` | yes | yes | scoped: their handover/return actions | scoped: their INSPECT/REPAIR actions | evidence-video-ai |

### A.2 Workspace and team (this spec)

| Permission | owner | operations | warehouse | technician |
|---|---|---|---|---|
| `org.create` (signed-in user, outside any org) | yes | yes | yes | yes |
| `org.switch` | yes | yes | yes | yes |
| `org.settings.manage` | yes | no | no | no |
| `member.manage` | yes | no (WSP-OQ-04) | no | no |
| `approvalPolicy.manage` | yes | no | no | no |
| `session.revokeOthers` | yes | no | no | no |
| `ai.settings.manage` | yes | no | no | no |

`member.leave`, `profile.update` and `session.revoke` (own) are allowed for every role.

### A.3 Rentals, handover, return, inspection

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `rental.createDraft` | yes | yes | no | no | rental-golden-path |
| `rental.reserve` | yes | yes | no | no | rental-golden-path |
| `rental.cancel` | yes | yes | no | no | rental-golden-path |
| `rental.amendDates.propose` | yes | yes | no | no | extensions (also covers `extension.decline`) |
| `rental.amendDates.approve` | scoped: not proposer | scoped: approval policy, not proposer | no | no | extensions |
| `contract.render` | yes | yes | no | no | rental-golden-path |
| `handover.scanOut` | yes | yes | yes | no | rental-golden-path |
| `handover.recordCondition` | yes | yes | yes | no | rental-golden-path |
| `handover.complete` | yes | yes | yes | no | rental-golden-path |
| `accessory.waiveAtDispatch` | yes | yes | no | no | rental-golden-path |
| `return.scanIn` | yes | yes | yes | no | rental-golden-path |
| `return.recordAccessories` | yes | yes | yes | no | rental-golden-path |
| `inspection.record` | yes | yes | no | scoped: INSPECT assigned to them | rental-golden-path |
| `inspection.markReady` | yes | yes | no | scoped: INSPECT assigned to them | rental-golden-path |

### A.4 Smart Actions

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `action.propose` | yes | yes | no | no | smart-actions |
| `action.approve` | scoped: not proposer | scoped: approval policy, not proposer | no | no | smart-actions |
| `action.assign` | yes | yes | no | no | smart-actions |
| `action.cancel` | yes | yes | no | no | smart-actions |
| `action.start` | yes | yes | scoped: assigned to them | scoped: assigned to them | smart-actions |
| `action.addObservation` | yes | yes | scoped: assigned to them | scoped: assigned to them | smart-actions |
| `action.reject` | yes | scoped: approval policy, not proposer | no | no | smart-actions |
| `action.block` | yes | yes | scoped: assigned to them | scoped: assigned to them | smart-actions |
| `action.unblock` | yes | yes | scoped: assigned to them | scoped: assigned to them | smart-actions |
| `action.amend` | yes | yes | no | no | smart-actions |

### A.5 Money

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `deposit.record` | yes | yes | no | no | rental-golden-path |
| `deposit.release` | yes | yes | no | no | rental-golden-path |
| `deposit.adjust.propose` | yes | yes | no | no | rental-golden-path |
| `deposit.adjust.approve` | scoped: not proposer | no | no | no | rental-golden-path |
| `payment.record` | yes | scoped: must name a rental | no | no | rental-finance |

### A.6 Links, evidence, AI

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `link.issue` | yes | yes | no | no | secure-links / rental-golden-path |
| `link.revoke` | yes | yes | no | no | secure-links / rental-golden-path |
| `evidence.capture` | yes | yes | scoped: their handover/return actions | scoped: their INSPECT/REPAIR actions | evidence-video-ai |
| `ai.finding.review` | yes | yes | no | scoped: their INSPECT/REPAIR actions | evidence-video-ai |
| `link.read` | yes | yes | no | no | secure-links |

### A.7 Assets and catalog

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `model.manage` | yes | yes | no | no | asset-catalog |
| `asset.create` | yes | yes | no | no | asset-catalog |
| `asset.update` | yes | yes | no | no | asset-catalog |
| `asset.retire` | yes | no | no | no | asset-catalog |
| `asset.markLost` | yes | yes | no | no | asset-catalog |
| `asset.markFound` | yes | yes | no | no | asset-catalog |
| `asset.cost.read` | yes | no | no | no | asset-catalog |
| `label.print` | yes | yes | yes | no | asset-catalog |

### A.8 Customers

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `customer.manage` | yes | yes | no | no | customers |
| `recipient.manage` | yes | yes | no | no | customers |
| `contact.change` | yes | yes | no | no | customers |

### A.9 Vendors

`vendor.read` is in A.1. Warehouse and technician see the vendor name, trade and assignment status on their own REPAIR action only (scoped view), never contacts, notes, estimates or costs.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `vendor.manage` (create, update, deactivate) | yes | yes | no | no | vendors |
| `vendorAssignment.manage` (create, withdraw, cost propose) | yes | yes | no | no | vendors |
| `vendorAssignment.verify` (verify, reopen) | yes | yes | no | scoped: REPAIR assigned to them | vendors |
| `vendorAssignment.cost.approve` (approve, reject) | scoped: not proposer | scoped: approval policy, not proposer | no | no | vendors |
| `vendor.handoff` | yes | yes | scoped: REPAIR assigned to them | scoped: REPAIR assigned to them | vendors |
| `vendor.receiveBack` | yes | yes | scoped: REPAIR assigned to them | scoped: REPAIR assigned to them | vendors |

### A.10 Service and replacement

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `service.quarantine` | yes | yes | yes | scoped: assets on actions assigned to them | service-and-replacement |
| `replacement.reserve` | yes | yes | no | no | service-and-replacement |
| `replacement.complete` | yes | yes | no | no | service-and-replacement |
| `repair.recordDiagnosis` | yes | yes | no | scoped: REPAIR assigned to them | service-and-replacement |
| `repair.recordResult` | yes | yes | no | scoped: REPAIR assigned to them | service-and-replacement |
| `repair.recordCost` (amounts follow `finance.read`) | yes | yes | no | no | service-and-replacement |
| `repair.verify` (vendor route; an internal user) | yes | yes | no | no | service-and-replacement |

`issue.report` has no role: a capability link or the public code authorizes it. "Assigned to them" is evaluated at the recorded event time for offline commands.

### A.11 Finance

`finance.read` is in A.1 and `payment.record` in A.5. Extension pricing is posted through `rental.amendDates.approve` (A.3).

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `payment.reverse` | yes | no | no | no | rental-finance |
| `pricePolicy.manage` | yes | no | no | no | rental-finance |
| `charge.propose` | yes | yes | no | no | rental-finance |
| `charge.approve` | scoped: not proposer | no | no | no | rental-finance |
| `charge.reject` | scoped: not proposer (the proposer may withdraw) | scoped: own proposal only (withdraw) | no | no | rental-finance |
| `charge.reverse` | yes | no | no | no | rental-finance |
| `invoice.manage` | yes | scoped: one rental | no | no | rental-finance |
| `invoiceTemplate.manage` | yes | no | no | no | rental-finance |

### A.12 AI intake

`ai.settings.manage` (A.2) also turns intake on or off. Accepting a proposal also needs `action.propose`; the accepting user cannot approve the resulting action (WSP-024).

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `ai.proposal.review` (read, accept, edit and accept, reject, retry) | yes | yes | no | no | ai-intake |
| `ai.intake.create` (staff note) | yes | yes | no | no | ai-intake |

### A.13 Notifications

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `notice.read` | yes | yes | no | no | notifications |
| `notice.retry` | yes | yes | no | no | notifications |
| `notificationPreference.manage` | yes | yes | no | no | notifications |
| `orgContact.manage` (sender identity) | yes | no | no | no | notifications |

`preference.optOut` is authorized by a `preference_opt_out` link, not a role.

### A.14 History and audit

Reading history needs no key of its own: it uses the read key of the record, and the server decides each role's projection (SRH-032).

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `history.export` | yes | no | no | no | search-and-history |
| `audit.read` | yes | no | no | no | search-and-history |

### A.15 Home and export

`report.read` is in A.1.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `export.request` (money columns also need `finance.read`; operations get rental-level amounts only) | yes | yes | no | no | home-and-reports |

### A.16 Onboarding and import

An import needs `import.run` **and** the permission of each thing it creates (`asset.create`, `customer.manage`, `recipient.manage`, `model.manage`), ONB-041.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `import.run` | yes | yes | no | no | onboarding-and-import |
| `import.revert` | yes | no | no | no | onboarding-and-import |
| `demo.manage` | yes | no | no | no | onboarding-and-import |

### A.17 Conversations (IP-gated, H-23)

Rows are inert while the IP gate is closed.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `conversation.read` | yes | scoped: within the subject's read scope | no | no | rental-messaging |
| `conversation.open` | yes | yes | no | no | rental-messaging |
| `conversation.close` | yes | yes | no | no | rental-messaging |
| `message.send` (also the translation preview) | yes | yes | no | no | rental-messaging |
| `message.redact` | yes | no | no | no | rental-messaging |
| `messagingConsent.revoke` | yes | yes | no | no | rental-messaging |
| `messaging.manage` | yes | no | no | no | rental-messaging |

### A.18 Receptionist (IP-gated, H-23)

Rows are inert while the IP gate is closed.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `receptionist.manage` | yes | no | no | no | ai-voice-receptionist |
| `call.read` | yes | yes | no | no | ai-voice-receptionist |
| `call.recording.play` | yes | yes | no | no | ai-voice-receptionist |
| `call.review` | scoped: not the proposer of an action it approves | scoped: same | no | no | ai-voice-receptionist |

### Resolutions

- **Separation of duties on owner rows.** smart-actions and extensions listed `action.approve` and `rental.amendDates.approve` as plain `yes` for the owner, while vendors, finance and deposits say "not proposer". The stricter form applies to every `*.approve` key, so the owner rows read `scoped: not proposer`. The rest of the matrix is unchanged.
- **`payment.record` for operations.** The earlier matrix said `yes`; rental-finance says it must name a rental. The stricter `scoped: must name a rental` applies.
- **`charge.reject` for operations.** Operations may only withdraw their own proposal; the matrix keeps that scope.
- **`vendorAssignment.verify` vs `repair.verify`.** Technicians may verify only a vendor job on their own REPAIR action through `vendorAssignment.verify`; `repair.verify` stays owner and operations. Both keys stay as proposed because they gate different commands.
- **`conversation.read` for warehouse.** Stays `no` (MSG-OQ-05) until decided.
- **Other keys** (`ai.settings.manage`, `asset.retire`, `asset.cost.read`, `link.issue` for warehouse) match across specs; no conflict was found.
- **Keys of outline-only specs** (`parts.adjust`, `role.manage`) are not listed. They enter when their spec is promoted.
