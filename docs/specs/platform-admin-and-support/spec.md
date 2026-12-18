# Platform admin & support — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01, ADR-0019 cited by number, not "provisional"; ADM-OQ-16 on the legal-request archive grant (decided 2026-12-01, option (c): not built in v1); queue #84, #86, #87, #90, #91, #110: one blocked-code precedence (ADM-014, ADM-044); the plan, trial and complimentary commands are SUB's and the console hosts SUB's plan panel (ADM-008, ADM-S04); the maintenance notice is OPS's `platform_maintenance` (ADM-043); operator keys `platform.billing.manage`, `platform.kitOrder.manage`, `platform.breach.notify` and a label-kit orders screen (ADM-045, ADM-S13); BIZ-22 moved to contributed; stale D-n wording. Changed text is marked "(amended 2026-12-01, integration)".
- **Amended (integration):** 2026-12-01 (queue #64, founder-accepted): ADM-OQ-05 is Decided with its default; the `import_assist` scope can never create or change a price policy (new ADM-046, test ADT-051, ADT-020 extended). Rates are not a deliverable and not part of a Setup Pack; the owner sets them through the `set_rates` checklist item. No change to ADM-031 or `deliverable.id` (they never listed rates).
- **PRD IDs owned:** `BIZ-19`, `BIZ-20`, `BIZ-21`, `BIZ-27`, `BIZ-35` ([prd-addendum-proposal §1.3](../../strategy/prd-addendum-proposal.md#13-telemetry-founder-admin-and-support), [business-model §4.1](../../strategy/business-model.md)), adopted 2026-10-30 (D-13, H-31) and listed in [COVERAGE.md](../COVERAGE.md) §3. `BIZ-22` is owned by platform-operations-and-trust (COVERAGE §3) (amended 2026-12-01, integration).
- **PRD IDs contributed:** `BIZ-22` (status-page link ADM-042 and the v1.x console entry point for OPS's maintenance notice ADM-043; owner platform-operations-and-trust) (amended 2026-12-01, integration), `BIZ-10` (trial extension: rule owned by `plans-and-subscription`), `BIZ-11` (a limit never blocks custody), `BIZ-24` (usage numbers must reconcile with the owner's usage view), `BIZ-25` (a Setup Pack is bought as a one-off there), `BIZ-18` (the metrics dashboard is hosted in this console; content owned by `product-telemetry`), `FND-06` (audit), §9.2 tenant isolation and identity
- **§5.2 scenarios tested:** none directly. ADT-019 and ADT-044 are the tenant-isolation tests for the support path.
- **Research:** [`docs/research/platform-admin-and-support.md`](../../research/platform-admin-and-support.md), non-overlap verdict **RESHAPE** (helpdesk shapes removed by name)
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) (Accepted; this spec changes its enforcement layers) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0011 hosting and operations](../../architecture/adr/0011-hosting-and-operations.md) (+ Amendment 1) · [0015](../../architecture/adr/0015-ui-stack-and-tokens.md) · [0016](../../architecture/adr/0016-i18n-and-content.md) · **a new ADR is required** ("Platform operator access and cross-tenant platform data", [ADR-0019](../../architecture/adr/0019-platform-operator-access.md), Accepted 2026-12-01). The sketch in [§8.1](#81-proposed-adr-sketch) is the earlier draft; the ADR file is the source. This spec cannot be Approved until that ADR is Accepted (amended 2026-12-01, integration).
- **Depends on specs:** [workspace-and-team](../workspace-and-team/spec.md), [commands-and-sync](../commands-and-sync/spec.md), [onboarding-and-import](../onboarding-and-import/spec.md), [notifications](../notifications/spec.md), [search-and-history](../search-and-history/spec.md), [app-shell](../app-shell/spec.md), [design-system](../design-system/spec.md), [plans-and-subscription](../plans-and-subscription/spec.md) (SUB, written in parallel), [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) (LGL, written in parallel), [product-telemetry](../product-telemetry/spec.md) (TEL), [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) (MKT, label kit)
- **Platforms:**
  - Web (operator console): full. Operators never use mobile.
  - Web admin and mobile (owner screens): support access, setup status, help and support contact.
  - Public site: help centre articles.
- **Prefixes:** requirements `ADM-` · tests `ADT-` · screens `ADM-S` · open questions `ADM-OQ-` · copy namespace `adm.`
- **Design system version:** design-system Draft 2026-10-27
- **Tags:** every requirement is tagged `v1` (needed for the 8-week cut, [cto-review §8](../../strategy/cto-review.md)) or `v1.x` (after launch, inside the M2 window or later). The extra "Tag" column is an addition to the template, requested by [WAVE-7-DECISIONS §3 item 9](../../strategy/WAVE-7-DECISIONS.md).

Vocabulary: [_vocabulary.md](../_vocabulary.md). New enum values are proposed in [§5.z](#5z-cross-spec-asks).

## 1. Job to be done

**The founder (the only platform operator, also holding a day job)** needs to answer "who is this org, which plan, is the trial ending, are they using it, is someone abusing it" in under a minute, and to extend a trial or set a plan without opening a database shell. When a customer asks for help, he needs to look at their workspace only when the owner has said yes, and the owner needs proof afterwards.

**The owner of a rental business** says "yes, Gearlivo support may look at my workspace for 24 hours". They can see who is in, what was read and what was changed, and stop it with one tap. For a Setup Pack they send their sheet, wait, and confirm the result. When they are stuck they find a help article or call a phone number. They never find a ticket form.

"Done" for the founder: a customer is set up, billed correctly and supported without a manual database edit (gate G1-8w). "Done" for the owner: nothing was seen or changed that they did not allow, and they can show it.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Founder console:** org lookup, org detail with usage counts, the host for SUB's plan panel (trial extension, plan set, complimentary plan, SUB-S11), abuse flag and suspend (BIZ-19), label-kit orders screen (ADM-045) | Plan catalogue, limits, billing, invoices, the trial rules, the plan and trial commands, `PLAN_LIMIT_REACHED`, `PLAN_RESTRICTED` and custody-safe behaviour (D-3: there is no read-only state) → [plans-and-subscription](../plans-and-subscription/spec.md). This spec hosts SUB's panel and adds no plan command (amended 2026-12-01, integration) |
| **Consented, audited support access:** owner grant, scope, time-box, access log visible to the owner, banner, notices (BIZ-21 switch) | Terms, privacy notice wording, retention periods, deletion, DPDP mapping → [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md). This spec states the log's minimum retention and asks LGL to own the number |
| **Break-glass runbook** for opening a support session in v1 | Backup and restore, incident process, status-page operation, secrets → platform-operations-and-trust (OPS) |
| **Concierge onboarding as a typed service order** (Setup Pack and import-only), async by default (BIZ-27) | The import tool itself, dry run and revert → [onboarding-and-import](../onboarding-and-import/spec.md). Label-kit order form and print fulfilment → [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) (BIZ-28); binding a code to a unit → asset-catalog (BIZ-29). Taking payment for the pack → SUB (BIZ-25) |
| **Help centre articles** and in-context help links (BIZ-20) | The marketing site, pricing and trust pages → MKT. Free tools → MKT |
| **Support contact outside the product:** phone and WhatsApp numbers, hours, "Copy diagnostics" (BIZ-21) | Answering messages. That happens on WhatsApp or the phone. It is how the founder works, not a feature |
| **Priority support as a plan flag** (BIZ-35 flag only) | The 4-business-hour response itself (outside the product). The monthly data-health report in BIZ-35 is not specified here: see [ADM-OQ-07](#8-open-questions) |
| **Status page link** (contributes to BIZ-22) and, in v1.x, the console screen that sends OPS's `platform_maintenance` notice | BIZ-22 itself, status page content, uptime targets, the notice types `platform_incident` and `platform_maintenance` and their fields → OPS (amended 2026-12-01, integration). The page is a hosted service and holds no product data |
| The metrics **dashboard entry** in the console nav | Metric definitions, events, pipeline, dashboard content → [product-telemetry](../product-telemetry/spec.md) |
| **Ticket object, in-product inbox, chat, comment threads, "contact us" form, file attachments to support** | **Never built.** Support conversations happen outside Gearlivo ([guardrails §2](../../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)) |
| Multiple operators, delegated support staff, role-based operator permissions | v1.x. The model allows it ([ADM-001](#4-requirements-ears)); v1 has one operator |
| Editing tenant money, custody or state by a support actor | Never. Not an allowed scope (ADM-020) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: operator actions on an org, support grants, service orders. They are **account administration and purchase fulfilment**, like members and plans. None can be assigned to a person, given a free-form note, discussed or turned into a to-do. A service order is one record per purchase, with fixed states. |
| Can people send free-form messages to each other here? | **No.** There is no message field anywhere in this spec. The operator's reasons are picked from lists; one optional note is capped at 140 characters, is visible to the owner on actions that touch their org, and has no reply. Clarifying questions go to the phone or WhatsApp number outside the product. |
| Would this look at home in a generic project or helpdesk tool? | The risk is real: a "support" feature drifts to tickets. The reshapes below remove each helpdesk part by name. The console and service order are plan administration and a purchase receipt, which every SaaS has. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| A "Contact support" form that creates a ticket | A screen of two external links (call, WhatsApp) and a copy-to-clipboard diagnostics block (ADM-038, ADM-039). Nothing is sent to Gearlivo by the app. |
| An inbox of owner requests for the founder | None. Requests arrive on the founder's phone or WhatsApp. The only inbound records are grants (a switch) and import uploads (ONB). |
| Comments on a service order, or "chat with your onboarding specialist" | The order has typed states, a typed block reason and typed change requests (ADM-035). No text box. |
| Free-text notes on an org ("customer is difficult") | Reason lists only, plus one 140-character note on an action. No org-level notes field. |
| A generic SLA engine for response times | One fixed target date on one record type (ADM-034), and a published response target for priority plans (ADM-041). No escalation, timers or rules. |
| Help centre with comments, "was this helpful" text | Static articles. No comments and no ratings in v1 (ADM-036). |
| Operator "queue" of org issues | The org list is sorted by a few facts (trial ending, flagged, priority). It is a directory, not a queue. |

## 3. Roles and permissions

There are two kinds of actor here. **Tenant users** use the four org roles. **Platform operators** are not org users (ADM-001).

| Actor | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `supportAccess.manage` (create and revoke a grant, ADM-015, ADM-017), `supportAccess.read` (view grants and the access log, ADM-024), `serviceOrder.read`, `serviceOrder.confirm` (confirm or request changes, ADM-035) | Extend an active grant (ADM-016). See another org's anything |
| `operations` | `serviceOrder.read` | Create a grant, read the access log, confirm an order |
| `warehouse`, `technician` | none | Anything here (the help links and contact screen need no permission) |
| Platform operator (`platform_owner`, v1) | `platform.org.read`, `platform.org.manage` (flag, suspend), `platform.billing.manage` (SUB: plan, trial, complimentary, invoices and payments, SUB-047), `platform.support.open`, `platform.serviceOrder.manage`, `platform.metrics.read` (TEL), `platform.kitOrder.manage` (MKT label-kit orders, ADM-045), `platform.breach.notify` (LGL `breach.notify`), `platform.maintenance.announce` (v1.x) (amended 2026-12-01, integration) | Read tenant business data without a grant (ADM-006). Use any key outside the grant's scope (ADM-020). Be an org member (ADM-001) |
| Support actor (an operator inside a grant) | Only the keys in the scope allowlist (ADM-020) | Everything not on the allowlist, including every money, custody, approval, member, settings, link, notice and export key |
| `platform_support` (v1.x) | `platform.org.read`, `platform.support.open`, `platform.serviceOrder.manage` | Plan changes, suspension |
| Any user (even signed out) | Read help articles. See the support contact and the status page link | — |

The `platform.*` keys exist **only** for operator actors. They are not in the role matrix, `can()` never evaluates them for an org member, and custom roles (CFG-02) cannot include them (ADM-001). Server-side checks are listed in §4. A hidden button is not a permission check.

## 4. Requirements (EARS)

### 4.1 Operator identity and console

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-001 | The system shall keep platform operators in a separate identity table (`platform.operator`) that is not an org membership, holds no org role, and cannot be created by invite, signup or any tenant command. The `platform.*` permission keys shall exist only for operator actors: `can()` shall not evaluate them for org members, and custom roles shall not be able to include them. | ubiquitous | v1 | BIZ-19, §9.2 |
| ADM-002 | When an operator signs in, the system shall require an email code and a TOTP second factor, create a session of at most 8 hours, and lock operator sign-in for 15 minutes after 5 failed attempts. Operators shall be created only by a migration or the runbook `RB-ADM-00`, never through the console. | event | v1 | BIZ-19, §9.2 |
| ADM-003 | The system shall serve operator commands (`admin.*`) separately from tenant commands. If a tenant session calls an `admin.*` command, or an operator session calls a tenant command, then the system shall return `FORBIDDEN` and write the denied attempt to the platform audit log. | unwanted | v1 | BIZ-19, CMD-021 |
| ADM-004 | The console API shall connect to Postgres as the role `platform_ops`, which has no `BYPASSRLS`, no `SUPERUSER` and no grant on any tenant table. It shall read and write only the `platform` tables named by the platform-access ADR. | ubiquitous | v1 | BIZ-19, ADR-0006 |

### 4.2 Tenant lookup and usage

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-005 | When an operator searches by org ref, org name or owner email, the system shall return matching orgs with: org ref, name, owner email, created date, plan, plan state, trial end date, abuse state, last-active date and the priority-support flag. Demo orgs shall be labelled "Demo". Each search and each org detail view shall write one platform audit entry (operator, time, org ref, kind `lookup` or `view`). | event | v1 | BIZ-19 |
| ADM-006 | The org detail shall show usage counts (assets, users, active rentals, AI runs this month, storage used, notices sent in 30 days) with an "as of" time, and shall never show tenant business content: customer or recipient data, serials, asset tags, rental terms, amounts, evidence or message text. Demo orgs shall be excluded from every total. The usage numbers shall equal the owner's usage view in SUB (BIZ-24) for the same instant. | ubiquitous | v1 | BIZ-19, BIZ-24 |
| ADM-007 | The system shall fill `platform.org_directory` and `platform.org_usage_daily` with a worker that, for each org in turn, opens a transaction, runs `SET LOCAL app.org_id` and writes only that org's own rows. No query shall read tenant tables across orgs. | ubiquitous | v1 | BIZ-19, §9.2 |

### 4.3 Plan, trial and complimentary plans

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-008 | When an operator opens the plan and trial action on an org (ADM-S04), the system shall show SUB's plan panel (SUB-S11) inside the console and send SUB's own commands (`platformTrial.extend`, `platformSubscription.setPlan`, `platformEntitlement.override`) under `platform.billing.manage`, with SUB's reason code and optional 140-character note. This spec shall define no plan, trial or complimentary command and hold no price, limit, grace or transition rule. If SUB rejects the change, then the console shall show SUB's error code and nothing is written. (amended 2026-12-01, integration: replaces the `admin.org.setPlanState`, `extendTrial`, `grantComplimentary` and `clearComplimentary` wrappers) | event | v1 | BIZ-19, BIZ-10 |
| ADM-009 | When an operator changes a flag or suspension (and, through SUB-047, a plan or trial, with the same actor kind `operator`) (amended 2026-12-01, integration), the system shall in one transaction write (a) a platform audit entry with operator, org, reason, note, and the before and after values, and (b) a tenant history entry (`history.class` `admin`, actor kind `operator`, shown as "Gearlivo") that the org's owner can read. | event | v1 | BIZ-19, FND-06 |
| ADM-010 | The system shall not let any operator action delete tenant data or block returns, collections, inspections, payment recording, deposit release or export on existing rentals. | ubiquitous | v1 | BIZ-11, launch-scope §5.1 |

### 4.4 Abuse flag and suspension

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-011 | When an operator flags an org with a reason (`abuse.reason`), the system shall record the flag as an internal marker visible only to operators. A flag shall change no behaviour of the org. | event | v1 | BIZ-19 |
| ADM-012 | While an org is `suspended`, the system shall block new rentals and reservations, new assets, imports, invites, new secure links, and every outbound notice except sign-in codes and account notices, with error `ORG_SUSPENDED`. Returns, collections, inspections, payment recording, deposit release, viewing and export shall keep working. Suspending and lifting shall each need `ConfirmDangerous` in which the operator types the org ref. | state | v1 | BIZ-19, BIZ-11 |
| ADM-013 | When an org is suspended or the suspension is lifted, the system shall send the owner a fixed notice (`org_suspended` or `org_unsuspended`) containing the reason category and the support contact. It shall not contain free text. | event | v1 | BIZ-19, BIZ-23 |
| ADM-014 | The system shall keep abuse state (`none`, `flagged`, `suspended`) separate from the org lifecycle state (WSP-038) and SUB's plan state; a suspension shall never be stored as a lifecycle state or a `custody_safe_reason`, so a payment or plan change never lifts it and lifting it never changes the plan state. The effective restriction of an org shall be the union of both: an action is allowed only if neither state blocks it. (amended 2026-12-01, integration) | ubiquitous | v1 | BIZ-19, BIZ-11 |
| ADM-044 | When a command is rejected by more than one org-level block, the system shall return exactly one code in this order: `ORG_SUSPENDED` while the abuse state is `suspended`; else `PLAN_RESTRICTED` for a command on SUB's plan-gate list (SUB §5.2) while the org is `custody_safe`; else `ORG_LIFECYCLE_BLOCKED` for any other gate-class block (WSP-040, including `closed`). Custody, money and admin commands shall stay unblocked by all three (WSP-041, ADM-012). (amended 2026-12-01, integration) | event | v1 | BIZ-19, BIZ-11 |

### 4.5 Consented, audited support access

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-015 | When an owner creates a support grant, the system shall require `supportAccess.manage`, a sign-in code verified in the last 10 minutes, a scope (`read_only` or `import_assist`), a purpose (`support_grant.purpose`) and a duration of 1 hour, 4 hours, 24 hours (default) or 72 hours (maximum). The grant shall record who granted it and when. | event | v1 | BIZ-21, BIZ-27 |
| ADM-016 | The system shall store each grant as a row with the org's `org_id` under forced row-level security. There shall be at most one active grant per org. A grant shall not be edited or extended: to continue, the owner creates a new grant after the old one has expired or been revoked. | ubiquitous | v1 | BIZ-21, §9.2 |
| ADM-017 | When an owner revokes a grant, the system shall end every open support session of that grant: the next request of the session shall fail, and no later than 5 seconds after revoke. | event | v1 | BIZ-21 |
| ADM-018 | If an operator tries to open a support session with no active grant for the org, then the system shall return `SUPPORT_GRANT_REQUIRED`. If the grant has expired or been revoked, then the system shall return `SUPPORT_GRANT_EXPIRED`. Every request inside an open session shall re-check the grant; a session shall never outlive its grant. | unwanted | v1 | BIZ-21 |
| ADM-019 | While a support session is open, the system shall handle each request in the normal tenant path: the API role is `app_user`, the transaction runs `SET LOCAL app.org_id` with the grant's org, and forced row-level security applies. No code path shall read tenant tables for support under any other database role. | state | v1 | BIZ-21, ADR-0006 |
| ADM-020 | The system shall allow a support actor only the permission keys on the scope's allowlist and deny everything else with `SUPPORT_SCOPE_DENIED`. `read_only` allows the `operations` read set (assets, rentals, actions, imports, rejected commands, notice delivery log, org settings) except the masked data in ADM-021. `import_assist` adds the onboarding-and-import commands (`import.upload`, `import.validate`, `import.commit`, `import.revert`, `importTemplate.save`). No scope shall ever include a money, custody-fact, approval, member, settings-write, approval-policy, grant, session, link-issue, notice-send, export or deletion key. | ubiquitous | v1 | BIZ-21, BIZ-27 |
| ADM-021 | While a support session is open, the system shall return customer and recipient contact values (email, phone, address) masked (for example `a•••@acme.in`), and shall not return evidence media or contract documents. | state | v1 | BIZ-21, §9.2 |
| ADM-022 | The system shall run support sessions on the web admin only and online only. It shall issue no sync token to a support actor. A session shall last at most the shorter of the grant's remaining time and 4 hours, and shall end after 30 minutes without a request. | ubiquitous | v1 | BIZ-21 |
| ADM-023 | When a support actor reads or writes tenant data, the system shall write one row to `platform.support_access_log` in the same transaction. If the row cannot be written, then the system shall roll back the read or write and return an error. A list read shall log the selector name, the filter names and the result count. A detail read shall log the record type and id. A write shall log the command type and the affected record. | event | v1 | BIZ-21, FND-06 |
| ADM-024 | The system shall keep `platform.support_access_log` append-only (no `UPDATE` or `DELETE` for any application role), with `org_id` under forced row-level security so that the owner (`supportAccess.read`) can read exactly their org's rows: grant id, operator display name, time, `read` or `write`, what, and the outcome. Entries shall be kept at least as long as the org's audit log (retention set by LGL). | ubiquitous | v1 | BIZ-21, FND-06 |
| ADM-025 | When a support actor's command succeeds, the system shall also write it to `command_log` and the audit log with actor type `support` and the grant id, and the org's history shall show it as "Gearlivo support" with the operator's display name. | event | v1 | BIZ-21, CMD-026 |
| ADM-026 | The system shall make a grant visible: while it is active, web and mobile shall show the owner a banner with the expiry and a Revoke action. At the first request of a grant's first session, the system shall send the owner `support_session_opened`. When the grant ends, it shall send `support_session_summary` with the number of reads and writes and a link to the log. | state | v1 | BIZ-21 |
| ADM-027 | In v1 the system shall open a support session only through the runbook script `RB-ADM-01`, which calls `admin.supportSession.open`. The runbook shall require an active grant, a purpose and an end-of-session record. The console "Open support session" button shall be added in v1.x. | ubiquitous | v1 | BIZ-21 |
| ADM-028 | The runbook shall state that a database shell on tenant tables is not a support method, and that a database shell shall never edit money, custody or state. This requirement is verified by review of the runbook. | ubiquitous | v1 | BIZ-27, launch-scope §7.1 |

### 4.6 Concierge onboarding as a service order

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-029 | The system shall model concierge onboarding as a service order with a fixed `service_order.kind` (`import_only` or `setup_pack`) and `service_order.size_band` (`up_to_300` or `up_to_1000`), stored per org under forced row-level security. An operator shall create it only with the reference of a one-off purchase recorded by SUB (BIZ-25). There shall be no custom kinds, fields or states. | ubiquitous | v1 | BIZ-27 |
| ADM-030 | The system shall allow only these state changes: `ordered` → `awaiting_owner` or `in_progress`; `awaiting_owner` ↔ `in_progress`; `in_progress` → `review`; `review` → `in_progress` (owner asks for changes) or `completed` (owner confirms); any non-final state → `cancelled`. Any other change shall return `INVALID_TRANSITION`. | unwanted | v1 | BIZ-27 |
| ADM-031 | The system shall give each order a fixed deliverable list with states `pending`, `done` or `not_applicable`: `inputs_received`, `assets_imported`, `customers_imported`, `opening_handovers_recorded`, `labels_bound` (setup pack only; tracked, not required to complete) and `completion_summary`. A deliverable shall be set to `done` only with a system reference (import id and row counts, or a label batch id), never with free text. | ubiquitous | v1 | BIZ-27 |
| ADM-032 | When the owner uploads their sheet with `import.upload` while an order is open, the system shall set `inputs_received`. The founder shall do the import work only through the onboarding-and-import commands, under an active `import_assist` grant (ADM-020). The product shall offer no other way to send files to support. | event | v1 | BIZ-27 |
| ADM-033 | The system shall run every order with `delivery_mode` `async` by default. It shall switch to `screen_share` only when the operator records that the owner asked for it. The product shall have no call scheduling, meeting link or calendar feature. | ubiquitous | v1 | BIZ-27, D-7 |
| ADM-034 | When an order enters `in_progress` for the first time, the system shall show both parties a target date 5 working days later (org calendar, WSP-022). If the date passes while the order is not `completed`, `cancelled` or `awaiting_owner`, then the system shall flag the order to the operator as late. There shall be no escalation, timer rule or notice. | event | v1 | BIZ-27 |
| ADM-035 | When all required deliverables are `done` or `not_applicable`, the operator shall be able to request review; the system shall build the completion summary from system facts (counts imported, skipped and reverted; opening handovers recorded) and show it to the owner. The owner may confirm, or request changes by choosing one reason (`missing_assets`, `wrong_models`, `wrong_customers`, `other`) that returns the order to `in_progress`. The order has no text field for either party. | event | v1 | BIZ-27 |

### 4.7 Help centre and support contact

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-036 | The system shall publish a help centre of static articles on the public site, in `en-IN` and `hi-IN` at launch, with no sign-in. Each article shall have an id, a title, a topic, the locales it exists in and a last-reviewed date. If an article has no human-reviewed version in the visitor's locale, then the system shall show the English version with a banner saying so. Articles shall have no comments and no rating text. | ubiquitous | v1 | BIZ-20 |
| ADM-037 | The system shall link help in context through a registry that maps screen ids, empty states and setup checklist items to article ids. If the registry names an article that does not exist, or an article exists with no registered purpose, then the build shall fail. When the device is offline, the link shall be disabled with the reason "Needs connection". | ubiquitous | v1 | BIZ-20 |
| ADM-038 | The system shall show a support contact screen with the phone number, the WhatsApp number, support hours and the response target, read from platform configuration. The numbers open the phone or WhatsApp app. The product shall send nothing to Gearlivo from this screen. | ubiquitous | v1 | BIZ-21 |
| ADM-039 | When a user chooses "Copy diagnostics", the device shall build a text block locally with: app version, platform, locale, org ref, user role, the last 5 command error codes with times, the count of unsynced commands and the sync status, and copy it to the clipboard. It shall contain no names, emails, phone numbers, serials, asset tags or free text, and shall be at most 1 KB. | event | v1 | BIZ-21 |
| ADM-040 | The system shall define no ticket, inbox, conversation, comment, attachment-to-support or contact-form object anywhere. A CI check shall scan the command registry, API routes, database table names, permission keys and copy keys, and fail on a name matching `ticket`, `inbox`, `thread`, `comment`, `chat` or `conversation` unless it is on the reviewed allowlist (the IP-gated rental-messaging spec only). | ubiquitous | v1 | BIZ-21, guardrails §2 |

### 4.8 Priority support and status

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| ADM-041 | Where an org's plan includes `priority_support` (an entitlement owned by SUB), the system shall show the priority response target on the support contact screen and a "Priority" badge and filter in the operator org list. The flag shall have no other effect. | optional | v1.x | BIZ-35 |
| ADM-042 | The system shall show a link to the hosted status page on the support contact screen and in the help centre. The status page is read-only, holds no tenant data and has no subscriber comments. | ubiquitous | v1 | BIZ-22 |
| ADM-043 | When an operator announces planned maintenance from the console with a start time, end time and one or more `platform_notice.area` values (OPS), the system shall queue OPS's fixed notice `platform_maintenance` to OPS-027's recipients in all active orgs, at least 48 hours ahead (OPS-028) unless the operator marks it urgent. It shall have no free text. It is the console entry point for the same notice that `scripts/ops/notice-broadcast` sends in v1; there is no `maintenance_planned` type. (amended 2026-12-01, integration) | event | v1.x | BIZ-22 |
| ADM-045 | When an operator with `platform.kitOrder.manage` opens Label-kit orders (ADM-S13), the system shall list MKT's label-kit orders (reference, business name, kit size, status, created, last change) newest first, and from one order shall send `labelKitOrder.setStatus` along MKT-032's path and, in `printing`, `labelKitOrder.allocate` and the print-file download (MKT-033). It shall show no free-text field and no assignee. A request without the key shall be rejected with `FORBIDDEN` and audited. (amended 2026-12-01, integration) | event | v1 | BIZ-28 |
| ADM-046 | The `import_assist` scope shall never include `pricePolicy.create`, `pricePolicy.supersede` or any other price-policy key, and a support actor that sends one shall get `SUPPORT_SCOPE_DENIED`, whatever the organization setting of workspace-and-team WSP-064. No order kind, deliverable or completion summary shall name rates: the owner sets rates through the `set_rates` checklist item (onboarding-and-import). (amended 2026-12-01, founder-accepted) | unwanted | v1 | BIZ-27, BIZ-21 |

## 5. Commands

All commands follow the [Commands & sync spec](../commands-and-sync/spec.md) (`CMD-`); this section cites the pipeline and does not restate it. Operator commands use the same envelope; the target org is the envelope's `org_id`, and the operator id is the actor. Operator commands go through the operator pipeline of [ADM-003/ADM-004](#41-operator-identity-and-console) (`authenticate → platform.can() → validate → transaction → platform audit`). They are **online-only**; no operator command is queued.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `admin.org.lookup` | read | `platform.org.read` | Returns matches; audit entry | `VALIDATION_FAILED` | ADM-005 |
| `admin.org.get` | read | `platform.org.read` | Returns metadata and usage; audit entry | `NOT_FOUND` | ADM-005, ADM-006 |
| *(retired)* `admin.org.setPlanState`, `admin.org.extendTrial`, `admin.org.grantComplimentary`, `admin.org.clearComplimentary` | — | — | Not registered. The console sends SUB's `platformTrial.extend`, `platformSubscription.setPlan` and `platformEntitlement.override` (SUB §5.1, key `platform.billing.manage`) (amended 2026-12-01, integration) | — | ADM-008 |
| `admin.org.flag` / `admin.org.clearFlag` | online-only | `platform.org.manage` | Sets or clears the internal flag; audit | `VALIDATION_FAILED` | ADM-011 |
| `admin.org.suspend` / `admin.org.unsuspend` | online-only | `platform.org.manage` | Changes abuse state; notice to owner; history entry | `VALIDATION_FAILED`, `INVALID_TRANSITION` | ADM-012, ADM-013 |
| `supportGrant.create` | online-only | `supportAccess.manage` | Creates the grant; confirmation notice not sent (the owner just did it) | `VALIDATION_FAILED`, `GRANT_ALREADY_ACTIVE` | ADM-015, ADM-016 |
| `supportGrant.revoke` | online-only | `supportAccess.manage` | Ends the grant and its sessions | `INVALID_TRANSITION` | ADM-017 |
| `supportGrant.list` | read | `supportAccess.read` | Grants for this org, newest first | — | ADM-024 |
| `supportAccessLog.list` | read | `supportAccess.read` | Log rows for one grant, paged | `NOT_FOUND` | ADM-024 |
| `admin.supportSession.open` | online-only | `platform.support.open` | Issues a session token bound to grant, org and operator | `SUPPORT_GRANT_REQUIRED`, `SUPPORT_GRANT_EXPIRED` | ADM-018, ADM-022, ADM-027 |
| `admin.supportSession.close` | online-only | `platform.support.open` | Ends the session; writes the end record | `INVALID_TRANSITION` | ADM-022, ADM-027 |
| `admin.serviceOrder.create` | online-only | `platform.serviceOrder.manage` | Creates an order in `ordered` | `VALIDATION_FAILED`, `NOT_FOUND` (purchase ref) | ADM-029 |
| `admin.serviceOrder.setState` | online-only | `platform.serviceOrder.manage` | `in_progress`, `awaiting_owner` (with `block_reason`) or `cancelled` (with reason) | `INVALID_TRANSITION` | ADM-030 |
| `admin.serviceOrder.setDeliverable` | online-only | `platform.serviceOrder.manage` | Sets a deliverable with its system reference | `VALIDATION_FAILED` | ADM-031 |
| `admin.serviceOrder.requestReview` | online-only | `platform.serviceOrder.manage` | Builds the summary; moves to `review` | `INVALID_TRANSITION`, `VALIDATION_FAILED` | ADM-035 |
| `admin.serviceOrder.recordDeliveryMode` | online-only | `platform.serviceOrder.manage` | Sets `screen_share` | `VALIDATION_FAILED` | ADM-033 |
| `serviceOrder.get` | read | `serviceOrder.read` | The org's orders with deliverables and summary | `NOT_FOUND` | ADM-029 |
| `serviceOrder.confirm` | online-only | `serviceOrder.confirm` | `review` → `completed` | `INVALID_TRANSITION` | ADM-035 |
| `serviceOrder.requestChanges` | online-only | `serviceOrder.confirm` | `review` → `in_progress` with a reason | `INVALID_TRANSITION`, `VALIDATION_FAILED` | ADM-035 |
| `admin.maintenance.announce` | online-only | `platform.maintenance.announce` | Queues OPS's `platform_maintenance` to OPS-027 recipients (amended 2026-12-01, integration) | `VALIDATION_FAILED` | ADM-043 |
| `labelKitOrder.list` | read | `platform.kitOrder.manage` | Orders for the console list; audit entry (amended 2026-12-01, integration) | `VALIDATION_FAILED` | ADM-045 |
| `support.contact.get` | read | none (signed-in or public) | Phone, WhatsApp, hours, targets from config | — | ADM-038 |
| `help.diagnostics.compose` | local operation | none | Builds and copies the text block; no server effect | — | ADM-039 |

Support actors run the existing tenant commands inside the scope allowlist (ADM-020). They add no commands of their own.

The label-kit order writes `labelKitOrder.setStatus` and `labelKitOrder.allocate` are MKT's commands (MKT §5); ADM-S13 only sends them. The read `labelKitOrder.list` is new here (amended 2026-12-01, integration).

### 5.x Registry additions (for the integrator)

**Command types** (all `online-only` unless marked): the 25 rows above (27 commands), owner spec `platform-admin-and-support`. `supportGrant.list`, `supportAccessLog.list`, `serviceOrder.get`, `admin.org.lookup`, `admin.org.get` and `support.contact.get` are `read`. `help.diagnostics.compose` is a local operation like `outbox.discard`. Operator commands need the registry note "operator pipeline (ADM-003): no tenant `can()`, `platform.*` keys".

**Error codes:**

| HTTP | `code` | Meaning | SDK behaviour | Copy key |
|---|---|---|---|---|
| 403 | `SUPPORT_GRANT_REQUIRED` | No active grant for the org | `rejected`, no retry | `adm.error.grantRequired` |
| 403 | `SUPPORT_GRANT_EXPIRED` | Grant expired or revoked; also returned mid-session | Session ends; show banner | `adm.error.grantExpired` |
| 403 | `SUPPORT_SCOPE_DENIED` | Support actor used a key outside the scope allowlist | `rejected`; logged | `adm.error.scopeDenied` |
| 409 | `GRANT_ALREADY_ACTIVE` | The org already has an active grant | `rejected` | `adm.error.grantActive` |
| 403 | `ORG_SUSPENDED` | The action is blocked while the org is suspended (ADM-012) | `rejected`, with the reason and support contact | `adm.error.orgSuspended` |

**Permission keys** (for the workspace-and-team Appendix A): `supportAccess.manage` (owner: yes; others: no) · `supportAccess.read` (owner: yes; others: no) · `serviceOrder.read` (owner: yes; operations: yes; others: no) · `serviceOrder.confirm` (owner: yes; others: no). `platform.org.read`, `platform.org.manage` (flag and suspend only), `platform.billing.manage` (SUB), `platform.support.open`, `platform.serviceOrder.manage`, `platform.metrics.read`, `platform.kitOrder.manage` (MKT), `platform.breach.notify` (LGL), `platform.maintenance.announce` are **operator-only** (amended 2026-12-01, integration) and are kept in a separate table in `packages/domain`, not in the role matrix.

**Vocabulary** (proposed, [§5.z](#5z-cross-spec-asks)).

### 5.y Design-system requests

Existing composites used first: `DataTable`, `RecordHeader` + `DetailLayout`, `ConfirmDangerous`, `PrimaryActionBar` + `DisabledReason`, `StateBadge`, `StatusChip`, `CountTile`, `ActionTimeline` (used read-only for the access log and order history, with no input box), `OrgDate`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`.

New:
- **`SupportSessionBar`**: a persistent bar with state (`active` / `ending soon` / `ended`), scope label, expiry countdown and a Revoke action (owner view) or Close action (operator view). Never hidden by scrolling; announced politely.
- **`HelpLink`**: an inline link with a help icon and an accessible name "Help: <article title>", disabled with `DisabledReason` offline.
- **`StateBadge` mappings** for `support_grant.state`, `service_order.state`, `deliverable.state`, `org.abuse_state`.

### 5.z Cross-spec asks

- **plans-and-subscription:** ~~expose operator-callable domain functions~~ the console hosts SUB-S11 and sends SUB's `platformTrial.extend`, `platformSubscription.setPlan` and `platformEntitlement.override` (with reason, optional note, actor kind `operator`); expose the entitlement `priority_support`. Provide the purchase reference for one-offs (BIZ-25) that `admin.serviceOrder.create` needs. `ORG_READ_ONLY` is not a code (D-3); the three blocked codes share one precedence (ADM-044, SUB-011) (amended 2026-12-01, integration).
- **privacy-terms-and-data-lifecycle:** set retention for `platform.support_access_log` and `platform.admin_audit` (this spec proposes at least the org's audit retention; deletion of an org keeps the access log summary for 12 months if the law allows). List the support access log, the operator audit and the metadata rollups as processing activities. Own the wording that tells owners what operator metadata views show.
- **workspace-and-team:** add the four owner/operations keys to Appendix A; add a Settings entry "Support access" (ADM-S08); the org ref shown in Settings and in "Copy diagnostics"; `history.actor_kind` values `support` and `operator`.
- **notifications:** register the notice types in the vocabulary list below as platform notices (NTF Appendix A.2); all are outbound, fixed text, `owner` recipient, no opt-out. The maintenance notice is OPS's `platform_maintenance` (amended 2026-12-01, integration).
- **onboarding-and-import:** import commands must accept a support actor under `import_assist` and record `via: support` in the import record; the setup checklist and empty states take `HelpLink` ids from the registry (ADM-037); the Home help menu gets "Help and support" (ADM-S10).
- **app-shell:** a slot for `SupportSessionBar` above the top bar on web and mobile; More tab / Home help menu entry "Help and support"; offline behaviour of the Help link.
- **product-telemetry:** events `support_grant_changed`, `service_order_state_changed`, `help_article_opened`, `support_contact_used` (TEL Appendix A); the console nav hosts the TEL dashboard.
- **commands-and-sync:** a note that operator commands and support actors are out of the sync path (no PowerSync token, ADM-022), and the `ORG_SUSPENDED` error in the rate-limit and abuse catalogue.
- **marketing-site-and-free-tools / asset-catalog:** `labels_bound` reads the kit batch status (BIZ-28) and bound codes (BIZ-29).
- **_vocabulary.md:** add the values below.

| Entity | Values |
|---|---|
| `support_grant.scope` | `read_only` · `import_assist` |
| `support_grant.purpose` | `help_request` · `concierge_import` · `bug_investigation` |
| `support_grant.state` | `active` · `expired` · `revoked` (`expired` is derived from the end time) |
| `support_grant.duration` | `1h` · `4h` · `24h` (default) · `72h` (maximum) |
| Audit actor type (addition) and `history.actor_kind` (addition) | `support` (an operator inside a grant) · `operator` (an operator console action, shown as "Gearlivo") |
| `org.abuse_state` | `none` · `flagged` · `suspended` |
| `abuse.reason` | `spam_notices` · `signup_abuse` · `storage_abuse` · `payment_dispute` · `security_concern` · `legal_request` · `other` |
| `admin.reason` (plan set and override, used by SUB's `platformSubscription.setPlan` and `platformEntitlement.override`; trial extensions use SUB's `trial.extend_reason`) (amended 2026-12-01, integration) | `founding_offer` · `pilot` · `goodwill` · `billing_fix` · `payment_pending` · `other` |
| `service_order.kind` | `import_only` · `setup_pack` |
| `service_order.size_band` | `up_to_300` · `up_to_1000` |
| `service_order.state` | `ordered` · `awaiting_owner` · `in_progress` · `review` · `completed` · `cancelled` |
| `service_order.block_reason` | `awaiting_sheet` · `awaiting_grant` · `awaiting_owner_decision` · `awaiting_labels` |
| `service_order.cancel_reason` | `owner_request` · `refunded` · `unreachable` · `out_of_scope` |
| `service_order.change_reason` | `missing_assets` · `wrong_models` · `wrong_customers` · `other` |
| `service_order.delivery_mode` | `async` (default) · `screen_share` |
| `deliverable.id` / `deliverable.state` | `inputs_received` · `assets_imported` · `customers_imported` · `opening_handovers_recorded` · `labels_bound` · `completion_summary` / `pending` · `done` · `not_applicable` |
| `notice.type` (additions) | `support_session_opened` · `support_session_summary` · `org_suspended` · `org_unsuspended`. ~~`maintenance_planned`~~ and ~~`maintenance.area`~~ are withdrawn: OPS's `platform_maintenance` with `platform_notice.area` (amended 2026-12-01, integration) |
| `operator.role` | `platform_owner` (v1) · `platform_support` (v1.x) |
| `help.context` | Ids from the help registry (ADM-037) |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.** Platform code letters: **W** web, **M** mobile, **P** public site. Operator screens (S01 to S07, S12) are web-only and are not in the org navigation; the console lives at its own address and has its own shell with a left list and top bar.

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| ADM-S01 | Operator sign-in | W | `ops.<domain>/sign-in` | operator | Verify | Console address | ADM-002 |
| ADM-S02 | Orgs | W | Console → Orgs | operator | Open org | Console home; S06 link | ADM-005, ADM-041 |
| ADM-S03 | Org detail | W | Console → Orgs → `<org ref>` | operator | Change plan or trial | S02; S06 | ADM-005..010, ADM-014 |
| ADM-S04 | Plan and trial (hosts SUB-S11) | W | Console → Orgs → `<org ref>` → Plan (`/platform/orgs/:orgId/plan`) | operator | SUB's actions | S03 | ADM-008 (amended 2026-12-01, integration) |
| ADM-S05 | Flag or suspend (sheet) | W | Dialog over S03 | operator | Suspend org | S03 | ADM-011..013 |
| ADM-S06 | Service orders | W | Console → Service orders | operator | Open order | Console nav | ADM-029, ADM-034 |
| ADM-S07 | Service order (operator) | W | Console → Service orders → `<id>` | operator | Request review | S06; S03 | ADM-029..035 |
| ADM-S08 | Support access | W, M | Settings → Support access (web); More → Support access (mobile) | owner | Allow support access | Settings; the grant banner | ADM-015..026 |
| ADM-S09 | Your setup service | W, M | Setup checklist → "Setup service" card | owner, operations (read) | Confirm setup | Checklist card; Home | ADM-029..035 |
| ADM-S10 | Help and support | W, M | Home help menu (web); More → Help and support (mobile) | all roles | Open WhatsApp | Help menu; error screens; S08 | ADM-037..039, ADM-041, ADM-042 |
| ADM-S11 | Help centre | P | `<domain>/help`, `/hi/help` | anyone | Read an article | `HelpLink`; S10; site footer | ADM-036 |
| ADM-S12 | Announce maintenance | W | Console → Maintenance | operator | Send notice | Console nav | ADM-043 |
| ADM-S13 | Label-kit orders | W | Console → Label kits | operator | Open order / set status | Console nav | ADM-045 (amended 2026-12-01, integration) |

### 6.2 Per-screen spec

#### ADM-S01 Operator sign-in
- **Purpose:** let only operators in. (Answers none of the five operator questions; it is a platform surface.)
- **Content priority:** 1 email field, 2 code field, 3 authenticator code, 4 error line.
- **Actions:** primary "Verify". No "create account", no "forgot", no help link.
- **Data:** Better Auth endpoints under the operator realm; responses are identical for unknown emails (WSP-002 pattern).

```
Web S01
┌────────────────────────────────────────┐
│  Gearlivo console                      │
│  Email            [ you@gearlivo.in  ] │
│  Email code       [ ][ ][ ] [ ][ ][ ]  │
│  Authenticator    [ ][ ][ ] [ ][ ][ ]  │
│  (error text, live region)             │
│  [        Verify         ]             │
└────────────────────────────────────────┘
```

#### ADM-S02 Orgs
- **Purpose:** who is this org, which plan, who needs attention. (Platform equivalent of "what's next".)
- **Content priority:** 1 search (org ref, name, owner email), 2 filters (plan state, trial ending in 7 days, flagged or suspended, priority, demo hidden by default), 3 table, 4 "as of" time of the rollup.
- **Layout:** `DataTable`, 25 per page, default sort "trial ending soonest". Columns: org ref, name, plan, plan state (`StateBadge`), trial end, last active, assets, abuse state, Priority. No tenant business data.
- **Actions:** primary "Open" (row). No bulk actions.
- **Data:** `admin.org.lookup`; the page writes an audit entry per search.

```
Web S02
┌ Console ─────────────────────────────────────────────────────────────────┐
│ Orgs   Service orders   Metrics   Maintenance                  Signed in │
├──────────────────────────────────────────────────────────────────────────┤
│ [ Search org ref, name or owner email      ]  Plan state [All v]         │
│ [x] Trial ends in 7 days  [ ] Flagged/suspended  [ ] Priority  [ ] Demo  │
│ As of 29 Oct 2026, 03:10                                                 │
│ Org ref   Name           Plan     State        Trial end  Active  Assets │
│ ORG-7K3Q  Acme Rentals   Starter  ● Trial      02 Nov     Today    240   │
│ ORG-2M9B  Zen Laptops    Growth   ● Active     —          27 Oct   612   │
│ ORG-4PX1  Quick IT Hire  Starter  ● Suspended  —          12 Oct    80   │
│                                              [ < ]  1 of 3  [ > ]        │
└──────────────────────────────────────────────────────────────────────────┘
```

#### ADM-S03 Org detail
- **Purpose:** the full platform view of one org, without business content.
- **Content priority:** 1 header (org ref, name, owner email, created, plan state, abuse state), 2 usage `CountTile`s with the plan limit next to each (assets, users, AI runs, storage, notices), 3 plan and trial card with actions, 4 service orders for this org, 5 support grant status (active or not, expiry; not the log), 6 operator audit tail (last 20 actions on this org).
- **Layout:** `RecordHeader` + `DetailLayout`, two columns on xl, one on md.
- **Actions:** primary "Change plan or trial" (S04). Secondary "Flag or suspend" (S05), "Copy org ref". Dangerous: suspend (S05, `ConfirmDangerous`).
- **Data:** `admin.org.get`; commands from S04 and S05. A line reads "Tenant business data is not shown here."

```
Web S03
┌ Orgs / ORG-7K3Q ────────────────────────────────────────────────────────┐
│ Acme Rentals · owner a@acme.in · created 04 Oct 2026      ● Trial  ○ OK │
│ [ Change plan or trial ]   [ Flag or suspend ]   [ Copy org ref ]       │
├─────────────────────────────────────────────────────────────────────────┤
│  Assets 240/250   Users 3/3   AI runs 40/200   Storage 1.2 GB   Notices │
│  (as of 29 Oct 03:10)                                          212/30d  │
│ Plan and trial                          Support grant                   │
│  Starter · trial ends 02 Nov (day 25)    No active grant                │
│  Last change: trial +7 days (goodwill)  Service orders                  │
│                                          Setup pack · In progress        │
│ Operator audit (last 20)                                                │
│  28 Oct 21:14  Extend trial +7 days · goodwill                          │
│ Tenant business data is not shown here.                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

#### ADM-S04 Plan and trial (hosts SUB-S11) (amended 2026-12-01, integration)
- **Purpose:** one change at a time, with a reason. The content, actions and states are SUB-S11's; ADM provides only the console frame, the org header and the route.
- **Content:** SUB-S11 (extend trial, set plan or override a limit with end date, end a complimentary plan early by setting its end date to today, invoices and payments). Each action takes SUB's reason code and an optional note (140 characters, counter), shows the effect in plain words from SUB and what the owner will see: "Gearlivo changed your trial end to 09 Nov".
- **Actions:** SUB-S11's. Disabled with reason if SUB would refuse (SUB preview).
- **Data:** `platform.billing.list`, `platformTrial.extend`, `platformSubscription.setPlan`, `platformEntitlement.override` (SUB §5.1).

```
Web S04 (dialog)
┌ Change plan or trial · ORG-7K3Q ───────────────────┐
│ (•) Extend trial   ( ) Set plan state              │
│ ( ) Grant complimentary plan  ( ) Clear it         │
│ Extra days [ 7 ]   New end: 09 Nov 2026            │
│ Reason [ Goodwill v ]                              │
│ Note (optional, 140)  [                    ] 0/140 │
│ The owner will see: "Gearlivo extended your trial  │
│ to 09 Nov 2026."                                   │
│            [ Cancel ]   [ Apply ]                  │
└────────────────────────────────────────────────────┘
```

#### ADM-S05 Flag or suspend (sheet)
- **Purpose:** record abuse, or stop growth and outbound volume safely.
- **Content:** 1 choice (flag, clear flag, suspend, lift suspension), 2 reason list, 3 optional note, 4 effect list: "Blocked: new rentals, new assets, imports, invites, new links, outbound notices. Still works: returns, collections, inspections, payments, deposit release, export, viewing.", 5 type the org ref to confirm (suspend and lift).
- **Actions:** primary "Suspend org" (dangerous, `ConfirmDangerous`). Disabled until the org ref is typed.
- **Data:** `admin.org.flag`, `admin.org.clearFlag`, `admin.org.suspend`, `admin.org.unsuspend`.

```
Web S05 (dialog)
┌ Suspend ORG-4PX1 ───────────────────────────────────┐
│ Reason [ Spam notices v ]   Note (optional) [      ] │
│ Blocked: new rentals, assets, imports, invites,      │
│ new links, outbound notices.                         │
│ Still works: returns, collections, inspections,      │
│ payments, deposit release, export, viewing.          │
│ The owner is emailed the reason category and the     │
│ support contact.                                     │
│ Type ORG-4PX1 to confirm  [                   ]      │
│          [ Cancel ]   [ Suspend org ] (disabled)     │
└──────────────────────────────────────────────────────┘
```

#### ADM-S06 Service orders
- **Purpose:** what I owe customers this week.
- **Content:** 1 table sorted by late first, then target date; columns: order id, org ref and name, kind, size band, state, block reason, target date, late flag, deliverables done (e.g. 3/5). 2 filter by state.
- **Actions:** primary "Open". No board view, no drag between states.
- **Data:** `admin.org.lookup` extended listing orders (read model `platform.service_order_view`).

```
Web S06
┌ Service orders ────────────────────────────────────────────┐
│ State [Open v]                                             │
│ Order   Org        Kind        State          Target  Done │
│ SO-014  Acme       Setup pack  ● In progress  04 Nov  3/5  │
│ SO-015  Zen        Import only ● Awaiting owner —      1/4  │
│          block reason: Awaiting sheet                      │
└────────────────────────────────────────────────────────────┘
```

#### ADM-S07 Service order (operator)
- **Purpose:** run one order to completion without free text.
- **Content priority:** 1 header (state, kind, size band, delivery mode, target date, late flag), 2 deliverables with state and system reference, 3 support grant status for this org (needed for `import_assist`), 4 history (`ActionTimeline`, no input box), 5 completion summary preview.
- **Actions:** primary depends on state: "Start" / "Request review". Secondary: "Mark waiting for owner" (block reason), "Cancel order" (reason, `ConfirmDangerous`), "Record that owner asked for a screen share".
- **Data:** the `admin.serviceOrder.*` commands.

```
Web S07
┌ SO-014 · Acme Rentals · Setup pack (up to 300) ───────────────────┐
│ ● In progress · async · target 04 Nov 2026                        │
│ [ Request review ] [ Mark waiting for owner ] [ Cancel order ]    │
├───────────────────────────────────────────────────────────────────┤
│ Deliverables                                                      │
│  ✔ Sheet received            import IMP-221 (uploaded 29 Oct)     │
│  ✔ Assets imported           238 created, 2 skipped               │
│  – Customers imported        not applicable                       │
│  ○ Opening handovers         pending                              │
│  ○ Labels bound (tracked)    kit shipped 30 Oct · 0 of 300 bound  │
│  ○ Completion summary        pending                              │
│ Support access: active until 30 Oct 14:00 (import assist)         │
│ History: 29 Oct 10:02 In progress · 28 Oct Ordered                │
└───────────────────────────────────────────────────────────────────┘
```

#### ADM-S08 Support access (owner)
- **Purpose:** what Gearlivo support can see in my workspace, and a stop button. (Answers "what changed".)
- **Content priority:** 1 current state (no access, or active grant with scope, purpose, expiry and `SupportSessionBar`), 2 "Allow support access" form (scope, purpose, duration), 3 plain statement of what each scope lets support do, 4 grants history, 5 access log of the chosen grant (`DataTable`: time, read or write, what, outcome).
- **Layout:** web: two columns (current + form left, history right). Mobile: stacked; the log opens as a second screen.
- **Actions:** primary "Allow support access" (opens `ConfirmDangerous`-style confirm with consequence text and a code check). Secondary: "Revoke now" (when active), "Copy log". Never offers to extend.
- **Data:** `supportGrant.create`, `supportGrant.revoke`, `supportGrant.list`, `supportAccessLog.list`.

```
Web S08                                              Mobile S08
┌ Settings / Support access ────────────────────┐   ┌───────────────────────┐
│ Support access is OFF                         │   │ Support access        │
│ Gearlivo support can only look at your        │   │ OFF                   │
│ workspace while you allow it.                 │   │ [ Allow access ]      │
│ Scope  (•) Read only                          │   │ Past grants           │
│        ( ) Read and import help               │   │ 28 Oct · 24h · 41     │
│ Reason [ Setup help v ]  For [ 24 hours v ]   │   │ actions   View log >  │
│ Read only: sees assets, rentals, imports,     │   └───────────────────────┘
│ settings. Contact details are hidden.         │
│ Import help also: upload, check, commit and   │
│ undo imports. Nothing else.                   │
│ [ Allow support access ]                      │
├───────────────────────────────────────────────┤
│ Past grants          Log for 28 Oct grant     │
│ 28 Oct · 24h · done  Time   R/W  What         │
│ 21 Oct · 4h · revoked 14:02 Read Asset list   │
│                       14:05 Write Import 221  │
└───────────────────────────────────────────────┘
```
Active state: the form is replaced by `SupportSessionBar`: "Gearlivo support can view your workspace until 29 Oct, 18:40. [Revoke now]".

#### ADM-S09 Your setup service (owner)
- **Purpose:** where is my Setup Pack, and what must I do next.
- **Content priority:** 1 state `StateBadge` and one next step in plain words ("Upload your sheet", "Allow import help", "Check the result", or "Waiting for Gearlivo"), 2 target date, 3 deliverables with references (counts), 4 completion summary when in `review`, 5 "Allow import help" shortcut to S08 prefilled.
- **Actions:** primary depends on state: "Upload your sheet" / "Allow import help" / "Confirm setup". Secondary "Ask for changes" (reason list). No text field.
- **Data:** `serviceOrder.get`, `serviceOrder.confirm`, `serviceOrder.requestChanges`.

```
Web S09
┌ Your setup service ───────────────────────────────────────┐
│ Setup pack · up to 300 assets        ● In progress        │
│ Target date 04 Nov 2026 · worked on without a call        │
│ ✔ Sheet received   ✔ Assets imported (238)                │
│ ○ Opening handovers   ○ Summary                           │
│ Next: Nothing for you yet. Gearlivo is working.           │
│ Questions? Call or WhatsApp +91 XXXXX XXXXX               │
└───────────────────────────────────────────────────────────┘
```

#### ADM-S10 Help and support
- **Purpose:** get unstuck without a ticket.
- **Content priority:** 1 "Call us" and "WhatsApp us" (with hours), 2 "Copy diagnostics", 3 top help articles (5), 4 link to the help centre, 5 status page link, 6 the priority target when the flag is on, 7 "What Gearlivo support can see" link to S08.
- **Layout:** web: a menu panel from the Home help menu. Mobile: a screen under More. Single column.
- **Actions:** primary "WhatsApp us". Dangerous: none.
- **Data:** `support.contact.get`; `help.diagnostics.compose` (local).

```
Mobile S10
┌───────────────────────────┐
│ ← Help and support        │
│ Mon–Sat, 10:00–18:00 IST  │
│ [ WhatsApp us ]           │
│ [ Call us ]               │
│ [ Copy diagnostics ]      │
│ Priority: reply within    │
│ 4 business hours          │
│ Popular help              │
│  Import your sheet     >  │
│  Do a handover         >  │
│ All help articles      >  │
│ Status page            >  │
│ What can support see?  >  │
└───────────────────────────┘
```

#### ADM-S11 Help centre (public)
- **Purpose:** answers to the common questions, in English and Hindi.
- **Content priority:** 1 title, 2 article body (headings, steps, screenshots with alt text), 3 last reviewed date, 4 language switch (only published locales), 5 related articles (3), 6 "Still stuck? WhatsApp or call" with the numbers.
- **Layout:** the public-site shell (MKT `MarketingShell`); no sign-in; no comments.
- **Actions:** primary: none; reading is the job. The "Still stuck" line is the one call to action.
- **Data:** static files; `help.context` registry at build time.

```
Public S11
┌ Help · Import your sheet ──────────────── EN | हिन्दी ┐
│ Last reviewed 20 Oct 2026                             │
│ 1. Open Setup → Add your fleet                        │
│ 2. Choose your file (.csv)                            │
│ ...                                                   │
│ Related: Print QR labels · Handover checklist         │
│ Still stuck? WhatsApp +91 XXXXX XXXXX · Mon–Sat 10–18 │
└───────────────────────────────────────────────────────┘
```

#### ADM-S12 Announce maintenance (v1.x)
- **Purpose:** warn owners before planned downtime.
- **Content:** start, end, area (`platform_notice.area`: web admin, mobile sync, link pages, email notices, sign-in), urgent toggle, preview of OPS's fixed `platform_maintenance` text, recipient count (amended 2026-12-01, integration).
- **Actions:** primary "Send to N owners" with `ConfirmDangerous`. A saved send cannot be edited; a correction is a new notice.
- **Data:** `admin.maintenance.announce`.

```
Web S12
┌ Announce maintenance ─────────────────────────────────┐
│ Start [ 02 Nov 23:00 ]  End [ 03 Nov 00:30 ]          │
│ Area [x] Web admin [ ] Mobile sync [ ] Link pages     │
│      [ ] Email notices [ ] Sign-in      [ ] Urgent    │
│ Preview: "Gearlivo will be unavailable ..."           │
│ Sends to 31 owners (at least 48 hours ahead)          │
│                         [ Send to 31 owners ]         │
└───────────────────────────────────────────────────────┘
```

#### ADM-S13 Label-kit orders (amended 2026-12-01, integration)
- **Purpose:** move each paid label kit to the buyer without a spreadsheet.
- **Content priority:** 1 table (reference, business name, kit size, status `StateBadge`, created, last change), newest first, filter by status; 2 on open: the order, the allowed next status (MKT-032 path), the dispatch fields (courier name and tracking number only), 3 in `printing`: "Allocate codes" and "Download print file" (MKT-033), 4 status history (read-only `ActionTimeline`).
- **Actions:** primary "Set status" (next allowed status only). Secondary "Allocate codes", "Download print file". No free-text field, no assignee, no board view.
- **Data:** `labelKitOrder.list`, `labelKitOrder.setStatus`, `labelKitOrder.allocate` (MKT §5).

```
Web S13
┌ Label kits ──────────────────────────────────────────────────┐
│ Status [All v]                                               │
│ Ref      Business       Kit   Status            Created      │
│ LK-0007  Acme Rentals   300   ● Printing        28 Nov       │
│ LK-0006  Zen Laptops    100   ● Dispatched      21 Nov       │
│ LK-0007 · Printing  [ Allocate codes ]  [ Print file ]       │
│ Next: [ Dispatched ]  Courier [      ] Tracking no. [      ] │
└──────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Orgs, orders and label-kit tables (S02, S06, S13) | Table via TanStack Table (manual) | n/a | `DataTable` | Server paging; no bulk actions |
| Org and order headers (S03, S07) | Card + header | n/a | `RecordHeader` + `DetailLayout` | |
| Plan state, grant state, order state, abuse state | Badge | Badge | `StateBadge` (new mappings §5.y) | Icon + text, never colour alone |
| Usage tiles (S03) | Card | n/a | `CountTile` | Limit shown next to count |
| Change and suspend dialogs (S04, S05) | Dialog + RadioGroup + Select + Textarea (140) | n/a | `ConfirmDangerous` for S05 | |
| Grant form, revoke (S08) | RadioGroup, Select, Button | RadioGroup, Select, Button | `ConfirmDangerous`, `PrimaryActionBar` | Consequence text before send |
| Active grant bar | Banner | Banner | `SupportSessionBar` (new) | |
| Access log, order history | Table / list | List | `DataTable` / `RecordList`, `ActionTimeline` | Read-only; no input box |
| Setup service card (S09) | Card | Card | `RecordHeader`, `StateBadge`, plain deliverable list | No new composite |
| Help and support (S10) | Popover panel | Screen | `RecordList`, `HelpLink` | External links via the OS |
| Help centre (S11) | Static page | n/a | `MarketingShell` (MKT) | |
| Empty / error / loading / offline | `EmptyState`, `ErrorState`, `LoadingSkeleton` | same + `OfflineBanner` | as listed | |

Coverage: ADM-S01…S13 are all mapped above (S04 uses SUB-S11's mapping; amended 2026-12-01, integration). S01 uses the operator shell's form pattern with `OtpStep`-style cells.

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ADM-S01 | button spinner | n/a | n/a | n/a | n/a | "Needs connection" | "Verifying…" | n/a | n/a | wrong code → `wsp.error.codeInvalid`; locked → `adm.s01.locked` | n/a | n/a | Verify disabled until both codes complete | `adm.error.generic` |
| ADM-S02 | `LoadingSkeleton` rows | `adm.s02.empty` | `adm.s02.noMatch` | table | `StaleLabel` "as of" time | n/a (web only, needs connection) | n/a | n/a | n/a | `VALIDATION_FAILED` → `cmd.error.validationFailed` | n/a | whole console hidden from non-operators | n/a | `ErrorState` + retry |
| ADM-S03 | skeleton tiles | n/a | n/a | tiles + cards | "as of" time on usage | n/a | n/a | n/a | n/a | `NOT_FOUND` → `adm.s03.notFound` | n/a | n/a | Change disabled if SUB refuses: `DisabledReason` | `ErrorState` |
| ADM-S04 | as SUB-S11 | as SUB-S11 | as SUB-S11 | as SUB-S11 | as SUB-S11 | as SUB-S11 | as SUB-S11 | n/a | as SUB-S11 | SUB codes → their copy keys (SUB §6.4) | n/a | n/a | as SUB-S11 | as SUB-S11 |
| ADM-S05 | n/a | n/a | n/a | form | n/a | n/a | "Applying…" | n/a | closes on success | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | n/a | n/a | Suspend disabled until org ref typed | inline error |
| ADM-S06 | skeleton rows | `adm.s06.empty` | `adm.s06.noMatch` | table | "as of" | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `ErrorState` |
| ADM-S07 | skeleton | n/a | n/a | header + list | n/a | n/a | "Saving…" | n/a | updates in place | `INVALID_TRANSITION`, `VALIDATION_FAILED` | `STALE_STATE` → reload | n/a | "Request review" disabled with the missing deliverables listed | `ErrorState` |
| ADM-S08 | skeleton | `adm.s08.neverGranted` | `adm.s08.noLogRows` | form or active bar + history | log "as of" time | "Needs connection" (read-only cached grant list is not kept) | "Saving…" | n/a (online-only) | banner appears/disappears | `GRANT_ALREADY_ACTIVE` → `adm.error.grantActive`; `FORBIDDEN` | n/a | whole screen hidden except for owner | Allow disabled with reason while a grant is active | `ErrorState` |
| ADM-S09 | skeleton | `adm.s09.none` | n/a | card | n/a | "Needs connection" for actions; status readable from last sync is not available (online read) | "Saving…" | n/a | updates | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | n/a | read-only for operations; hidden for others | Confirm disabled until state is `review` | `ErrorState` |
| ADM-S10 | n/a | n/a | n/a | list | n/a | Call and Copy diagnostics still work; web links disabled "Needs connection" | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `ErrorState` for config read |
| ADM-S11 | static | n/a | `adm.s11.noArticle` (404 page) | article | "Last reviewed" | browser behaviour | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 404 / 500 static pages |
| ADM-S12 | n/a | n/a | n/a | form | n/a | n/a | "Sending…" | n/a | done page | `VALIDATION_FAILED` (less than 48 h) | n/a | n/a | Send disabled until valid | inline error |
| ADM-S13 | `LoadingSkeleton` rows | `adm.s13.empty` | `adm.s13.noMatch` | table + order panel | "as of" | n/a | "Saving…" | n/a | updates in place | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `POOL_EXHAUSTED` → `adm.s13.poolExhausted`; `FORBIDDEN` | `STALE_STATE` → reload | whole console hidden from non-operators | "Allocate codes" disabled outside `printing` | `ErrorState` |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `adm.s02.empty` | No orgs yet. | S02 first run | 30 | none |
| `adm.s02.noMatch` | No org matches. Try the org ref. | S02 filtered | 60 | none |
| `adm.s03.dataNote` | Tenant business data is not shown here. | S03 footer | 60 | none |
| `adm.s03.notFound` | That org was not found. | S03 | 50 | none |
| `adm.s04.ownerSees` | The owner will see: "{summary}" | S04 | 120 | `summary` |
| `adm.s05.blocked` | Blocked: new rentals, assets, imports, invites, new links and outbound notices. | S05 | 120 | none |
| `adm.s05.allowed` | Still works: returns, collections, inspections, payments, deposit release, export and viewing. | S05 | 120 | none |
| `adm.s05.typeRef` | Type {orgRef} to confirm | S05 | 50 | `orgRef` |
| `adm.s08.off` | Support access is off. Gearlivo support can look at your workspace only while you allow it. | S08 | 130 | none |
| `adm.s08.scopeRead` | Read only: support sees assets, rentals, imports and settings. Contact details are hidden. | S08 | 120 | none |
| `adm.s08.scopeImport` | Import help also lets support upload, check, commit and undo imports for you. Nothing else. | S08 | 120 | none |
| `adm.s08.activeBar` | Gearlivo support can view your workspace until {end}. | `SupportSessionBar` | 70 | `end` (date and time) |
| `adm.s08.revoke` | Revoke now | S08 | 20 | none |
| `adm.s08.confirmBody` | Support will be able to {scopeSummary} until {end}. Every view and change is logged here. | `ConfirmDangerous` | 140 | `scopeSummary`, `end` |
| `adm.s08.logSummary` | {reads, plural, one {# view} other {# views}}, {writes, plural, one {# change} other {# changes}} | log header | 60 | `reads`, `writes` |
| `adm.s08.neverGranted` | No one from Gearlivo has accessed your workspace. | S08 | 70 | none |
| `adm.s09.next.upload` | Next: upload your sheet. | S09 | 40 | none |
| `adm.s09.next.grant` | Next: allow import help so Gearlivo can load your sheet. | S09 | 70 | none |
| `adm.s09.next.wait` | Nothing for you yet. Gearlivo is working. | S09 | 50 | none |
| `adm.s09.next.review` | Check the result and confirm, or ask for changes. | S09 | 60 | none |
| `adm.s09.target` | Target date {date}. Worked on without a call. | S09 | 60 | `date` |
| `adm.s10.hours` | {days}, {open} to {close} IST | S10 | 50 | `days`, `open`, `close` |
| `adm.s10.priority` | Priority: we reply within {hours, plural, one {# business hour} other {# business hours}}. | S10 | 70 | `hours` |
| `adm.s10.diagCopied` | Diagnostics copied. Paste them into your message. | S10 toast | 60 | none |
| `adm.s11.english` | This article is not available in your language yet. Showing English. | S11 banner | 80 | none |
| `adm.s11.stuck` | Still stuck? WhatsApp or call {number}. | S11 | 60 | `number` |
| `adm.error.grantRequired` | Support access is off for this workspace. | operator view | 60 | none |
| `adm.error.grantExpired` | Support access ended. | operator and banner | 40 | none |
| `adm.error.scopeDenied` | Support access does not allow this action. | operator view | 60 | none |
| `adm.error.grantActive` | Support access is already on. Revoke it first. | S08 | 60 | none |
| `adm.error.orgSuspended` | This workspace is suspended. Returns and payments still work. Contact support. | org users | 90 | none |
| `adm.notice.sessionOpened` | Gearlivo support opened a session on your workspace. You can revoke it any time. | notice `support_session_opened` | 100 | none |
| `adm.notice.sessionSummary` | Support access ended. {reads, plural, one {# view} other {# views}} and {writes, plural, one {# change} other {# changes}} are in your log. | notice `support_session_summary` | 120 | `reads`, `writes` |
| `adm.notice.suspended` | Your workspace was suspended ({reason}). Returns and payments still work. Contact support. | notice `org_suspended` | 120 | `reason` |
| `adm.s13.empty` | No label-kit orders yet. | S13 first run (amended 2026-12-01, integration) | 40 | none |
| `adm.s13.noMatch` | No order has this status. | S13 filtered | 40 | none |
| `adm.s13.poolExhausted` | Not enough unused codes in the pool. Add codes, then allocate again. | S13 allocate | 80 | none |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi). Error copy reuses the CMD error-code copy keys where the code is shared. Notice wording is code-defined and fixed (ADM-013, ADM-026).

### 6.6 Accessibility checklist

For each screen ADM-S01…S13 (amended 2026-12-01, integration):
- [ ] Focus order is defined (form fields, then primary action; dialogs trap focus and return it).
- [ ] Every action is reachable by keyboard (web).
- [ ] Accessible names: `aria-*` (web) / `accessibilityLabel` (mobile), including "Help: <title>" on `HelpLink`.
- [ ] Status changes (grant active, revoked, order state changed) are announced in a polite live region; the `SupportSessionBar` countdown does not announce every second (announces at 10 minutes and 1 minute left).
- [ ] Touch targets ≥ 48dp (mobile); ≥ 24px on web, 44px for primary actions.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone (icon + text on every `StateBadge`).
- [ ] Reduced motion is respected.
- [ ] Text scales to 200% without clipping (tables reflow to a stacked list under md).
- [ ] Errors are associated with their fields.
- [ ] Scanning has a manual alternative: not applicable (no scanning).
- [ ] A signature has a typed-name alternative: not applicable.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| ADM-S01 | centred card | same | same | full width | n/a | n/a | n/a |
| ADM-S02 | full table | full table | hide Assets and Active columns | stacked rows | n/a | n/a | n/a |
| ADM-S03 | two columns | two columns | one column | one column | n/a | n/a | n/a |
| ADM-S04 | dialog 480px | dialog | dialog | full-screen sheet | n/a | n/a | n/a |
| ADM-S05 | dialog 480px | dialog | dialog | full-screen sheet | n/a | n/a | n/a |
| ADM-S06 | full table | full table | hide Done | stacked rows | n/a | n/a | n/a |
| ADM-S07 | two columns | two columns | one column | one column | n/a | n/a | n/a |
| ADM-S08 | two columns | two columns | one column | one column | n/a | stacked, log on second screen | stacked, log on second screen |
| ADM-S09 | card, 640px | card | card | full width | n/a | full width | full width |
| ADM-S10 | popover panel | popover | full panel | full screen | n/a | full screen | full screen |
| ADM-S11 | 720px article | same | same | full width | n/a | n/a | n/a |
| ADM-S12 | form, 560px | form | form | full width | n/a | n/a | n/a |
| ADM-S13 | table + side panel | table + side panel | table, panel below | stacked rows | n/a | n/a | n/a |

### 6.8 Offline and permission variants

Operator screens have no org role. Their cells below say what each tenant role sees of that operator-only screen: `hidden`.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| ADM-S01 | no | Verify | hidden | hidden | hidden | hidden |
| ADM-S02 | no | all | hidden | hidden | hidden | hidden |
| ADM-S03 | no | all | hidden | hidden | hidden | hidden |
| ADM-S04 | no | all SUB-S11 actions | hidden | hidden | hidden | hidden |
| ADM-S05 | no | Suspend, Lift | hidden | hidden | hidden | hidden |
| ADM-S06 | no | all | hidden | hidden | hidden | hidden |
| ADM-S07 | no | all state changes | hidden | hidden | hidden | hidden |
| ADM-S08 | no (online read) | Allow, Revoke, view log | full | hidden | hidden | hidden |
| ADM-S09 | no (online read) | Confirm, Ask for changes, Upload | full | read-only | hidden | hidden |
| ADM-S10 | Partly: Call and Copy diagnostics work | Links to help and WhatsApp web | full | full | full | full |
| ADM-S11 | no (public site) | n/a | full | full | full | full |
| ADM-S12 | no | Send | hidden | hidden | hidden | hidden |
| ADM-S13 | no | all | hidden | hidden | hidden | hidden |

### 6.9 Instrumentation

Anonymous or org-scoped events with no personal data, defined in the [product-telemetry catalogue](../product-telemetry/spec.md#appendix-a-event-catalogue): `help_article_opened` (article id, entry point), `support_contact_used` (channel: call, whatsapp, diagnostics), `support_grant_changed` (action, scope, duration), `service_order_state_changed` (kind, to state). No note text, no org names in events. Operator console actions are not product telemetry; they go to the platform audit log (ADM-009).

## 7. Acceptance tests

Tools: Vitest, Testcontainers (Postgres with the three roles `app_user`, `platform_ops`, `migrator`), Playwright (web), Maestro (mobile), axe (a11y).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| ADT-001 | integration | **Given** an org member with a custom role **when** the role is saved with any `platform.*` key, or `can()` is asked for one **then** the save is rejected and `can()` returns false for every org role. **Given** an operator **when** an org invite is sent to the operator's email **then** the operator becomes a normal user only, with no operator rights. | ADM-001 |
| ADT-002 | integration | **Given** an operator with the right email code **when** the authenticator code is missing or wrong **then** no session is created. **When** 5 attempts fail **then** sign-in is locked 15 minutes. **When** a session is 8 hours old **then** the next request fails. **Given** the console UI **then** no screen can create an operator. | ADM-002 |
| ADT-003 | integration | **Given** a tenant session **when** it calls `admin.org.get` **then** `FORBIDDEN` and one platform audit row. **Given** an operator session **when** it calls `rental.reserve` **then** `FORBIDDEN` and one audit row. | ADM-003 |
| ADT-004 | integration | **Given** the migrated database **when** role attributes are read **then** `platform_ops` has `rolbypassrls = false` and `rolsuper = false`, `app_user` has `rolbypassrls = false`, and `platform_ops` has no privilege on any table with an `org_id` outside the named `platform` tables (generated from `information_schema`). | ADM-004 |
| ADT-005 | integration | **Given** 3 orgs **when** an operator searches by org ref, name and owner email **then** each query returns exactly the listed fields, demo orgs are labelled, and one audit row per search or view exists. | ADM-005 |
| ADT-006 | integration | **Given** an org with 240 assets, 3 customers, 5 rentals and 2 serials **when** `admin.org.get` is called **then** the response has the usage counts and an "as of" time and contains none of: customer names, contacts, serials, asset tags, rental terms, amounts, evidence. **Given** a demo org **then** it is excluded from totals. **Then** the asset, user and storage numbers equal the SUB usage view. | ADM-006 |
| ADT-007 | integration | **Given** 2 orgs and a spy on SQL **when** the rollup worker runs **then** each org's rows are written inside its own transaction with `SET LOCAL app.org_id`, and no statement reads a tenant table without a bound org. **Given** the worker fails halfway **then** the org rows already written are correct and the others show the old "as of" time. | ADM-007 |
| ADT-008 | integration | **Given** an operator on ADM-S04 **when** "Extend trial" is applied without a reason **then** `VALIDATION_FAILED`. **Given** a valid reason **then** exactly one `platformTrial.extend` command (key `platform.billing.manage`) is sent and SUB's result shown. **Given** SUB refuses (`TRIAL_EXTENSION_LIMIT`) **then** that code is shown and neither the platform audit nor the tenant history has a row. **Then** the command registry has no `admin.org.setPlanState`, `extendTrial`, `grantComplimentary` or `clearComplimentary`, and this spec's module contains no price, limit or day-count rule (grep). (amended 2026-12-01, integration) | ADM-008 |
| ADT-009 | integration | **Given** an operator suspends an org, and separately sets a plan through SUB-S11 (amended 2026-12-01, integration) **when** the transaction commits **then** one platform audit row has before and after values, and the owner's history (`class admin`, actor kind `operator`) shows "Gearlivo" with the reason. **Given** the history write fails **then** the plan change is rolled back. | ADM-009 |
| ADT-010 | integration | **Given** an org in `custody_safe` and separately `suspended` (amended 2026-12-01, integration: was `read_only`, D-3), with a rental out **when** the staff records a return, a payment, a deposit release and an export **then** all succeed. **When** staff creates a rental, an asset, an invite or an import **then** each fails with the plan or `ORG_SUSPENDED` error. **Given** any operator command **then** no tenant row is deleted. | ADM-010, ADM-012 |
| ADT-011 | integration | **Given** an operator flags an org **when** staff use the org **then** nothing changes. **Given** a non-operator **when** the flag is read through any tenant route or sync **then** it is not returned. | ADM-011 |
| ADT-012 | integration | **Given** a suspended org **when** each blocked and each allowed action in ADM-012 is tried **then** the blocked ones return `ORG_SUSPENDED` and the allowed ones succeed. **Given** an outbound notice job for that org **then** it is suppressed, but a sign-in code is sent. | ADM-012 |
| ADT-013 | integration | **Given** a suspend or lift **when** it commits **then** exactly one notice (`org_suspended` or `org_unsuspended`) is queued to the owner, with the reason category, the support contact and no free text. **Given** a rollback **then** no notice is queued. | ADM-013 |
| ADT-014 | unit | **Given** a table of (lifecycle state, abuse state) × action **when** the effective rule is computed **then** an action is allowed only when both allow it, and a lifted suspension on a `custody_safe` org leaves it `custody_safe` (amended 2026-12-01, integration). **Given** a suspended org **when** `subscriptionPayment.record` is applied **then** the abuse state stays `suspended`, and no row stores `suspended` as a lifecycle state or `custody_safe_reason`. | ADM-014 |
| ADT-015 | integration | **Given** an owner **when** a grant is created with an unverified sign-in (older than 10 minutes) **then** it is refused. **Given** durations 1h, 4h, 24h and 72h **then** each is accepted; 96h returns `VALIDATION_FAILED`. **Given** an operations user **then** `FORBIDDEN`. The row stores granter, time, scope, purpose. | ADM-015 |
| ADT-016 | integration | **Given** an active grant **when** a second is created **then** `GRANT_ALREADY_ACTIVE`. **When** an update or extend is attempted by SQL as `app_user` **then** it fails. **Given** org B's session **when** it reads org A's grants **then** zero rows and `NOT_FOUND` by id. | ADM-016 |
| ADT-017 | integration | **Given** an open support session **when** the owner revokes **then** the session's next request fails with `SUPPORT_GRANT_EXPIRED` within 5 seconds, and the end is logged. | ADM-017 |
| ADT-018 | integration | **Given** no grant **when** `admin.supportSession.open` is called **then** `SUPPORT_GRANT_REQUIRED`. **Given** an expired grant **then** `SUPPORT_GRANT_EXPIRED`. **Given** a session open at 23:59:58 of a grant ending at midnight **when** it makes a request at 00:00:03 **then** it fails. | ADM-018 |
| ADT-019 | integration | **Given** a support session in org A **when** a request runs **then** the DB session user is `app_user`, `app.org_id` equals A, and the SQL log shows no other role. **When** the request asks for org B's asset by id **then** zero rows (RLS). **Given** a code search for a `platform_ops` connection used by the tenant request path **then** none exists. | ADM-019, ADM-004 |
| ADT-020 | unit | **Given** the full permission registry in `packages/domain` **when** `can(support, key, scope)` is evaluated for every key and both scopes **then** only the allowlist keys return true, and no key whose name matches money, custody, approval, member, settings, policy, grant, session, link, notice, export or delete is allowed. **Given** a new key is added without an allowlist decision **then** it is denied and the test still passes. **Given** `import_assist` **then** no `pricePolicy.*` key is allowed (ADM-046; amended 2026-12-01, founder-accepted). | ADM-020, ADM-046 |
| ADT-021 | integration | **Given** a support session reading a customer list, a recipient and a contract **when** responses are inspected **then** email, phone and address are masked and evidence and contract documents return `SUPPORT_SCOPE_DENIED`. | ADM-021 |
| ADT-022 | integration | **Given** a support actor **when** it requests a sync token, or connects from a mobile client **then** it is refused. **Given** a 6-hour grant **when** a session is opened **then** it ends after 4 hours; **given** 30 idle minutes **then** it ends. | ADM-022 |
| ADT-023 | integration | **Given** a support session **when** it reads a list, reads one record and commits an import **then** three `support_access_log` rows exist with selector and count, record id, and command and record. **Given** the log insert is forced to fail **then** the read or write returns an error and the import did not commit. | ADM-023 |
| ADT-024 | integration | **Given** the log table **when** `UPDATE` or `DELETE` runs as `app_user`, `platform_ops` or the API role **then** it fails. **Given** org A's owner **when** the log is read **then** exactly A's rows. **Given** an operations user **then** `FORBIDDEN`. | ADM-024 |
| ADT-025 | integration | **Given** a support actor commits an import **when** `command_log`, the audit log and history are read **then** each has the entry with actor type `support`, grant id, and the display "Gearlivo support" plus the operator's display name. | ADM-025 |
| ADT-026 | e2e-web | **Given** an owner and an active grant **when** any screen is open (web and mobile) **then** the `SupportSessionBar` shows the expiry and Revoke. **When** the first support request arrives **then** one `support_session_opened` notice is queued. **When** the grant ends **then** one `support_session_summary` with the counts is queued. | ADM-026 |
| ADT-027 | integration | **Given** an active grant **when** a session is opened by the runbook script **then** it succeeds and the script writes the end-of-session record on close. **Given** the console UI **then** no "Open support session" control exists in v1 (the test is replaced in v1.x). | ADM-027 |
| ADT-028 | review | **Given** `RB-ADM-01` **when** reviewed **then** it states the grant precondition, the steps, the end record, "no database shell on tenant tables" and "never edit money, custody or state". Verified by review of the runbook before Approved. | ADM-028 |
| ADT-029 | integration | **Given** an operator **when** `admin.serviceOrder.create` is sent with an unknown purchase ref **then** `NOT_FOUND`. **Given** a valid ref, kind and size band **then** an order in `ordered` exists, visible to the org's owner and operations users only. **When** a custom kind is sent **then** `VALIDATION_FAILED`. | ADM-029 |
| ADT-030 | unit | **Given** the transition table **when** every (from, to) pair is evaluated **then** only the allowed ones pass and the rest give `INVALID_TRANSITION`; a `completed` or `cancelled` order accepts no change. | ADM-030 |
| ADT-031 | integration | **Given** an order **when** `setDeliverable` is sent with a note instead of a reference **then** `VALIDATION_FAILED`. **Given** an import id from another org **then** `NOT_FOUND`. **Given** a valid reference **then** the deliverable is `done` with the reference and counts. **Given** `labels_bound` pending **then** the order can still complete. | ADM-031 |
| ADT-032 | integration | **Given** an open order **when** the owner calls `import.upload` **then** `inputs_received` becomes `done` with the import id. **Given** a support session with `read_only` **when** `import.commit` is sent **then** `SUPPORT_SCOPE_DENIED`; with `import_assist` it succeeds. | ADM-032 |
| ADT-033 | integration | **Given** a new order **then** `delivery_mode` is `async`. **When** the operator records `screen_share` **then** it is stored with the time. **Then** the schema, API routes and permission keys contain no call, meeting or calendar name. | ADM-033 |
| ADT-034 | unit | **Given** an order entering `in_progress` on Thu 30 Oct with a holiday on Mon 3 Nov **when** the target date is computed **then** it is Fri 7 Nov (org calendar, WSP-022). **Given** the date passes **then** the late flag shows for the operator; **given** `awaiting_owner` **then** no late flag. **Then** no notice is queued. | ADM-034 |
| ADT-035 | integration | **Given** an order with a required deliverable pending **when** `requestReview` is sent **then** `VALIDATION_FAILED` listing it. **Given** all done **then** the summary holds the counts from the import records. **When** the owner requests changes with `wrong_models` **then** the state is `in_progress`. **When** the owner confirms **then** `completed`. **Then** neither party has a text field. | ADM-035 |
| ADT-036 | e2e-web | **Given** the help centre **when** an `en-IN` article is opened in `hi-IN` with no reviewed translation **then** English shows with the banner. **Given** an article **then** it has id, title, topic, locales and last-reviewed date, and no comment or rating control. | ADM-036 |
| ADT-037 | unit | **Given** the help registry **when** an id points to a missing article, or an article has no registered purpose **then** the build fails. **Given** a device offline **when** a `HelpLink` is shown **then** it is disabled with "Needs connection". | ADM-037 |
| ADT-038 | e2e-mobile | **Given** S10 **when** Call or WhatsApp is tapped **then** the OS app opens with the configured number, and the network log shows no request to Gearlivo from that tap. | ADM-038 |
| ADT-039 | unit | **Given** a device with 7 recent errors and 4 unsynced commands **when** diagnostics are composed **then** the text has the listed fields, the last 5 errors, is at most 1 KB, and a canary name, email, phone and serial in local data do not appear. | ADM-039 |
| ADT-040 | unit | **Given** the command registry, routes, table names, permission keys and copy keys **when** the scan runs **then** none matches the banned words except the reviewed allowlist, and adding `support.ticket.create` fails CI. | ADM-040 |
| ADT-041 | integration | **Given** an org with `priority_support` **when** S10 and S02 render **then** the target and the badge show; **given** no flag **then** neither shows. **Then** no other behaviour differs (the same command paths and limits). | ADM-041 |
| ADT-042 | e2e-web | **Given** S10 and the help centre **then** both link to the configured status page URL, and the app embeds no script from it. | ADM-042 |
| ADT-043 | integration | **Given** 31 active orgs **when** maintenance is announced for less than 48 hours ahead without the urgent flag **then** `VALIDATION_FAILED`. **Given** a valid one with area `mobile_sync` **then** `platform_maintenance` notices are queued to OPS-027's recipients in the 31 orgs, with fixed text and no free text, and no notice of type `maintenance_planned` exists in the catalogue (amended 2026-12-01, integration). | ADM-043 |
| ADT-044 | integration | **Given** org A and org B **when** org A's owner calls `supportAccessLog.list`, `serviceOrder.get` and `supportGrant.list` with B's ids **then** `404 NOT_FOUND` and no B data. **Given** a support session for A **when** it reads B's records by id or through search **then** zero rows. | ADM-016, ADM-019, ADM-024, ADM-029 |
| ADT-045 | integration | **Given** a revoked permission (the owner is demoted to operations) with a queued `supportGrant.create` **when** it is sent **then** `FORBIDDEN` and an audit row. | ADM-015 |
| ADT-046 | a11y | **Given** S01…S13 (amended 2026-12-01, integration) and the `SupportSessionBar` **when** axe runs and text is scaled to 200% **then** no violations and no clipped text; the bar announces at 10 and 1 minutes; state is shown by icon and text. | ADM-026, ADM-036 |
| ADT-047 | e2e-web | **Given** the UI states in §6.4 **when** each is forced (loading, empty, filtered, error, disabled with reason, offline) **then** the copy key or behaviour in the matrix appears for S02, S03, S06, S07, S08, S09, S10 and S13. | ADM-005, ADM-015, ADM-029, ADM-038, ADM-045 |
| ADT-048 | integration | (amended 2026-12-01, integration) **Given** one org that is `custody_safe` and `suspended` **when** `rental.reserve` is sent **then** `ORG_SUSPENDED`. **Given** the suspension is lifted **then** `rental.reserve` returns `PLAN_RESTRICTED` and `demo.create` (not on SUB's list) returns `ORG_LIFECYCLE_BLOCKED`. **Given** a `closed` org **then** `rental.reserve` returns `ORG_LIFECYCLE_BLOCKED`. **Given** each of the three states **when** a return, a payment and a deposit release are recorded **then** each succeeds. Every rejection carries exactly one code. | ADM-044 |
| ADT-049 | e2e-web | (amended 2026-12-01, integration) **Given** an operator with `platform.kitOrder.manage` and an order in `paid` **when** S13 sets `printing`, allocates codes and downloads the print file, then sets `dispatched` with courier and tracking number **then** each MKT command is sent once, the next-status control offers only MKT-032's next status, and no free-text or assignee field exists. **Given** an operator session without the key **when** `labelKitOrder.list` is called **then** `FORBIDDEN` and one audit row. | ADM-045 |
| ADT-050 | unit | (amended 2026-12-01, integration) **Given** the operator key table in `packages/domain` **when** it is read **then** it contains `platform.billing.manage`, `platform.kitOrder.manage` and `platform.breach.notify`, `platform.org.manage` guards only flag and suspend commands, and no org role can hold any of them. | ADM-001, ADM-045 |
| ADT-051 | integration | **Given** an active `import_assist` grant and an org whose setting "Operations can set rates" is on **when** the support actor sends `pricePolicy.create` or `pricePolicy.supersede` **then** `SUPPORT_SCOPE_DENIED` and no policy changes; **given** the same grant **then** `import.commit` still succeeds. **Given** `can(support, "pricePolicy.create", import_assist)` **then** false. **Given** the deliverable ids and the order summary **then** none contains rates. (amended 2026-12-01, founder-accepted) | ADM-046 |

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| ADM-OQ-01 | Concierge onboarding format (D-7): async only, or screen-share on request | **Async by default**; screen-share only if the owner asks, recorded on the order (ADM-033). PRD §7.2 says no calls | Decided (D-7, H-31) (amended 2026-12-01, integration) |
| ADM-OQ-02 | Operator second factor: TOTP, or email code only like tenants | TOTP on top of the email code (ADM-002). The operator can see every org's metadata and can open support sessions, so email alone is too weak. Better Auth's two-factor plugin supports TOTP | |
| ADM-OQ-03 | Grant durations: 1h, 4h, 24h (default), 72h (max) | As written. A Setup Pack may need two grants over a week; the owner makes each one | |
| ADM-OQ-04 | Does `read_only` include money amounts (rental balances, ledger)? | **No** in v1: the scope excludes finance reads. Add a `finance_read` scope if debugging needs it. Contact values and evidence stay hidden | |
| ADM-OQ-05 | Should `import_assist` also allow price policy creation, so "models and rates" in the Setup Pack can be done by support? | **No** in v1. Rates are the owner's job (setup checklist `set_rates`, with a help article). Revisit after the first 3 packs | Decided (founder, 2026-12-01): no; `import_assist` never sets rates (ADM-046, queue #64) |
| ADM-OQ-06 | Should an abuse flag be visible to the owner? | **No**, flags are internal. A suspension is visible and explained (ADM-013). Legal check with LGL | |
| ADM-OQ-07 | BIZ-35 includes a monthly automated data-health report (duplicate serials, overdue with no action, stale repairs). Build it? | **Not in this spec** (priority support is a flag only, by instruction). If built, it is a read-only view in home-and-reports or insights-and-analytics, never an email thread, after 10 orgs | |
| ADM-OQ-08 | Does an order auto-complete if the owner never confirms? | **Yes**, 7 days after `review`, with the summary emailed once. Otherwise orders stay open forever | |
| ADM-OQ-09 | Should the owner see operator metadata views (lookups, org detail views)? | **No**, they are platform-side only and logged in `platform.admin_audit`; disclosed in the privacy notice (LGL). Plan, trial and suspension changes are visible (ADM-009) | |
| ADM-OQ-10 | Who answers the support number and when? Numbers, hours and the standard response target | A business number outside the founder's personal number; Mon to Sat 10:00 to 18:00 IST; standard "best effort within one business day"; priority 4 business hours. The founder confirms (launch-scope D-3, G1) | |
| ADM-OQ-11 | Hindi help articles at launch: all, or only the 9 launch articles | Nine launch articles in English and human-reviewed Hindi (import, labels, handover, return, deposit, invite staff, support access, what support can see, export). Others English first | |
| ADM-OQ-12 | Which hosted status-page service | Decided in OPS; this spec only needs a URL in configuration | |
| ADM-OQ-13 | Refund path when a service order is cancelled after work started | SUB owns refunds. The order records `cancel_reason` `refunded` or `owner_request`; no money logic here | |
| ADM-OQ-14 | Org ref format and visibility | `ORG-` plus 4 characters from an alphabet without look-alikes, shown in Settings and in diagnostics. Not secret; knowing it gives no access | |
| ADM-OQ-16 | (amended 2026-12-01, integration) Who is in the loop when the operator opens the legal-request archive grant (ADM legal-request procedure, LGL-038)? ADR-0019 §5 leaves this as its review question for the founder | **Option (c):** no operator archive access in v1. Legal requests are answered only from the org's own export; revisit when a second operator joins (ADR-0019, accepted 2026-12-01). A legal request about a live org always goes to its owner. No archive grant, `legal_request` grant kind or `archive_read` scope is built in v1, and no ADM requirement builds one | Decided (founder, 2026-12-01): option (c) |
| ADM-OQ-15 | (amended 2026-12-01, integration) One operator key for plan, trial and complimentary changes (`platform.billing.manage`), with `platform.org.manage` for flag and suspend only? | **Yes**, as SUB-OQ-24; the console hosts SUB-S11 (ADM-008). Founder to confirm (queue #86) | Decided (founder, 2026-12-01): proposed default (as SUB-OQ-24, queue #86) |

### 8.1 ADR-0019 (filed)

The sketch that stood here is now filed as [ADR-0019: Platform operator access and cross-tenant platform data](../../architecture/adr/0019-platform-operator-access.md) (Accepted, founder, 2026-12-01). The ADR is the only source; read its options, decision and founder review question there. ADM-OQ-16 tracks the legal-request archive grant. (amended 2026-12-01, review: sketch collapsed to a link so the two cannot diverge)

## 9. Traceability

All 46 requirements (ADM-001…046) are proven by at least one test (ADT-001…051; ADM-046 by ADT-051 and ADT-020); ADM-028 is *verified by review* of the runbook (ADT-028). ADM-044 is proven by ADT-048, ADM-045 by ADT-049 and ADT-050. Every test proves at least one requirement. Every screen (ADM-S01…S13) appears in §6.3 (coverage line and rows), §6.4, §6.6 (as "each screen ADM-S01…S13"), §6.7 and §6.8.

Counts (amended 2026-12-01, integration): 45 requirements (43 `v1`, 2 `v1.x`: ADM-041 and ADM-043; screen S12 and the console "Open support session" button of ADM-027 are also v1.x), 50 tests, 13 screens, 15 open questions, 24 commands and reads (four plan wrappers retired, `labelKitOrder.list` added), 5 error codes, 13 permission keys (4 for owners, 9 operator-only, of which `platform.billing.manage`, `platform.kitOrder.manage` and `platform.breach.notify` belong to SUB, MKT and LGL commands), 4 notice types (`maintenance_planned` withdrawn).
