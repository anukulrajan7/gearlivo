# Notifications (system notices) — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28 · amended 2026-10-29 (Wave 7 integration: two product sending subdomains from [platform-operations-and-trust](../platform-operations-and-trust/spec.md) OPS-036 (NTF-016, NTF-021); the custom sender domain BIZ-33 as a v1.x note; the retention schedule of [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A, conflicts C3 and C13 (NTF-044, NTF-OQ-06, NTF-OQ-07)). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new test NTT-059. No new requirement ID.
- **Amended (integration):** 2026-12-01, Appendix A intro aligned to D-4 / H-33 (English and Hindi at launch, seven languages for v1.x; NTF-011, NTF-012 and NTT-058 now use an "enabled set" of locales, `en-IN` + `hi-IN` at launch, see NTF-OQ-14); queue #87, #91, #93, #105: a **platform notice** class for the Wave 7 notice types of SUB, LGL, ADM, OPS, REL and MKT (§4.10, NTF-051..056, Appendix A.2): sent from "Gearlivo", typed fields only, no opt-out, no quiet hours, outbound only; recipient kinds including non-member addresses (privacy requester, label-kit buyer); one `kit_order_status` type; bounce and complaint counters and the hold-for-review that OPS-037 needs (NTF-055); BIZ-33 claimed as a v1.x note. Amended NTF-016, NTF-038, NTF-041. New tests NTT-060..066, open questions NTF-OQ-11..13. Changed text is marked "(amended 2026-12-01, integration)". Status stays Draft.
- **Amended (integration):** 2026-12-01, founder decisions (NTF-OQ-11…14 accepted as proposed; queue #121 and EXN-OQ-11): new NTF-057 and NTT-067 fix which notice types are sent in v1 (the six launch-scope §7.1 emails plus `contact_changed`; `action_status_changed` and `handover_acknowledged` only record their event until v1.x). The enabled locale set stays `en-IN` + `hi-IN`. Status stays Draft.
- **PRD IDs owned:** COM-01, COM-02, COM-03, COM-04, BIZ-33 (custom sender domain; P2, a v1.x note in §2 only, adopted 2026-10-30 under D-13, H-31; its requirements come with a later spec change) (amended 2026-12-01, integration)
- **PRD IDs contributed:** GP-034 (the three rental notices), CUS-03 (send-time contact rule, `contact_changed`), COM-05..07 (P1; mention only: the design is channel-ready, nothing is built), FND-06 (audit events), §9.2 tenant isolation
- **§5.2 scenarios tested:** #12 (contact amended mid-rental, notice side; the main test is in [customers](../customers/spec.md), CUT-021) and #6 (replacement dispatched, faulty unit not collected, notice side: a notice says nothing unverified; the main test is in [service-and-replacement](../service-and-replacement/spec.md))
- **Research:** [`docs/research/notifications.md`](../../research/notifications.md), non-overlap verdict RESHAPE (recorded; the shape below is the reshaped one)
- **ADRs:** [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) with its 2026-10-28 amendment (Proposed) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [customers](../customers/spec.md), [secure-links](../secure-links/spec.md)
- **Platforms:**
  - Web admin: full (delivery log, preferences, sender settings).
  - Mobile: read-only notice list on a rental, action or customer.
  - External link page: one opt-out page (`preference_opt_out`).
- **Prefixes:** requirements `NTF-` · tests `NTT-` · screens `NTF-S` · open questions `NTF-OQ-` · copy namespace `ntf.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md) §11 (notices), §14 (languages). Do not invent new enum values; proposals are in [§5.z](#5z-cross-spec-asks). This spec is **outbound only**. It is a delivery log, not a conversation ([guardrails §2](../../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).

## 1. Job to be done

A customer's accounts person gets an email when their rental is reserved, when a device is handed over or returned, when a return is due soon, and when it is overdue. Each email is in the language that person prefers, says only what the system has verified, and comes from the rental business's name.

The operator at the rental business wants to see, for any rental, what was sent, to whom and whether it arrived. When one bounces, the operator wants to know the same morning, fix the contact, retry once or twice, and otherwise phone the customer. Today this is someone typing reminders in WhatsApp and Gmail, with no record of what was sent.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Outbound system email through Resend: fixed notice types, tied to a rental, action, contact or sign-in | Any inbound email, reply handling, shared mailbox, email-to-request intake → **banned** ([guardrails §2.1](../../product/scope-and-guardrails.md#21-banned-never-build-even-small)) |
| Notice catalogue (Appendix A): trigger, recipient, opt-out, locales, send-by | Two-way conversations on a rental, asset or action → `rental-messaging` (MSG, COM-08, IP-gated, H-23) |
| Transactional outbox → planner → send → webhook → delivery log (ADR-0010) | Scheduled reminders beyond the two fixed return notices (pickup, invoice due, vendor delay); configurable timing; throttles → `reminders-and-channels` (RCH, COM-05) |
| Recipient resolved at send time; locale chain; human-translated versioned templates (H-24) | A template editor → COM-06 is **reshaped** to branding fields only (H-16); any later template change is a code release |
| Delivery log per rental, action and customer, plus an org-wide log; manual retry with a cap; Home exception | WhatsApp, SMS, voice → `reminders-and-channels` (COM-07, consent + DLT) and `ai-voice-receptionist` (AVR). This spec only keeps the design channel-ready |
| Contact notice preferences and opt-out (staff command and one link page) | Storing the preference fields on the contact → [customers](../customers/spec.md) (CUR-028). This spec owns the commands and the honouring |
| Org sender identity: display name, reply-to, footer address line, support phone | The org name and business contact email themselves → [workspace-and-team](../workspace-and-team/spec.md) (WSP-020) |
| Two product sending subdomains: one for sign-in codes and invites, one for tenant notices (NTF-016, OPS-036; Wave 7) | DNS records, DMARC ramp and deliverability alerts → [platform-operations-and-trust](../platform-operations-and-trust/spec.md) (OPS-036, OPS-037) |
| *v1.x note, not buildable (Wave 7):* custom sender domain per organization (BIZ-33, the L2d add-on of business-model §1.2): notices from an operator-verified domain with its own SPF and DKIM, falling back to the shared notice subdomain while unverified | Outbound transactional only. **No inbound mail, no MX, no reply processing, no template editing** ([guardrails §2.1](../../product/scope-and-guardrails.md)). Needs a spec change with its own requirements and tests before any build |
| *Platform notices* (amended 2026-12-01, integration): Gearlivo's own account, billing, legal, support, status and order notices (Appendix A.2), sent from "Gearlivo" through the same outbox, planner, send and webhook path | Their triggers and typed fields → the owning specs (plans-and-subscription, privacy-terms-and-data-lifecycle, platform-admin-and-support, platform-operations-and-trust, mobile-release-and-versioning, marketing-site-and-free-tools). Lead and marketing email → a marketing sender outside this pipeline (MKT-030). Replies → **never processed** |
| A staff bell, inbox, unread count, push notification | **Never** ([app-shell](../app-shell/spec.md) SHL-016). Home shows one exception row |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | A notice belongs to one subject: a rental, an action, a customer contact, a link, a team invite or a sign-in. The last three (`otp`, `member_invite`, `link_issued`) are system emails that other specs require ([guardrails §2.2](../../product/scope-and-guardrails.md#22-allowed-with-these-exact-limits)); they have no body text anyone can write, no thread and no log screen beyond a delivery row on the owning record. |
| Can people send free-form messages to each other here? | No. There is no compose box, no free-text field in any template, and no reply path. Replies go to the business's own address outside Gearlivo and are never read (NTF-021). |
| Would this look at home in a generic project or helpdesk tool? | A delivery log looks like any email provider dashboard. It is kept rental-bound: every row links to its rental, action or contact, rows cannot be created by a person, and there is no read state. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "Let the operator add a personal line to a notice" | Typed fields only (NTF-004). A person-written line would be a message. |
| A template editor (COM-06) | Branding fields only: display name, reply-to, footer address line, support phone (NTF-039, NTF-040). |
| "Show whether the customer opened it" | Open and click tracking is off (NTF-016). Delivery status is the only outcome shown (NTF-027, NTF-028). A read receipt would drift toward chat. |
| An inbox of bounces and replies | Bounces are a status on the notice, and a Home exception row. Replies never reach Gearlivo (NTF-021). |
| A bell with unread notices for staff | None (NTF-045). Staff alerts are Home exception rows derived from state. |
| Two-way WhatsApp "status sync" (COM-08) | Not here. It belongs to `rental-messaging`, behind the IP gate. This spec adds no hook for it other than the channel column (NTF-037). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `notice.read`, `notice.retry`, `notificationPreference.manage`, `orgContact.manage` | Compose or edit a notice; read replies; see opens or clicks |
| `operations` | `notice.read`, `notice.retry`, `notificationPreference.manage` | Change the sender identity (`orgContact.manage`) |
| `warehouse` | none | See the log or any notice address (no `notice.read`) |
| `technician` | none | Same as warehouse |
| Recipient / billing contact (external, link) | `preference.optOut` through a `preference_opt_out` link | Anything else |

All default permissions are in the [Appendix A matrix](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); the keys this spec adds are in [§5.x](#5x-registry-additions-for-the-integrator). A hidden button is not a permission check (CMD-008).

## 4. Requirements (EARS)

### 4.1 Events, outbox and planning

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-001 | When a business transaction commits an event that has a notice (Appendix A), the system shall have written the outbox row in that same transaction. If the transaction rolls back, then no outbox row, notice, attempt or email shall exist. | event | COM-01, §5.1 #7 | v1 |
| NTF-002 | The system shall have a planner turn each outbox event into zero or more notices, one per recipient kind, keyed by `(event_id, recipient_kind)`. A duplicate relay of the same event shall create no second notice, and a worker crash mid-plan shall resume without a duplicate. | ubiquitous | COM-01, ADR-0010 | v1 |
| NTF-003 | The system shall allow only the notice types in Appendix A and Appendix A.2 (amended 2026-12-01, integration) (`notice.type`, code-defined in `packages/contracts`). The build shall fail for an unregistered type, or for a type with no `en-IN` template. No user, role or setting can add, remove or rename a type. | ubiquitous | COM-01, COM-06 | v1 |
| NTF-004 | The system shall build every notice from typed fields declared per type (reference, dates, device model, last four serial characters, status label code, names of people already on the record). No template shall accept free text, and no observation note, reason note or AI output shall ever be placed in a notice. | ubiquitous | COM-01, §2.1 | v1 |
| NTF-005 | When the time-based scan runs (hourly, idempotent), the system shall create `return_due_soon` once per line at 09:00 org time on the working day before the line's end date, and `return_overdue` at 09:00 org time on the first working day after it and every 2 working days after that, at most 3 times, for lines not returned. Working days come from the org calendar (WSP-022). A re-run or a second worker shall create no duplicate (unique per org, type, line, occurrence). | event | COM-01, COM-05 | v1 |
| NTF-006 | Before every send, the system shall re-check the fact each type claims against current data (Appendix A, "Still true if"). If the fact is no longer true, then it shall not send, and shall record `suppressed` with reason `fact_changed`. A notice shall never state a step as done before the owning spec's verified state. | unwanted | COM-01, §5.2 #6 | v1 |

### 4.2 Recipient, language and content

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-007 | The system shall store on each notice a recipient reference (billing contact, recipient, member, vendor contact or link), never an address. At send time it shall resolve the address from the active verified contact version (CUR-020) and record the address used on the attempt. | ubiquitous | COM-02, CUS-03 | v1 |
| NTF-008 | If no active verified version exists, or the recipient is inactive, then the system shall not send, shall record `suppressed` with reason `no_verified_contact` or `recipient_inactive`, and shall show "No verified contact" on the notice. It shall not retry automatically. | unwanted | CUS-03, COM-04 | v1 |
| NTF-009 | When a contact version replaces a different earlier email (CUR-022), the system shall send one `contact_changed` notice to the **previous** address, which the event carries as an explicit snapshot. The notice shall hold the customer name and the date, and nothing else. It shall ignore preferences and opt-outs. | event | CUS-03, §9.4 | v1 |
| NTF-010 | While a contact change is only proposed, the system shall keep sending to the active verified version (CUR-019). If the active version changes between queue and send, then the system shall send to the new one. A notice already sent shall never be rewritten or re-sent to the new address. | state | CUS-03, §5.2 #12 | v1 |
| NTF-011 | The system shall render each notice in this order of locale: the contact's `preferred_locale` (for members: their profile language) → the org default locale → `en-IN`. Locale values are only the seven in vocabulary §14, and a notice renders only in a locale of the **enabled set**: `en-IN` and `hi-IN` at launch (H-33 #3; D-4, H-31), the other five from v1.x (H-24 goal kept). A preferred locale outside the enabled set falls through to the next step of this order. A change of locale shall change no stored data. (amended 2026-12-01, integration) | ubiquitous | COM-02, H-24 | v1 |
| NTF-012 | The system shall render notices only from templates that are human-translated, versioned per `(type, locale)` and marked `approved` in the repo. The system shall never machine-translate notice text. A release shall fail if any Appendix A (org-scope) type lacks an `approved` template in any locale of the enabled set (NTF-011), or if any Appendix A.2 platform type lacks an `approved` `en-IN` template; platform types need no other locale (NTF-056). (amended 2026-12-01, integration: was "any of the seven locales"; `hi-IN` in the gate follows NTF-OQ-14) Each attempt shall record the template version used. | ubiquitous | COM-01, H-24 | v1 |
| NTF-013 | If the template for the wanted locale is missing or not approved at send time, then the system shall render the `en-IN` template, record `locale_requested`, `locale_used` and reason `template_missing` on the attempt, show "Sent in English (fallback)" in the notice detail, and raise an operational alert. | unwanted | H-24 | v1.x |
| NTF-014 | The system shall format dates from the stored calendar date in the **org timezone**, with Latin digits and the locale's month names. It shall format any amount with Latin digits and `en-IN` grouping, and shall show serials as the last four characters only. | ubiquitous | H-24, guardrails §5 | v1 |
| NTF-015 | The system shall wrap every notice in one fixed layout: org display name, the typed content, the org footer address line and support phone, and the line "Replies go to {replyTo}. Gearlivo does not read replies." Notices shall never contain a call to reply to Gearlivo. | ubiquitous | COM-02, COM-06 | v1 |

### 4.3 Sending

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-016 | When an attempt is sent, the system shall call Resend with the idempotency key `{notice_id}:{attempt_no}`, From `<org display name> via Gearlivo` on one of two verified sending subdomains of the product domain (OPS-036): the **sign-in** subdomain (placeholder `login-mail`) for `otp` and invite mail, and the **notice** subdomain (placeholder `notice-mail`) for every other notice type, so sign-in mail keeps its own reputation. Each subdomain has SPF, DKIM and DMARC as OPS-036 and ADR-0010 set. Reply-To is the org reply-to address, and open and click tracking are switched off. The subdomain is chosen by notice type in code, never by the organization. (amended 2026-10-29, Wave 7) A platform notice (NTF-051) uses From "Gearlivo" on the notice subdomain and no org reply-to (amended 2026-12-01, integration). | event | COM-01, ADR-0010 | v1 |
| NTF-017 | If Resend answers with a network error, `429` or `5xx`, then the system shall keep the attempt `queued` and retry with exponential backoff and jitter, at most 5 times and never past the type's send-by time (Appendix A). After that it shall mark the attempt `failed` with reason `provider_unavailable` or `expired_unsent`. | unwanted | COM-04, ADR-0010 | v1 |
| NTF-018 | While Resend is unavailable, the system shall keep notices queued, and shall expose the count of queued notices and the age of the oldest. When the oldest is over 15 minutes, the log shall show a banner. When the provider recovers, it shall send the backlog in creation order with no duplicate. | state | COM-04, ADR-0010 | v1 |
| NTF-019 | The system shall send `otp` in a priority lane, never delay it for quiet hours or backlog order, and never send it after its validity ends (10 minutes). A late `otp` shall become `failed` with reason `expired_unsent`. | ubiquitous | COM-01, §9.4 | v1 |
| NTF-020 | The system shall treat each token, link URL and one-time code as a secret field: encrypted in the outbox payload with the application key, redacted once Resend accepts the email or the notice reaches a terminal failure, and never written to any application log, trace, audit entry, webhook record or preview. The log shall show "link hidden" in place of any secret. | ubiquitous | LNK-009, §9.4 | v1 |
| NTF-021 | The system shall have no inbound email path: no MX on either sending subdomain (amended 2026-10-29, Wave 7), no subscription to `email.received`, and no parsing of any reply. A webhook event of that kind shall be dropped unread. The reply-to shall always be an address outside Gearlivo. | ubiquitous | guardrails §2.1 | v1 |

### 4.4 Webhooks and the delivery log

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-022 | When a Resend webhook arrives, the system shall verify the Svix signature (`svix-id`, `svix-timestamp`, `svix-signature`) against the **raw** body with the endpoint secret before reading it. If verification fails or the timestamp is outside tolerance, then it shall respond `400`, change nothing, and log no body. | event | COM-03, ADR-0010 | v1 |
| NTF-023 | The system shall record each verified event once, unique on `svix-id`. A duplicate shall return `2xx` and change nothing. An unknown event type shall be stored and ignored with `2xx`. An event whose provider message id matches no attempt shall return `2xx` and raise an orphan metric. The org shall be taken from the matched attempt, never from the payload. | event | COM-03, ADR-0010 | v1 |
| NTF-024 | The system shall map events to `delivery_attempt.status` per Appendix B and shall apply them by precedence, not arrival order: `queued` < `sent` < `delivered`, and `bounced` or `failed` are terminal. A late `sent` after `delivered` shall change nothing; a `delivered` after `bounced` shall be stored in the event history but shall not change the status. | event | COM-03, ADR-0010 | v1 |
| NTF-025 | When an attempt becomes `bounced`, the system shall mark that address undeliverable for the org, show the notice as bounced, and raise a Home exception (NTF-032). The mark shall clear when the active verified address for that contact changes to a different one. | event | COM-03, COM-04 | v1 |
| NTF-026 | When a complaint event arrives for a delivered notice, the system shall keep the status `delivered`, flag the notice "Reported as spam", and opt that contact out of every optional notice type with source `provider_complaint`. Essential types shall still be sent. | event | COM-02 | v1 |
| NTF-027 | The system shall list, for every notice, its type, subject (rental, action or customer), recipient name, the address used, locale used, template version, each attempt with `delivery_attempt.status` and time, and any suppression or failure reason, linked to the record. Staff with `notice.read` shall see all of it; no one else shall. | ubiquitous | COM-03 | v1.x |
| NTF-028 | The system shall never update or delete a notice or an attempt. Status changes shall be appended as events. The system shall provide no compose, reply, forward, mark-as-read, unread count or read-receipt feature, and shall store and show no open or click event. | ubiquitous | COM-03, guardrails §2.1 | v1 |

### 4.5 Retry and escalation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-029 | When a user with `notice.retry` submits `notice.retry` for a notice that is `failed`, `bounced`, or suppressed with `no_verified_contact` / `address_undeliverable`, the system shall re-run NTF-006 and NTF-007 and create a new attempt (attempt_no + 1) on the same notice. It shall accept at most 1 retry per notice per minute, and a repeated `command_id` shall return the stored result. | event | COM-04 | v1.x |
| NTF-030 | If the notice is `otp`, `link_issued` or `member_invite`, or has an attempt in `queued` or `sent`, or the resolved address is the one that bounced, then the system shall reject the retry with `NOTICE_NOT_RETRYABLE` or `CONTACT_UNDELIVERABLE`. If no verified contact exists, then it shall reject with `CONTACT_UNVERIFIED`. | unwanted | COM-04 | v1.x |
| NTF-031 | If a notice already has 3 manual retries, then the system shall reject further retries with `RETRY_CAP_REACHED`, and the UI shall say the customer must be told another way, showing the customer's phone to users with `customer.read`. Automatic backoff (NTF-017) does not count toward the cap. | unwanted | COM-04 | v1.x |
| NTF-032 | The system shall expose the read selector `notices.needsAttention` (reasons `bounced`, `failed`, `retry_cap`, `no_verified_contact`) for Home. A row shall resolve by itself when a later attempt is `delivered`, when the subject is closed (rental `completed` or `cancelled`, action `completed` or `cancelled`), or after 14 days (NTF-OQ-03). | ubiquitous | COM-04, RPT-02 | v1.x |

### 4.6 Preferences, opt-out and channels

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-033 | At send time the system shall read the contact's preferences (CUR-028): email on or off, and opted-out types. A type that is opted out, or email off, shall not be sent. `otp`, `contact_changed`, `member_invite` and `link_issued` shall never be opted out, and an attempt to opt them out shall be rejected with `VALIDATION_FAILED`. | ubiquitous | COM-02 | v1 |
| NTF-034 | When a user with `notificationPreference.manage` submits `notificationPreference.update` for a billing contact or recipient, the system shall save email on or off and the opted-out types, and write an audit event with the reason code. Turning a type back on that the contact opted out of through a link requires reason `customer_request`. | event | COM-02, FND-06 | v1 |
| NTF-035 | The system shall put in every optional notice a footer link "Stop this kind of notice" (a `preference_opt_out` link for that contact and type, unlimited uses, 90-day expiry) and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers. A `GET` of the link shall change nothing. `preference.optOut` shall apply only when the person presses the button, and the page shall offer "Undo" while open. | event | COM-02, LNK | v1 |
| NTF-036 | When a notice is not sent because of an opt-out or email being off, the system shall record `suppressed` with reason `opted_out` or `email_disabled`, and show it in the log. It shall never drop a notice silently. | event | COM-02, COM-03 | v1 |
| NTF-037 | The system shall hold the channel on the attempt (`email` only in P0) and send through a channel adapter interface (render, send, map events). `whatsapp` and `voice` shall be shown as not available, with the reason (consent and DLT registration first), and no setting shall enable them in P0. | ubiquitous | COM-07, guardrails §5 | v1 |
| NTF-038 | The system shall apply no quiet hours to email in P0 (NTF-OQ-01). It shall carry a reserved, unused `quiet_hours` field per org for later channels. A later quiet-hours rule shall never apply to platform notices (NTF-054) (amended 2026-12-01, integration). | ubiquitous | COM-07 | v1 |

### 4.7 Org sender identity

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-039 | When a user with `orgContact.manage` submits `orgContact.update`, the system shall save the display name (1 to 60 characters), reply-to email, footer address line (up to 160 characters, no links) and support phone, and write an audit event with old and new values. The reply-to defaults to the business contact email (WSP-006) and shall be required. | event | COM-02 | v1 |
| NTF-040 | If the reply-to is not a valid email, or is on the Gearlivo sending domain or any domain Gearlivo receives mail for, then the system shall reject with `VALIDATION_FAILED` and field error `reply_to_internal`. The system shall offer no template editor, and a branding change shall apply to notices sent after it, never to notices already sent. | unwanted | COM-02, COM-06 | v1 |

### 4.8 Authorization, isolation, audit and privacy

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-041 | The system shall scope every notice, attempt, webhook record, preference and sender setting to one `org_id` under forced row-level security; the only exception is a platform notice with no organization, stored as NTF-053 says (amended 2026-12-01, integration). A worker job shall `SET LOCAL app.org_id` from the notice row before touching data. A request for another org's notice shall return `404 NOT_FOUND`. | ubiquitous | §9.2 | v1 |
| NTF-042 | The system shall check `notice.read`, `notice.retry`, `notificationPreference.manage` and `orgContact.manage` on the server for every command and read in this spec, whatever the UI shows. | ubiquitous | FND-02 | v1 |
| NTF-043 | The system shall write an append-only audit event for `notice.retry`, `notificationPreference.update`, `preference.optOut`, `orgContact.update`, each suppression and each locale fallback, with actor (`user`, `link` or `system`) and time. | ubiquitous | FND-06 | v1 |
| NTF-044 | When an erasure procedure pseudonymizes a contact (CUR-034, LGL-018, or the time rule CUR-049), the system shall replace the addresses and names in that contact's attempts with the same pseudonym, and keep type, time and status. The same shall happen, through the retention job (LGL-021): (a) for every attempt 24 months after it was sent (LGL Appendix A row R10); (b) for every attempt addressed to an issue reporter, including OTP notices, at the same moment the reporter's email is erased, 90 days after the last attached action closed (SVC-054, row R09, conflict C3); (c) for a user's sign-in and invite attempts when the account is deleted (LGL-032); and (d) for all attempts of an organization when it is purged (LGL-037). (amended 2026-10-29, Wave 7) | event | CUS-03, §9.2, §9.4 | v1 |

### 4.9 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| NTF-045 | The system shall show no bell, unread count, badge or push for notices. The only staff signal is the Home exception row (NTF-032) and the status on the record. | ubiquitous | SHL-016 | v1 |
| NTF-046 | The log shall show each status as a `StateBadge` with icon and text, filter by status, type and date server-side, and paginate (DS-021). Filters shall persist in the URL. | ubiquitous | COM-03 | v1.x |
| NTF-047 | On mobile the notice list and detail shall be read-only, with no Retry and no preference edit, and a line "Retry on the web app". | ubiquitous | COM-03 | v1.x |
| NTF-048 | When a user is about to change the reply-to, opt a contact out of `return_overdue`, or re-enable a type the contact opted out of by link, the UI shall use `ConfirmDangerous` with the consequence text from §6.5. | event | COM-02 | v1 |
| NTF-049 | Every email shall be semantic HTML with a plain-text part, 16px minimum body text, text contrast of 4.5:1, no content that exists only in an image, and a visible text link for each action. | ubiquitous | §9.4 | v1 |
| NTF-050 | When a user opens a Home exception, the system shall open the log filtered to that notice (web) or the notice detail (mobile). | event | COM-04 | v1.x |

### 4.10 Platform notices (amended 2026-12-01, integration)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| NTF-051 | The system shall have a second notice scope, `platform`, for exactly the types in Appendix A.2. A platform notice shall go through the same outbox, planner, send, webhook and delivery-attempt path (NTF-001..028), from a fixed, versioned, code-defined template with typed fields only; From "Gearlivo" on the notice subdomain (OPS-036); no org reply-to and no Reply-To that Gearlivo reads; the support contact (ADM-038) in the body. It shall carry no promotional content, no free text and no reply path. A platform type not in Appendix A.2 shall fail the build, as NTF-003 does for org types. | ubiquitous | COM-01, BIZ-23 | v1 |
| NTF-052 | When a platform notice is planned, the system shall resolve its recipients at send time by the recipient kind in Appendix A.2: `org_owners` (active `owner` members with a verified email), `settings_managers` (active members holding `org.settings.manage` with a verified email, OPS-027), `affected_users` (every active user affected by a legal version, LGL-005), `self` (the user's own account email), `owner_snapshot` (owner addresses copied onto the event at org close, LGL-036), `requester` (the verified address on a privacy request), `request_handler` (the handling org's owners, or the platform operator for the platform queue, LGL-014) or `kit_buyer` (the email on a label-kit order). If no recipient resolves, then the attempt shall be `suppressed` with reason `no_verified_contact`. | event | COM-01 | v1 |
| NTF-053 | Where a platform notice has a subject inside an organization, the system shall store it with that `org_id` under forced row-level security (NTF-041) even when the recipient is not a member. Where it has none (a label-kit buyer, a request in the platform queue, a user-level account or terms notice, `org_deleted` after purge), the system shall store the notice and its attempts in a platform table that only the `platform_ops` role reads (ADR-0019), with no link to any tenant row, and pseudonymise addresses by the LGL retention rows (NTF-044). | ubiquitous | §9.2, COM-03 | v1 |
| NTF-054 | The system shall send platform notices with no opt-out and no quiet hours, regardless of the org's notice settings, `email_disabled` state or an abuse suspension (ADM-012 keeps account notices). The fact check (NTF-006) and send-by time (Appendix A.2) still apply. No platform notice shall be sent for a `demo` org. | ubiquitous | COM-02, BIZ-23 | v1 |
| NTF-055 | The system shall count, per org per day and per sending subdomain (platform notices with no org counted under `platform`), sent attempts, hard bounces (NTF-025) and complaints (NTF-026), keep 90 days of counts, and expose the 7-day rates to the sender-health check (OPS-037). While an org is marked held for review by the operator (OPS-037), the planner shall keep that org's org-scope notices `queued` and unsent, except `otp` and `member_invite`; a held notice whose send-by passes shall become `failed` with reason `expired_unsent`. Platform notices are never held. Setting and clearing the mark shall be audited. | state | COM-04 | v1 |
| NTF-056 | The system shall send platform notices in `en-IN`, and in another locale only where a human-reviewed template exists (D-4, H-31), using the recipient's or org's locale with the NTF-011 fallback ending in `en-IN`. A template secret (claim key, code) shall be handled as NTF-020. | ubiquitous | COM-01, H-24 | v1 |
| NTF-057 | In v1 the system shall send customer-facing org notices of these types only: `otp`, `member_invite`, `link_issued` (the acknowledgement link), `rental_reserved`, `return_due_soon`, `return_overdue` (the six system emails of launch-scope §7.1) and `contact_changed` (CUR-022, back in v1 by CUR-OQ-11). For `action_status_changed` (including the extension notices of EXN-030, EXN-031) and `handover_acknowledged`, the owning command shall still write its typed outbox record in v1, but the planner shall plan no send until v1.x, and no delivery attempt shall exist for them. The send is switched on by the enabled-types list in code, not by a data change; Appendix A rows are unchanged. (added 2026-12-01, integration; founder-accepted, queue #121, EXN-OQ-11) | ubiquitous | COM-02 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). The webhook endpoint `POST /webhooks/resend` is a signed server route outside the command pipeline, like the Better Auth routes (NTF-022).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `notice.retry` | online-only | `notice.retry` | New attempt on the notice; queued | `NOTICE_NOT_RETRYABLE`, `CONTACT_UNDELIVERABLE`, `CONTACT_UNVERIFIED`, `RETRY_CAP_REACHED`, `RATE_LIMITED`, `NOT_FOUND`, `FORBIDDEN` | NTF-029..031 |
| `notificationPreference.update` | online-only | `notificationPreference.manage` | Email on/off and opted-out types saved; audit | `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN` | NTF-033, NTF-034, NTF-036 |
| `orgContact.update` | online-only | `orgContact.manage` | Sender identity saved; audit | `VALIDATION_FAILED`, `FORBIDDEN` | NTF-039, NTF-040 |
| `preference.optOut` | link-api | `preference_opt_out` link (purpose, contact and type bound) | Type opted out (or back in with `opted_out=false`); audit | `LINK_INVALID`, `VALIDATION_FAILED`, `RATE_LIMITED` | NTF-033, NTF-035 |
| `notices.list`, `notice.detail`, `notices.needsAttention`, `notices.backlog` (reads) | online (mobile: read via replica where synced) | `notice.read` | Log rows, detail, Home exception rows, queue size and oldest age | `NOT_FOUND`, `FORBIDDEN` | NTF-018, NTF-027, NTF-032 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `notice.retry`, `notificationPreference.update`, `orgContact.update` (`notice.retry` is already reserved in vocabulary §13) |
| CMD §5.1, link API | `preference.optOut` (secure-links' proposed name `notice.preference.optOut` becomes this) |
| CMD §5.2 errors | `409 NOTICE_NOT_RETRYABLE` (`ntf.error.notRetryable`) · `409 CONTACT_UNDELIVERABLE` (`ntf.error.contactUndeliverable`) · `409 RETRY_CAP_REACHED` (`ntf.error.retryCap`). Reused: `409 CONTACT_UNVERIFIED` (from customers), `404 NOT_FOUND`, `422 VALIDATION_FAILED`, `404 LINK_INVALID`, `429 RATE_LIMITED` |
| Permission keys (Appendix A.9, new) | `notice.read` owner yes, operations yes, warehouse no, technician no · `notice.retry` owner yes, operations yes, no, no · `notificationPreference.manage` owner yes, operations yes, no, no · `orgContact.manage` owner yes, no, no, no |
| Platform notices (amended 2026-12-01, integration) | No new command. `notice.retry` is refused for platform types (`NOTICE_NOT_RETRYABLE`). The planner and the platform table are internal; the hold mark of NTF-055 is set by the operator through the OPS-037 procedure, not a tenant command |

### 5.y Design-system requests

None. Existing composites and primitives cover everything: `DataTable`, `RecordList`, `StateBadge` (`delivery_attempt.status` and `notice.type` are already mapped), `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel`, `OrgDate`, `ConfirmDangerous`, `DisabledReason`, `LinkPageShell`, `PrimaryActionBar`. The backlog banner is a shadcn `Alert`. The attempt history in the detail view is a plain list inside a `Card`, not `ActionTimeline`, because it is not an action.

### 5.z Cross-spec asks

- **_vocabulary.md:** (1) add `notice.type` values `contact_changed`, `link_issued`, `member_invite` (customers, secure-links, workspace-and-team asked); (2) add `delivery_attempt.status` value `suppressed` (not sent, with a reason); (3) add `delivery_attempt.suppression_reason`: `no_verified_contact` · `recipient_inactive` · `opted_out` · `email_disabled` · `fact_changed` · `address_undeliverable`; (4) add `delivery_attempt.failure_reason`: `provider_unavailable` · `expired_unsent` · `invalid_recipient` · `provider_rejected` · `bounced` · `provider_suppressed`; (5) design-system must map the new `suppressed` value and the three types to a `StateBadge` role, icon and label.
- **customers:** (1) add `preferred_locale` per billing contact and recipient (one of seven; CUR-OQ pending); (2) the preference section on customer and recipient detail opens NTF-S05 and calls `notificationPreference.update`; `cur.form.prefsNote` must also list `member_invite` and `link_issued` as not opt-out-able; (3) expose a read `contact.undeliverable(contactId)` fed by NTF-025; (4) include attempt addresses in the CUR-034 pseudonymization (NTF-044); (5) show "No verified contact" from the NTF-008 suppression.
- **workspace-and-team:** (1) add an org default locale to `org.settings.update` (the fallback of NTF-011); (2) `orgContact.update` writes the sender identity and the reply-to defaults to the WSP-006 business contact. Settings gets a "Notifications" tab beside General, Team, Approvals (owner only); (3) add the four keys to Appendix A; (4) `member.invite` / `member.resendInvite` emit `member_invite`; sign-in codes emit `otp`.
- **secure-links:** (1) rename `notice.preference.optOut` to `preference.optOut` and add payload `{notice_type, opted_out}`; (2) `preference_opt_out` is issued by the planner per optional notice (contact + type, 90 days, unlimited uses); (3) a `GET` must never consume or act (NTF-035); (4) LNK-009 encryption and redaction is implemented as NTF-020.
- **rental-golden-path:** GP-034 is implemented as the three notices in Appendix A; `handover_acknowledged` goes to the billing contact **and** to the acknowledging recipient (LNK-029), de-duplicated by address. The GP rental detail embeds NTF-S03.
- **smart-actions / extensions / service-and-replacement / vendors:** each emits typed outbox events (`action.state_changed`, `vendor_assignment.status_changed`) and names the `status_label` code the notice may use. `action_status_changed` is sent only for the customer-visible labels in the owning spec's map (`svc.status.*`, `exn.notice.*`). Internal states (`proposed`, `approved`, `blocked`, vendor promise changes) are never sent to a customer. `exn.notice.*` and `svc.notice.statusChanged` copy must be reconciled into the single `action_status_changed` template (NTF-OQ-05).
- **rental-finance:** no finance notice types in P0 (confirmed). Any later one needs a catalogue row here first.
- **home-and-reports:** consume `notices.needsAttention` and `notices.backlog` for exception rows.
- **search-and-history:** index nothing from notices except subject, type, status. Never the address or any secret.
- **app-shell:** no new tab. The log is reached from Home, from records and from Settings → Notifications.
- **commands-and-sync / ADR-0010:** the outbox payload encryption of NTF-020; note the webhook route as outside the command pipeline.
- **_vocabulary.md (amended 2026-12-01, integration):** add `notice.scope` (`org` · `platform`); `notice.recipient_kind` (`org_owners` · `settings_managers` · `affected_users` · `self` · `owner_snapshot` · `requester` · `request_handler` · `kit_buyer`); every type in Appendix A.2 under `notice.type` with scope `platform`, including the new `kit_order_status`; drop `maintenance_planned` (OPS's `platform_maintenance` instead).
- **ADR-0019 (Accepted, founder, 2026-12-01):** the platform notice table of NTF-053 is a platform table read only by `platform_ops`.
- **marketing-site-and-free-tools:** MKT-032's buyer notice is `kit_order_status` (one type, `status` field).

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. The org-wide log has **no sidebar item**: it opens from a Home exception, from Settings → Notifications and from a record. Rental, action and customer pages embed the notice list as a section (NTF-S03).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| NTF-S01 | Delivery log (org-wide) | W | `/notices?status=&type=` | owner, operations | Retry | Home exception row; Settings → Notifications | NTF-018, NTF-027, NTF-028, NTF-045, NTF-046, NTF-050 |
| NTF-S02 | Notice detail | W (side sheet), M (full screen) | `/notices/:noticeId` | owner, operations | Retry | S01 row; S03 row; mobile Home exception | NTF-013, NTF-020, NTF-027, NTF-029..031, NTF-047 |
| NTF-S03 | Record notices (section) | W, M | `/rentals/:rentalId/notices`; section on rental, action, customer detail | owner, operations | Retry | Record detail | NTF-027, NTF-032, NTF-046, NTF-047 |
| NTF-S04 | Notification settings | W | `/settings/notifications` | owner | Save sender details | Settings tabs | NTF-037, NTF-038, NTF-039, NTF-040, NTF-048 |
| NTF-S05 | Contact notice preferences (dialog) | W | over customer detail or recipient detail | owner, operations | Save preferences | Customer and recipient forms | NTF-033, NTF-034, NTF-036, NTF-048 |
| NTF-S06 | Stop this notice (link page) | L | `/l/:token` for `preference_opt_out` | external contact | Stop these notices | Footer link in an email | NTF-033, NTF-035 |

### 6.2 Per-screen spec

#### NTF-S01 Delivery log (org-wide)

- **Purpose:** what changed and what needs doing: which notices failed and need a person. It answers "what's next" for communication, and nothing else.
- **Content priority:**
  1. Backlog banner (only when the oldest queued notice is over 15 minutes; NTF-018)
  2. "Needs attention" count tiles: bounced, failed, no verified contact
  3. Log table: sent time, notice type, subject (rental or customer, linked), recipient name and address, locale, status badge, Retry
  4. Filters: status, type, date range
- **Actions:** primary Retry on a failed or bounced row. Secondary: open detail. No compose, no reply, no export in P0.
- **Data:** `notices.list`, `notices.backlog`, `notices.needsAttention`; command `notice.retry`.

```
Web S01 (lg+)
┌ Notices ────────────────────────────────────────────────────────────────────┐
│ ⚠ Email provider is slow. 14 notices waiting; oldest 22 min.   (Alert)       │
│ [ Bounced 1 ] [ Failed 0 ] [ No verified contact 2 ]                         │
│ Status ▾   Type ▾   Date ▾                                                    │
│ ┌────────────┬──────────────────┬───────────┬─────────────────┬────────┬────┐ │
│ │ Sent       │ Notice           │ For       │ To              │ Outcome│    │ │
│ │ 26 Oct 9:00│ Return overdue   │ R-1031    │ riya@northw…    │ ✕ Bounced│Retry│ │
│ │ 27 Oct 4:12│ Line returned    │ R-1031    │ accounts@nor…   │ ✓ Delivered│  │ │
│ │ 27 Oct 9:00│ Return due soon  │ R-1040    │ —               │ ⊘ Not sent │Retry│ │
│ │            │                  │           │ No verified contact          │ │
│ └────────────┴──────────────────┴───────────┴─────────────────┴────────┴────┘ │
│ This is a delivery log, not a conversation. Gearlivo never reads replies.    │
└─────────────────────────────────────────────────────────────────────────────┘
```

#### NTF-S02 Notice detail

- **Purpose:** show exactly what was sent, to whom, in which language, and what happened.
- **Content:**
  1. Header: type badge, subject link, final status badge
  2. Recipient: name and the address used on each attempt; "Reported as spam" flag if set
  3. Language: locale used, template version; "Sent in English (fallback)" when applicable
  4. Attempts list: number, time, status, reason (manual or automatic)
  5. Preview: the rendered fixed content with secrets shown as "link hidden"
  6. Retry (when allowed), with the reason when not
- **Retry disabled reasons** use `DisabledReason`: cap reached, already in flight, address bounced, not retryable type.
- **Mobile:** full screen, read-only, line "Retry on the web app".

#### NTF-S03 Record notices (section)

- **Purpose:** on a rental, action or customer, answer "was the customer told?"
- **Content:** rows of notice type, time, recipient name, status badge, and a "Why" line when not delivered (reason label). Newest first. A row opens S02.
- **Web:** table with a Retry button on failed or bounced rows. **Mobile:** `RecordList`, read-only.
- **Data:** `notices.list` filtered by subject.

#### NTF-S04 Notification settings

- **Purpose:** how the business appears on notices, and what channels exist.
- **Sections:**
  1. Sender: display name, reply-to email (with helper "Customers' replies go here, outside Gearlivo"), footer address line, support phone
  2. Channels: Email (system) active; WhatsApp and SMS "Not available yet" with `DisabledReason`; no toggle
  3. Notice types: read-only list of the types with their languages and template versions (shows that no editor exists)
  4. A link "View delivery log"
- **Primary:** "Save sender details" (sticky `PrimaryActionBar`). Changing the reply-to uses `ConfirmDangerous`.

```
Web S04
┌ Settings › Notifications ──────────────────────────────────────────────────┐
│ General · Team · Approvals · Notifications                                  │
│ Sender                                                                      │
│  Display name   [ Acme Rentals               ]   (shown as "Acme Rentals via Gearlivo")
│  Reply-to       [ accounts@acmerentals.in    ]   Replies go here, not to Gearlivo
│  Footer address [ 12 MG Road, Hyderabad 500001 ]                            │
│  Support phone  [ +91 98xxxxxx10             ]                              │
│ Channels                                                                     │
│  Email (system)  ✓ Active     WhatsApp 🔒 needs consent + DLT   SMS 🔒 DLT    │
│ Notice types (fixed)   Return due soon · 7 languages · v3   …  (read-only)   │
│                                                 [ Save sender details ]      │
└─────────────────────────────────────────────────────────────────────────────┘
```

#### NTF-S05 Contact notice preferences (dialog)

- **Purpose:** record what a billing contact or recipient wants, when they phone and say "stop the overdue emails".
- **Content:**
  1. Contact name, verified email, language (from `preferred_locale`)
  2. Switch "Send notices by email"
  3. One row per optional type with a switch; source shown ("Stopped by the contact on 12 Oct, by link")
  4. A fixed note: "Verification codes, contact-change notices, invites and links are always sent."
  5. Reason (required only when turning back on a type stopped by link)
- **Primary:** "Save preferences".

```
Web S05 (dialog 480px)
┌ Notice preferences · Riya Shah ───────────────────────────────┐
│ riya@northwind.in · Hindi                                      │
│ Send notices by email                                    [■]   │
│  Rental reserved                                         [■]   │
│  Handover acknowledged                                   [■]   │
│  Line returned                                           [■]   │
│  Return due soon                                         [■]   │
│  Return overdue    Stopped by the contact · 12 Oct (link)  [□]  │
│  Status updates                                          [■]   │
│ Reason to turn back on:  ( ) Customer asked  ( ) Entered in error│
│ Codes, contact-change notices, invites and links are always sent.│
│                                   [ Cancel ] [ Save preferences ]│
└────────────────────────────────────────────────────────────────┘
```

#### NTF-S06 Stop this notice (link page)

- **Purpose:** let a customer's contact stop one optional kind of notice without signing in.
- **Content (`LinkPageShell`, in the contact's locale with the language switch):**
  1. "Stop {noticeKind} from {org}?" and what continues (codes and security notices)
  2. Primary "Stop these notices" (a button; opening the page changes nothing)
  3. After: "Stopped. You won't get {noticeKind} from {org}." with "Undo"
  4. The business's reply-to address as a plain contact line
- **Invalid or expired:** neutral page, no data (`LINK_INVALID`).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Log table (S01, S03 web) | TanStack Table + `Table` | — | `DataTable` | Manual mode, server-side filter (DS-021) |
| Notice list (S03 mobile) | — | `FlatList` rows | `RecordList` | Read-only |
| Status and type labels | `Badge` | `Badge` | `StateBadge` (`delivery_attempt.status`, `notice.type`) | Icon + text |
| Backlog banner | `Alert` | `Alert` | — | `role="status"`; text, not colour alone |
| Needs-attention tiles | `Card` | `Card` | `CountTile` | Links into filtered log |
| Filters | `Select`, `Popover` + `Calendar` | — | `DateRangeField` | URL-persisted |
| Detail sheet | `Sheet` | stack screen | `RecordHeader` | Mobile read-only |
| Attempts list, preview | `Card` + list | `Card` + list | `OrgDate` | Secrets shown as "link hidden" |
| Retry | `Button` | — | `PrimaryActionBar`, `DisabledReason` | Disabled with reason |
| Sender form | `Input`, `Label`, `Form` | — | `PrimaryActionBar` | react-hook-form + zod |
| Channel rows | `Switch` (disabled) + text | — | `DisabledReason` | Reason visible as text |
| Preferences dialog | `Dialog`, `Switch`, `RadioGroup` | — | `ConfirmDangerous` for the two risky changes | |
| Opt-out page | `Card`, `Button` | n/a (link pages are web) | `LinkPageShell` | Language switch slot |
| Empty, error, loading, stale | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel` | |

Screen coverage: NTF-S01 ✓ NTF-S02 ✓ NTF-S03 ✓ NTF-S04 ✓ NTF-S05 ✓ NTF-S06 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| NTF-S01 | table skeleton | `ntf.log.empty` | `ntf.log.noMatch` | table + tiles | `StaleLabel` | read-only banner; Retry disabled `common.offline.needsConnection` | "Retrying…" | n/a (online-only) | toast `ntf.retry.queued` | `NOTICE_NOT_RETRYABLE` → `ntf.error.notRetryable`; `RETRY_CAP_REACHED` → `ntf.error.retryCap`; `CONTACT_UNDELIVERABLE` → `ntf.error.contactUndeliverable`; `CONTACT_UNVERIFIED` → `cur.error.contactUnverified` | n/a | hidden for warehouse, technician | Retry by `ntf.retry.why.*` | `ErrorState` |
| NTF-S02 | sheet skeleton | n/a | n/a | detail | `StaleLabel` | read-only | "Retrying…" | n/a | toast `ntf.retry.queued` | same as S01; `NOT_FOUND` → `common.notAvailable` | n/a | hidden for warehouse, technician | Retry by `ntf.retry.why.*` | `ErrorState` |
| NTF-S03 | skeleton | `ntf.record.empty` | n/a | list | `StaleLabel` | synced copy where available + banner | "Retrying…" | n/a | toast `ntf.retry.queued` | same as S01 | n/a | section hidden for warehouse, technician | Retry by `ntf.retry.why.*` (web); mobile `ntf.mobile.retryOnWeb` | `ErrorState` |
| NTF-S04 | skeleton | defaults (display name = org name, reply-to = business contact) | n/a | form | `StaleLabel` | read-only | "Saving…" | n/a | toast `ntf.settings.saved` | `VALIDATION_FAILED` per field; `reply_to_internal` → `ntf.settings.replyToInternal` | n/a | hidden for operations, warehouse, technician | channel rows `ntf.channel.whatsappReason` | `ErrorState` |
| NTF-S05 | dialog skeleton | contact defaults (all on) | n/a | switches | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `ntf.prefs.saved` | `VALIDATION_FAILED` → `ntf.prefs.requiredType`; `NOT_FOUND` → `common.notAvailable` | n/a | hidden for warehouse, technician | Save until changed; reason required `ntf.prefs.reasonNeeded` | `ErrorState` |
| NTF-S06 | `LinkPageShell` loading | n/a | n/a | confirm card | n/a | `shl.link.offline` | "Stopping…" | n/a | `ntf.optout.done` | `LINK_INVALID` → `shl.link.invalid`; `RATE_LIMITED` → `ntf.optout.tooMany` | n/a | n/a | n/a | `ntf.optout.error` |

All commands in this spec are online-only or link-api, so the `Queued` column is `n/a` throughout.

### 6.5 Copy

Notice (email) template strings are `en-IN`; each also has a human-translated version for the six other locales before release (NTF-012). Subjects stay within 78 characters after expansion.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `ntf.log.title` | Notices | S01 heading | 20 | — |
| `ntf.log.sub` | A record of system emails sent. Replies are never read. | Under heading | 70 | — |
| `ntf.log.empty` | No notices yet. They appear here when a rental is reserved, handed over or returned. | First run | 90 | — |
| `ntf.log.noMatch` | No notices match these filters | Filtered empty | 40 | — |
| `ntf.log.footnote` | This is a delivery log, not a conversation. Gearlivo never reads replies. | Footer | 80 | — |
| `ntf.col.sent` | Sent | Column | 12 | — |
| `ntf.col.notice` | Notice | Column | 12 | — |
| `ntf.col.for` | For | Column (the rental or customer) | 10 | — |
| `ntf.col.to` | To | Column (address used) | 10 | — |
| `ntf.col.outcome` | Outcome | Column | 12 | — |
| `ntf.tile.bounced` | Bounced | Tile | 15 | — |
| `ntf.tile.failed` | Failed | Tile | 15 | — |
| `ntf.tile.noContact` | No verified contact | Tile | 25 | — |
| `ntf.backlog.banner` | Email delivery is delayed. {count, plural, one {# notice is} other {# notices are}} waiting. The oldest has waited {minutes} min. They will send automatically. | Outage (NTF-018) | 150 | `count`, `minutes` |
| `ntf.retry.action` | Retry | Button | 10 | — |
| `ntf.retry.queued` | Retry queued | Toast | 20 | — |
| `ntf.retry.why.cap` | Retry limit reached. Tell the customer another way. | `DisabledReason` | 60 | — |
| `ntf.retry.why.inflight` | Already being sent. | `DisabledReason` | 30 | — |
| `ntf.retry.why.bounced` | This address bounced. Fix the contact first. | `DisabledReason` | 60 | — |
| `ntf.retry.why.type` | Codes and links can't be retried. Send a new one instead. | `DisabledReason` | 70 | — |
| `ntf.error.notRetryable` | This notice can't be retried now. | Error | 45 | — |
| `ntf.error.retryCap` | You've retried this notice 3 times. Phone the customer instead. | Error | 70 | — |
| `ntf.error.contactUndeliverable` | The address {email} bounced. Change the contact, then retry. | Error | 80 | `email` |
| `ntf.reason.noVerifiedContact` | No verified contact | Suppression label | 25 | — |
| `ntf.reason.recipientInactive` | Recipient is inactive | Suppression label | 25 | — |
| `ntf.reason.optedOut` | Contact stopped this notice | Suppression label | 35 | — |
| `ntf.reason.emailDisabled` | Email is off for this contact | Suppression label | 35 | — |
| `ntf.reason.factChanged` | Not sent: things changed before it went out | Suppression label | 55 | — |
| `ntf.reason.addressUndeliverable` | Address is marked undeliverable | Suppression label | 40 | — |
| `ntf.fail.providerUnavailable` | Email provider unavailable | Failure label | 35 | — |
| `ntf.fail.expiredUnsent` | Too late to send | Failure label | 25 | — |
| `ntf.fail.invalidRecipient` | Address not valid | Failure label | 25 | — |
| `ntf.fail.providerRejected` | Provider rejected it | Failure label | 30 | — |
| `ntf.fail.bounced` | Address bounced | Failure label | 25 | — |
| `ntf.fail.providerSuppressed` | Provider holds this address back | Failure label | 40 | — |
| `ntf.flag.complaint` | Reported as spam | Flag | 20 | — |
| `ntf.flag.fallback` | Sent in English (fallback) | NTF-013 | 30 | — |
| `ntf.detail.language` | Language: {language} · template v{version} | S02 | 50 | `language`, `version` |
| `ntf.detail.attempt` | Attempt {n} | S02 list | 15 | `n` |
| `ntf.detail.linkHidden` | link hidden | Secret placeholder (NTF-020) | 15 | — |
| `ntf.record.title` | Notices | S03 section | 15 | — |
| `ntf.record.empty` | No notices sent for this yet. | S03 empty | 40 | — |
| `ntf.mobile.retryOnWeb` | Retry on the web app. | NTF-047 | 30 | — |
| `ntf.settings.title` | Notifications | S04 tab | 20 | — |
| `ntf.settings.sender` | Sender | Section | 15 | — |
| `ntf.settings.displayName` | Business name on notices | Field | 30 | — |
| `ntf.settings.replyTo` | Reply-to email | Field | 20 | — |
| `ntf.settings.replyToHelp` | Customers' replies go here, outside Gearlivo. Gearlivo does not read them. | Helper | 80 | — |
| `ntf.settings.replyToInternal` | Use your own email address, not a Gearlivo one. | Field error (NTF-040) | 55 | — |
| `ntf.settings.replyToConfirm` | Change the reply-to to {email}? Customers' replies will go there from the next notice. Past notices are not changed. | `ConfirmDangerous` | 130 | `email` |
| `ntf.settings.footer` | Footer address | Field | 20 | — |
| `ntf.settings.phone` | Support phone | Field | 20 | — |
| `ntf.settings.save` | Save sender details | Primary | 25 | — |
| `ntf.settings.saved` | Sender details saved | Toast | 25 | — |
| `ntf.channel.title` | Channels | Section | 15 | — |
| `ntf.channel.email` | Email (system) | Row | 20 | — |
| `ntf.channel.whatsappReason` | Needs recipient consent and sender registration first. Not available yet. | `DisabledReason` | 80 | — |
| `ntf.channel.smsReason` | Needs sender registration first. Not available yet. | `DisabledReason` | 60 | — |
| `ntf.types.title` | Notice types (fixed) | Section | 25 | — |
| `ntf.types.row` | {type} · {count, plural, one {# language} other {# languages}} · v{version} | Read-only row | 50 | `type`, `count`, `version` |
| `ntf.prefs.title` | Notice preferences · {name} | S05 | 50 | `name` |
| `ntf.prefs.emailOn` | Send notices by email | Switch | 30 | — |
| `ntf.prefs.source.link` | Stopped by the contact on {date} (link) | Source line | 50 | `date` |
| `ntf.prefs.source.staff` | Stopped by {name} on {date} | Source line | 50 | `name`, `date` |
| `ntf.prefs.alwaysSent` | Verification codes, contact-change notices, invites and links are always sent. | Helper | 85 | — |
| `ntf.prefs.reasonNeeded` | Say why you are turning this back on. | Field error | 45 | — |
| `ntf.prefs.reasonAsked` | Customer asked | Radio | 20 | — |
| `ntf.prefs.reasonError` | Entered in error | Radio | 20 | — |
| `ntf.prefs.overdueConfirm` | Stop overdue notices for {name}? They will not be told when a return is late, so you will need to phone them. | `ConfirmDangerous` | 130 | `name` |
| `ntf.prefs.reenableConfirm` | {name} stopped this notice themselves. Turn it back on only if they asked you to. | `ConfirmDangerous` | 110 | `name` |
| `ntf.prefs.requiredType` | This notice can't be turned off. | Error | 40 | — |
| `ntf.prefs.save` | Save preferences | Primary | 20 | — |
| `ntf.prefs.saved` | Preferences saved | Toast | 20 | — |
| `ntf.optout.title` | Stop {noticeKind} from {org}? | S06 heading | 60 | `noticeKind`, `org` |
| `ntf.optout.keeps` | You will still get security codes and notices about changes to your contact. | S06 helper | 85 | — |
| `ntf.optout.stop` | Stop these notices | Primary | 25 | — |
| `ntf.optout.done` | Stopped. You won't get {noticeKind} from {org}. | S06 result | 60 | `noticeKind`, `org` |
| `ntf.optout.undo` | Undo | Link | 10 | — |
| `ntf.optout.contact` | Questions? Contact {org} at {replyTo}. | S06 | 60 | `org`, `replyTo` |
| `ntf.optout.tooMany` | Too many tries. Please wait a few minutes. | S06 rate limit | 50 | — |
| `ntf.optout.error` | Something went wrong. Try again. | S06 | 40 | — |
| `ntf.email.footer` | Sent for {org}. Replies go to {replyTo}. Gearlivo does not read replies. | Every email (NTF-015) | 90 | `org`, `replyTo` |
| `ntf.email.optout` | Stop this kind of notice | Footer link (optional types only) | 40 | — |
| `ntf.email.rentalReserved.subject` | Your rental {ref} with {org} is reserved | Subject | 70 | `ref`, `org` |
| `ntf.email.rentalReserved.body` | {org} has reserved {count, plural, one {# device} other {# devices}} for you, from {startDate} to {endDate}. Nothing has been handed over yet. | Verified facts only | 160 | `org`, `count`, `startDate`, `endDate` |
| `ntf.email.handoverAcknowledged.subject` | Handover recorded for rental {ref} | Subject | 60 | `ref` |
| `ntf.email.handoverAcknowledged.body` | {recipientName} confirmed receiving {model} (ends in {serial4}) on {date}. | Sent to billing contact and recipient | 110 | `recipientName`, `model`, `serial4`, `date` |
| `ntf.email.lineReturned.subject` | Return recorded for rental {ref} | Subject | 60 | `ref` |
| `ntf.email.lineReturned.body` | {org} recorded the return of {model} (ends in {serial4}) on {date}. Inspection comes next. This is not a final check of condition or deposit. | Never claims condition or money | 170 | `org`, `model`, `serial4`, `date` |
| `ntf.email.returnDueSoon.subject` | {model} is due back on {endDate} | Subject | 60 | `model`, `endDate` |
| `ntf.email.returnDueSoon.body` | {org} expects {model} (ends in {serial4}) back on {endDate}. To ask for more time, use the link on your device page. | No dates promised beyond the rental's | 150 | `org`, `model`, `serial4`, `endDate` |
| `ntf.email.returnOverdue.subject` | {model} was due back on {endDate} | Subject | 60 | `model`, `endDate` |
| `ntf.email.returnOverdue.body` | {model} (ends in {serial4}) has not been recorded as returned. It was due on {endDate}. Please contact {org} at {replyTo}. | Fact: not recorded as returned | 150 | `model`, `serial4`, `endDate`, `org`, `replyTo` |
| `ntf.email.actionStatusChanged.subject` | Update on {subjectLine} | Subject | 60 | `subjectLine` |
| `ntf.email.actionStatusChanged.body` | {org}: {statusLabel}. | `statusLabel` is a fixed label from the owning spec's map; no dates before they are confirmed | 100 | `org`, `statusLabel` |
| `ntf.email.otp.subject` | Your Gearlivo code: {code} | Secret field | 40 | `code` |
| `ntf.email.otp.body` | Your code is {code}. It works for {minutes} minutes. If you didn't ask for it, ignore this email. | Secret field | 100 | `code`, `minutes` |
| `ntf.email.contactChanged.subject` | The contact for {customerName} was changed | Subject | 60 | `customerName` |
| `ntf.email.contactChanged.body` | On {date}, the contact email for {customerName} at {org} was changed. Notices no longer come to this address. If you didn't expect this, contact {org}. | Customer name and date only | 170 | `date`, `customerName`, `org` |
| `ntf.email.memberInvite.subject` | {inviter} invited you to {org} on Gearlivo | Subject | 60 | `inviter`, `org` |
| `ntf.email.linkIssued.subject` | {org}: {purposeTitle} | Subject | 60 | `org`, `purposeTitle` |
| `ntf.email.linkIssued.body` | Open this link before {expiry}: {link} | Secret field `link` | 80 | `expiry`, `link` |
| `common.state.notice.contactChanged`, `common.state.notice.linkIssued`, `common.state.notice.memberInvite`, `common.state.delivery.suppressed` | Contact changed · Link sent · Team invite · Not sent | State labels requested from design-system (§5.z) | 20 | — |

Rules: sentence case; verified facts only; no string concatenation; plan for 40% text expansion. Error copy reuses the CMD error-code copy keys where they exist.

### 6.6 Accessibility checklist

| Check | NTF-S01 | NTF-S02 | NTF-S03 | NTF-S04 | NTF-S05 | NTF-S06 |
|---|---|---|---|---|---|---|
| Focus order defined | ✓ (heading → tiles → filters → table) | ✓ (sheet traps focus, returns to row) | ✓ | ✓ (first field) | ✓ (trapped in dialog) | ✓ (heading → primary) |
| Keyboard path (web): all actions without a mouse | ✓ (row Enter opens; Retry by Tab) | ✓ (Esc closes) | ✓ | ✓ | ✓ (Space toggles) | ✓ |
| Accessible names / labels | ✓ (badge reads "Outcome: bounced") | ✓ | ✓ | ✓ (locked rows "Not available yet") | ✓ | ✓ |
| Polite live region for status and errors | ✓ (retry result, banner `role=status`) | ✓ | ✓ | ✓ | ✓ | ✓ (result) |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone | ✓ (icon + text) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ (no sheet animation) | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | n/a | n/a | ✓ | ✓ | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| NTF-S01 | Table, all columns, tiles in a row | hides "Locale" | hides "To" (under notice) | stacked cards | n/a | n/a (web only) | n/a |
| NTF-S02 | Side sheet 480px | same | full-width sheet | full screen | n/a | full screen, stacked | full screen |
| NTF-S03 | Table in the record page | same | hides "Recipient" | `RecordList` | n/a | `RecordList`, one line per notice | same, two lines |
| NTF-S04 | Form 720px max | same | same | single column | n/a | n/a | n/a |
| NTF-S05 | Dialog 480px | same | same | full-screen sheet | n/a | n/a | n/a |
| NTF-S06 | n/a | n/a | n/a | n/a | single column card, sticky primary | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| NTF-S01 | Read (synced copy not guaranteed; shows `StaleLabel`) | Retry | full | full | hidden | hidden |
| NTF-S02 | Read | Retry | full | full | hidden | hidden |
| NTF-S03 | Read (mobile: synced notice rows for the record) | Retry (web only) | full (web), read-only (mobile) | full (web), read-only (mobile) | hidden | hidden |
| NTF-S04 | Read | Save sender details | full | hidden | hidden | hidden |
| NTF-S05 | No | Save preferences | full | full | hidden | hidden |
| NTF-S06 | No (link page) | Stop these notices | n/a | n/a | n/a | n/a |

### 6.9 Instrumentation

`notice_sent` (type, locale, channel), `notice_delivered`, `notice_bounced`, `notice_suppressed` (reason), `notice_retry` (attempt no), `locale_fallback` (locale), `optout_by_link` (type). No addresses, names or secrets in events. These feed delivery rate and the "customer told" rate against PRD §8.1.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| NTT-001 | integration | **Given** `rental.reserve` is forced to fail after its outbox write **when** the transaction rolls back **then** no outbox row, notice, attempt or Resend call exists. **Given** it commits **then** exactly one outbox row exists. | NTF-001 |
| NTT-002 | integration | **Given** one outbox event **when** the planner runs twice, and a worker crashes mid-plan and restarts **then** one notice exists per recipient kind. | NTF-002 |
| NTT-003 | unit | **Given** the registry in `packages/contracts` **when** a type is added without an `en-IN` template, or an unknown type is enqueued **then** the build, and the enqueue, fail. | NTF-003 |
| NTT-004 | unit | **Given** each template **when** its placeholders are listed **then** all are typed fields from the registry; a template with a free-text field, or a payload carrying an observation note, fails the lint. | NTF-004 |
| NTT-005 | integration | **Given** a line ending Mon 3 Nov and a holiday on Sun **when** the scan runs hourly for 4 days, twice concurrently **then** one `return_due_soon` is created for 09:00 on Fri 31 Oct org time, and `return_overdue` is created at most 3 times, 2 working days apart; none after the line is returned. | NTF-005 |
| NTT-006 | integration | **Given** a `line_returned` notice queued **when** the return is voided before send **then** it is `suppressed` with `fact_changed` and no email is sent. | NTF-006 |
| NTT-007 | integration | **Given** a `return_due_soon` notice whose line end date is extended before send **when** the worker runs **then** it is `suppressed` (`fact_changed`) and the scan creates a new one for the new date. | NTF-005, NTF-006 |
| NTT-008 | integration | **Given** a billing contact meera@ **when** a notice is sent **then** the notice row holds a contact reference only, and the attempt holds meera@ as the address used. | NTF-007 |
| NTT-009 | integration | **Given** a customer with no verified version, and an inactive recipient **when** their notices are due **then** each is `suppressed` (`no_verified_contact` / `recipient_inactive`), nothing is sent, and no automatic retry occurs. | NTF-008 |
| NTT-010 | integration | **Given** rohan@ replaces meera@ **when** the version becomes active **then** exactly one `contact_changed` goes to meera@ with the customer name and date only, even if `contact_changed` was set as opted out. | NTF-009 |
| NTT-011 | e2e-web | **Scenario #12, notice side.** **Given** `return_due_soon` queued for tomorrow, meera@ active and rohan@ proposed **when** the notice sends before verification **then** it goes to meera@. **When** rohan@ is verified and another notice is due **then** it goes to rohan@, and the earlier one is unchanged. | NTF-010 |
| NTT-012 | integration | **Given** a notice queued with meera@ active **when** rohan@ is verified before the worker picks it up **then** the attempt address is rohan@ and no copy goes to meera@. | NTF-007, NTF-010 |
| NTT-013 | unit | **Given** a contact locale `ta-IN`, then none with org default `hi-IN`, then none with no default **when** the resolver runs **then** results are `ta-IN`, `hi-IN`, `en-IN`. A value outside the seven is treated as unset. | NTF-011 |
| NTT-014 | unit | **Given** the template store **when** the release check runs and any `(type, locale)` is missing or not `approved` **then** it fails. No code path calls a translation service. | NTF-012 |
| NTT-015 | integration | **Given** a contact `kn-IN` whose `kn-IN` template is withheld **when** the notice sends **then** the `en-IN` template is used, the attempt records `locale_requested=kn-IN`, `locale_used=en-IN`, an audit entry and an alert exist, and the detail shows the fallback flag. | NTF-013 |
| NTT-016 | unit | **Given** a date 2026-11-03 in org tz Asia/Kolkata and locale `hi-IN` **when** formatted **then** Latin digits with Hindi month name; a ₹150000 amount shows `1,50,000`; a serial shows its last four characters only. | NTF-014 |
| NTT-017 | integration | **Given** any notice **when** rendered **then** the layout holds the org display name, footer address and phone, and the line "Replies go to … Gearlivo does not read replies"; no "reply to this email" text exists in any template. | NTF-015 |
| NTT-018 | integration | **Given** a send **when** the Resend request is captured **then** it has idempotency key `{notice_id}:{attempt_no}`, the sending-subdomain From, the org Reply-To, and tracking off. **Amended 2026-10-29, Wave 7:** an `otp` or invite notice uses the sign-in subdomain and every other type the notice subdomain; no organization setting can change that. | NTF-016 |
| NTT-019 | integration | **Given** Resend returns `503` **when** the worker retries **then** the attempt stays `queued`, backs off up to 5 times, and ends `failed` (`provider_unavailable`). **Given** the send-by time passes first **then** `failed` (`expired_unsent`). A `429` is retried the same way. | NTF-017 |
| NTT-020 | integration | **Given** Resend is down for 30 minutes with 14 notices queued **when** the log is read **then** `notices.backlog` returns 14 and the oldest age and the banner shows. **When** Resend recovers **then** all 14 send in creation order, each once. | NTF-018 |
| NTT-021 | integration | **Given** an `otp` queued **when** it is picked up after 11 minutes **then** it is `failed` (`expired_unsent`) and not sent; **and** a backlog of other notices does not delay a fresh `otp`. | NTF-019 |
| NTT-022 | integration | **Given** `link_issued` and `otp` notices **when** they pass through outbox, worker, webhook, log, audit and trace output **then** the token and code appear only encrypted in the outbox before handoff, are redacted after the Resend `2xx` and after a terminal failure, and no log line (grep for the token) contains them. | NTF-020 |
| NTT-023 | integration | **Given** the DNS and webhook config **when** an `email.received` event is posted with a valid signature **then** it is dropped unread with `2xx`. No MX record is declared for the sending subdomain (config test), and a reply-to on the sending domain is rejected. **Amended 2026-10-29, Wave 7:** the config test covers both sending subdomains. | NTF-021, NTF-040 |
| NTT-024 | integration | **Given** a webhook with a bad signature, a stale timestamp, and a body re-serialized after parsing **when** posted **then** each gets `400`, no row changes, and no body is logged. A good raw-body event is accepted. | NTF-022 |
| NTT-025 | integration | **Given** the same `svix-id` posted three times, an unknown event type, and an unknown message id **when** processed **then** one event row exists, the status changes once, the unknown type is stored and ignored, the orphan raises a metric, and all return `2xx`. The org comes from the attempt. | NTF-023 |
| NTT-026 | unit | **Given** events in every order for sent, delivered, bounced and failed (all permutations) **when** applied **then** the final status follows precedence: delivered stays after a late sent; bounced stays after a late delivered; the event history keeps all. | NTF-024 |
| NTT-027 | integration | **Given** a bounce event **when** applied **then** the notice shows `bounced`, the address is marked undeliverable, `notices.needsAttention` has a row, and the mark clears when a different verified address becomes active. | NTF-025, NTF-032 |
| NTT-028 | integration | **Given** a complaint event on a delivered `return_overdue` **when** applied **then** the status stays `delivered`, the notice is flagged, the contact's optional types are opted out with source `provider_complaint`, and a later `contact_changed` is still sent. | NTF-026 |
| NTT-029 | e2e-web | **Given** a rental with three notices of different outcomes **when** an operator opens its notices **then** type, recipient name, address used, locale, template version, attempts and reasons are shown, linked to the rental; warehouse sees no section. | NTF-027, NTF-042 |
| NTT-030 | integration | **Given** a notice and its attempts **when** an `UPDATE` or `DELETE` is run against them as the app role **then** it fails; status progress is appended events. The API and UI expose no compose, reply, unread or read-receipt endpoint, and an open or click event is neither stored nor shown. | NTF-028 |
| NTT-031 | integration | **Given** a `bounced` notice whose contact now has a different verified address **when** `notice.retry` is sent **then** a new attempt (no. 2) is queued to the new address. A repeated `command_id` returns the stored result, and a second retry within a minute gets `RATE_LIMITED`. | NTF-029 |
| NTT-032 | integration | **Given** an `otp`, a `link_issued`, a notice in flight, and a notice whose address bounced and is unchanged **when** `notice.retry` is sent **then** each returns `NOTICE_NOT_RETRYABLE` or `CONTACT_UNDELIVERABLE`; a contact with no verified version returns `CONTACT_UNVERIFIED`. | NTF-030 |
| NTT-033 | integration | **Given** a notice with 3 manual retries **when** a fourth is sent **then** `RETRY_CAP_REACHED`, and 5 automatic backoff tries before did not count. | NTF-031 |
| NTT-034 | e2e-web | **Given** a notice at the retry cap **when** the operator opens it **then** Retry is disabled with `ntf.retry.why.cap` and the customer's phone shows for an `operations` user with `customer.read`. | NTF-031 |
| NTT-035 | integration | **Given** a bounced notice, a failed notice, a delivered retry, a completed rental and a 15-day-old failure **when** `notices.needsAttention` is read **then** only the open bounced and failed rows with a live subject remain; each resolves under its rule. | NTF-032 |
| NTT-036 | integration | **Given** a contact with `return_overdue` opted out and one with email off **when** their notices are due **then** both are `suppressed` and logged. **When** `otp`, `contact_changed`, `member_invite` or `link_issued` are opted out **then** `VALIDATION_FAILED`. | NTF-033, NTF-036 |
| NTT-037 | integration | **Given** a user with `notificationPreference.manage` **when** they turn off `return_overdue` **then** it is saved with an audit event and reason. **When** they turn back on a type stopped by link without a reason **then** `VALIDATION_FAILED`; with `customer_request` it succeeds. | NTF-034 |
| NTT-038 | e2e-web | **Given** an optional email **when** its footer link is fetched by `GET` (a mail scanner) **then** nothing changes. **When** a person presses "Stop these notices" **then** `preference.optOut` is applied once and "Undo" restores it. The email has `List-Unsubscribe` and `List-Unsubscribe-Post` headers. | NTF-035 |
| NTT-039 | integration | **Given** an expired, revoked or wrong-purpose link **when** `preference.optOut` is called **then** `LINK_INVALID` with no data; 30 calls in a minute return `RATE_LIMITED`. | NTF-035 |
| NTT-040 | unit | **Given** the channel adapter interface **when** `whatsapp` or `voice` is requested for an attempt **then** it is refused as not enabled; the `channel` column accepts only `email` in P0; S04 shows them disabled with reasons. | NTF-037 |
| NTT-041 | integration | **Given** a notice due at 02:00 org time **when** the worker runs **then** it sends with no quiet-hours delay; `quiet_hours` is stored empty and unread. | NTF-038 |
| NTT-042 | integration | **Given** an owner **when** they save display name, reply-to, footer and phone **then** they are stored, an audit entry holds old and new values, and the reply-to defaults to the business contact when empty. An `operations` user gets `FORBIDDEN`. | NTF-039, NTF-042 |
| NTT-043 | integration | **Given** a reply-to of `help@notify.gearlivo.example` (sending domain), and `not-an-email` **when** saved **then** `VALIDATION_FAILED` with `reply_to_internal`. After a valid change, an already sent notice's recorded Reply-To is unchanged, and no endpoint exists to edit template text. | NTF-040 |
| NTT-044 | integration | **Given** orgs A and B **when** a user of A reads or retries B's notice id, preference or webhook record **then** `404 NOT_FOUND`; a worker for A cannot read B (RLS with the filter removed). | NTF-041 |
| NTT-045 | integration | **Given** operations, warehouse and technician users **when** each calls every command and read in §5 **then** results match §3: warehouse and technician get `FORBIDDEN` for all, operations for `orgContact.update`. | NTF-042 |
| NTT-046 | integration | **Given** each auditable action in NTF-043 **when** the audit log is read **then** one append-only entry exists per action with actor type `user`, `link` or `system`. | NTF-043 |
| NTT-047 | integration | **Given** an erased contact (CUR-034) **when** their attempts are read **then** addresses and names show the pseudonym, and type, time and status remain. **Amended 2026-10-29, Wave 7:** the same holds after an account deletion (the user's sign-in attempts) and after an organization purge. | NTF-044 |
| NTT-048 | e2e-web | **Given** the shell on every route **when** notices fail **then** no bell, unread count, badge or push appears; the only signal is the Home exception row and the record status. | NTF-045 |
| NTT-049 | e2e-web | **Given** 200 notices **when** an operator filters by status, type and dates **then** the query runs server-side, the URL holds the filters, pagination works, and each status shows icon and text. | NTF-046 |
| NTT-050 | e2e-mobile | **Given** a rental's notices on a phone **when** the operator opens the list and a notice **then** both are read-only with "Retry on the web app", and no Retry or preference control exists. | NTF-047 |
| NTT-051 | e2e-web | **Given** an owner **when** they change the reply-to, opt a contact out of `return_overdue`, and re-enable a type the contact stopped by link **then** each shows `ConfirmDangerous` with the §6.5 text before anything is sent. | NTF-048 |
| NTT-052 | a11y | **Given** each rendered email in light and dark clients **when** checked **then** it has a plain-text part, 16px text, 4.5:1 contrast, no image-only content and visible text links. | NTF-049 |
| NTT-053 | e2e-web | **Given** a Home exception for a bounced notice **when** it is opened on web **then** the log opens filtered to that notice; on mobile the notice detail opens. | NTF-050 |
| NTT-054 | integration | **Scenario #6, notice side.** **Given** a REPLACE with a `held` replacement and a DELIVER not yet `assigned` with a due time **when** the status notice is built **then** it says a replacement is being arranged and holds no date, window or estimate; once `assigned` it holds the date. A notice for the old unit's COLLECT never says it was collected before `completed`. | NTF-006, NTF-004 |
| NTT-055 | integration | **Given** a status change to `proposed`, `approved` or `blocked`, or a vendor promise change **when** the event is planned **then** no customer notice is created; an observation note is never in any payload. | NTF-004, NTF-006 |
| NTT-056 | integration | **Given** `handover.acknowledge` through a link **when** it commits **then** one `handover_acknowledged` goes to the billing contact and one to the acknowledging recipient, or one only when the addresses are equal. | NTF-002, NTF-007 |
| NTT-057 | a11y | **Given** S01 to S06 **when** axe runs and text is scaled to 200% **then** there are no violations and no clipped text, status is announced politely and badges have icon and text. | NTF-046, NTF-045 |
| NTT-058 | visual | **Given** S01 to S05 in every locale of the enabled set (NTF-011) and the `en-XA` pseudo-locale **when** rendered **then** nothing essential is clipped at 40% expansion, and notice type and status labels exist in every enabled locale. (amended 2026-12-01, integration) | NTF-011, NTF-012 |
| NTT-059 | integration | **Given** attempts sent 23 and 25 months ago, a reporter whose last attached action closed 91 days ago with a report notice and an OTP notice to that reporter, and a reporter at 89 days **when** the retention job runs **then** the 25-month attempt and both attempts to the 91-day reporter show the pseudonym with type, time and status kept, the others are unchanged, and a second run changes nothing. (Wave 7) | NTF-044 |
| NTT-060 | integration | (amended 2026-12-01, integration) **Given** each type in Appendix A.2 **when** it is queued with valid typed fields **then** the email is From "Gearlivo" on the notice subdomain, has no org reply-to, carries the support contact, and has no free-text field in its template schema; **given** a platform type not in Appendix A.2 **then** the build fails; **when** `notice.retry` is called on one **then** `NOTICE_NOT_RETRYABLE`. | NTF-051 |
| NTT-061 | integration | (amended 2026-12-01, integration) **Given** an org with an owner, an operations member holding `org.settings.manage`, a warehouse member and an owner with an unverified email **when** `platform_incident`, `trial_ending` and `org_closed` are planned **then** recipients are: settings managers with verified email; verified owners; the owner snapshot on the close event. **Given** a privacy request in the platform queue **then** `privacy_request_new` goes to the operator and `privacy_request_received` to the requester only. **Given** no resolvable address **then** `suppressed` with `no_verified_contact`. | NTF-052 |
| NTT-062 | integration | (amended 2026-12-01, integration) **Given** a `kit_order_status` notice for a buyer with no org, and a `privacy_request_outcome` for a request routed to org A **when** stored **then** the first is in the platform table and `app_user` reads zero rows of it, and the second has `org_id` A and is invisible to org B (`404 NOT_FOUND`); **when** the LGL retention job runs at 24 months **then** both addresses are pseudonymised. | NTF-053 |
| NTT-063 | integration | (amended 2026-12-01, integration) **Given** an org with `email_disabled`, an opted-out owner and an abuse suspension **when** `breach_notice` and `payment_failed` are queued at 23:30 org time **then** both are sent at once; **given** a `demo` org **then** none is planned; **given** the fact no longer holds at send time **then** `suppressed` with `fact_changed`. | NTF-054, NTF-038 |
| NTT-064 | integration | (amended 2026-12-01, integration) **Given** three orgs with simulated sends, bounces and complaints over 7 days **when** the daily count runs **then** per-org, per-subdomain counts and 7-day rates match, platform-only notices count under `platform`, and rows older than 90 days are gone. **Given** org A is marked held **when** `rental_reserved`, `otp`, `member_invite` and `trial_ending` are queued for A **then** `rental_reserved` stays `queued` and unsent, the other three are sent, and after its send-by `rental_reserved` is `failed` (`expired_unsent`); setting and clearing the mark each write an audit event. | NTF-055 |
| NTT-065 | integration | (amended 2026-12-01, integration) **Given** a `hi-IN` owner and a platform type with only an `en-IN` reviewed template **when** sent **then** it is in `en-IN`; with a reviewed `hi-IN` template it is in `hi-IN`. **Given** `kit_order_status` at `dispatched` with a claim key **then** the key is encrypted in the outbox, redacted after acceptance and absent from logs. | NTF-056 |
| NTT-066 | unit | (amended 2026-12-01, integration) **Given** the code-defined catalogue **when** read **then** it contains every Appendix A.2 type with its owner spec, recipient kind, fields and send-by, contains no `maintenance_planned`, and each org-scope type in Appendix A has scope `org`. | NTF-051, NTF-052 |
| NTT-067 | integration | (added 2026-12-01, integration) **Given** a v1 build **when** `rental.reserve`, `action.approve` of an EXTEND, and `handover.acknowledge` through a link commit **then** `rental_reserved` is planned and sent once, the `action.state_changed` and acknowledgement outbox records exist, and **no** `action_status_changed` or `handover_acknowledged` notice and no delivery attempt is created; **given** the v1.x enabled-types list **then** the same records plan their notices. | NTF-057 |

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| NTF-OQ-01 | Should email notices follow quiet hours (no sends at night)? | No in P0. Email does not interrupt. The field is reserved for WhatsApp and SMS (P1). | |
| NTF-OQ-02 | Manual retry cap and spacing | 3 manual retries, 1 per minute (NTF-029, NTF-031) | |
| NTF-OQ-03 | How long does a failed-notice Home exception stay? | Until delivered, subject closed, or 14 days | |
| NTF-OQ-04 | Send-by times and backlog banner threshold (Appendix A; 15 minutes) | As in Appendix A | |
| NTF-OQ-05 | Who owns the final wording of `action_status_changed` for extension and service cases? | One template here; `exn.notice.*` and `svc.status.*` supply only the label and fields | |
| NTF-OQ-06 | Delivery log retention | 24 months, then the address fields are pseudonymized (type, time and status kept) | Answered 2026-10-29 by privacy-terms-and-data-lifecycle Appendix A row R10 (24 months), with the reporter exception of row R09 and conflict C3: attempts to a reporter are pseudonymized at the 90-day mark (NTF-044) |
| NTF-OQ-07 | Resend content retention: the provider keeps email bodies, which hold links for `link_issued` | Use the shortest retention on the plan; links are single-purpose and expire; confirm in the research | Answered 2026-10-29 by privacy-terms-and-data-lifecycle Appendix A row R36 and conflict C13: the email provider is listed as a sub-processor and the shortest content retention on the plan is used. The exact plan setting is still to confirm in the research |
| NTF-OQ-08 | Fixed overdue cadence in P0 (first working day, then every 2 working days, 3 times) before `reminders-and-channels` makes it configurable | As NTF-005 | |
| NTF-OQ-09 | Should a logo be allowed on notices in P0? | No. Text only; logo with COM-06's reshaped branding in P1 | |
| NTF-OQ-10 | A bounce on `otp`: should the user be told on the sign-in screen? | No. Sign-in must not reveal account existence (WSP-002) | |
| NTF-OQ-11 | (amended 2026-12-01, integration) Platform notices to people outside any org (label-kit buyers, privacy requesters in the platform queue, owners after purge) need a platform table outside org RLS. Accept that under ADR-0019? | **Yes**: a `platform` table read only by `platform_ops`, no link to tenant rows, LGL retention (NTF-053). Founder to confirm with ADR-0019 | Decided (founder, 2026-12-01): proposed default (ADR-0019 is Accepted, 2026-12-01) |
| NTF-OQ-14 | (added 2026-12-01, integration) H-33 #3 puts field screens and secure-link pages in English + Hindi at launch; office web is English. Do system notices (OTP, invite, acknowledgement link, reservation, due, overdue) also need approved `hi-IN` templates at launch? | **Yes**: the enabled set is `en-IN` + `hi-IN`, so a recipient who opens a Hindi link page also gets the notice in Hindi. If no, the enabled set for notices is `en-IN` only and NTF-011 falls back to English | Decided (founder, 2026-12-01): proposed default (Hindi notice templates at launch: yes; the enabled set stays `en-IN` + `hi-IN`) |
| NTF-OQ-12 | (amended 2026-12-01, integration) Should platform notices honour an owner's wish to stop billing reminders (`trial_ending`, `plan_limit_near`)? | **No opt-out** for any platform notice (SUB-OQ-14, NTF-054); each is sent once per event. Founder to confirm | Decided (founder, 2026-12-01): proposed default |
| NTF-OQ-13 | (amended 2026-12-01, integration) What is held when an org is held for review for bounces or complaints: only optional org notices, or every org-scope notice except sign-in and invites? | **Every org-scope notice except `otp` and `member_invite`**, kept queued until released or the send-by passes (NTF-055); platform notices never held. Founder to confirm | Decided (founder, 2026-12-01): proposed default |

## 9. Traceability

All 57 requirements (NTF-001…057) are proven by at least one test (NTT-001…067; NTF-057 by NTT-067); the Wave 7 amended NTF-016, NTF-021 and NTF-044 by NTT-018, NTT-023, NTT-047 and NTT-059; the platform notice requirements NTF-051..056 by NTT-060..066, and the amended NTF-038 by NTT-063 (amended 2026-12-01, integration). Every test proves at least one requirement. Every screen (NTF-S01…S06) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

## Appendix A: Notice catalogue

`notice.type` is fixed and code-defined (NTF-003). Opt-out "yes" means the contact can stop it (NTF-033). At launch (D-4, H-33) the enabled set of NTF-011 is `en-IN` and `hi-IN` (English and Hindi on field and link pages, English on the office web): every Appendix A type ships approved templates in both (NTF-012, subject to NTF-OQ-14), while Appendix A.2 platform types need only `en-IN` (NTF-056). The seven-language goal (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`) is kept for v1.x. Templates are human-translated and versioned, with the fallback chain of NTF-011 ending in `en-IN` (amended 2026-12-01, integration). "Retry" is whether `notice.retry` may be used (NTF-030).

| Type | Trigger (event, owner) | Recipient | Opt-out | Retry | Send-by | Still true if (NTF-006) |
|---|---|---|---|---|---|---|
| `rental_reserved` | `rental.reserve` commits (GP-034, rental-golden-path) | Customer billing contact | yes | yes | 7 days | Rental is not `cancelled` |
| `handover_acknowledged` | `handover.acknowledge` commits through a `handover_ack` link (GP-034, LNK-029) | Billing contact, and the acknowledging recipient (one if the address is equal) | yes | yes | 7 days | The line is `out` or later (acknowledgement stands) |
| `line_returned` | `return.scanIn` commits a line to `returned` (GP-034) | Billing contact | yes | yes | 7 days | Line status is `returned` |
| `return_due_soon` | Hourly scan: working day before the line end date, 09:00 org time (NTF-005) | Billing contact | yes | yes | end of the due day | Line is `out`, not returned, end date unchanged |
| `return_overdue` | Hourly scan: first working day after the end date, then every 2 working days, max 3 (NTF-005) | Billing contact | yes | yes | 24 hours | Line is `out`, not returned |
| `action_status_changed` | `action.state_changed` for a customer-visible label (smart-actions SA-053, extensions EXN-030, service-and-replacement SVC-031); never `proposed`, `approved`, `blocked`, vendor promise changes or notes | Recipient and billing contact of the rental or report (reporter for `issue_report`) | yes | yes | 7 days | The action's state still equals the state claimed; any date shown meets SVC-031 |
| `otp` | Sign-in code (WSP-001), contact verification code (CUR-016), link OTP (LNK-017) | The address entered, the proposed address (verification), or the active verified address (link OTP) | **no** | **no** | 10 minutes | Code not yet used or expired |
| `contact_changed` | Contact version replaces a different earlier email (CUR-022) | The **previous** address (snapshot on the event) | **no** | yes | 7 days | Always |
| `member_invite` | `member.invite` / `member.resendInvite` (WSP-009, WSP-013) | The invited address | **no** | **no** (use Resend invite) | 24 hours | Invite is pending |
| `link_issued` | `link.issue` with "Email it" (LNK-009) | The recipient's active verified address | **no** | **no** (issue a new link) | until the link expires | Link is `active` |

Types added to the vocabulary by this spec's asks: `contact_changed`, `link_issued`, `member_invite`. Vendor assignment events (`vendor_assignment.status_changed`) create no customer notice; the vendor's link and code emails use `link_issued` and `otp` in the vendor's locale. Finance sends no notice in P0. P1 (COM-05..07, `reminders-and-channels`): pickup, invoice-due and vendor-delay reminders, configurable timing, WhatsApp and SMS.

## Appendix A.2: Platform notice catalogue (amended 2026-12-01, integration)

Scope `platform` (NTF-051..056). Every row: From "Gearlivo", typed fields only, **no opt-out**, **no quiet hours**, `notice.retry` refused, outbound only, `en-IN` plus reviewed locales (NTF-056). Typed fields and the "still true if" rule are defined by the owning spec; this table registers the type, recipient kind and storage. "Org" storage means `org_id` under RLS; "Platform" means the NTF-053 platform table (user-level notices have no single org). Send-by values are proposed here; an owning spec that states one wins.

| Type | Owner (trigger) | Recipient kind (NTF-052) | Storage | Send-by | Slice |
|---|---|---|---|---|---|
| `trial_ending` | SUB-043 (7 and 2 days before trial end) | `org_owners` | Org | 24 hours | v1 |
| `trial_ended` | SUB-043 | `org_owners` | Org | 24 hours | v1 |
| `plan_invoice_issued` | SUB-043 | `org_owners` | Org | 7 days | v1 |
| `payment_received` | SUB-043 | `org_owners` | Org | 7 days | v1 |
| `payment_failed` | SUB-034, SUB-043 | `org_owners` | Org | 24 hours | v1 |
| `plan_limit_near` | SUB-043 | `org_owners` | Org | 7 days | v1 |
| `plan_limit_reached` | SUB-043 | `org_owners` | Org | 24 hours | v1 |
| `plan_changed` | SUB-043 | `org_owners` | Org | 7 days | v1 |
| `legal_update` | LGL-005 (publication; 7 days before effect) | `affected_users` (terms, privacy); `org_owners` (DPA) | Platform (user-level) for terms and privacy; Org for DPA | 7 days | v1 |
| `privacy_request_received` | LGL-014 | `requester` | Org if routed to an org, else Platform | 24 hours | v1 |
| `privacy_request_new` | LGL-014 | `request_handler` | Org if routed to an org, else Platform | 24 hours | v1 |
| `privacy_request_outcome` | LGL-015 | `requester` | Org if routed to an org, else Platform | 7 days | v1 |
| `account_deletion_scheduled` | LGL-029 | `self` | Platform (user-level) | 1 hour | v1 |
| `account_deleted` | LGL-032 (sent before the address is erased) | `self` | Platform (user-level) | 1 hour | v1 |
| `org_closed` | LGL-036 | `owner_snapshot` | Org | 24 hours | v1 |
| `org_deletion_warning` | LGL-036 (7 days and 1 day before purge) | `owner_snapshot` | Org | 24 hours | v1 |
| `org_deleted` | LGL-036 (after purge, before owner addresses are pseudonymised) | `owner_snapshot` | Platform | 24 hours | v1 |
| `breach_notice` | LGL-026, LGL-027 (`breach.notify`) | `org_owners` of each affected org | Org | 24 hours | v1 |
| `support_session_opened` | ADM-026 | `org_owners` | Org | 1 hour | v1 |
| `support_session_summary` | ADM-026 | `org_owners` | Org | 24 hours | v1 |
| `org_suspended` | ADM-013 | `org_owners` | Org | 1 hour | v1 |
| `org_unsuspended` | ADM-013 | `org_owners` | Org | 1 hour | v1 |
| `platform_incident` | OPS-027 (declared, updated, resolved) | `settings_managers` in affected orgs | Org | 1 hour | v1 |
| `platform_maintenance` | OPS-027, OPS-028 (`notice-broadcast` in v1; ADM-043 console in v1.x) | `settings_managers` in affected orgs | Org | until the maintenance start | v1 |
| `platform_app_update` | REL-022 | `settings_managers` (as OPS-027) | Org | 7 days | v1 |
| `kit_order_status` | MKT-032 (each status change, including `requested`; field `status`; at `dispatched` courier name, tracking number and the claim key as a secret, MKT-033) | `kit_buyer` | Platform | 7 days | v1 |

Not platform notices: lead and marketing email (MKT-030, marketing sender outside this pipeline). Withdrawn: `maintenance_planned` (use `platform_maintenance`). v1.x candidates that still need a row here first: `tax_invoice_issued`, `payment_link_issued`, `billing_period_upcoming`; a PTI customer-payment notice would need a name other than `payment_received`, which is SUB's.

## Appendix B: Resend event to status mapping

Events are applied by precedence (NTF-024). Subscribed events are only the ones below. `email.received`, `email.opened` and `email.clicked` are never subscribed (NTF-021, NTF-028).

| Resend event | `delivery_attempt.status` | Notes |
|---|---|---|
| (API call accepted, `email.sent`) | `sent` | The provider message id is stored |
| `email.delivered` | `delivered` | Highest non-terminal |
| `email.delivery_delayed` | stays `sent` | Flag "delayed" on the attempt |
| `email.bounced` | `bounced` | Terminal. Address marked undeliverable (NTF-025) |
| `email.failed` | `failed` | Terminal. Reason `provider_rejected` or `invalid_recipient` |
| `email.suppressed` | `bounced` | Reason `provider_suppressed` (provider holds the address back) |
| `email.complained` | stays `delivered` | Flag "Reported as spam"; contact opts out of optional types (NTF-026) |
| `email.scheduled` | not used | Gearlivo does its own scheduling |
