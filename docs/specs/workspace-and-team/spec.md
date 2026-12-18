# Workspace & team — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-10-30). Its ADRs are Accepted (0006, 0010, 0015, 0016); its §8 proposed defaults are accepted. The Appendix A.21 platform-operator rows take effect with platform-admin-and-support and the provisional ADR-0019, not with this approval. Open integration-queue items that touch this spec (#57, #65, #84, #94, #103, #108) are resolved before the requirements they affect are built.
- **Date:** 2026-10-27 · amended 2026-10-29 (Wave 7: org lifecycle, legal acceptance, account deletion, solo-owner approval, onboarding merge)
- **Amended (design):** Amended after approval 2026-10-30 (design changes, founder-accepted); status stays Approved. Applied from [spec-change-list](../../design/spec-change-list.md) §9: WSP-C3 (English and Hindi at launch on the field app, H-33 #3), SC-WSP-01 (web sign-in as one page with two states), WSP-C1 (mobile sign-in: "Send sign-in link", "Open email app", auto-verify on the 6th digit, lockup, language switch) and WSP-C2 (mobile is invite-first; creating a workspace is web-only in v1). Changed requirements are marked "(amended 2026-10-30, design; founder-accepted)". New requirements WSP-061…063 carry the tag `v1`; new tests WST-073…076. OTP and magic-link rules (WSP-001…005) are unchanged. No new command, error code or permission key.
- **Amended (integration):** 2026-12-01, wording only: the stale "(default, pending D-1)" and "pending D-3" tags are reworded to "(D-1, H-31)" and "(D-3, H-31)" (queue #110). No behaviour change; status stays Approved. Other asks for this spec are queued as INTEGRATION-QUEUE #116.
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #116)
- **Amended (integration):** amended after approval, founder-accepted 2026-12-01 (queue #122 and #123, from PTI-OQ-26 and ONB-OQ-18; status stays Approved): `creditNote.approve` joins the `*.approve` keys of WSP-053 with the same `soloApproval { reason, confirmed }` and the same audit flag (new test WST-078; Appendix A matrix row and the Separation-of-duties wording follow), and the v1 start choice WSP-058 offers two options, "My file" and "One laptop by hand", plus a quiet link "Watch a 3-minute walkthrough"; "Sample data" is v1.x with the demo (ONB-OQ-18; WST-065 amended, copy key `wsp.create.walkthrough`). No new command or error code; no change to any PRD §5.1 invariant (a credit note stays an append-only reversal). Changed text is marked "(amended after approval, founder-accepted 2026-12-01)".
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #65; status stays Approved): rate access is role-based. The owner always holds `pricePolicy.manage`; a new organization setting "Operations can set rates" (off by default) grants it to the `operations` role of that organization only. New requirements WSP-064 and WSP-065 (setting, audit, next-check effect, `can()` reads it in `packages/domain`), new tests WST-079 and WST-080, Appendix A.11 row for `pricePolicy.manage`, copy keys `wsp.settings.opsRates.*`. Warehouse and technician never get the key; no other permission changes. No new command, error code or permission key (the setting is saved by `org.settings.update`); no change to any PRD §5.1 invariant (a rate is still superseded, never edited, RF-003). Full per-role control arrives with custom roles (policies-templates-and-custom-roles, v1.x).
- **PRD IDs owned:** FND-01, FND-02, CFG-01
- **PRD IDs contributed:** ACT-04 (approval points and thresholds), FND-06 (audit events for membership, roles, settings), §9.2 identity and tenant isolation, BIZ-09 and BIZ-10 (trial at creation and lifecycle hooks; billing rules are SUB's), BIZ-16 (hooks only; owned by privacy-terms-and-data-lifecycle)
- **§5.2 scenarios tested:** none directly. WST-016 supports CMD-021 (permission revoked while commands are queued).
- **Research:** [`docs/research/workspace-and-team.md`](../../research/workspace-and-team.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md) · Wave 7: [plans-and-subscription](../plans-and-subscription/spec.md) (SUB: plans, entitlements, trial and billing rules), [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) (LGL: legal acceptance, account deletion, close and purge)
- **Platforms:**
  - Web admin: full.
  - Mobile: sign in, accept invite, profile and sessions. Creating a workspace is web-only in v1 (WSP-063; amended 2026-10-30, design; founder-accepted).
- **Prefixes:** requirements `WSP-` · tests `WST-` · screens `WSP-S` · open questions `WSP-OQ-` · copy namespace `wsp.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). This spec is the **single writer of the default role × permission matrix** ([Appendix A](#appendix-a-default-role--permission-matrix)).

**Wave 7 amendments (2026-10-29).** Existing IDs are unchanged. Changed requirements are marked "(amended 2026-10-29, Wave 7)". New requirements are WSP-038…WSP-059 with tests WST-040…WST-071; the Wave 7 integration adds WSP-060 (retention of invites, sign-in codes and sessions, LGL conflict C14) with WST-072. Appendix A is **not** edited here; the integrator merges the changes listed in §5.x. Items marked *(D-1 and D-3, H-31)* follow [WAVE-7-DECISIONS §4](../../strategy/WAVE-7-DECISIONS.md) and change if the founder decides otherwise.

## 1. Job to be done

An owner of a 300-laptop rental business signs up in the browser, names the company, and invites a warehouse lead, two delivery staff and a technician. Each person should see only what their job needs, from the first minute.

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
| Default role × permission matrix (Appendix A) | Billing for the Gearlivo subscription, plans, entitlements and trial length → [plans-and-subscription](../plans-and-subscription/spec.md) (SUB). This spec only holds the lifecycle state, the gate and the limit hook (amended 2026-10-29, Wave 7) |
| Audit events for every membership, role, settings and session change | The history UI → `search-and-history` (FND-06 owner) |
| Org lifecycle states (`trial`, `active`, `past_due`, `custody_safe`, `closed`) and how they gate commands (WSP-038…044; amended 2026-10-29, Wave 7) | Trial length, `past_due` grace, who moves an org between states for billing reasons, banners and upgrade prompts → SUB. Close → export → purge → LGL |
| Plan-limit hook on invite and accept (WSP-045, WSP-046) | Entitlement values, the `PLAN_LIMIT_REACHED` error definition and 80%/100% warnings → SUB |
| Legal-acceptance hooks at `org.create` and `member.acceptInvite` (WSP-047…049) | Versions, records, re-acceptance gate screen → LGL |
| Account-deletion entry points and membership effects (WSP-050…052) | The deletion flow, cooling-off and executor → LGL |
| Solo-owner approval exception (WSP-053…055; D-1, H-31) | The approval commands themselves → their owning specs |
| Create-workspace form with fleet size and start choice; `WSP-S03` merged into `WSP-S04` (WSP-056…058) | The checklist, demo and import flows → onboarding-and-import |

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
| Any signed-in user | `org.create`, `org.switch`, `member.leave`, `profile.update`, `session.revoke` (own sessions), `legal.accept` (own), `account.delete` (own) (amended 2026-10-29, Wave 7) | Anything inside an org they don't belong to |
| `owner` | `member.manage` (invite, resend, revoke invite, change role, remove), `org.settings.manage`, `approvalPolicy.manage`, `session.revokeOthers`, `legal.dpa.accept`, `org.close` (close and reopen), `securityNotice.read`, `privacyRequest.manage` (the last four are used by LGL) (amended 2026-10-29, Wave 7) | Remove or demote the **last** owner (WSP-016). Approve their own proposal unless the solo-owner exception applies (WSP-053) |
| `operations` | Read the team list (names, roles, status); `pricePolicy.manage` only while the organization setting "Operations can set rates" is on (WSP-064) (amended 2026-12-01, founder-accepted) | Invite, change roles, settings, approval policy |
| `warehouse` | Own profile and sessions | Team list, settings |
| `technician` | Own profile and sessions | Team list, settings |

**All** default permissions for every spec are in [Appendix A](#appendix-a-default-role--permission-matrix). A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Sign-in

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-001 | When a user enters a well-formed email, the system shall send a 6-digit one-time code and a magic link (system email), both valid for 10 minutes and single-use. | event | v1 | FND-01, §9.2 |
| WSP-002 | The system shall respond identically whether or not the email already has an account, so that sign-in does not reveal which emails exist. | ubiquitous | v1 | §9.4 |
| WSP-003 | If more than 5 codes are requested for one email within an hour, or 5 wrong codes are entered for one code, then the system shall respond `429 RATE_LIMITED` with `Retry-After`, and invalidate the current code after the 5th wrong attempt. | unwanted | v1 | §9.4 |
| WSP-004 | When a code or magic link is verified, the system shall create a database session (ADR-0006) bound to the device and platform. A first-time email gets a user record with no org membership. | event | v1 | §9.2 |
| WSP-005 | If a code or link is expired, already used, or wrong, then the system shall reject it with `OTP_INVALID`, without saying which of the three it was. | unwanted | v1 | §9.4 |
| WSP-061 | When a user on the web app submits a well-formed email on the sign-in page, the system shall show the 6-digit code cells on the same page, below the email, with the email shown and a "Change" control that returns to the email state. When the 6th digit is typed or pasted, the system shall submit the code without a further tap. The code and the magic link are the same as in WSP-001, and a wrong code counts toward the limits in WSP-003 and fails as in WSP-005. (amended 2026-10-30, design; founder-accepted) | event | v1 | FND-01, §9.4 |
| WSP-062 | On the field app (mobile), the sign-in screen shall show the horizontal Gearlivo lockup, the language switch (English and हिन्दी, preselected from the phone's language; WSP-026, SHL-C8), the email field and the primary "Send sign-in link". The email shall carry the magic link `/auth/link/:token` and the 6-digit code (WSP-001). The next screen shall show "Open email app" and the code field, which submits when the 6th digit is entered, with no Verify tap. Opening the link from the email shall open the app and sign in (WSP-004). WSP-001…005 apply unchanged: same code and link lifetime, same identical response for known and unknown emails, same rate limits and `OTP_INVALID`. (amended 2026-10-30, design; founder-accepted) | event | v1 | FND-01, §9.4 |

### 4.2 Workspace

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-006 | When a signed-in user creates a workspace with a name, timezone (default `Asia/Kolkata`) and business contact email, and has accepted the current Terms (WSP-047), the system shall create an organization with currency INR, in lifecycle state `trial` (WSP-038), and make that user its `owner`. It shall also store the optional fleet size band and the start choice (WSP-057, WSP-058). (amended 2026-10-29, Wave 7) | event | v1 | FND-01, BIZ-09 |
| WSP-007 | The system shall create each organization with its own `org_id`, under which every row is isolated by forced row-level security (CMD-032). A new organization sees no data from any other. | ubiquitous | v1 | FND-01, §9.2 |
| WSP-008 | The system shall allow one user to be a member of several organizations, with exactly one active organization per session (H-22). | ubiquitous | v1.x | §9.2 |

### 4.3 Members and invites

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-009 | When an owner invites an email with a role (`owner`, `operations`, `warehouse`, `technician`), the system shall create a pending invite and send a system email containing a single-use invite link that expires after 7 days (WSP-OQ-02). | event | v1 | FND-02 |
| WSP-010 | If the invited email already has an active membership in this organization, then the system shall reject the invite with `ALREADY_MEMBER`. | unwanted | v1 | FND-02 |
| WSP-011 | When an invite link is accepted, the system shall require the user to be signed in with the **invited** email and to have accepted the current Terms (WSP-048), and then create the membership with the invited role. Otherwise it shall reject with `INVITE_EMAIL_MISMATCH` or `LEGAL_ACCEPTANCE_REQUIRED`. (amended 2026-10-29, Wave 7) | event | v1 | FND-02, §9.2 |
| WSP-012 | If an invite link is expired, revoked or already used, then the system shall show "This invite is no longer valid" and reveal no organization data. | unwanted | v1 | §9.4 |
| WSP-013 | The system shall list pending invites with email, role, inviter and expiry, and let an owner resend (at most 3 times per invite) or revoke each one. | ubiquitous | v1 | FND-02 |
| WSP-014 | When an owner changes a member's role, the system shall apply the new permissions from that member's next request, and change their sync scope within the sync-token lifetime (CMD-028). | event | v1 | FND-02, §9.2 |
| WSP-015 | When an owner removes a member, or a member leaves, the system shall end the membership and revoke all of that member's sessions **for this organization** immediately. It shall stop their sync for this organization (CMD-028), and reject any of their commands that are still queued with `FORBIDDEN` (CMD-021). | event | v1 | FND-02, §9.2 |
| WSP-016 | If a role change, removal, leave or account deletion (WSP-051) would leave the organization with no active `owner`, then the system shall reject it with `LAST_OWNER` (for account deletion, with `ACCOUNT_DELETE_BLOCKED`, which names the organization). (amended 2026-10-29, Wave 7) | unwanted | v1 | FND-02 |
| WSP-017 | The system shall keep a removed member's name on every historical record they authored, labelled "Former member". It shall never delete or reassign their history. | ubiquitous | v1 | FND-06, §5.1 #3 |
| WSP-018 | When a member who has open assigned Smart Actions is removed, the system shall keep those actions assigned and flag them as "Assignee no longer in team" for reassignment. It shall not reassign them automatically. | event | v1 | ACT-03 |
| WSP-019 | The system shall decide every permission check from the default role × permission matrix (Appendix A) held in code (`packages/domain`), plus the attribute rules of the owning spec. Each role shall see only the data and actions that matrix permits. | ubiquitous | v1 | FND-02 |

### 4.4 Organization settings

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-020 | When a user with `org.settings.manage` updates the organization name, business contact, timezone, working hours per weekday, or holiday dates, the system shall save the change and write an audit event with the old and new values. For personal fields (business contact email and phone, member names and emails) the audit event shall hold the field name and a changed flag only (WSP-059). (amended 2026-10-29, Wave 7) | event | v1 | CFG-01, FND-06 |
| WSP-021 | When the organization timezone changes, the system shall apply it to display, due-time defaults and reminders from then on, and shall **not** change any stored contractual calendar date (rental start and end dates). | event | v1 | CFG-01, §5.1 #8 |
| WSP-022 | The system shall expose working hours and holidays to other specs as the org calendar used for default due times and reminder scheduling. | ubiquitous | v1 | CFG-01 |
| WSP-023 | The system shall provide a fixed set of approval points, each with on/off and an optional amount threshold in paise: deposit adjustment, charge/fee, cancellation after reservation, replacement, extension, vendor cost over estimate. Deposit adjustment is always on. | ubiquitous | v1 | ACT-04, CFG-01 |
| WSP-024 | The system shall enforce separation of duties for every approval point: the proposer can never approve their own proposal. No setting can turn this off. The only exception is the solo-owner approval of WSP-053, which is a clearly flagged exception and not a setting (D-1, H-31). (amended 2026-10-29, Wave 7) | ubiquitous | v1 | ACT-04 |
| WSP-025 | When the approval policy changes, the system shall save a new policy version. Each proposal records the policy version it was evaluated under, and later changes do not alter decisions already made. | event | v1 | ACT-04, FND-06 |
| WSP-064 | The system shall hold one organization setting, `operations_can_set_rates` (boolean, default off), shown as "Operations can set rates" on Settings → Rates and deposits (RF-065). Where it is on, the `operations` role of that organization holds `pricePolicy.manage`; where it is off, only `owner` does. `warehouse` and `technician` shall never hold the key, whatever the setting. Only a user with `org.settings.manage` (owner) may change it, with `org.settings.update`; any other caller gets `FORBIDDEN`. Every change shall write an audit event with the old and new value. The setting changes no other permission. (amended 2026-12-01, founder-accepted) | state | v1 | FND-02, CFG-01, FND-06 |
| WSP-065 | When the setting of WSP-064 changes, the system shall apply it at the next permission check: no sign-out is needed, a command that already passed `can()` finishes, and the next `pricePolicy.create`, `pricePolicy.supersede` or `/settings/rates` access by an operations user is decided by the new value. `can()` in `packages/domain` shall read the setting from the organization's settings (server side, per request); no handler and no UI code shall test a role name to decide rate access, and the UI shall show or hide rate controls from `can()` only. (amended 2026-12-01, founder-accepted) | event | v1 | FND-02 |

### 4.5 Profile and sessions

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-026 | The system shall let every user edit their display name and preferred language from the 7 supported locales (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`; H-24) as each locale ships. At launch the field app (mobile) offers English and हिन्दी (`en-IN`, `hi-IN`; H-33 #3) and the office web app ships English; the picker lists only the locales that have shipped for that app, and the other five are added as each ships. (amended 2026-10-30, design; founder-accepted) | ubiquitous | v1 | §2.2 |
| WSP-027 | The system shall list a user's own active sessions with device name, platform, sign-in time and last activity (no location), and let them revoke any session other than the current one. | ubiquitous | v1.x | §9.4 |
| WSP-028 | When an owner revokes all sessions of a member, the system shall end those sessions immediately, without removing the membership. | event | v1 | §9.4 |
| WSP-029 | If a session expires from inactivity (WSP-OQ-03), then the system shall require sign-in again, and the device's queued commands follow CMD-019. | unwanted | v1 | §9.2 |

### 4.6 Audit, isolation and authorization

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-030 | The system shall write an append-only audit event, with actor, time and before/after, for: workspace creation, invite sent/resent/revoked/accepted, role change, member removal or leave, settings change, approval-policy change, session revocation, lifecycle state change (WSP-039), legal acceptance, account-deletion request, solo-owner approval (WSP-054), and denied attempts at any of these. (amended 2026-10-29, Wave 7) | ubiquitous | v1 | FND-06, §9.4 |
| WSP-031 | If any request targets an invite, membership, setting or session of an organization other than the session's active organization, then the system shall respond `404 NOT_FOUND`, revealing nothing. | unwanted | v1 | §9.2 |
| WSP-032 | The system shall check `member.manage`, `org.settings.manage`, `approvalPolicy.manage` and `session.revokeOthers` on the server for every command in this spec, whatever the UI shows. | ubiquitous | v1 | FND-02 |

### 4.7 UI behaviour

| ID | Requirement | Type | Tag | PRD |
|---|---|---| --- |---|
| WSP-033 | When a user is about to remove a member, demote an owner, change the timezone or turn off an approval point, the UI shall use `ConfirmDangerous` with the specific consequence text from §6.5. | event | v1 | §3.4 |
| WSP-034 | The code input shall support platform one-time-code autofill (iOS `oneTimeCode`, Android SMS-retriever-free autofill from email apps, and web `autocomplete="one-time-code"`), and announce errors in a polite live region. When the 6th digit is typed or pasted, it shall submit the code (WSP-061, WSP-062) and announce "Verifying" in the same live region. (amended 2026-10-30, design; founder-accepted) | ubiquitous | v1 | §9.4 |
| WSP-035 | While a user has no organization membership, the web app shall show only the create-workspace form (WSP-S04) with the pending invites for the signed-in email (WSP-056) and the helper "Waiting for an invite? Ask your admin to invite \<email\>". The field app shows the invite-first screen of WSP-063 instead. (amended 2026-10-29, Wave 7; amended 2026-10-30, design; founder-accepted) | state | v1 | FND-01 |
| WSP-036 | The settings screens shall be hidden from users without `org.settings.manage`. The team list shall be read-only for `operations`, and hidden for `warehouse` and `technician`. | ubiquitous | v1 | FND-02 |
| WSP-037 | Where separation of duties is shown in approval settings, the UI shall show it as a locked "Always on" row with the reason "The person who proposes can never approve", and, while the solo-owner exception is enabled, a second line explaining it and a count of self-approved decisions this month (WSP-054). (amended 2026-10-29, Wave 7) | optional | v1 | ACT-04 |

### 4.8 Org lifecycle states and command gating (added 2026-10-29, Wave 7)

[plans-and-subscription](../plans-and-subscription/spec.md) (SUB) owns plans, trial length, the `past_due` grace period, entitlements and the billing reasons for a state change. This section defines the states, who may write them, and how they gate commands. *(D-3, H-31):* trial end leads to `custody_safe`, not a read-only mode ([WAVE-7-DECISIONS §4](../../strategy/WAVE-7-DECISIONS.md)).

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-038 | The system shall give every real organization exactly one lifecycle state: `trial`, `active`, `past_due`, `custody_safe` or `closed`. A new organization starts in `trial` (WSP-006). A demo organization (`org.kind = demo`) has no lifecycle state and is never gated. | ubiquitous | v1 | BIZ-09, BIZ-10 |
| WSP-039 | The system shall change the state only through system transitions requested by SUB (trial end, payment failed or recovered, trial converted, complimentary plan) or by LGL (`org.close.request`, `org.reopen`). No other command shall write it. Each change shall store the old state, new state, reason code (`trial_started`, `trial_converted`, `trial_expired`, `payment_failed`, `payment_recovered`, `owner_closed`, `owner_reopened`, `abandoned`) and time, and write an audit event. (amended 2026-12-01, founder-accepted) | event | v1 | BIZ-10, FND-06 |
| WSP-040 | The system shall give every command in the CMD registry one gate class (`read`, `custody`, `money`, `growth`, `admin`, `lifecycle`) and shall allow it by state as in the table below. A command with no class shall fail the registry check. | ubiquitous | v1 | BIZ-10 |
| WSP-041 | If a command's class is not allowed in the organization's state, then the system shall reject it with `403 ORG_LIFECYCLE_BLOCKED` (detail `state` and `class`). A queued offline command shall be judged by the state in force when it is processed. `custody`, `money` and `admin` commands shall never be rejected because of `past_due` or `custody_safe`; billing state never blocks custody or money on existing rentals. In `closed`, a rejected queued command shall stay visible in the outbox with its reason. | unwanted | v1 | BIZ-10 |
| WSP-042 | While the state is anything but `active` or `trial`, the UI shall show an owner banner (content owned by SUB) and shall show every other role only "Your workspace plan needs attention. Ask your owner.", with no upgrade prompt. A blocked action shall be disabled with `DisabledReason` (`wsp.lifecycle.blocked.<state>`). No banner or upgrade prompt shall appear on handover, return, inspection, deposit, evidence or capability-link screens. | state | v1 | BIZ-10 |
| WSP-043 | The system shall sync the state to devices as one read-only row, so an offline device can disable `growth` actions with a reason. The server remains the authority. | ubiquitous | v1 | BIZ-10 |
| WSP-044 | While the state is `closed`, the system shall end every non-owner session in that organization when it closes, show them "This workspace is closed" on the next sign-in, and give owners only the closed-workspace screen (LGL-S10). The organization stays in the owner's switcher with a "Closed" label. | state | v1 | BIZ-15 |

**State × class table** (WSP-040):

| Class | Meaning and examples | `trial` | `active` | `past_due` | `custody_safe` | `closed` |
|---|---|---|---|---|---|---|
| `read` | Sync, queries, history | yes | yes | yes | yes | owner, LGL-S10 only |
| `custody` | Handover, return and collection of reserved or existing rentals; inspection; repair; vendor hand-off and receipt; replacement completion; evidence capture; action execute and verify; capability-link acknowledgements | yes | yes | yes | yes | no |
| `money` | Payments, deposits, charges, reversals, invoices on existing rentals | yes | yes | yes | yes | no |
| `growth` | New rental draft or reservation, new assets, models and customers, import, `member.invite`, `member.acceptInvite`, new links for new rentals, `demo.create`, AI intake | yes, within trial limits | yes, within plan limits | yes, within limits, with banner (SUB may tighten) | **no** | no |
| `admin` | Settings, role change, member removal, approval policy, edits to existing records, exports | yes | yes | yes | yes | no |
| `lifecycle` | Sign out, legal acceptance, account deletion, workspace export, `org.close.request`, `org.reopen`, privacy requests | yes | yes | yes | yes | export, `org.reopen` and own account deletion only |

### 4.9 Plan-limit hook (added 2026-10-29, Wave 7)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-045 | Before writing, every command that adds to a counted resource shall call the entitlement check owned by SUB (`entitlements.check(org, key, delta)`). In this spec `member.invite` and `member.acceptInvite` check the key `users`. If the check fails, then the system shall write nothing and reject with `402 PLAN_LIMIT_REACHED` (detail `key`, `limit`, `used`). The check shall never run for `custody`, `money` or `admin` commands. | event | v1 | BIZ-11 |
| WSP-046 | For the key `users` the system shall count active members plus pending invites, so that accepting an invite cannot exceed the limit. Resending an invite shall add nothing. Revoking or expiring an invite, removing a member, or leaving shall free a seat. The invite dialog shall show the 80% warning and the 100% `DisabledReason` supplied by SUB. | ubiquitous | v1 | BIZ-11 |

### 4.10 Legal acceptance hooks (added 2026-10-29, Wave 7)

The versions, records, notices and the re-acceptance gate belong to [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) (LGL-001…008).

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-047 | When a user submits `org.create`, the system shall require acceptance of the current Terms through an unticked checkbox, record the DPA acceptance for the new organization by the creating owner (LGL-002, LGL-003), and otherwise reject with `428 LEGAL_ACCEPTANCE_REQUIRED`. | event | v1 | BIZ-16 |
| WSP-048 | When a user accepts an invite and has not accepted the current Terms, the system shall show the same checkbox on WSP-S05 and reject the join with `LEGAL_ACCEPTANCE_REQUIRED` until it is ticked. | event | v1 | BIZ-16 |
| WSP-049 | When a signed-in user is gated by a `material` legal change (LGL-006), the apps shall show LGL-S01 before any organization content. Sign-in alone shall not count as acceptance. The sign-in footer shall link to the Terms and Privacy Notice. | state | v1 | BIZ-16 |

### 4.11 Account deletion entry points (added 2026-10-29, Wave 7)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-050 | The system shall show a "Delete account" entry in a danger zone on Profile & sessions (WSP-S11), on web (`/account`) and on mobile (More → Profile & sessions), opening LGL-S03. The sign-in footer shall link to the public deletion page `/account/delete` (LGL-S04). | ubiquitous | v1 | BIZ-16 |
| WSP-051 | When an account deletion executes (LGL-032), the system shall end every membership of the user as `member.leave` does (WSP-015), keep their authored records labelled "Former member" (WSP-017), and flag their open assigned actions "Assignee no longer in team" (WSP-018). If the user is the only active `owner` of an organization that is not `closed`, the request shall be refused (WSP-016). | event | v1 | BIZ-16, FND-02 |
| WSP-052 | While an account is scheduled for deletion, the system shall give it no organization access; sign-in shall lead only to the screen that shows the date and "Cancel deletion". | state | v1 | BIZ-16 |

### 4.12 Solo-owner approval (added 2026-10-29, Wave 7; D-1, H-31)

The rule keeps separation of duties as the norm and adds one narrow, flagged exception so that a one-person organization is not stuck forever. If the founder decides to keep the ban (D-1), WSP-053…055 and WST-056…061 are removed and WSP-024 reverts.

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-053 | Where the proposer is an `owner` and is the **only active member who can approve this proposal** (evaluated from Appendix A and the approval policy at decision time; pending invites do not count), the system shall allow the owner to approve their own proposal. The approve command shall carry `soloApproval { reason, confirmed: true }` with a reason of 10 to 200 characters. Without it the system shall reject with `FORBIDDEN` (detail `reason: separation_of_duties`, `solo_eligible: true`) so that the UI can ask. This applies to every `*.approve` key: `action.approve`, `rental.amendDates.approve`, `deposit.adjust.approve`, `charge.approve`, `vendorAssignment.cost.approve`, `creditNote.approve` (the credit note stays an append-only reversal; payments-and-tax-invoices PTI-022). The Home approval selectors (SA-049, RF-057, GP-079, VEN-046) also return the proposer's own item to an owner who meets this rule, flagged `solo_eligible`; one shared predicate in packages/domain, a display hint only, re-checked under lock (WSP-055). (amended 2026-12-01, founder-accepted; `creditNote.approve` added: amended after approval, founder-accepted 2026-12-01) | event | v1 | ACT-04 |
| WSP-054 | The system shall write every solo approval as an audit and history event with `self_approved = true`, the reason, and the number of eligible approvers (1). History and the approval record shall show "Self-approved (only approver)" with an icon and text. The flag cannot be edited and stays after a second approver joins. | ubiquitous | v1 | ACT-04, FND-06 |
| WSP-055 | The exception shall not apply when another active member can approve the proposal, when the proposer is not an `owner`, or when the reason or confirmation is missing. The server shall evaluate eligibility inside the decision transaction with the memberships locked, so that a concurrent invite acceptance or removal cannot create a bypass. The UI shall use `ConfirmDangerous` with a reason field before sending `soloApproval`. | unwanted | v1 | ACT-04 |

### 4.13 Create workspace and first-run merge (added 2026-10-29, Wave 7; [ux-review](../../strategy/ux-review.md) recommendation 4)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-056 | The system shall merge WSP-S03 into WSP-S04. After a first sign-in with no membership, the web app shall show WSP-S04 at `/workspace/new` directly. If pending invites exist for the verified email, S04 shall list them above the form as join cards (inviter, organization, role) leading to WSP-S05. Invites for any other email shall never be listed. The route `/welcome` belongs to onboarding-and-import (ONB-S01) only. The field app uses the invite-first screen of WSP-063 and never shows the form. (amended 2026-10-30, design; founder-accepted) | event | v1 | FND-01 |
| WSP-057 | WSP-S04 shall ask an optional fleet size band (`up_to_50`, `51_150`, `151_250`, `251_500`, `over_500`) and store it on the organization. It is not personal data and is used only for plan suggestions and activation analysis. | optional | v1 | BIZ-09 |
| WSP-058 | On the web, WSP-S04 shall ask "How do you want to start?" with two options in v1, `my_file` (default) and `one_laptop`, and a quiet link "Watch a 3-minute walkthrough" that opens the recorded video in a new tab and stores nothing; `sample_data` is offered only from v1.x, with the demo (ONB-OQ-18). On creation the system shall store the choice and open ONB-S01 at `/welcome`, highlighting the matching checklist item: `my_file` → import (ONB-S03), `one_laptop` → add asset (CAT-S03) (and, from v1.x, `sample_data` → demo, ONB-S02). The choice is a hint and grants or blocks nothing. (amended after approval, founder-accepted 2026-12-01) | event | v1 | FND-03 |
| WSP-063 | While a user on the field app (mobile) has no organization membership in v1, the app shall show the invite-first screen. With one pending invite for the verified email, it shows that invite (the WSP-S05 card) with "Join {org}" as the only primary. With several, it lists join cards that open WSP-S05. Invites for any other email are never listed (WSP-056). With no invite, it shows "There is no workspace for {email}. Ask your owner to invite this email." and "Use a different email", and no create-workspace form. The field app shall have no entry to WSP-S04, including from the org switcher. Creating a workspace is web-only in v1. This is a UI scope rule only: it grants and removes no permission and changes no check of `org.create` (WSP-006, WSP-047). (amended 2026-10-30, design; founder-accepted) | state | v1 | FND-01 |

### 4.14 Audit of personal fields (added 2026-10-29, Wave 7)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-059 | When a settings or member change touches a personal field (business contact email, phone, name; member name or email), the audit event shall record the field name and a changed flag only, never the old or new value. Non-personal values (timezone, hours, holidays, thresholds) keep old and new values. This keeps the audit log free of personal data so that erasure never has to edit it (LGL-020, Appendix A, C4). | ubiquitous | v1 | FND-06, §9.4 |

### 4.15 Retention of invites, sign-in codes and sessions (added 2026-10-29, Wave 7 integration)

From [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A rows R21, R23 and R24 (conflict C14). Link tokens and link codes are in secure-links LNK-053.

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| WSP-060 | The retention job (`retention.run`, LGL-021) shall: pseudonymise the email of an invite 90 days after it expired, was accepted or was revoked, keeping its role, inviter, times and outcome (row R21); delete a sign-in code one day after its expiry (row R23); and delete a session 30 days after it expired or was revoked, together with its device record and push registration (row R24). It shall log counts only and write an erasure-ledger entry for each pseudonymisation (LGL-024). | state | v1 | FND-02, §9.4 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). All are **online-only**.

| Command | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|
| `org.create` (amended 2026-10-29, Wave 7: also takes `termsAccepted`, `fleetSizeBand`, `startChoice`; amended 2026-10-30, design: offered on web only in v1, WSP-063) | signed in | New org in `trial`; caller is `owner`; DPA acceptance recorded | `VALIDATION_FAILED`, `LEGAL_ACCEPTANCE_REQUIRED` | WSP-006, WSP-007, WSP-038, WSP-047, WSP-056..058, WSP-063 |
| `member.invite` | `member.manage` | Pending invite + system email | `ALREADY_MEMBER`, `VALIDATION_FAILED`, `RATE_LIMITED`, `PLAN_LIMIT_REACHED`, `ORG_LIFECYCLE_BLOCKED` | WSP-009, WSP-010, WSP-041, WSP-045, WSP-046 |
| `member.resendInvite` | `member.manage` | New expiry; email re-sent | `INVITE_INVALID`, `RATE_LIMITED` | WSP-013 |
| `member.revokeInvite` | `member.manage` | Invite revoked | `INVITE_INVALID` | WSP-013 |
| `member.acceptInvite` | invite token + signed-in email match | Membership created | `INVITE_INVALID`, `INVITE_EMAIL_MISMATCH`, `LEGAL_ACCEPTANCE_REQUIRED`, `PLAN_LIMIT_REACHED`, `ORG_LIFECYCLE_BLOCKED` | WSP-011, WSP-012, WSP-045, WSP-048 |
| `member.changeRole` | `member.manage` | Role updated | `LAST_OWNER`, `NOT_FOUND` | WSP-014, WSP-016 |
| `member.remove` | `member.manage` | Membership ended; sessions revoked | `LAST_OWNER`, `NOT_FOUND` | WSP-015..018 |
| `member.leave` | own membership | Membership ended | `LAST_OWNER` | WSP-015, WSP-016 |
| `org.settings.update` | `org.settings.manage` | Settings saved + audit (also the `operations_can_set_rates` setting, owner only; amended 2026-12-01, founder-accepted) | `VALIDATION_FAILED` | WSP-020..022, WSP-064, WSP-065 |
| `approvalPolicy.update` | `approvalPolicy.manage` | New policy version | `VALIDATION_FAILED` | WSP-023..025 |
| `profile.update` | own profile | Name/language saved | `VALIDATION_FAILED` | WSP-026 |
| `session.revoke` | own session, or `session.revokeOthers` | Session(s) ended | `NOT_FOUND` | WSP-027, WSP-028 |
| `org.lifecycle.transition` (system; requested by SUB or LGL, no user permission) | system | State changed with reason code + audit | `INVALID_TRANSITION` | WSP-038, WSP-039 |
| Commands owned elsewhere that this spec gates or extends: `legal.accept`, `account.delete.request`, `account.delete.cancel`, `org.close.request`, `org.reopen` (LGL); every `*.approve` command accepts an optional `soloApproval { reason, confirmed }` (WSP-053) | see owner | see owner | `FORBIDDEN` (detail `solo_eligible`), `ORG_LIFECYCLE_BLOCKED` | WSP-040, WSP-041, WSP-047..055 |

Sign-in endpoints (`auth.code.request`, `auth.code.verify`, `auth.magicLink.verify`) are Better Auth routes outside the command pipeline. They are unauthenticated and rate-limited (WSP-001..005, WSP-061, WSP-062). Submitting on the 6th digit calls `auth.code.verify` as before. (amended 2026-10-30, design; founder-accepted)

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `org.create`, `member.resendInvite`, `member.revokeInvite`, `member.acceptInvite`, `member.remove`, `member.leave`, `org.settings.update`, `approvalPolicy.update`, `profile.update`, `session.revoke`. (`member.invite` and `member.changeRole` are already registered.) |
| CMD §5.2 errors | `409 LAST_OWNER` (`wsp.error.lastOwner`) · `409 ALREADY_MEMBER` (`wsp.error.alreadyMember`) · `410 INVITE_INVALID` (`wsp.error.inviteInvalid`) · `403 INVITE_EMAIL_MISMATCH` (`wsp.error.inviteEmailMismatch`) · `422 OTP_INVALID` (`wsp.error.codeInvalid`) · `404 NOT_FOUND` (shared with app-shell's request) |
| Permission keys | `member.manage`, `org.settings.manage`, `approvalPolicy.manage`, `session.revokeOthers`, plus the full Appendix A matrix |
| CMD §5.1 (Wave 7 additions) | `org.lifecycle.transition` (system job). Every command gets a **gate class** column (`read`, `custody`, `money`, `growth`, `admin`, `lifecycle`; WSP-040) and the registry check fails if one is missing. Every `*.approve` command gains the optional `soloApproval` input (WSP-053) |
| CMD §5.2 errors (Wave 7) | `403 ORG_LIFECYCLE_BLOCKED` (`wsp.error.lifecycleBlocked`; detail `state`, `class`) · `402 PLAN_LIMIT_REACHED` (`wsp.error.planLimit`; defined by SUB, hooked here; detail `key`, `limit`, `used`) · `428 LEGAL_ACCEPTANCE_REQUIRED` and `409 ACCOUNT_DELETE_BLOCKED` (owned by LGL, used here) · `403 FORBIDDEN` gains detail `solo_eligible: true` next to `reason: separation_of_duties` (copy `wsp.error.soloEligible`) |
| New permission keys (Wave 7) | `legal.accept` (every role, own) · `account.delete` (every role, own) · `legal.dpa.accept` (owner) · `org.close` (owner; covers `org.reopen`) · `securityNotice.read` (owner) · `privacyRequest.manage` (owner). `operations`, `warehouse`, `technician` get `no` for the last four. **Appendix A matrix is not edited in this amendment; the integrator adds these rows (new A.2 rows) and makes the changes in the next row.** |
| Integrator: matrix wording (Wave 7) | (1) Every `*.approve` owner cell currently reading `scoped: not proposer` becomes `scoped: not proposer, or solo-owner exception (WSP-053)`; the Separation-of-duties paragraph above A.1 gets the same exception sentence and the "Resolutions" section a line for D-1. (2) Add a note under A.2 that `legal.accept`, `account.delete` are allowed for every role like `member.leave`. (3) Add a **gate class** note: the matrix says *who*, the gate class (WSP-040) says *when*. (4) If D-1 is decided "ban", revert (1). |

### 5.y Design-system requests

- `OtpInput`: a variant of the shadcn `InputOTP` (web) and RNR equivalent, with one-time-code autofill and live-region errors. If RNR lacks it, add it to the design-system gap table.
- `WeekHoursEditor`: a per-weekday open/close time grid (keyboard-operable). Built from existing primitives (Switch + time selects); no new composite if DS agrees.
- (Wave 7) No new composite. The solo-approval dialog is `ConfirmDangerous` plus a textarea and a counter; the pending-invite cards on WSP-S04 use `Card`; the fleet-size select and start-choice radio use `Select` and `RadioGroup`. The "Self-approved" marker is a `StateBadge` variant (text + icon): DS to add it to the badge map.

### 5.z Cross-spec asks

- **smart-actions:** consume "Assignee no longer in team" (WSP-018) as a derived flag; show it in the Actions list and on Home.
- **home-and-reports:** an exception row for actions whose assignee was removed.
- **notifications:** use the org calendar (WSP-022) for reminder timing; invites and codes use `notice.type = otp` / a new `member_invite` type. **Vocabulary ask:** add `member_invite` to `notice.type`.
- **search-and-history:** render "Former member" (WSP-017) for actors without an active membership.
- **app-shell (2026-10-30, design):** on the field app the org switcher offers no "New workspace" in v1 (WSP-063); on web it does.
- **app-shell:** the org switcher reads memberships from this spec; SHL-OQ-01 (does operations see Settings?) is answered here as **no**: operations gets a read-only Team list only.
- **Wave 7 asks (2026-10-29):**
  - **plans-and-subscription (SUB):** owns the transitions into and out of `trial`, `active`, `past_due`, `custody_safe`; the entitlement check API and the `PLAN_LIMIT_REACHED` error; banner content; trial length (D-2). WSP-OQ-07 is answered by WSP-045/046.
  - **privacy-terms-and-data-lifecycle (LGL):** legal-acceptance gate, account deletion flow, close and purge. Sign-in footer links (WSP-049, WSP-050).
  - **commands-and-sync:** gate class column and registry check (WSP-040); `ORG_LIFECYCLE_BLOCKED` in the registry; CMD-021-style audit of blocked commands.
  - **smart-actions, rental-golden-path, rental-finance, extensions, vendors:** each `*.approve` command accepts `soloApproval`; amend SA-OQ-01, SAT-068, GP-OQ-08, PPU-OQ-07 and the "proposer cannot approve" tests so they assert the exception (D-1, H-31).
  - **onboarding-and-import:** ONB-S01 keeps `/welcome`; the checklist reads `start_choice` and `fleet_size_band` (WSP-057/058); WSP-S04 no longer says "go to Home".
  - **asset-catalog:** `/assets/new` is the target of the `one_laptop` choice.
  - **search-and-history:** render the `self_approved` flag (WSP-054); show the count on WSP-S10.
  - **product-telemetry:** new events in §6.9.
  - **notifications:** invite and OTP notices are unchanged; lifecycle notices are SUB's and LGL's.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Settings live under **Settings** in the web sidebar (owner) and **More → Settings** on mobile (owner, read-only on mobile in P0). Profile & sessions live in the user menu (web) and **More → Profile & sessions** (mobile).

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| WSP-S01 | Sign in (amended 2026-10-30, design; founder-accepted) | W, M | `/sign-in`; app launch when signed out | anyone | Web: Send code. Mobile: Send sign-in link | Launch, sign-out, session expiry | WSP-001..003, WSP-049, WSP-050, WSP-061, WSP-062 |
| WSP-S02 | Enter code (amended 2026-10-30, design; founder-accepted): on web the second state of the S01 page (no separate route); on mobile a screen "Check your email" | W, M | web: `/sign-in` (code state); mobile screen; magic link `/auth/link/:token` | anyone | Web: Verify (fallback; submits on the 6th digit). Mobile: Open email app (code submits on the 6th digit) | From S01; email link | WSP-004, WSP-005, WSP-034, WSP-061, WSP-062 |
| WSP-S03 | **Retired: merged into WSP-S04** (amended 2026-10-29, Wave 7). The ID is kept so old references still resolve and is never reused. Its route `/welcome` now belongs to ONB-S01 | — | — | — | — | — | WSP-035, WSP-056 |
| WSP-S04 | Create workspace (amended 2026-10-29, Wave 7: absorbs S03; fleet size, start choice, Terms checkbox, pending-invite cards; amended 2026-10-30, design: the form is web-only in v1; on mobile the same place is the invite-first screen of WSP-063) | W (M: invite-first variant only) | `/workspace/new` (was `/welcome/create`) | signed in | Web: Create workspace. Mobile: Join {org} | First sign-in with 0 memberships; web org switcher "New workspace" | WSP-006..008, WSP-035, WSP-047, WSP-056..058, WSP-063 |
| WSP-S05 | Accept invite | W, M | `/invite/:token` (universal link) | invitee | Join \<org\> | Invite email; S04 invite cards | WSP-011, WSP-012, WSP-048 |
| WSP-S06 | Team | W | `/settings/team` | owner (full), operations (read-only) | Invite member | Sidebar → Settings → Team | WSP-013, WSP-036 |
| WSP-S07 | Invite member (dialog) | W | over S06 | owner | Send invite | S06 | WSP-009, WSP-010 |
| WSP-S08 | Member detail | W | `/settings/team/:memberId` | owner | Change role | S06 row | WSP-014..018, WSP-028 |
| WSP-S09 | Settings: General & hours | W | `/settings/general` | owner | Save changes | Sidebar → Settings | WSP-020..022 |
| WSP-S10 | Settings: Approvals | W | `/settings/approvals` | owner | Save policy | Settings tabs | WSP-023..025, WSP-037, WSP-054 |
| WSP-S11 | Profile & sessions | W, M | `/account`; More → Profile & sessions | everyone | Save profile | User menu; More tab | WSP-026..029, WSP-050 |

### 6.2 Per-screen spec

#### WSP-S01 Sign in / WSP-S02 Enter code

- **Purpose:** the gateway to everything else.
- **Content priority:**
  1. Product name and purpose line
  2. Email field
  3. Primary "Send code"
  4. Neutral note "We'll email you a 6-digit code"
  5. Legal footer: links to Terms and Privacy Notice, and "Delete your account" (public page `/account/delete`). Signing in does not count as accepting (WSP-049). (amended 2026-10-29, Wave 7)
- **On S02:**
  1. "Code sent to \<email\>"
  2. `OtpInput` (6 cells)
  3. Primary "Verify"
  4. "Resend code" (disabled with a countdown)
  5. "Use a different email"
- **Web (SC-WSP-01; WSP-061):** S01 and S02 are one page with two states. State 1 shows the email and the primary "Send code". After send, state 2 keeps the email (with "Change", which returns to state 1) and shows "Enter the 6-digit code we emailed you.", the `OtpInput`, "Resend code" with a countdown and the primary "Verify" as a fallback. Typing or pasting the 6th digit submits; no tap is needed. Focus moves to the first cell when state 2 appears. The magic link works as before.
- **Mobile (WSP-C1; WSP-062):** S01 shows the horizontal lockup, the language switch (English | हिन्दी as two 56 dp buttons), the work email, the primary "Send sign-in link" and "Needs internet for first sign-in." S02 ("Check your email") shows "We sent a sign-in link and a code to \<email\>", "Open email app", "Or type the code:" with the `OtpInput`, "Resend in 0:42" and "Use a different email". There is no Verify button; the 6th digit submits. The legal footer of WSP-049 stays on S01.
- **Unchanged:** WSP-001…005 (code and link lifetime, identical response for known and unknown emails, rate limits, `OTP_INVALID`).
- **Data:** none. Better Auth endpoints only.

Web S01 → S02 (one page)
┌ Sign in ──────────────────────┐   ┌ Sign in ──────────────────────┐
│ Work email                    │   │ a@acme.in             Change  │
│ [ a@acme.in               ]   │   │ Enter the 6-digit code we     │
│ [      Send code      ]       │ → │ emailed you.                  │
│ Terms · Privacy · Delete acct │   │ [4][7][1][ ][ ][ ]            │
└───────────────────────────────┘   │ Resend in 0:24  [ Verify ]    │
                                    └───────────────────────────────┘

Mobile S01                         Mobile S02
┌──────────────────────────┐      ┌──────────────────────────┐
│ [G] Gearlivo             │      │ ← Back                   │
│ [ English ] [ हिन्दी  ]  │      │ Check your email         │
│ Your work email          │      │ We sent a sign-in link   │
│ [ a@acme.in           ]  │      │ and a code to a@acme.in  │
│ Needs internet for       │      │ [   Open email app    ]  │
│ first sign-in.           │      │ Or type the code:        │
│ [ Send sign-in link   ]  │      │ [ _ _ _ _ _ _ ]          │
│ Terms · Privacy · Delete │      │ Resend in 0:42           │
└──────────────────────────┘      │ Use a different email    │
                                  └──────────────────────────┘

#### WSP-S03 (retired) / WSP-S04 Create workspace (amended 2026-10-29, Wave 7)

- **Platform (amended 2026-10-30, design; founder-accepted):** the form below is web-only in v1 (WSP-063). On mobile this place is the invite-first screen: with a pending invite, "Join {org}" is the only primary; with none, "There is no workspace for \<email\>. Ask your owner to invite this email." and "Use a different email". There is no create form and no entry to it on mobile.
- **Purpose:** first-run step (FND-01). WSP-S03 "No workspace yet" is merged into this screen when no invite is pending ([ux-review](../../strategy/ux-review.md) recommendation 4). The ID WSP-S03 is retired, not reused; `/welcome` now belongs only to ONB-S01.
- **Pending invites (WSP-056):** if invites exist for the verified email, a section "You've been invited" above the form lists join cards (inviter, organization, role). Each card opens WSP-S05. Invites for other emails never appear.
- **Fields** (single column):
  1. Business name (required)
  2. Timezone (searchable select, default Asia/Kolkata)
  3. Business contact email (prefilled with the user's email)
  4. Business phone (optional)
  5. Currency shown read-only as "Indian rupee (₹), more later"
  6. Fleet size (optional select): up to 50 · 51 to 150 · 151 to 250 · 251 to 500 · over 500 units (WSP-057)
  7. "How do you want to start?" radio (WSP-058): **My file** (default) · **One laptop by hand** (v1; **Sample data** from v1.x), each with a one-line description, then a quiet link "Watch a 3-minute walkthrough"
  8. Unticked checkbox: "I accept the Terms of Service and have read the Privacy Notice" with links (WSP-047). The DPA is recorded for the new workspace on create, with a one-line note "As the owner you also accept the Data Processing Agreement for this workspace" linking the text
- **Helper line:** "Waiting for an invite? Ask your admin to invite \<email\>." (kept from the old S03)
- **Primary:** "Create workspace". On success the organization is in `trial` and the app opens ONB-S01 (`/welcome`) with the matching checklist item highlighted. A "Sign out" link stays available.

Web S04 (no invite pending)
┌──────────────────────────┐
│  Create your workspace   │
│  Business name           │
│  [ Acme Rentals       ]  │
│  Timezone [Asia/Kolkata] │
│  Contact  [a@acme.in  ]  │
│  How many laptops?       │
│  [ Choose (optional)  ▾] │
│  How do you want to      │
│  start?                  │
│  (•) My file             │
│  ( ) Sample data         │
│  ( ) One laptop by hand  │
│  [ ] I accept the Terms  │
│      and Privacy Notice  │
│  [  Create workspace  ]  │
│  Waiting for an invite?  │
│  Ask your admin to invite│
│  a@acme.in               │
└──────────────────────────┘

Mobile, one pending invite         Mobile, no invite
┌──────────────────────────┐      ┌──────────────────────────┐
│ You're invited           │      │ There is no workspace    │
│ ┌──────────────────────┐ │      │ for ravi@acme.in. Ask    │
│ │ Acme Rentals         │ │      │ your owner to invite     │
│ │ Role: Warehouse      │ │      │ this email.              │
│ │ Invited by Anil      │ │      │                          │
│ └──────────────────────┘ │      │ [ Use a different email ]│
│ Not you? Use a different │      └──────────────────────────┘
│ email                    │
│ [ Join Acme Rentals   ]  │
└──────────────────────────┘

#### WSP-S05 Accept invite

- **Purpose:** join an organization from an emailed link.
- **Content:**
  1. "\<Inviter\> invited you to \<Org\> as \<Role\>"
  2. What the role can do (2–3 plain lines from Appendix A)
  3. Primary "Join \<Org\>"
  4. Signed in as \<email\>, with "Not you? Switch account"
- **Email mismatch:** an error state explaining which email the invite was sent to (masked: `a•••@acme.in`), with "Sign in with that email".
- **Invalid:** a neutral page (WSP-012) using `EmptyState`.
- **Terms (WSP-048, amended 2026-10-29, Wave 7):** when the user has not accepted the current Terms, an unticked checkbox sits above "Join \<Org\>"; Join stays disabled until it is ticked.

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
- **Solo-owner exception (WSP-053..055, D-1, H-31):** under the locked separation-of-duties row, a second line: "With one approver, you may approve your own proposal with a reason. It is flagged." and "Self-approved this month: N" linking to history filtered by the flag. This is information, not a switch.
- **Where the exception is used** (on the approval screens owned by other specs): when the server answers `FORBIDDEN` with `solo_eligible`, the screen opens `ConfirmDangerous` "You are the only person who can approve this. Approve it yourself?" with a required reason (10 to 200 characters) and a counter, then resends the approve command with `soloApproval`.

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
  2. Language: a picker with the locales shipped for this app, each shown in its own script. At launch the field app offers English and हिन्दी; the full list of 7 (English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, मराठी, বাংলা) applies as each locale ships (WSP-026; amended 2026-10-30, design; founder-accepted). Changing it re-renders immediately; stored data is unchanged
  3. Sessions list: this device first, labelled "This device"; each other session has "Sign out"
  4. Sign out (CMD-029 dialog)
  5. Legal: the user's accepted versions (read-only list; LGL-004) and, in a danger zone, "Delete account" opening LGL-S03 (WSP-050; amended 2026-10-29, Wave 7)
- **Mobile:** a single scrolling screen under More.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Email field, form fields | `Input`, `Label`, `Form` (react-hook-form + zod) | `Input`, `Label` | — | Errors associated with fields |
| Code entry | `InputOTP` | RNR input group (gap → DS) | `OtpInput` (DS request §5.y) | Autofill one-time-code; submits on the 6th digit (WSP-061, WSP-062) |
| Primary buttons | `Button` | `Button` | `PrimaryActionBar` | One primary per screen |
| Language switch, "Open email app" (S01/S02 mobile) | n/a (web shows the locale picker of app-shell) | Two 56 dp `Button`s (SHL-C8); "Open email app" as a secondary `Button` | — | Mobile only (WSP-062); never colour alone |
| Invite-first screen (S04 mobile) | n/a | `Card`, `Button`; `EmptyState` for the no-invite message | `EmptyState` | WSP-063; no create form |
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
| Terms acceptance (S04, S05) | `Checkbox` + `Label` | `Checkbox` + `Label` | — | Unticked; label is the full sentence (WSP-047, WSP-048) |
| Fleet size (S04) | `Select` | Native picker sheet | — | Optional (WSP-057) |
| Start choice (S04) | `RadioGroup` | `RadioGroup` | — | Two options in v1 with descriptions, plus a text link for the walkthrough (WSP-058) |
| Pending-invite cards (S04) | `Card` + `Button` | `Card` + `Button` | — | Only for the verified email (WSP-056) |
| Solo-approval dialog (on approval screens) | `AlertDialog` + `Textarea` | `AlertDialog` + multiline `Input` | `ConfirmDangerous` | Reason 10 to 200 characters with counter (WSP-053..055) |
| "Self-approved" marker (history, approvals, S10) | `Badge` | `Badge` | `StateBadge` variant (text + icon) | DS to add to the badge map (§5.y) |
| Lifecycle banner / blocked action (all screens) | — | — | `DisabledReason`; banner content owned by SUB | Never on custody or money screens (WSP-042) |
| Delete account entry (S11) | `Button` (destructive) in a `Card` | `Button` in a section | — | Opens LGL-S03 (WSP-050) |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ (retired, merged into S04) S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ S11 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| WSP-S01 | Button spinner "Sending…" | form | n/a | form | n/a | `OfflineBanner`; Send disabled `common.needsConnection` | "Sending…" | n/a (online-only) | → S02 | `RATE_LIMITED` → `wsp.signin.tooMany` | n/a | n/a | Send until email valid | `wsp.error.generic` |
| WSP-S02 | "Verifying…" | 6 empty cells | n/a | — | n/a | Code entry disabled (mobile: no Verify button) | "Verifying…" | n/a | → S04 (web) or S05 / Home (mobile: WSP-063) | `OTP_INVALID` → `wsp.error.codeInvalid`; `RATE_LIMITED` → `wsp.signin.tooMany` | n/a | n/a | Resend with countdown | `wsp.error.generic` |
| WSP-S03 | retired: merged into WSP-S04 (amended 2026-10-29, Wave 7) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| WSP-S04 (amended 2026-10-29, Wave 7) | skeleton while pending invites load | form with defaults, no invite cards | n/a | form (+ invite cards when pending) | n/a | Create disabled | "Creating…" | n/a | → ONB-S01 `/welcome` | `VALIDATION_FAILED` per field; `LEGAL_ACCEPTANCE_REQUIRED` → `lgl.error.acceptanceRequired` | n/a | n/a | Create until name valid and Terms ticked (`wsp.create.termsReason`) | `wsp.error.generic` |
| WSP-S05 | skeleton | n/a | n/a | invite card | n/a | Join disabled | "Joining…" | n/a | → Home of org | `INVITE_INVALID` → `wsp.invite.invalid`; `INVITE_EMAIL_MISMATCH` → `wsp.error.inviteEmailMismatch`; `LEGAL_ACCEPTANCE_REQUIRED` → `lgl.error.acceptanceRequired`; `PLAN_LIMIT_REACHED` → `wsp.error.planLimit`; `ORG_LIFECYCLE_BLOCKED` → `wsp.error.lifecycleBlocked` (amended 2026-10-29, Wave 7) | n/a | n/a | Join until Terms ticked (when needed) | `wsp.error.generic` |
| WSP-S06 | table skeleton | owner only (1 row) + `wsp.team.inviteHint` | `wsp.team.noMatch` | table | `StaleLabel` | read-only + banner | n/a | n/a | n/a | n/a | n/a | hidden for warehouse, technician | Invite hidden for operations | `ErrorState` |
| WSP-S07 | n/a | form | n/a | form | n/a | Send disabled | "Sending…" | n/a | toast `wsp.invite.sent` | `ALREADY_MEMBER` → `wsp.error.alreadyMember` | n/a | owner only | Send until email + role valid | `wsp.error.generic` |
| WSP-S08 | skeleton | n/a | n/a | detail | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.member.saved` | `LAST_OWNER` → `wsp.error.lastOwner`; `NOT_FOUND` → `common.notAvailable` | n/a | owner only | Role/Remove disabled for last owner `wsp.member.lastOwnerReason` | `ErrorState` |
| WSP-S09 | skeleton | defaults | n/a | form | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.settings.saved` | `VALIDATION_FAILED` per field | n/a | owner only | Save until changed | `ErrorState` |
| WSP-S10 | skeleton | default policy v1 | n/a | list + solo-owner line and monthly count (amended 2026-10-29, Wave 7) | `StaleLabel` | read-only | "Saving…" | n/a | toast `wsp.approvals.saved` | `VALIDATION_FAILED` | n/a | owner only | Locked rows `wsp.approvals.sodReason` | `ErrorState` |
| WSP-S11 | skeleton | one session ("This device") | n/a | profile + sessions + legal list + Delete account (amended 2026-10-29, Wave 7) | n/a | profile read-only; Sign out per CMD-029 | "Saving…" / "Signing out…" | n/a | toast `wsp.profile.saved` | `NOT_FOUND` → session already gone (silent refresh) | n/a | n/a | Revoke disabled on "This device" `wsp.sessions.thisDeviceReason` | `ErrorState` |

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
| `wsp.welcome.title` | You're not in a workspace yet | **Retired 2026-10-29** (S03 merged into S04); keep the key until the code is removed | 40 | — |
| `wsp.welcome.create` | Create a workspace | **Retired 2026-10-29** (S03 merged); the S04 primary is `wsp.create.submit` | 25 | — |
| `wsp.welcome.waitInvite` | Waiting for an invite? Ask your admin to invite {email}. | Now the helper line on S04 (amended 2026-10-29, Wave 7) | 80 | `email` |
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
| `wsp.role.owner` | Owner | Role label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.role.operations` | Operations | Role label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.role.warehouse` | Warehouse | Role label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.role.technician` | Technician | Role label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.column.member` | Member | Table column header (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.column.role` | Role | Table column header (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.column.status` | Status | Table column header (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.status.active` | Active | Member status label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.status.invited` | Invited | Member status label (added 2026-12-12, build: client slice 1) | 20 | — |
| `wsp.team.column.email` | Email | Table column header (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.column.joined` | Joined | Table column header (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.caption` | Team members | Table caption (screen readers) (added 2026-12-17, build: client slice 1, T10c) | 22 | — |
| `wsp.team.members` | Members | Section heading (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.invite.expires` | Expires | Pending invite line, before the date (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.invite.resend` | Resend | Pending invite action (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.invite.revoke` | Revoke | Pending invite action (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.team.invite.resendLabel` | Resend invite to {email} | Accessible name of Resend (added 2026-12-17, build: client slice 1, T10c) | 34 | `email` |
| `wsp.team.invite.revokeLabel` | Revoke invite to {email} | Accessible name of Revoke (added 2026-12-17, build: client slice 1, T10c) | 34 | `email` |
| `wsp.team.invite.resendLimit` | Resent 3 times already. Revoke it and invite again. | DisabledReason on Resend (WSP-013) (added 2026-12-17, build: client slice 1, T10c) | 61 | — |
| `wsp.team.invite.resent` | Invite resent to {email} | Status line (added 2026-12-17, build: client slice 1, T10c) | 34 | `email` |
| `wsp.team.invite.revoked` | Invite to {email} revoked | Status line (added 2026-12-17, build: client slice 1, T10c) | 35 | `email` |
| `wsp.invite.email` | Email | S07 field (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.invite.role` | Role | S07 field group (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.invite.send` | Send invite | S07 primary (added 2026-12-17, build: client slice 1, T10c) | 21 | — |
| `wsp.invite.sending` | Sending… | S07 pending label (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.member.role` | Role | S08 field (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.member.email` | Email | S08 detail line (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.member.status` | Status | S08 detail line (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.member.joined` | Joined | S08 detail line (added 2026-12-17, build: client slice 1, T10c) | 20 | — |
| `wsp.member.dangerZone` | Danger zone | S08 section (added 2026-12-17, build: client slice 1, T10c) | 21 | — |
| `wsp.member.demoteTitle` | Change owner role? | ConfirmDangerous title when an owner is demoted (WSP-033) (added 2026-12-17, build: client slice 1, T10c) | 28 | — |
| `wsp.member.demoteConfirm` | Make {name} {role} instead of Owner? They lose access to money, settings and team in {org} from their next request. | ConfirmDangerous consequence when an owner is demoted (WSP-033) (added 2026-12-17, build: client slice 1, T10c) | 125 | `name` `org` `role` |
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
| `wsp.settings.opsRates.label` | Operations can set rates | Switch label on RF-S01 (WSP-064, RF-065) (amended 2026-12-01, founder-accepted) | 30 | none |
| `wsp.settings.opsRates.hint` | Off by default. When on, people with the Operations role can add and change rates. Owners always can. | Helper under the switch (RF-065) | 110 | none |
| `wsp.settings.opsRates.status` | {on, select, true {Operations can set rates} other {Only owners set rates}} | Status line under the switch (RF-065) | 40 | `on` |
| `wsp.approvals.title` | Approvals | S10 | 15 | — |
| `wsp.approvals.version` | Version {n} · {name} · {date} | Header meta | 50 | `n`, `name`, `date` |
| `wsp.approvals.sodReason` | The person who proposes can never approve. | Locked row (WSP-037) | 60 | — |
| `wsp.approvals.alwaysOn` | Always on | Locked label | 15 | — |
| `wsp.approvals.offConfirm` | Turn off approval for {point}? Staff with permission can then do this without a second person. | `ConfirmDangerous` | 130 | `point` |
| `wsp.approvals.saved` | Approval policy saved as version {n} | Toast | 45 | `n` |
| `wsp.settings.title` | General and hours | S09 (added 2026-12-18, web build) | 17 | — |
| `wsp.settings.business` | Business details | S09 (added 2026-12-18, web build) | 16 | — |
| `wsp.settings.name` | Organization name | S09 (added 2026-12-18, web build) | 17 | — |
| `wsp.settings.currency` | Default currency | S09 (added 2026-12-18, web build) | 16 | — |
| `wsp.settings.currencyValue` | {code, select, INR {Indian rupee (₹)} other {{code}}} | S09 (added 2026-12-18, web build) | 53 | `code` |
| `wsp.settings.currencyFixed` | Set when the workspace was created. It cannot be changed. | S09 (added 2026-12-18, web build) | 57 | — |
| `wsp.settings.timezone` | Timezone | S09 (added 2026-12-18, web build) | 8 | — |
| `wsp.settings.timezoneHelp` | Due times and reminders use this timezone. | S09 (added 2026-12-18, web build) | 42 | — |
| `wsp.settings.timezoneConfirmTitle` | Change timezone? | S09 (added 2026-12-18, web build) | 16 | — |
| `wsp.settings.timezoneConfirmAction` | Change timezone and save | S09 (added 2026-12-18, web build) | 24 | — |
| `wsp.settings.hoursHelp` | Used for default due times and reminders. A day that is not open counts as closed. | S09 (added 2026-12-18, web build) | 82 | — |
| `wsp.settings.day` | {day, select, mon {Monday} tue {Tuesday} wed {Wednesday} thu {Thursday} fri {Friday} sat {Saturday} other {Sunday}} | S09 (added 2026-12-18, web build) | 115 | `Friday`, `Monday`, `Saturday`, `Sunday`, `Thursday`, `Tuesday`, `Wednesday`, `day` |
| `wsp.settings.openOn` | Open on {day} | S09 (added 2026-12-18, web build) | 13 | `day` |
| `wsp.settings.opensAt` | {day} opens at | S09 (added 2026-12-18, web build) | 14 | `day` |
| `wsp.settings.closesAt` | {day} closes at | S09 (added 2026-12-18, web build) | 15 | `day` |
| `wsp.settings.closed` | Closed | S09 (added 2026-12-18, web build) | 6 | — |
| `wsp.settings.hoursOrder` | Opening time must be before closing time. | S09 (added 2026-12-18, web build) | 41 | — |
| `wsp.settings.save` | Save changes | S09 (added 2026-12-18, web build) | 12 | — |
| `wsp.settings.noChanges` | Change something to save. | S09 (added 2026-12-18, web build) | 25 | — |
| `wsp.settings.loadFailed` | Settings have not reached this device yet. | S09 (added 2026-12-18, web build) | 42 | — |
| `wsp.approvals.intro` | Choose what needs a second person to approve. Each saved change becomes a new version. | S10 (added 2026-12-18, web build) | 86 | — |
| `wsp.approvals.versionAnon` | Version {n} · {date} | S10 (added 2026-12-18, web build) | 20 | `date`, `n` |
| `wsp.approvals.sodName` | Separation of duties | S10 (added 2026-12-18, web build) | 20 | — |
| `wsp.approvals.alwaysOnLabel` | {point}: always on, cannot be changed | S10 (added 2026-12-18, web build) | 37 | `point` |
| `wsp.approvals.pointName` | {point, select, depositAdjustment {Deposit adjustment} chargeFee {Charges and fees} cancellationAfterReservation {Cancel after reserve} replacement {Replacement} extension {Extension} other {Vendor cost over estimate}} | S10 (added 2026-12-18, web build) | 218 | `Extension`, `Replacement`, `point` |
| `wsp.approvals.pointHelp` | {point, select, depositAdjustment {Deducting from a customer's deposit} chargeFee {Late fees, damage charges} cancellationAfterReservation {Cancelling a reserved rental} replacement {Sending a replacement device} extension {Extending rental dates} other {Repair cost above the vendor's estimate}} | S10 (added 2026-12-18, web build) | 296 | `point` |
| `wsp.approvals.requireLabel` | Needs a second approver: {point} | S10 (added 2026-12-18, web build) | 32 | `point` |
| `wsp.approvals.thresholdLabel` | {point}: only from this amount in rupees (optional) | S10 (added 2026-12-18, web build) | 51 | `point` |
| `wsp.approvals.thresholdPrefix` | From ₹ | S10 (added 2026-12-18, web build) | 6 | — |
| `wsp.approvals.thresholdInvalid` | Enter an amount in rupees, like 500 or 500.50. | S10 (added 2026-12-18, web build) | 46 | — |
| `wsp.approvals.offTitle` | Turn off approval? | S10 (added 2026-12-18, web build) | 18 | — |
| `wsp.approvals.offConfirmAction` | Turn off and save | S10 (added 2026-12-18, web build) | 17 | — |
| `wsp.approvals.save` | Save policy | S10 (added 2026-12-18, web build) | 11 | — |
| `wsp.approvals.savedNoVersion` | Approval policy saved | S10 (added 2026-12-18, web build) | 21 | — |
| `wsp.approvals.noChanges` | Change something to save. | S10 (added 2026-12-18, web build) | 25 | — |
| `wsp.approvals.soloInactive` | Another person can approve right now, so this exception does not apply. | S10 (added 2026-12-18, web build) | 71 | — |
| `wsp.approvals.loadFailed` | The approval policy has not reached this device yet. | S10 (added 2026-12-18, web build) | 52 | — |
| `wsp.settings.leaveTitle` | Leave without saving? | S09 leave dialog (added 2026-12-18, web build) | 21 | — |
| `wsp.settings.leaveBody` | You have changes that are not saved. They will be lost. | S09 leave dialog (added 2026-12-18, web build) | 55 | — |
| `wsp.settings.leaveStay` | Stay and keep editing | S09 leave dialog (added 2026-12-18, web build) | 21 | — |
| `wsp.settings.leaveAction` | Leave and lose changes | S09 leave dialog (added 2026-12-18, web build) | 22 | — |
| `wsp.profile.title` | Profile & sessions | S11 | 25 | — |
| `wsp.profile.saved` | Profile saved | Toast | 20 | — |
| `wsp.sessions.thisDevice` | This device | Session label | 15 | — |
| `wsp.sessions.thisDeviceReason` | Use Sign out to end this session. | `DisabledReason` | 45 | — |
| `wsp.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |
| `wsp.create.fleet` | How many laptops and devices do you rent out? | S04 optional select (WSP-057) | 55 | — |
| `wsp.create.fleetOption` | {band, select, up_to_50 {Up to 50} 51_150 {51 to 150} 151_250 {151 to 250} 251_500 {251 to 500} other {Over 500}} | Option labels | 20 | `band` |
| `wsp.create.start` | How do you want to start? | S04 radio (WSP-058) | 35 | — |
| `wsp.create.startFile` | My file: import my list of laptops | Option | 50 | — |
| `wsp.create.startSample` | Sample data: look around first | Option (v1.x, with the demo) | 45 | — |
| `wsp.create.walkthrough` | Watch a 3-minute walkthrough | Quiet link under the start choice (WSP-058) | 40 | — |
| `wsp.create.startOne` | One laptop by hand: add a single device | Option | 50 | — |
| `wsp.create.terms` | I accept the Terms of Service and have read the Privacy Notice. | Unticked checkbox (WSP-047) | 80 | — |
| `wsp.create.dpaNote` | As the owner, you also accept the Data Processing Agreement for this workspace. | Under checkbox | 90 | — |
| `wsp.create.termsReason` | Tick the box to accept the Terms. | `DisabledReason` | 45 | — |
| `wsp.create.invitedTitle` | You've been invited | Pending-invite section (WSP-056) | 30 | — |
| `wsp.lifecycle.blocked.custody_safe` | Your plan needs attention, so new rentals and new items are paused. Returns, collections and payments still work. | `DisabledReason` (owner and others) | 130 | — |
| `wsp.lifecycle.blocked.closed` | This workspace is closed. | `DisabledReason` | 30 | — |
| `wsp.lifecycle.askOwner` | Your workspace plan needs attention. Ask your owner. | Non-owner banner (WSP-042) | 60 | — |
| `wsp.error.lifecycleBlocked` | This isn't available while the workspace is {state, select, custody_safe {paused} closed {closed} other {restricted}}. | `ORG_LIFECYCLE_BLOCKED` | 80 | `state` |
| `wsp.error.planLimit` | Your plan's limit is reached. | `PLAN_LIMIT_REACHED` (SUB supplies the detail copy) | 40 | — |
| `wsp.approvals.soloLine` | With one approver, you may approve your own proposal with a reason. It is flagged. | S10 info line (WSP-054) | 90 | — |
| `wsp.approvals.soloCount` | Self-approved this month: {count} | S10 | 35 | `count` |
| `wsp.approvals.soloConfirm` | You are the only person who can approve this. Approve it yourself? It will be marked "Self-approved" in history. | `ConfirmDangerous` (WSP-055) | 130 | — |
| `wsp.approvals.soloReason` | Reason (10 to 200 characters) | Textarea label | 40 | — |
| `wsp.approvals.selfApproved` | Self-approved (only approver) | **Retired** (DS-085): the marker is `common.state.approvalFlag.selfApproved` (amended 2026-12-01, founder-accepted) | 35 | — |
| `wsp.error.soloEligible` | Only you can approve this. Add a reason to approve it yourself. | `FORBIDDEN` with `solo_eligible` | 70 | — |
| `wsp.profile.legal` | Terms and privacy you accepted | S11 section | 40 | — |
| `wsp.profile.deleteAccount` | Delete account | S11 danger zone entry (WSP-050) | 20 | — |
| `wsp.signin.deleteLink` | Delete your account | S01 footer link | 25 | — |
| `wsp.signin.sendLink` | Send sign-in link | S01 primary on mobile (WSP-062) | 25 | — |
| `wsp.signin.needsInternet` | Needs internet for first sign-in. | S01 mobile helper | 40 | — |
| `wsp.code.checkEmail` | Check your email | S02 mobile heading | 25 | — |
| `wsp.code.sentLinkTo` | We sent a sign-in link and a code to {email} | S02 mobile, under heading | 60 | `email` |
| `wsp.code.openMail` | Open email app | S02 mobile button | 20 | — |
| `wsp.code.orType` | Or type the code: | S02 mobile | 25 | — |
| `wsp.code.change` | Change | Web code state: edits the email (WSP-061) | 10 | — |
| `wsp.code.webPrompt` | Enter the 6-digit code we emailed you. | Web code state | 50 | — |
| `wsp.noWorkspace.body` | There is no workspace for {email}. Ask your owner to invite this email. | Mobile, no pending invite (WSP-063). The button is `wsp.code.otherEmail` | 90 | `email` |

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

*Amended 2026-10-29, Wave 7:* the S03 column is retired (read it as part of S04). S04 gains the Terms checkbox (label is the full sentence, error tied to the field), the radio group (arrow keys, group label) and invite cards (each a button with the organization in its name). The solo-approval dialog traps focus, puts the reason field first and announces the counter politely.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| WSP-S01/S02 | Centered card 400px | same | same | full width, 16px padding | n/a | full width, keyboard-aware | full width |
| WSP-S03/S04 | Centered card 480px | same | same | full width | n/a | invite-first screen only (WSP-063): single column, full width | same |
| WSP-S05 | Centered card 480px | same | same | full width | n/a | full width | full width |
| WSP-S06 | Table, all columns | hides "Last active" | hides "Email" (shown under name) | stacked rows (card list) | n/a | n/a (web only) | n/a |
| WSP-S07 | Dialog 480px | same | same | full-screen sheet | n/a | n/a | n/a |
| WSP-S08 | Two columns (details · sessions) | same | one column | one column | n/a | n/a | n/a |
| WSP-S09 | Form 720px max, hours grid 7 rows | same | same | hours grid as a list per day | n/a | n/a | n/a |
| WSP-S10 | List 880px max | same | threshold below the switch | stacked rows | n/a | n/a | n/a |
| WSP-S11 | Two columns | same | one column | one column | n/a | one column | one column |

*Amended 2026-10-29, Wave 7:* S03 is retired; invite cards stack above the form. *Amended 2026-10-30, design; founder-accepted:* S04's form is web-only in v1; on mobile only the invite-first screen of WSP-063 shows (single column, sticky primary "Join {org}"). Web S01/S02 are one page with two states.

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| WSP-S01 | No | Send code | full | full | full | full |
| WSP-S02 | No | Verify, Resend | full | full | full | full |
| WSP-S03 | retired (merged into S04) | n/a | n/a | n/a | n/a | n/a |
| WSP-S04 | No | Create workspace (web only in v1; mobile shows Join {org} only, WSP-063) | full | full | full | full |
| WSP-S05 | No | Join | full | full | full | full |
| WSP-S06 | Read (synced copy) | Invite, Resend, Revoke | full | read-only | hidden | hidden |
| WSP-S07 | No | Send invite | full | hidden | hidden | hidden |
| WSP-S08 | Read | Save role, Remove, Sign out all | full | hidden | hidden | hidden |
| WSP-S09 | Read | Save changes | full | hidden | hidden | hidden |
| WSP-S10 | Read | Save policy | full | hidden | hidden | hidden |
| WSP-S11 | Read | Save profile, Sign out session | full | full | full | full |

*Amended 2026-10-29, Wave 7:* S04 needs the network to load pending invites and to create; offline it shows the form disabled with `common.needsConnection`. The lifecycle and legal states change what other screens show but add no screen of their own here.

### 6.9 Instrumentation

`workspace_created` (with `fleet_size_band` and `start_choice` since 2026-10-29), `invite_sent`, `invite_accepted` (time from invite), `member_removed`, `approval_policy_changed`, and (Wave 7) `org_lifecycle_changed` (old state, new state, reason code), `plan_limit_hit` (key), `solo_approval_used`, `workspace_start_chosen`. These feed activation (PRD §8.1). No emails, names or free text in events.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| WST-001 | integration | **Given** a well-formed email **when** a code is requested **then** one system email with a 6-digit code and a magic link is queued, both expiring in 10 minutes. Using either one twice fails the second time. | WSP-001 |
| WST-002 | integration | **Given** one existing and one unknown email **when** codes are requested for both **then** the HTTP status, body and timing class are identical. | WSP-002 |
| WST-003 | integration | **Given** 5 code requests in an hour **when** a 6th is made **then** `429` with `Retry-After`. **Given** 5 wrong codes **when** the right code is then entered **then** it fails (invalidated). | WSP-003 |
| WST-004 | integration | **Given** a valid code for a first-time email **when** it is verified **then** a user exists with zero memberships and one DB session tagged with device and platform. | WSP-004 |
| WST-005 | integration | **Given** an expired code, a used code and a wrong code **when** each is verified **then** each returns `OTP_INVALID` with the same message. | WSP-005 |
| WST-006 | integration | **Given** a signed-in user **when** they create "Acme Rentals" with timezone Asia/Kolkata **then** an org with INR exists and the user is its only `owner`. **Also (amended 2026-10-29, Wave 7):** the org is in `trial`, a `dpa` acceptance exists for it, and without the Terms checkbox the result is `428 LEGAL_ACCEPTANCE_REQUIRED`. | WSP-006, WSP-038, WSP-047 |
| WST-007 | integration | **Given** orgs A and B **when** a user of A queries every table **then** zero rows of B are returned, even with the `org_id` filter removed (RLS). | WSP-007 |
| WST-008 | integration | **Given** a user in orgs A and B **when** they switch to B **then** the session's active org is B and commands with `org_id` = A get `ORG_MISMATCH`. | WSP-008 |
| WST-009 | integration | **Given** an owner **when** they invite `sana@acme.in` as technician **then** a pending invite exists with a 7-day expiry and one system email is queued. | WSP-009 |
| WST-010 | integration | **Given** an active member `arjun@acme.in` **when** they are invited again **then** `ALREADY_MEMBER`. **Given** a member of another org **when** invited **then** the invite succeeds. | WSP-010 |
| WST-011 | e2e-web | **Given** an invite to sana@ **when** the link is opened signed in as ravi@ **then** `INVITE_EMAIL_MISMATCH` with the masked email. **When** opened as sana@ **then** a technician membership is created. **Also (amended 2026-10-29, Wave 7):** without the current Terms accepted, the join is rejected with `LEGAL_ACCEPTANCE_REQUIRED` until the checkbox is ticked. | WSP-011, WSP-048 |
| WST-012 | e2e-web | **Given** expired, revoked and used invite links **when** each is opened **then** the neutral invalid page shows, with no org name in the HTML or API response. | WSP-012 |
| WST-013 | integration | **Given** a pending invite **when** it is resent 3 times **then** each succeeds. The 4th returns `RATE_LIMITED`. **When** it is revoked **then** the link is invalid. | WSP-013 |
| WST-014 | integration | **Given** a warehouse member with a synced device **when** they are made technician **then** their next request uses technician permissions, and rentals leave their device within the token lifetime. | WSP-014 |
| WST-015 | integration | **Given** a member with 2 active sessions in org A and 1 in org B **when** removed from A **then** both A sessions end immediately, the B session is untouched, and sync of A data stops. | WSP-015 |
| WST-016 | integration | **Given** a member with 3 queued commands **when** removed, and the commands later upload **then** each is rejected `FORBIDDEN` and audited. | WSP-015, WSP-032 |
| WST-017 | integration | **Given** a sole owner **when** they demote themselves, remove themselves, or leave **then** each returns `LAST_OWNER`. **Given** two owners **then** one may leave. | WSP-016 |
| WST-018 | integration | **Given** a removed member who recorded 5 handovers **when** those handovers' history is read **then** the actor shows their name with "Former member", and no history row was changed or deleted. | WSP-017 |
| WST-019 | integration | **Given** a member assigned 2 open actions **when** removed **then** both actions stay assigned and carry the "Assignee no longer in team" flag. | WSP-018 |
| WST-020 | unit | **Given** the Appendix A matrix in `packages/domain` **when** `can(role, key)` is evaluated for every role × key **then** results equal the matrix exactly (generated table test). | WSP-019 |
| WST-021 | integration | **Given** an owner **when** they change hours, holidays and contact **then** settings are saved, and audit events hold the old and new values. **Also (amended 2026-10-29, Wave 7):** for the contact email and phone the audit event holds the field name and a changed flag, not the values (WSP-059). | WSP-020, WSP-030, WSP-059 |
| WST-022 | integration | **Given** a rental 1–30 Nov **when** the timezone changes from Asia/Kolkata to Asia/Dubai **then** the rental dates remain 1–30 Nov, and new reminders are scheduled in Asia/Dubai. | WSP-021 |
| WST-023 | unit | **Given** working hours Mon–Sat 09:00–18:00 and a holiday on 1 Nov **when** the org calendar computes the next working slot after Fri 17:30 **then** it returns Sat 09:00, skipping the holiday. | WSP-022 |
| WST-024 | integration | **Given** the approval policy **when** an attempt is made to turn off deposit adjustment **then** it is rejected `VALIDATION_FAILED`. Other points toggle, and thresholds are saved in paise. | WSP-023 |
| WST-025 | integration | **Given** any approval point **when** the proposer tries to approve their own proposal **then** `FORBIDDEN`, under every policy configuration. **Amended 2026-10-29, Wave 7 (D-1, H-31):** "under every policy configuration" holds except the solo-owner exception tested in WST-056..060; with two eligible approvers or a non-owner proposer the answer is still `FORBIDDEN` with no `solo_eligible`. | WSP-024, WSP-053 |
| WST-026 | integration | **Given** policy v2 and a pending proposal evaluated under v2 **when** v3 is saved **then** the proposal still records v2, and approved decisions are unchanged. | WSP-025 |
| WST-027 | e2e-mobile | **Given** a user **when** they change their display name **then** it shows across the app. **When** they pick తెలుగు (once Telugu ships) **then** the whole UI switches to Telugu and serials and amounts stay in Latin digits. **Amended 2026-10-30, design; founder-accepted:** the launch picker is checked in WST-073. | WSP-026 |
| WST-028 | e2e-web | **Given** a user signed in on 3 devices **when** they open Sessions **then** 3 rows show, without location, the current one labelled "This device" and not revocable. Revoking another ends it on the next request. | WSP-027 |
| WST-029 | integration | **Given** a member with 2 sessions **when** an owner uses "Sign out of all devices" **then** both sessions end and the membership remains. | WSP-028 |
| WST-030 | e2e-mobile | **Given** an idle session past the inactivity limit **when** the app opens **then** sign-in is required, and queued commands are kept (CMD-019). | WSP-029 |
| WST-031 | integration | **Given** each auditable change in WSP-030, including a denied invite by an operations user **when** the audit log is read **then** one append-only entry exists per change, and `UPDATE`/`DELETE` on the audit log fails. **Also (amended 2026-10-29, Wave 7):** one entry exists for a lifecycle change, a legal acceptance, an account-deletion request and a solo approval. | WSP-030, WSP-039, WSP-054 |
| WST-032 | integration | **Given** a user active in org A **when** they request org B's invite, member, settings or session IDs **then** `404 NOT_FOUND`, with no B data in the body. | WSP-031 |
| WST-033 | integration | **Given** operations, warehouse and technician users **when** each sends every command in §5 that needs an owner permission **then** each gets `FORBIDDEN`. | WSP-032 |
| WST-034 | e2e-web | **Given** an owner **when** they remove a member, demote an owner, change timezone and turn off an approval point **then** each shows `ConfirmDangerous` with the §6.5 consequence text before anything is sent. | WSP-033 |
| WST-035 | a11y | **Given** S02 on web, iOS and Android **when** a code arrives **then** autofill offers it, pasting 6 digits fills all cells and submits, and a wrong code is announced by the screen reader. **Also (amended 2026-10-30, design; founder-accepted):** "Verifying" is announced politely after the 6th digit, and on web focus lands on the first cell when the code state appears. | WSP-034, WSP-061 |
| WST-036 | e2e-web | **Given** a signed-in user with 0 memberships **when** the app opens **then** only S03 shows, with "Create a workspace" and the invite helper containing their email. **Amended 2026-10-29, Wave 7:** the single screen is the create-workspace form WSP-S04 (no separate S03), listing pending invites for the verified email, with the invite helper containing their email. **Amended 2026-10-30, design; founder-accepted:** this holds on web; the field app shows the invite-first screen instead (WST-076). | WSP-035, WSP-056 |
| WST-037 | e2e-web | **Given** each role **when** it opens Settings and Team **then** the owner sees all, operations sees a read-only Team list only, and warehouse and technician see neither. | WSP-036 |
| WST-038 | a11y | **Given** S10 **when** it is navigated by keyboard and screen reader **then** the separation-of-duties and deposit rows are announced as "Always on, cannot be changed" with the reason text visible. **Also (amended 2026-10-29, Wave 7):** the solo-owner line and count are announced after the locked rows. | WSP-037, WSP-054 |
| WST-039 | a11y | **Given** every WSP screen **when** axe runs and text is scaled to 200% **then** there are no violations and no clipped text. | WSP-033, WSP-034, WSP-036 |
| WST-040 | integration | **Given** a new real org **then** its lifecycle state is `trial`; **given** a demo org **then** it has no state and no command is gated. | WSP-038 |
| WST-041 | integration | **Given** an owner **when** they try to write the state directly **then** there is no command to do it; **given** SUB or LGL transitions (trial expired, payment failed and recovered, owner closed, owner reopened) **then** each stores old state, new state, reason code and time, and one audit event. | WSP-039 |
| WST-042 | unit | **Given** the gate table in `packages/domain` **when** every class × state is evaluated **then** the result equals §4.8 exactly (generated table test); **given** a command with no gate class **then** the registry check fails. | WSP-040 |
| WST-043 | integration | **Given** an org in `custody_safe` **when** a handover of a rental reserved earlier, a return, an inspection, a payment, a deposit release, a member removal and an export are sent **then** each succeeds; **when** `rental.reserve`, `asset.create`, `import.run`, `member.invite` and `demo.create` are sent **then** each returns `ORG_LIFECYCLE_BLOCKED` with `state` and `class`. In `past_due` the growth commands still work. | WSP-040, WSP-041 |
| WST-044 | integration | **Given** a device with a queued return and a queued growth command **when** the org enters `custody_safe` and the queue syncs **then** the return is processed and the growth command is rejected. **Given** the org is `closed` **then** both are rejected, stay visible in the outbox with the reason, and the owner can see them. | WSP-041 |
| WST-045 | e2e-web | **Given** `custody_safe` **when** the owner and a warehouse user open Home **then** the owner sees the SUB banner and the warehouse user sees only "Your workspace plan needs attention. Ask your owner."; blocked buttons show `DisabledReason`; no banner or upgrade prompt appears on handover, return, inspection, deposit, evidence or link screens. | WSP-042 |
| WST-046 | integration | **Given** a lifecycle change **then** one read-only row syncs to the device; **given** the phone is offline **then** growth actions are disabled with the reason; **given** a forced growth command **then** the server still rejects it. | WSP-043 |
| WST-047 | e2e-web | **Given** an org that closes **then** non-owner sessions end; their next sign-in shows "This workspace is closed"; an owner sees only LGL-S10; the org stays in the switcher labelled "Closed". | WSP-044 |
| WST-048 | integration | **Given** a plan with 3 users, 2 active members and 1 pending invite **when** another invite is sent **then** `402 PLAN_LIMIT_REACHED` (detail `key`, `limit`, `used`) and nothing is written; **given** the limit is reached **then** returns, payments and settings still work. | WSP-045 |
| WST-049 | integration | **Given** 2 members and 1 pending invite on a 3-user plan **when** the invite is accepted **then** it succeeds; **when** a 4th is invited **then** `PLAN_LIMIT_REACHED`; **when** an invite is resent **then** the count is unchanged; **when** an invite is revoked, a member removed, or a member leaves **then** a seat frees. | WSP-046 |
| WST-050 | integration | **Given** a signed-in user without the current Terms **when** `org.create` is sent **then** `428 LEGAL_ACCEPTANCE_REQUIRED` and no org exists; **given** the box is ticked **then** it succeeds and the acceptance records exist (user: Terms; org: DPA). | WSP-047 |
| WST-051 | e2e-web | **Given** an invitee who has not accepted the Terms **when** they open the invite **then** Join is disabled until the checkbox is ticked; **given** they accepted earlier **then** no checkbox shows. | WSP-048 |
| WST-052 | e2e-mobile | **Given** a user gated by a material change **when** they sign in **then** LGL-S01 shows before any org content, signing in alone created no acceptance record, and the sign-in footer links to Terms, Privacy and the deletion page. | WSP-049, WSP-050 |
| WST-053 | e2e-web | **Given** Profile & sessions on web and mobile **then** a "Delete account" danger-zone entry opens LGL-S03; the S01 footer link opens the public page. | WSP-050 |
| WST-054 | integration | **Given** a user in two orgs who is not the sole owner **when** account deletion executes **then** both memberships end as in WST-015, history shows "Former member", open actions carry the flag; **given** the sole owner of an open org **then** `ACCOUNT_DELETE_BLOCKED` and nothing changes. | WSP-051, WSP-016 |
| WST-055 | integration | **Given** an account scheduled for deletion **when** it signs in **then** it reaches only the screen with the date and "Cancel deletion", has no org access, and cancelling restores it. | WSP-052 |
| WST-056 | integration | **Given** an org with one owner and one warehouse user and a deposit-adjustment proposal by the owner **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `reason: separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** it is approved and flagged. (D-1, H-31.) | WSP-053 |
| WST-057 | integration | **Given** two active owners **when** one approves their own proposal **then** `FORBIDDEN` without `solo_eligible`, and the other owner can approve. **Given** an owner and an operations user who may approve under the policy **then** the same. **Given** a pending (not accepted) invite **then** it does not count and the exception still applies. | WSP-053, WSP-055 |
| WST-058 | integration | **Given** a proposal by an `operations` user **when** that user tries to approve it **then** `FORBIDDEN` under every configuration, with no `solo_eligible`; **given** a missing `confirmed` flag **then** the owner's solo approval is rejected. | WSP-055 |
| WST-059 | integration | **Given** a solo owner's approval and a second owner's invite acceptance sent at the same moment **then** exactly one outcome holds: either the solo approval is valid and flagged (decided before the join), or it is `FORBIDDEN`; never both approving. | WSP-055 |
| WST-060 | integration | **Given** a solo approval **then** the audit and history event carries `self_approved`, the reason and eligible count 1, shows "Self-approved (only approver)" with icon and text, cannot be edited (`UPDATE` fails), and stays flagged after a second approver joins. | WSP-054 |
| WST-061 | e2e-web | **Given** an owner **when** they open Approvals **then** the locked separation-of-duties row remains, the solo-owner line and "Self-approved this month: N" show, and the dialog on an approval screen uses `ConfirmDangerous` with a required reason and counter. | WSP-037, WSP-054, WSP-055 |
| WST-062 | e2e-web | **Given** a first sign-in with no membership and no invite **then** WSP-S04 shows directly at `/workspace/new` (no S03); **given** `/welcome` **then** it serves the ONB-S01 checklist, not a create form. | WSP-056 |
| WST-063 | e2e-web | **Given** a pending invite for the verified email and another for a different email **when** S04 loads **then** only the first is listed as a join card, which opens S05; **given** no invite **then** no card section shows. | WSP-056 |
| WST-064 | integration | **Given** the fleet size select **then** it is optional; each of the 5 values is stored on the org; any other value is `VALIDATION_FAILED`; the value is not returned to the member list. | WSP-057 |
| WST-065 | e2e-web | **Given** each v1 start choice **when** the workspace is created **then** ONB-S01 opens with the matching item highlighted and the matching flow (import or add asset) one click away; **given** `my_file` is the default; **then** no choice blocks any feature; **given** the start screen in v1 **then** it offers exactly two options and no "Sample data", and the link "Watch a 3-minute walkthrough" opens in a new tab and stores no choice. (amended after approval, founder-accepted 2026-12-01) | WSP-058 |
| WST-066 | integration | **Given** an owner changes the business contact email, then the timezone **then** the first audit event holds the field name and a changed flag with no old or new value, and the second holds old and new values. | WSP-059, WSP-020 |
| WST-067 | a11y | **Given** WSP-S04 with invite cards, the Terms checkbox, fleet select and start radio **when** navigated by keyboard and screen reader and scaled to 200% **then** order, names, error association and live announcements pass axe. | WSP-047, WSP-056..058 |
| WST-068 | integration | **Given** an owner demoted to operations while `org.close.request` or a solo `soloApproval` command is in flight or queued **then** it is rejected `FORBIDDEN` and audited (supports CMD-021). | WSP-032, WSP-039, WSP-053 |
| WST-069 | integration | **Given** org A `closed` and org B `trial` **when** a user of B asks for A's state, row or lifecycle history **then** `404 NOT_FOUND`; a lifecycle change in A changes nothing in B. | WSP-031, WSP-038, WSP-044 |
| WST-070 | integration | **Given** an operations, a warehouse and a technician user **when** each sends `org.close.request`, `org.reopen`, or reads security notices **then** `FORBIDDEN`; `legal.accept` and `account.delete.request` succeed for all roles. | WSP-032, WSP-047, WSP-050 |
| WST-071 | review | **Given** the §5.x integrator list **then** every new key, error and matrix wording change is present in the registry or Appendix A after the integrator merge. *Verified by review* (integrator checklist). | WSP-019, WSP-040, WSP-053 |
| WST-072 | integration | **Given** invites accepted, revoked and expired 89 and 91 days ago, sign-in codes expired 2 days and 2 hours ago, and sessions revoked 29 and 31 days ago with a device and push registration **when** `retention.run` runs **then** only the 91-day invites have a pseudonymised email (role, inviter, times and outcome kept), the 2-day code is deleted, the 31-day session and its device and push registration are deleted, the log holds counts only, and a second run changes nothing. (Wave 7) | WSP-060 |
| WST-073 | e2e-mobile | **Given** the field app at launch **when** a user opens Profile & sessions **then** the picker offers English and हिन्दी, each in its own script, and no other locale; **when** they pick हिन्दी **then** the whole field UI switches to Hindi at once, serials and amounts stay in Latin digits, stored data is unchanged, and the choice persists across restart; **given** the office web app at launch **then** it shows English only. (2026-10-30, design; founder-accepted) | WSP-026 |
| WST-074 | e2e-web | **Given** the signed-out web sign-in page **when** a well-formed email is submitted **then** the code cells appear on the same page below the email, with the email shown and "Change", and the route does not change to a second page; **when** "Change" is used **then** the email state returns. **When** 6 digits are pasted, or the 6th digit is typed, **then** the code is submitted with no further tap and a right code signs in. **When** the magic link `/auth/link/:token` is opened instead **then** it signs in as before. **Given** 5 wrong codes sent this way **then** the code is invalidated and the 6th request in an hour gets `429` with `Retry-After`, and known and unknown emails get the same response (the rules of WST-002, WST-003, WST-005 hold unchanged). (amended 2026-10-30, design; founder-accepted) | WSP-061, WSP-001..005 |
| WST-075 | e2e-mobile | **Given** a phone with the app signed out **when** it opens **then** sign-in shows the horizontal lockup, English and हिन्दी buttons (preselected from the phone language; one tap switches the screen at once) and "Send sign-in link" as the one primary. **When** the email is sent **then** the next screen shows "Open email app" and the code field, and the email holds both the link and the code. **When** the 6th digit is typed or pasted **then** it verifies with no Verify button; **when** the link in the email is opened **then** the app opens and signs in. **Given** 5 wrong codes **then** the same `RATE_LIMITED` and `OTP_INVALID` results as on web. (amended 2026-10-30, design; founder-accepted) | WSP-062, WSP-001..005, WSP-026 |
| WST-076 | e2e-mobile | **Given** a signed-in user with no membership and one pending invite for the verified email (and another invite for a different email) **when** the field app opens **then** only the first invite shows, with "Join {org}" as the only primary, and no create-workspace form, no route to `/workspace/new` and no "New workspace" in the org switcher. **Given** several pending invites for the email **then** join cards list and each opens WSP-S05. **Given** no invite **then** it shows "There is no workspace for {email}. Ask your owner to invite this email." and "Use a different email", which signs out and returns to sign-in. **Given** the same user on web **then** WSP-S04 shows the create form (WST-036, WST-062). `org.create` checks (Terms, `428 LEGAL_ACCEPTANCE_REQUIRED`) are unchanged (WST-050). (amended 2026-10-30, design; founder-accepted) | WSP-063, WSP-035, WSP-056 |
| WST-077 | integration | **Given** a sole owner who proposed a deposit adjustment, a charge, an action, a date amendment and a vendor cost **when** each Home approval selector (SA-049, RF-057, GP-079, VEN-046) runs **then** the owner's own item is returned flagged `solo_eligible`; **given** a second eligible approver **then** it is not returned to the proposer; the flag is only a hint and the approve command still re-checks under lock (WSP-055). The self-approval marker renders as `StateBadge` group `approvalFlag` value `selfApproved`. (amended 2026-12-01, founder-accepted) | WSP-053, WSP-055 |
| WST-078 | integration | **Given** an org with one owner and no other member and a `proposed` credit note by the owner **when** the owner sends `creditNote.approve` without `soloApproval` **then** `FORBIDDEN` with `reason: separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** the credit note is numbered, the reversal posts once and the approval is flagged `self_approved`; **given** a second active owner **then** the same call is `FORBIDDEN` without `solo_eligible`. (amended after approval, founder-accepted 2026-12-01) | WSP-053 |
| WST-079 | integration | **Given** an org with the setting off (the default) **then** an operations user's `pricePolicy.create` is `FORBIDDEN` and `can(operations, pricePolicy.manage)` is false. **When** an operations or warehouse user sends `org.settings.update` with the setting **then** `FORBIDDEN` and nothing changes; **when** the owner turns it on **then** one audit event holds the old and new value, and the operations user's next `pricePolicy.create` and `pricePolicy.supersede` succeed without signing in again; **given** warehouse and technician **then** both stay `FORBIDDEN` with the setting on; **when** the owner turns it off **then** the operations user's next call is `FORBIDDEN` while rates already created stay unchanged; **given** a second org **then** its setting and permissions are unaffected (tenant isolation). (amended 2026-12-01, founder-accepted) | WSP-064, WSP-065 |
| WST-080 | unit | **Given** the permission registry in `packages/domain` **when** `can(role, "pricePolicy.manage", orgSettings)` is evaluated for all four roles and both setting values **then** only owner (always) and operations (setting on) return true, and the setting is read from the org settings argument, not from a role name or a client value. **Given** a lint and review scan of `apps/*` and the Hono handlers **then** no rate-access decision tests a role name; the Settings → Rates controls render from `can()` only. (amended 2026-12-01, founder-accepted) | WSP-065, WSP-019 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| WSP-OQ-01 | Add passwords, Google sign-in or passkeys in P0? | No. Email code + magic link only; passkeys P1. | |
| WSP-OQ-02 | Invite link lifetime | 7 days | |
| WSP-OQ-03 | Session inactivity limit | 30 days on mobile, 7 days on web | |
| WSP-OQ-04 | Can operations invite warehouse and technician staff? | No in P0 (owner only) | |
| WSP-OQ-05 | Settings on mobile | Read-only in P0; editing is web only | |
| WSP-OQ-06 | Business phone required at workspace creation? | Optional | |
| WSP-OQ-07 | Max members per org on the Starter plan (PRD §7.1: up to 3 users) | Enforce later with plan limits; not in this spec. **(amended 2026-10-29, Wave 7)** Answered: the hook is WSP-045/046; the limit value comes from SUB's `users` entitlement, not from this spec | Hook adopted; value is SUB's |
| WSP-OQ-08 | **D-1 (founder):** may a solo owner approve their own deposit adjustment or charge? | Yes, with a mandatory reason, a confirm step and an audit flag, only when no other active member can approve (WSP-053..055). If the founder bans it, remove WSP-053..055 and WST-056..061 and revert WSP-024. | Pending D-1 |
| WSP-OQ-09 | **D-3 (founder):** trial end → `custody_safe` (default) or read-only? In `custody_safe`, may the handover of a rental reserved earlier still complete? | `custody_safe`; yes, because a customer is waiting and the commitment already exists (class `custody`). New reservations stay blocked. | Pending D-3 |
| WSP-OQ-10 | A command with no gate class: fail the registry check, or default to `growth`? | Fail the check, so custody can never be blocked by an unclassified command by accident. | |
| WSP-OQ-11 | Does `past_due` block any `growth` command before it becomes `custody_safe`? | No; banner only. SUB sets the grace length and may tighten. | SUB |
| WSP-OQ-12 | Error name for blocked commands: `ORG_LIFECYCLE_BLOCKED` here, `ORG_READ_ONLY` in cto-review §6 | `ORG_LIFECYCLE_BLOCKED`, because there is no read-only state (D-3). SUB may rename. | |
| WSP-OQ-13 | Do pending invites count toward the `users` limit? | Yes (WSP-046), so accepting never fails on the limit. | |
| WSP-OQ-14 | Fleet size bands (WSP-057) | `up_to_50`, `51_150`, `151_250`, `251_500`, `over_500`, aligned with the Starter cap test of 250 (D-9). | |

## 9. Traceability

All 65 requirements (WSP-001…065) are proven by at least one test (WST-001…080; WSP-064 and WSP-065 by WST-079 and WST-080, amended 2026-12-01, founder-accepted; WSP-053 also by WST-078 for `creditNote.approve`; WSP-060 by WST-072; the amended WSP-026 by WST-027 and WST-073; the 2026-10-30 additions WSP-061 by WST-074, WSP-062 by WST-075, WSP-063 by WST-076) or marked *verified by review* (WST-071 for the registry and matrix merge). Every test proves at least one requirement. Every screen (WSP-S01…S11) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8; WSP-S03 is retired and merged into WSP-S04 (amended 2026-10-29, Wave 7).

## Appendix A: Default role × permission matrix

The **single source** for default permissions (WSP-019). Implemented in `packages/domain/permissions.ts`; the UI (`useCan`) and server (`can()`) read the same table.

Legend:
- `yes`: allowed.
- `no`: denied.
- `scoped: <rule>`: allowed only under the attribute rule, checked in `can()`.
- **Owner spec**: where the command or read scope is defined.

Separation of duties applies to every `*.approve` key: the proposer can never approve their own proposal (WSP-024), **except** the solo-owner exception: an `owner` who is the only active member able to approve that proposal may approve it with a reason of 10 to 200 characters. The approval is written with `self_approved = true` and shown as "Self-approved (only approver)" (WSP-053..055; founder decision D-1, default recorded 2026-10-29 and pending confirmation). If D-1 is decided "ban", the owner cells below revert to `scoped: not proposer`.

**Matrix and gate class.** This matrix says *who* may do a thing. The gate class of each command (`read`, `custody`, `money`, `growth`, `admin`, `lifecycle`, WSP-040) says *when*, by organization lifecycle state. Both must allow it. Platform operators are not in this matrix: their keys are in A.21.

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
| `legal.accept` (own; Terms, Privacy Notice) | yes | yes | yes | yes |
| `account.delete` (own account) | yes | yes | yes | yes |
| `legal.dpa.accept` (accept the DPA for the organization) | yes | no | no | no |
| `org.close` (close the organization; covers `org.reopen`) | yes | no | no | no |
| `privacyRequest.manage` (see and resolve privacy requests) | yes | no | no | no |
| `securityNotice.read` (incident and breach notices addressed to the organization) | yes | no | no | no |

`member.leave`, `profile.update` and `session.revoke` (own) are allowed for every role. So are `legal.accept` and `account.delete` (own), exactly like `member.leave`; the last four rows are owner only in v1 (privacy-terms-and-data-lifecycle LGL-OQ-13). `org.settings.manage` also holds the privacy contact (`privacyContact.update`) and decides who receives platform incident, maintenance and app-update notices (OPS-027), so those need no key of their own. Every row above is owned by workspace-and-team (hooks) or privacy-terms-and-data-lifecycle (LGL).

### A.3 Rentals, handover, return, inspection

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `rental.createDraft` | yes | yes | no | no | rental-golden-path |
| `rental.reserve` | yes | yes | no | no | rental-golden-path |
| `rental.cancel` | yes | yes | no | no | rental-golden-path |
| `rental.amendDates.propose` | yes | yes | no | no | extensions (also covers `extension.decline`) |
| `rental.amendDates.approve` | scoped: not proposer, or solo-owner exception (WSP-053) | scoped: approval policy, not proposer | no | no | extensions |
| `contract.render` | yes | yes | no | no | rental-golden-path |
| `contract.read` (download the stored contract PDF; the PDF carries rates, deposit and totals, so warehouse is excluded, GP-S05; added S2-T10) | yes | yes | no | no | rental-golden-path |
| `handover.scanOut` | yes | yes | yes | no | rental-golden-path |
| `handover.removeScan` (uses the `handover.scanOut` key; added 2026-10-30, GP-078) | yes | yes | yes | no | rental-golden-path |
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
| `action.approve` | scoped: not proposer, or solo-owner exception (WSP-053) | scoped: approval policy, not proposer | no | no | smart-actions |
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
| `deposit.adjust.approve` | scoped: not proposer, or solo-owner exception (WSP-053) | no | no | no | rental-golden-path |
| `deposit.adjust.reject` | yes | scoped: own proposal only (withdraw) | no | no | rental-golden-path (amendment A2, GP-OQ-22) |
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
| `vendorAssignment.cost.approve` (approve, reject) | scoped: not proposer, or solo-owner exception (WSP-053) | scoped: approval policy, not proposer | no | no | vendors |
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
| `pricePolicy.manage` | yes | scoped: only while the org setting "Operations can set rates" is on (WSP-064; amended 2026-12-01, founder-accepted) | no | no | rental-finance |
| `charge.propose` | yes | yes | no | no | rental-finance |
| `charge.approve` | scoped: not proposer, or solo-owner exception (WSP-053) | no | no | no | rental-finance |
| `charge.reject` | scoped: not proposer (the proposer may withdraw) | scoped: own proposal only (withdraw) | no | no | rental-finance |
| `charge.reverse` | yes | no | no | no | rental-finance |
| `invoice.manage` | yes | scoped: one rental | no | no | rental-finance |
| `invoiceTemplate.manage` | yes | no | no | no | rental-finance |
| `billingSchedule.manage` (repost a reversed billing period) | yes | no | no | no | recurring-billing-and-swaps |
| `taxSettings.manage` (tax profile, rules, numbering series, e-invoice flag) | yes | no | no | no | payments-and-tax-invoices |
| `taxInvoice.issue` (issue a GST tax invoice, render its PDF) | yes | no | no | no | payments-and-tax-invoices |
| `creditNote.propose` | yes | no | no | no | payments-and-tax-invoices |
| `creditNote.approve` | scoped: not proposer, or solo-owner exception (WSP-053, amended after approval, founder-accepted 2026-12-01) | no | no | no | payments-and-tax-invoices |

PTI Appendix E asked for its four keys "in A.4"; they are placed here in A.11 with the other money keys. The `tax_invoicing` platform flag is a separate gate (PTI-001) and not a permission. `billingSchedule.manage` is requested by recurring-billing-and-swaps; its schedule reads use `finance.read`.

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

### A.19 Plans and billing (Gearlivo's own invoice to the organization)

Rows are owned by plans-and-subscription (SUB). `operations`, `warehouse` and `technician` see no plan screen, price, invoice or usage; they only receive the replicated plan-status row that disables a button with one fixed line (SUB-053).

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `plan.read` (plan, usage, own invoices) | yes | no | no | no | plans-and-subscription |
| `plan.manage` (order, change, cancel) | yes | no | no | no | plans-and-subscription |
| `billingProfile.manage` (billing details, GSTIN) | yes | no | no | no | plans-and-subscription |
| `referral.read` (v1.x) | yes | no | no | no | plans-and-subscription |

### A.20 Support access and service orders

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `supportAccess.manage` (create and revoke a support grant) | yes | no | no | no | platform-admin-and-support |
| `supportAccess.read` (grants and the access log) | yes | no | no | no | platform-admin-and-support |
| `serviceOrder.read` (concierge and setup orders for this organization) | yes | yes | no | no | platform-admin-and-support |
| `serviceOrder.confirm` (confirm a delivered order or ask for changes) | yes | no | no | no | platform-admin-and-support |

An owner cannot extend an active grant (ADM-016). A support actor inside a grant never holds any key outside the grant's scope allowlist (ADM-020); every money, custody, approval, member, settings, link, notice and export key is off for it.

### A.21 Platform operator keys (outside the role matrix)

These keys belong to platform operator actors (the founder, `platform_owner`, in v1). They are kept in a separate table in `packages/domain`, never evaluated by `can()` for an organization member, and cannot be placed in a custom role (CFG-02, ADM-001). Operator commands run through the operator pipeline (ADM-003). A platform operator reads no tenant business data without an owner grant (ADM-006).

| Key | `platform_owner` (v1) | `platform_support` (v1.x) | Owner spec | Used for |
|---|---|---|---|---|
| `platform.org.read` | yes | yes | platform-admin-and-support | Tenant lookup, metadata and usage |
| `platform.org.manage` | yes | no | platform-admin-and-support | Abuse flag and suspend only; plan, trial and complimentary plan go to `platform.billing.manage` (amended 2026-12-01, founder-accepted) |
| `platform.support.open` | yes | yes | platform-admin-and-support | Open a support session inside a grant |
| `platform.serviceOrder.manage` | yes | yes | platform-admin-and-support | Concierge and setup service orders |
| `platform.maintenance.announce` (v1.x) | yes | no | platform-admin-and-support | Console version of the maintenance notice |
| `platform.billing.read` | yes | no | plans-and-subscription | Plan list, open orders, renewals, trials, MRR |
| `platform.billing.manage` | yes | no | plans-and-subscription | Catalogue, offer, orders, payments, entitlement override |
| `platform.referral.manage` (v1.x) | yes | no | plans-and-subscription | Partners, commission payouts |
| `platform.metrics.read` | yes | no | product-telemetry (also named by platform-admin-and-support) | Telemetry dashboard and aggregates |
| `platform.kitOrder.manage` | yes | no | marketing-site-and-free-tools (ADM to adopt) | Label-kit orders and print file |
| `platform.breach.notify` | yes | no | privacy-terms-and-data-lifecycle (named `breach.notify` there) | Send a breach notice |

Duplicates settled: `platform.metrics.read` is named by both ADM and TEL (one key). `platform.org.manage` (ADM) and `platform.billing.manage` (SUB) both reach plan changes; whether they are one key is queued for the founder. Privacy-queue and archive access (LGL-038) rides on the ADM platform-schema ADR (ADR-0019, to be written).

### Resolutions

- **Separation of duties on owner rows.** smart-actions and extensions listed `action.approve` and `rental.amendDates.approve` as plain `yes` for the owner, while vendors, finance and deposits say "not proposer". The stricter form applies to every `*.approve` key, so the owner rows read `scoped: not proposer`. The rest of the matrix is unchanged.
- **`payment.record` for operations.** The earlier matrix said `yes`; rental-finance says it must name a rental. The stricter `scoped: must name a rental` applies.
- **`charge.reject` for operations.** Operations may only withdraw their own proposal; the matrix keeps that scope.
- **`vendorAssignment.verify` vs `repair.verify`.** Technicians may verify only a vendor job on their own REPAIR action through `vendorAssignment.verify`; `repair.verify` stays owner and operations. Both keys stay as proposed because they gate different commands.
- **`conversation.read` for warehouse.** Stays `no` (MSG-OQ-05) until decided.
- **Other keys** (`ai.settings.manage`, `asset.retire`, `asset.cost.read`, `link.issue` for warehouse) match across specs; no conflict was found.
- **Wave 7 solo-owner exception (D-1).** Every `*.approve` owner cell reads `scoped: not proposer, or solo-owner exception (WSP-053)` (default; reverts if D-1 is decided "ban"). The earlier resolution above ("the proposer can never approve") now has this one exception.
- **Wave 7 keys added by the integrator:** SUB (4, A.19), LGL and WSP (6, A.2), ADM (4, A.20), PTI (4, A.11), RBS (1, A.11), and 11 operator keys (A.21). TEL, OPS, REL, MKT, GP, ONB, DS, EVD, SHL, HOM and SA add no organization key.
- **`pricePolicy.manage` is role-based** (A.11; decided by the founder 2026-12-01, queue #65). The owner always holds it. In v1, with four fixed roles, the owner can switch on the setting "Operations can set rates" (off by default, WSP-064), which grants the key to `operations` for that organization; warehouse and technician never get it. The first-rental quick start (ONB-S10) shows an operations user "Ask an owner to set the rate" (ONB-050) only while the setting is off. Full per-role control comes with custom roles (policies-templates-and-custom-roles, v1.x).
- **Keys of outline-only specs** (`parts.adjust`, `role.manage`) are not listed. They enter when their spec is promoted.
