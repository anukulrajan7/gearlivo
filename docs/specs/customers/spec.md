# Customers — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-27 · amended 2026-10-29 (Wave 7: structured billing-address `state` from [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) §5.z; time-based pseudonymisation from [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A row R08, conflict C7). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new requirements CUR-048 and CUR-049 carry the tag `v1`; new tests are CUT-051…CUT-053.
- **Amended (slice audit):** 2026-12-01 (queue #109 follow-up): tags checked against the v1 cut ([launch-scope §7.1](../../strategy/launch-scope.md#71-what-is-in-what-is-manual-what-waits): customer orgs, recipients, addresses and versioned, append-only contact changes in v1; OTP verification of a changed email is v1.x and the change shows "Not verified" until then; phone verification stays gated on TRAI DLT, CUR-044). CUR-022 moves v1 → v1.x; CUR-016, CUR-017 and CUR-018 get clause-level v1.x notes (the first-contact verification of CUR-015 stays v1, because notices and acknowledgement links need a verified email); tests noted; CUR-OQ-11 and CUR-OQ-12 added (superseded 2026-12-01, founder: CUR-OQ-11, changed-email verification is v1) (amended 2026-12-01, review). Changed rows are marked "(amended 2026-12-01, slice audit)". No behaviour changed. Status stays Draft.
- **PRD IDs owned:** CUS-01, CUS-02, CUS-03
- **PRD IDs contributed:** COM-02 (contact channel preferences; the delivery side is owned by notifications), FND-06 (audit events), FND-05 (searchable customer fields), §9.2 tenant isolation, §9.4 privacy
- **§5.2 scenarios tested:** #12 (customer contact data amended mid-rental)
- **Research:** [`docs/research/customers.md`](../../research/customers.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md) (Appendix A), [rental-golden-path](../rental-golden-path/spec.md)
- **Platforms:**
  - Web admin: full.
  - Mobile: read-only customer and recipient view.
- **Prefixes:** requirements `CUR-` · tests `CUT-` · screens `CUR-S` · open questions `CUR-OQ-` · copy namespace `cur.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). Permission defaults live in the workspace-and-team [Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); this spec proposes rows in §5.x and never edits that matrix.

## 1. Job to be done

An operator at a 300-laptop rental business takes a call from a corporate client: "Our IT admin Meera left. Send everything to Rohan from now on." The operator must change who gets the notices without breaking the rentals already out, and without anyone being able to redirect another company's mail by mistake.

The same operator needs to see, for one client company, which devices are out, with whom, what is due, and (if the owner allows) what they owe. When an employee leaves the client company holding a laptop, the system must say "collect it first" instead of quietly losing track of it.

Today this is a spreadsheet of contacts, plus phone numbers in WhatsApp. Nobody knows which email was valid on the day a notice went out.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Customer organization: legal name, GSTIN (stored only), billing address with a structured state (Wave 7), billing contact, several delivery addresses | Tax invoices and GST computation → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) (PTI). This spec stores the state; PTI reads it for the place of supply |
| Recipients (employees of the customer): name, employee ID, email, phone, delivery address, active/inactive | Corporate client viewer and approval hierarchy → outline `corporate-client-access` (CUS-05, CUS-06) |
| Versioned contacts; email change verified by a one-time code sent to the **new** email; history append-only | SMS or WhatsApp verification (TRAI DLT; PRD §9.5) → P1 channels |
| Linking a rental line to a recipient and the paying customer (CUS-02 rules) | Creating rentals and lines → [rental-golden-path](../rental-golden-path/spec.md) |
| Customer detail: rental history, active asset count, recipients, delivery addresses, contact history, gated balance | The balance calculation → `rental-finance` (this spec only shows it) |
| Recipient detail: current devices | Custody movements and COLLECT actions → rental-golden-path, `smart-actions` |
| Contact channel preferences stored on the customer or recipient (COM-02, contributed) | Sending notices, delivery attempts, opt-out links → `notifications`, `secure-links` |
| Possible-duplicate warnings; pseudonymization rule for erasure requests and the 3-year time rule (Wave 7, CUR-049) | CSV import of customers → [onboarding-and-import](../onboarding-and-import/spec.md); customer search → `search-and-history` |
| Mobile read-only view | Editing on mobile (web only in P0) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | A customer or recipient can exist before its first rental. They are **master data about the paying business and the people who hold devices**, not work items. Nothing here can be assigned, scheduled or tracked as to-do. Every action that matters (collect, deliver) is a typed Smart Action owned elsewhere. |
| Can people send free-form messages to each other here? | No. The only messages are fixed-wording system emails (verification code, "contact changed"). There is no message field, no notes field and no reply path. |
| Would this look at home in a generic project or helpdesk tool? | A contact list would, so the drift risks below are the boundary. Customer detail shows **rentals and devices**, never a pipeline, deals or conversation. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Customer detail gets a "notes" or activity feed | No notes, no comments. The only history is **contact versions** (verified emails and phones) and audit events. Each is a typed record, not a message. |
| Contact history turns into a conversation log (calls, emails sent) | The history lists **versions of who the contact was**, with verification status. It records no calls, no email bodies, no replies. |
| Customers get stages (lead, prospect, won) or an owner/assignee | No stages and no account owner. Status of a customer is derived from rentals only. |
| "Email the customer" button, templates, or an inbox of replies | Outbound system emails are fixed and generated by other specs. No compose, no inbox, no parsing (scope-and-guardrails §2). |
| Tags, custom fields, custom categories | None. Fixed fields only. |
| Recipient "task" or reminder to follow up | Not allowed. If a device must come back, the UI proposes a typed COLLECT action. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `customer.read`, `customer.manage`, `recipient.manage`, `contact.change`; sees balance with `finance.read` (full ledger) | Nothing here is withheld |
| `operations` | `customer.read`, `customer.manage`, `recipient.manage`, `contact.change` (CUR-OQ-02) | Customer-level balance (their `finance.read` is rental-level only, CUR-OQ-05) |
| `warehouse` | `customer.read` **scoped**: recipient name and delivery address, only for recipients on the actions assigned to them (CUR-029) | Customers screens, email, phone, employee ID, GSTIN, billing data, balance, any write |
| `technician` | none | Any customer or recipient data |

**All** default permissions are in [Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); new rows proposed here are in §5.x. A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Customers

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-001 | When a user with `customer.manage` submits `customer.create` with a legal name and a billing contact (name and email), the system shall create the customer in the active organization. GSTIN, billing address and delivery addresses are optional. | event | CUS-01 | v1 |
| CUR-002 | Where a GSTIN is entered, the system shall store it uppercased after a 15-character format check, and shall not call any external lookup, compute any tax, or use it to decide any price. This spec computes no tax. payments-and-tax-invoices may read the GSTIN's 2-digit state code only as the place-of-supply fallback when the billing address has no state (PTI-011). (amended 2026-10-29, Wave 7) | optional | CUS-01 | v1 |
| CUR-003 | When a customer is created or its legal name or GSTIN is changed, and another customer in the same organization has the same normalized legal name (case, spacing and punctuation ignored) or the same GSTIN, the system shall succeed, return a `POSSIBLE_DUPLICATE` warning that names the matches, and record in the audit event that the warning was shown. It shall not block. | event | CUS-01 | v1 |
| CUR-004 | The system shall let a customer have several delivery addresses (label, lines, city, state, 6-digit PIN). Removing an address that any recipient, rental or action references shall only retire it: it stays on history and cannot be chosen again. | ubiquitous | CUS-01 | v1 |
| CUR-005 | When `customer.update` is submitted with a stale `expected_version`, the system shall reject it with `STALE_STATE`. When it changes any field, the system shall write an audit event. It shall reject a change to the billing contact email with `VALIDATION_FAILED` and direct the user to the contact change flow (CUR-016). | event | CUS-01, FND-06 | v1 |
| CUR-006 | The system shall not provide any command to delete a customer or recipient. A customer with rentals, custody or ledger history shall remain readable for its life. | ubiquitous | CUS-01, §5.1 #3, #9 | v1 |

### 4.2 Recipients and custody mapping

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-007 | When a user with `recipient.manage` submits `recipient.create` for a customer with a name and an email, the system shall create an active recipient belonging to exactly that customer. Employee ID, phone and delivery address (one of that customer's addresses) are optional. A second active recipient of the same customer with the same employee ID shall be rejected with `VALIDATION_FAILED`. | event | CUS-02 | v1 |
| CUR-008 | When `recipient.update` is submitted, the system shall change name, employee ID, phone, delivery address or preferences, and write an audit event. It shall reject a change to the email with `VALIDATION_FAILED` (use CUR-016) and reject a stale `expected_version` with `STALE_STATE`. | event | CUS-02, FND-06 | v1 |
| CUR-009 | If `recipient.deactivate` is submitted for a recipient who is the current custodian of any asset, or is linked to any rental line that is `reserved` or `out`, then the system shall reject it with `RECIPIENT_HOLDS_DEVICES`, listing those devices and lines. The UI shall then offer "Propose COLLECT" for each device, which starts `action.propose` for a COLLECT. The system shall never create the COLLECT itself and never move, release or forget custody as part of deactivation. | unwanted | CUS-02, §5.1 #3 | v1 |
| CUR-010 | When a recipient is inactive, the system shall hide them from new-rental and link pickers, send no notice to their contact, and keep all their history. A user with `recipient.manage` may reactivate them with `recipient.update`. An attempt to link an inactive recipient shall be rejected with `RECIPIENT_INACTIVE`. | state | CUS-02 | v1 |
| CUR-011 | When a rental line is linked to a recipient, the system shall require that the recipient is active and belongs to the rental's customer, so that every line shows both the individual recipient and the paying customer. A device can have exactly one recipient and one paying customer at a time. Rental commands (owned by rental-golden-path) shall call this rule. | event | CUS-02 | v1 |
| CUR-012 | The recipient detail shall list the recipient's current devices: every asset whose current custodian is that recipient, plus lines linked to them that are `reserved` or awaiting acknowledgement, each with its derived label (`overdue`, `returning`, `awaiting acknowledgement`). | ubiquitous | CUS-02 | v1 |

### 4.3 Versioned, verified contacts

A **contact** is the (name, email, phone) of the customer's billing contact or of a recipient. Its **verification status** applies to the email in P0. Phone numbers are stored and shown as "not verified" until phone verification is available (CUR-043..CUR-045; SMS needs TRAI DLT).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-013 | The system shall store each change to a contact as a new immutable **contact version**, and each lifecycle step of a version (`proposed`, `verified`, `superseded`, `cancelled`, `expired`, `erased`) as an appended event. No contact version or event row shall ever be updated or deleted by any command; the database shall reject `UPDATE` and `DELETE` on them. The only exception is the privacy procedure in CUR-034. | ubiquitous | CUS-03, §5.1 #9 | v1 |
| CUR-014 | The system shall allow at most one **active** version and at most one **pending verification** version per contact. When a new email is proposed while another proposal is pending, the earlier proposal shall be cancelled. | ubiquitous | CUS-03 | v1 |
| CUR-015 | When a customer or recipient is created, the system shall store the first contact version as pending verification and send a code to its email (CUR-016). Until it is verified the contact has no active version. | event | CUS-03 | v1 |
| CUR-016 | When a user with `contact.change` submits `contact.change.propose` with a new email (and optionally a new name or phone) that differs from the active email, the system shall create a pending version and send a 6-digit one-time code to the **new** email as a system email (`otp`). The code shall never be displayed to the proposer, stored in plain text, logged or put in an audit event. The pending version shows "Not verified" (CUR-039) and the previous verified version stays active (CUR-019) until the code is verified. Verifying a changed email is v1 (CUR-OQ-11, decided 2026-12-01; reverses the slice-audit retag). (amended 2026-12-01, founder-accepted; CUR-OQ-11) | event | CUS-03 | v1 |
| CUR-017 | The code shall be valid for 10 minutes and single-use. After 5 wrong entries the system shall invalidate it and respond `RATE_LIMITED`. `contact.resendVerification` shall issue a fresh code and invalidate the previous one, at most 3 times per proposal. A proposal not verified within 24 hours shall become `expired` (CUR-OQ-03). Expired, wrong and used codes shall all return the same `OTP_INVALID`. These rules apply to the first-contact code (CUR-015) and to a changed-email code (CUR-016), both in v1. (amended 2026-12-01, founder-accepted; CUR-OQ-11) | unwanted | CUS-03, §9.4 | v1 |
| CUR-018 | When `contact.verify` receives the correct code, the system shall, in one transaction, make the pending version `active`, mark the previous active version `superseded`, record who verified and when, and write an audit event. It activates a first contact version (CUR-015), which has no previous version, and a changed email (CUR-016), both in v1. (amended 2026-12-01, founder-accepted; CUR-OQ-11) | event | CUS-03 | v1 |
| CUR-019 | While a proposal is pending, the previously verified version shall remain the active contact. Notices and one-time codes that are due shall continue to go to it until `contact.verify` succeeds, and shall go to the new version from then on. | state | CUS-03, §5.2 #12 | v1 |
| CUR-020 | The system shall provide one rule for every sender: resolve the target email **at send time** from the active verified version. If there is none (never verified, or the recipient is inactive), the notice shall not be sent and the customer shall show "No verified contact" until fixed. A notice already sent is never rewritten. | ubiquitous | CUS-03, COM-02 | v1 |
| CUR-021 | When a change keeps the active email and changes only the name or phone, the system shall append a new active version that carries the earlier verification, labelled "carried", and shall not send a code. | event | CUS-03 | v1 |
| CUR-022 | When a version becomes active and replaces a different earlier email, the system shall send one system email to the **previous** active email saying that the contact was changed on that date, with the customer name and nothing else. This notice cannot be opted out. (amended 2026-12-01, founder-accepted; CUR-OQ-11: back in v1. It fires when a verified changed email replaces an earlier one, and CUR-016…018 are v1.) | event | CUS-03, §9.4 | v1 |
| CUR-023 | The contact history shall list every version of that contact, newest first, with name, email, phone, status label, proposed-by, proposed time, verified time and verification method (`code` or `carried`), so that both the old and the new contact stay visible after a change. | ubiquitous | CUS-03 | v1 |
| CUR-024 | If a link, one-time code or secure-link OTP is requested for a recipient or billing contact that has no active verified version, then the system shall refuse it with `CONTACT_UNVERIFIED`. Secure-links and notifications shall call this rule. | unwanted | CUS-03, §9.2 | v1 |

### 4.4 Customer and recipient detail

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-025 | The customer detail shall show: legal name and GSTIN; billing address and billing contact with its verification label; delivery addresses; recipients with status; rental history (newest first, each rental with its status); active asset count; and the contact history. It shall have no notes, comments or activity feed. | ubiquitous | CUS-01 | v1 |
| CUR-026 | The active asset count shall be the number of distinct assets in lines of this customer's rentals whose status is `out`. | ubiquitous | CUS-01 | v1 |
| CUR-027 | Where the user has `finance.read` at full-ledger scope, the customer detail shall show the balance as supplied by rental-finance, with its amount qualifier (`billed`, `collected`). This spec shall not compute it. Otherwise the balance region shall not render at all, and shall never show a zero. | optional | CUS-01, FIN-05 | v1 |

### 4.5 Channel preferences (contributes COM-02)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-028 | The system shall store on each customer billing contact and each recipient: whether email is enabled (the only channel in P0) and a set of opted-out `notice.type` values. Preferences stay when the contact version changes. `otp` and the contact-changed notice (CUR-022) can never be opted out. Notifications honours them at send time. | ubiquitous | COM-02, CUS-03 | v1 |

### 4.6 Access, privacy, audit and isolation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-029 | Where a user has the `warehouse` role, the system shall expose only the recipient's name and delivery address, and only for recipients on actions assigned to that user. The sync projection for these devices shall contain no email, phone, employee ID, GSTIN, billing data or contact history. | optional | §9.4, CUS-02 | v1 |
| CUR-030 | The system shall expose no customer, recipient or contact data to the `technician` role, in the API or in sync. | ubiquitous | §9.4 | v1 |
| CUR-031 | If a request targets a customer, recipient or contact of an organization other than the session's active organization, then the system shall respond `404 NOT_FOUND`, revealing nothing. Rows are isolated by forced row-level security. | unwanted | §9.2 | v1 |
| CUR-032 | The system shall write an append-only audit event, with actor and time, for every command in §5 and every denied attempt. Audit events for contact changes shall refer to contact version IDs and field names, not to email or phone values. | ubiquitous | FND-06, §9.4 | v1 |
| CUR-033 | The system shall check `customer.manage`, `recipient.manage` and `contact.change` on the server for every command, before validation, whatever the UI shows. A permission revoked while the page is open shall cause the next command to fail with `FORBIDDEN`. | ubiquitous | FND-02 | v1 |
| CUR-034 | When an erasure request for a recipient or contact is approved (CUR-OQ-04, LGL-018), or when the time rule of CUR-049 is met, an owner-run, audited operational procedure (or, for CUR-049, the retention job) shall replace the personal fields (name, email, phone, employee ID, address text) with a pseudonym such as "Erased recipient 7F3A" and append an `erased` event. It shall keep the custody events, rental lines, dates and asset links that refer to the recipient's ID. It shall not edit the custody events themselves. (amended 2026-10-29, Wave 7) | event | §9.4, §5.1 #3 | v1 |
| CUR-035 | The system shall keep email, phone and names out of logs, analytics events and error reports. Personal values appear only in the customer and contact tables and the screens that read them. | ubiquitous | §9.4 | v1 |

### 4.7 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-036 | The customer list shall search by legal name, GSTIN, recipient name or recipient email, and filter by "has active devices" and "contact not verified". Sorting, filtering and paging shall be server-side. | ubiquitous | CUS-01, FND-05 | v1 |
| CUR-037 | When a user is about to deactivate a recipient or submit a contact change, the UI shall use `ConfirmDangerous` with the consequence text from §6.5. | event | §3.4 | v1 |
| CUR-038 | The verification step shall use `OtpStep`, show the new email masked, show a resend countdown, announce errors in a polite live region, and support one-time-code autofill. | ubiquitous | CUS-03 | v1 |
| CUR-039 | The UI shall show "Not verified" contacts, possible-duplicate warnings and "No verified contact" with an icon and text, never colour alone, and shall show the verified or carried label next to each active contact. | ubiquitous | CUS-03 | v1 |
| CUR-040 | On mobile the customer and recipient views (CUR-S09, CUR-S10) shall be read-only (no write controls; a line "Edit on the web app"); the mobile views are v1.x (CUR-OQ-12, decided 2026-12-01; the field app is a job runner, H-33 #7). While offline, both platforms shall show the synced copy with `StaleLabel`, and disable every command with `common.needsConnection`. | state | CUS-01, §3.4 | v1 |

### 4.8 Locale, phone verification, vendor contacts and import void (Wave 5)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CUR-041 | The system shall store `preferred_locale` on each contact version (billing contact and recipient), one of the seven locales in `_vocabulary.md` §15 (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`; H-24), or empty. Resolving the contact's locale at send time shall follow: contact `preferred_locale` → organization default locale (`org.settings.update`, workspace-and-team) → `en-IN`. Notices, secure-link pages and AI text for that contact shall all use this one resolver. A change to `preferred_locale` alone shall append a "carried" version (CUR-021) and send no code. | ubiquitous | CUS-03, H-24 | v1.x |
| CUR-042 | The system shall expose a read function `contact.locale(contactId)` that returns the resolved locale and whether it came from the contact, the organization or the default. It shall return no email or phone. | ubiquitous | H-24 | v1.x |
| CUR-043 | Where phone verification is enabled for the organization, when a user with `contact.change` submits a phone that differs from the active phone, the system shall create a pending phone verification and send a 6-digit one-time code to that phone. It shall follow CUR-017 exactly (10 minutes, single-use, 5 wrong entries then `RATE_LIMITED`, resend at most 3 times, uniform `OTP_INVALID`) and CUR-016 (the code is never shown to the proposer, stored in plain text, logged or put in an audit event). On success the phone version shall show "Phone verified" with method `code`. | optional | CUS-03, AVR-OQ-05 | v1.x |
| CUR-044 | The system shall keep **email OTP as the P0 verification path**. Phone verification by SMS needs TRAI DLT registration (sender ID and template). Until the DLT feature flag `sms.dlt_registered` is on for the deployment, phone verification shall be unavailable: phones keep the label "Not verified", `contact.verify` with `channel = phone` returns `VALIDATION_FAILED` with the field error `cur.error.phoneVerifyUnavailable`, and no feature may treat a phone as proof of identity. A call-back or missed-call check may replace SMS (CUR-OQ-10). | state | §9.4, AVR-OQ-05 | v1 |
| CUR-045 | Where a phone is verified, the system shall expose a read function `contact.phoneVerified(contactId)` for the AI voice receptionist (caller ID can then count as verified) and for WhatsApp consent in rental-messaging. A later change of the phone shall clear the verified state until the new phone is verified. The consent record itself stays owned by rental-messaging. | optional | AVR-012, MSG-008 | v1.x |
| CUR-046 | The contact verification flow (CUR-014..CUR-024, including `contact.change.propose`, `contact.verify`, `contact.resendVerification`, send-time resolution and `CONTACT_UNVERIFIED`) shall apply unchanged to **vendor contacts** (contact person email, phone, preferred language) owned by [vendors](../vendors/spec.md). The contact version store shall carry `owner_kind` (`customer`, `recipient`, `vendor`) and `owner_id`. Vendor contacts shall use `preferred_locale` as well. The command permission for a vendor contact is `vendor.manage` (vendors) in place of `contact.change`; verification itself needs no extra permission. | ubiquitous | VND-03, CUS-03 | v1.x |
| CUR-047 | When an import revert (`import.revert`, onboarding-and-import ONB-040) voids a customer, recipient or contact version, the system shall mark it `voided` by appending a compensating event, never by deleting a row. Voided records shall be excluded from lists, search, sync, duplicate checks (CUR-003), employee-ID uniqueness (CUR-007), pickers and the send-time resolver (CUR-020). Their IDs shall not be reused. The customer and recipient creation domain functions shall be callable in batch by the importer, with the same validation and a pending verification per CUR-015. | event | ONB-040 | v1.x |

### 4.9 Billing state and time-based pseudonymisation (added 2026-10-29, Wave 7)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| CUR-048 | The system shall store a customer's billing address as lines, city, a structured `state` and a 6-digit PIN. The `state` shall be chosen from the seeded GST state and union-territory code table (reference data owned by payments-and-tax-invoices, PTI-OQ-22), never typed as free text, and is required whenever a billing address is entered. Where the customer also has a GSTIN whose 2-digit state code differs from the chosen state, the form shall warn and never block. The state is read by payments-and-tax-invoices for the place-of-supply default (PTI-011); this spec computes no tax. | ubiquitous | CUS-01, FIN-11 | v1 |
| CUR-049 | When 3 years have passed since the last rental of a customer or recipient closed (`completed` or `cancelled`), or since its last activity when it never had a rental (for a vendor contact: since its last vendor assignment closed), the retention job (`retention.run`, LGL-021) shall pseudonymise its personal fields by the CUR-034 procedure, with no human step, and write an erasure-ledger entry (LGL-024) and an audit event that hold no personal value. It shall skip, and try again on the next daily run, while the person holds a device, owes or is owed money, or has a rental not yet closed (the same holds as LGL-018). It shall keep the legal name and GSTIN of a customer named on an issued tax invoice for that invoice's retention (LGL Appendix A.3). This follows the single retention schedule (LGL Appendix A row R08); the period is a default pending LGL-OQ-08 (lawyer to confirm) and there is no per-organization setting. | event | §9.4, CUS-03 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). All are **online-only**: they involve verification, uniqueness checks and security decisions that need the server.

| Command | Path (online-only / offline-capable / link-api) | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `customer.create` | online-only | `customer.manage` | Customer + first billing contact version (pending verification) + code email; may return `POSSIBLE_DUPLICATE` warning | `VALIDATION_FAILED`, `RATE_LIMITED` | CUR-001..004, CUR-015, CUR-048 |
| `customer.update` | online-only | `customer.manage` | Fields and delivery addresses saved; `carried` version if name or phone of the billing contact changed | `VALIDATION_FAILED`, `STALE_STATE`, `NOT_FOUND` | CUR-002..005, CUR-021, CUR-028, CUR-048 |
| `recipient.create` | online-only | `recipient.manage` | Active recipient + first contact version (pending verification) + code email | `VALIDATION_FAILED`, `NOT_FOUND`, `RATE_LIMITED` | CUR-007, CUR-015 |
| `recipient.update` | online-only | `recipient.manage` | Fields saved; reactivation; `carried` version if name or phone changed | `VALIDATION_FAILED`, `STALE_STATE`, `NOT_FOUND` | CUR-008, CUR-010, CUR-021, CUR-028 |
| `recipient.deactivate` | online-only | `recipient.manage` | Recipient `inactive` | `RECIPIENT_HOLDS_DEVICES`, `NOT_FOUND`, `STALE_STATE` | CUR-009, CUR-010 |
| `contact.change.propose` | online-only | `contact.change` | Pending version; code to the new email; any earlier pending proposal cancelled | `VALIDATION_FAILED`, `RATE_LIMITED`, `NOT_FOUND` | CUR-014, CUR-016, CUR-017 |
| `contact.verify` | online-only | `contact.change` | Pending version `active`; previous `superseded`; old email notified | `OTP_INVALID`, `RATE_LIMITED`, `NOT_FOUND` | CUR-017, CUR-018, CUR-022 |
| `contact.resendVerification` | online-only | `contact.change` | New code to the new email; old code invalid | `RATE_LIMITED`, `NOT_FOUND`, `OTP_INVALID` (proposal expired) | CUR-017 |

Rules for other specs' commands (not commands here): CUR-011 (`rental.createDraft`, line edits) and CUR-024 (`link.issue`, link OTP) call this spec's domain functions. They return `RECIPIENT_INACTIVE` and `CONTACT_UNVERIFIED`.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `customer.create`, `customer.update`, `recipient.create`, `recipient.update`, `recipient.deactivate`, `contact.change.propose`, `contact.verify`, `contact.resendVerification` |
| CMD §5.2 errors | `409 CONTACT_UNVERIFIED` (`cur.error.contactUnverified`) · `409 RECIPIENT_HOLDS_DEVICES` (`cur.error.recipientHoldsDevices`) · `409 RECIPIENT_INACTIVE` (`cur.error.recipientInactive`) · `422 OTP_INVALID` (already requested by workspace-and-team with `wsp.error.codeInvalid`; **ask:** use the shared key `common.otp.invalid` for both specs) · `404 NOT_FOUND` (shared) |
| Permission keys | `customer.manage`, `recipient.manage`, `contact.change`. `customer.read` already exists in Appendix A.1. |
| Warnings (not errors) | `POSSIBLE_DUPLICATE` is returned in a successful command result; it is not in the error registry (CUR-003) |

**Proposed Appendix A rows** (the integrator adds them; this spec does not edit the matrix):

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `customer.manage` | yes | yes | no | no | customers |
| `recipient.manage` | yes | yes | no | no | customers |
| `contact.change` | yes | yes (CUR-OQ-02) | no | no | customers |

`customer.read` stays as in A.1: owner yes, operations yes, warehouse scoped (recipient name + delivery address on their actions, CUR-029), technician no.

### 5.y Design-system requests

- `OtpStep`: an `inline` variant usable inside a web `Dialog` and a mobile screen, without `LinkPageShell`. Props: masked target, attempts remaining, resend wait, error. DS-S10 describes it only for the link kit.
- `StateBadge` mappings for the new enums in §5.z (contact version status, recipient status), with icon and label, never colour alone.
- No new composite for addresses or contact history. They use `Input` rows and `DataTable` / `RecordList` with `StateBadge`.

### 5.z Cross-spec asks

- **_vocabulary.md:** (1) add `contact_version.status`: `pending_verification`, `active`, `superseded`, `cancelled`, `expired` (and the event `erased`); (2) add `recipient.status`: `active`, `inactive`; (3) add `notice.type` value `contact_changed`; (4) add `contact verification method`: `code`, `carried`.
- **rental-golden-path:** (1) call the CUR-011 rule when a line is linked to a recipient and return `RECIPIENT_INACTIVE`; (2) snapshot the delivery address text on the rental or action at reserve time, since addresses can be retired or edited later (CUR-004); (3) GP-034 sends to the billing contact's **active verified** version resolved at send time (CUR-020), and skips with a visible flag when none exists.
- **notifications:** (1) resolve the target at **send time**, not enqueue time (CUR-019, CUR-020, scenario #12); (2) honour CUR-028 preferences, except `otp` and `contact_changed`; (3) own `contact_changed` wording and delivery; (4) surface "No verified contact" suppression as a delivery outcome.
- **secure-links:** (1) refuse `link.issue` and link OTPs for a recipient without an active verified version (`CONTACT_UNVERIFIED`); (2) send the OTP to the active verified email at request time, so a link issued before a contact change sends its OTP to the new contact after verification.
- **smart-actions:** the "Propose COLLECT" deep link from CUR-009 opens the propose form with the asset and recipient prefilled (CUR-010 UI). It creates nothing until the user submits.
- **search-and-history:** index customer legal name, GSTIN, recipient name and email for `customer.read` users only; never for warehouse or technician (CUR-029). Show the "Former member" style label for erased recipients as "Erased recipient".
- **app-shell:** web route `/customers` and More → Customers are gated by `customer.read` at full scope (owner, operations). Warehouse sees none of it.
- **rental-finance:** expose a read selector for a customer balance by `customerId`, with amount qualifier, gated by `finance.read` (full ledger). Name proposed: `finance.customerBalance`.
- **data-export-and-integrations (outline):** the data-subject export and erasure procedure (CUR-034, CUR-OQ-04) should be exposed there when it is specified.
- **workspace-and-team:** add the three rows in §5.x to Appendix A.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation: **Customers** in the web sidebar (owner, operations) and **More → Customers** on mobile (owner, operations, read-only). **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| CUR-S01 | Customer list | W | `/customers` | owner, operations | New customer | Sidebar → Customers | CUR-036, CUR-039 |
| CUR-S02 | Customer detail | W | `/customers/:customerId` | owner, operations | Change contact (when unverified: Verify) | S01 row; search; rental detail | CUR-025..027, CUR-023, CUR-039 |
| CUR-S03 | Create / edit customer | W | `/customers/new`, `/customers/:customerId/edit` | owner, operations | Save customer | S01; S02 Edit | CUR-001..005, CUR-048 |
| CUR-S04 | Recipient detail | W | `/customers/:customerId/recipients/:recipientId` | owner, operations | Change contact | S02 recipients tab | CUR-012, CUR-010, CUR-023 |
| CUR-S05 | Add / edit recipient (dialog) | W | over S02 or S04 | owner, operations | Save recipient | S02, S04 | CUR-007, CUR-008 |
| CUR-S06 | Change contact (dialog) | W | over S02 or S04 | owner, operations | Send code | S02, S04 | CUR-016, CUR-021, CUR-037 |
| CUR-S07 | Verify new email (step) | W | step inside S06 and after create | owner, operations | Verify | S06; S03 and S05 after create | CUR-015, CUR-017, CUR-018, CUR-038 |
| CUR-S08 | Deactivate recipient (dialog) | W | over S04 | owner, operations | Deactivate | S04 | CUR-009, CUR-010, CUR-037 |
| CUR-S09 | Customers (mobile, read-only; v1.x, CUR-OQ-12) | M | More → Customers; `/customers`, `/customers/:id` | owner, operations | Open customer | More tab | CUR-025, CUR-027, CUR-040 |
| CUR-S10 | Recipient (mobile, read-only; v1.x, CUR-OQ-12) | M | `/recipients/:id` | owner, operations | Open device | S09 | CUR-012, CUR-040 |

### 6.2 Per-screen spec

#### CUR-S01 Customer list

- **Purpose:** who we rent to, and who currently has our devices (answers "who has it").
- **Content priority:**
  1. Search field
  2. `DataTable`: legal name, active assets (count), open rentals, contact status, last rental date
  3. Filters: Has active devices, Contact not verified
  4. Primary "New customer"
- **Actions:** row opens S02. No bulk actions.
- **Data:** `useCustomers({search, filters, sort, page})` (server-side); command `customer.create` via S03.

```
Web S01 (lg+)
┌ Customers ───────────────────────────────────────────── [ + New customer ] ┐
│ [ Search name, GSTIN, person ]   ☐ Has active devices  ☐ Contact not verified │
│ ┌──────────────────┬───────────┬────────┬──────────────────┬──────────────┐ │
│ │ Customer         │ Devices   │ Rentals│ Contact          │ Last rental  │ │
│ │ Acme Infra Pvt   │ 42        │ 3      │ ✔ Verified       │ 20 Oct       │ │
│ │ Bright Labs      │ 0         │ 0      │ ⚠ Not verified   │ not yet      │ │
│ └──────────────────┴───────────┴────────┴──────────────────┴──────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

#### CUR-S02 Customer detail

- **Purpose:** the whole picture of one paying business (what we own with them, who has it, what is next).
- **Layout (`DetailLayout`):** main pane has `RecordHeader` then tabs; side pane has contact, addresses and balance.
- **Content priority:**
  1. `RecordHeader`: legal name, GSTIN, status line "42 devices out"; primary action
  2. Warning banner if the billing contact is not verified: "No verified contact. Notices are not being sent."
  3. Side pane: billing contact with label (Verified / Carried / Not verified), billing address, delivery addresses, balance tile (only with `finance.read` full)
  4. Tabs: Recipients · Devices out · Rentals · Contact history
- **Contact history tab:** a table of versions (CUR-023). A pending proposal shows as the top row "Pending: waiting for code sent to r•••@acme.in", with "Resend code" and "Cancel".
- **Actions:** primary "Change contact"; secondary "Edit customer", "Add recipient". Dangerous: none on this screen.
- **Data:** `useCustomer(id)`, `useCustomerRentals(id)`, `useContactHistory(id)`, `finance.customerBalance(id)` (gated).

```
Web S02 (lg+)
┌ Acme Infra Pvt Ltd ·  GSTIN 36AAB… · 42 devices out ───── [ Change contact ] ┐
│ ⚠ (shown only if unverified) No verified contact. Notices are not being sent. │
│ ┌ Recipients · Devices out · Rentals · Contact history ┐ ┌ Billing contact ──┐ │
│ │ Meera S.   IT Admin   ● Active    8 devices          │ │ Rohan K.           │ │
│ │ Rohan K.   Ops        ● Active    2 devices          │ │ r…@acme.in ✔ Verified │
│ │ Dev P.     (left)     ○ Inactive  0 devices          │ │ Delivery addresses  │ │
│ └──────────────────────────────────────────────────────┘ │ Balance  ₹ 1,20,000 │ │
│                                                          └─────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────┘
```

#### CUR-S03 Create / edit customer

- **Purpose:** record the paying business.
- **Fields (single column, grouped):**
  1. Legal name (required)
  2. GSTIN (optional, helper "Stored only. Gearlivo does not file or calculate GST.")
  3. Billing address: lines, city, state (`Select` from the GST state and union-territory list, required when an address is entered), PIN (Wave 7, CUR-048). If the GSTIN's state code differs, an inline warning `cur.field.stateMismatch` shows and never blocks Save
  4. Billing contact: name and email (required on create; email is read-only on edit with "Change contact")
  5. Delivery addresses: add several (label, lines, city, state, PIN); retire
  6. Notice preferences (email on; opted-out notice types)
- **Behaviour:** possible-duplicate warning appears inline under the name or GSTIN as the user types (read query `customer.findDuplicates`), with links to the matches, and never disables Save. After create, S07 opens for the new billing contact (skip allowed: "Verify later").
- **Primary:** "Save customer" (`PrimaryActionBar`).

#### CUR-S04 Recipient detail

- **Purpose:** who holds which devices now (answers "who has it" and "what to collect").
- **Content priority:**
  1. `RecordHeader`: name, employee ID, customer, `StateBadge` active/inactive
  2. Current devices (`AssetCard` list) with derived labels
  3. Contact: email with label, phone with "Not verified", delivery address
  4. Contact history (CUR-023) for this recipient
- **Actions:** primary "Change contact"; secondary "Edit recipient"; dangerous "Deactivate" (opens S08). For an inactive recipient: "Reactivate".

#### CUR-S05 Add / edit recipient

- **Fields:** Name (required), Employee ID, Email (required on create; read-only on edit), Phone, Delivery address (select from the customer's addresses, or "Add address"), Notice preferences.
- **Primary:** "Save recipient". After create S07 opens (skip allowed).

#### CUR-S06 Change contact / CUR-S07 Verify new email

- **Purpose:** point notices at a new person safely.
- **S06 content:**
  1. Current contact shown read-only with label
  2. New name, new email (required), new phone (optional)
  3. Explainer: "We'll email a code to the new address. Until it is verified, notices keep going to the current contact."
  4. Primary "Send code" (confirms with `ConfirmDangerous`, CUR-037)
  5. If only name or phone changed: the button reads "Save" and no code is sent (CUR-021)
- **S07 content (`OtpStep`):**
  1. "Code sent to r•••@acme.in"
  2. Code cells (6)
  3. Primary "Verify"
  4. "Send a new code" with countdown; "Close" (no cancel command exists yet, CUR-OQ-13)
  5. Note "Ask the new contact to read you the code from their email."
- **Result:** toast "Contact changed. We told the previous address." The history tab updates.

```
Web S06 → S07 (dialog 480px)
┌ Change billing contact ─────────────┐   ┌ Verify new email ─────────────────┐
│ Current: Meera S. m…@acme.in ✔       │   │ Code sent to r•••@acme.in          │
│ New name   [ Rohan K.            ]   │   │  [ ][ ][ ] [ ][ ][ ]               │
│ New email  [ rohan@acme.in       ]   │   │ (error text, live)                 │
│ New phone  [ +91 …               ]   │   │ [        Verify        ]           │
│ Notices keep going to Meera until    │   │ Send a new code in 0:42            │
│ the new email is verified.           │   │ Close (CUR-OQ-13)                  │
│ [ Cancel ]        [ Send code ]      │   └────────────────────────────────────┘
└──────────────────────────────────────┘
```

#### CUR-S08 Deactivate recipient

- **Purpose:** stop using a person who left, without losing devices (what to collect).
- **Content when the recipient holds nothing:** `ConfirmDangerous`: "Deactivate Meera S.? They will no longer appear when creating rentals, and get no notices. History stays."
- **Content when blocked** (`RECIPIENT_HOLDS_DEVICES`):
  1. Title "Meera S. still has 8 devices"
  2. List of devices with serial, rental, due date
  3. Per row "Propose COLLECT" (opens the smart-actions propose form, prefilled)
  4. `DisabledReason` on "Deactivate": "Collect the devices first"
- **Never:** a "deactivate anyway" button.

#### CUR-S09 Customers (mobile) / CUR-S10 Recipient (mobile)

- **Purpose:** look up a customer on the road: who has our devices, whom to call.
- **S09:** `RecordList` of customers (name, devices out). Detail is a scrolling screen: header, billing contact with label (phone is a tap-to-call link), delivery addresses, recipients (tap opens S10), devices out, rentals, balance tile (gated), contact history.
- **S10:** header, current devices (`AssetCard`), contact, delivery address.
- **Read-only:** no edit, add, deactivate or change-contact controls. A line: "Edit on the web app".

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Customer list (S01), recipients and rentals tabs (S02) | TanStack Table + `Table`, `Input`, `Checkbox` | `RecordList` over `Card` (S09) | `DataTable` (web), `RecordList` (mobile) | Server-side sort, filter, search |
| Customer and recipient pages (S02, S04, S09, S10) | `Card`, `Tabs` | `Card`, section headers | `DetailLayout`, `RecordHeader` | Tabs inside the main pane; stacked on mobile |
| Forms (S03, S05, S06) | `Input`, `Label`, `Form` (react-hook-form + zod), `Select`, `Popover` | n/a (read-only) | `PrimaryActionBar` | Field errors associated with fields |
| Delivery addresses | repeated `Input` groups in a `Card` | `Card` list (read) | none | No address composite (DS ask not needed) |
| Verification (S07) | `InputOTP` | n/a | `OtpStep` (inline variant, §5.y) | Masked email, countdown |
| Contact status, recipient status | `Badge` | `Badge` | `StateBadge` | Icon + text |
| Balance tile | `Card` | `Card` | `MoneyAmount`, `CountTile` | Gated by `finance.read` |
| Devices (S04, S10, S08 list) | `Card` list | `Card` list | `AssetCard` | Derived labels |
| Active asset count | `Card` | `Card` | `CountTile` | |
| Deactivate, change contact confirms (S06, S08) | `AlertDialog` | n/a | `ConfirmDangerous`, `DisabledReason` | Consequence text |
| Warnings (duplicates, no verified contact) | `Alert` | `Alert` | none | Plain alert with icon and text |
| Empty, error, loading, offline | `Skeleton` | `Skeleton` | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel` | |
| Dates | | | `OrgDate` | Org timezone |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CUR-S01 | table skeleton | `cur.list.empty` | `cur.list.noMatch` | table | `StaleLabel` | synced copy + banner; New disabled `common.needsConnection` | n/a | n/a (online-only) | n/a | n/a | n/a | page hidden for warehouse, technician | New disabled offline | `ErrorState` |
| CUR-S02 | `DetailLayout` skeleton | n/a | recipients: `cur.recipients.empty`; rentals: `cur.rentals.empty` | detail | `StaleLabel` | read-only; commands disabled | "Saving…" | n/a | toast `cur.toast.saved` | `NOT_FOUND` → `common.notAvailable` | n/a | balance region not rendered without `finance.read`; page hidden for warehouse, technician | Change contact disabled offline | `ErrorState` |
| CUR-S03 | skeleton (edit) | form | n/a | form | `StaleLabel` | Save disabled | "Saving…" | n/a | toast `cur.toast.saved` | `VALIDATION_FAILED` per field (`cur.field.gstinInvalid`); `STALE_STATE` → `cmd.error.staleState` | duplicate warning `cur.duplicate.warning` (never blocks) | hidden without `customer.manage` | Save until required fields valid | `cur.error.generic` |
| CUR-S04 | skeleton | `cur.devices.none` | n/a | detail | `StaleLabel` | read-only | "Saving…" | n/a | toast `cur.toast.saved` | `NOT_FOUND` → `common.notAvailable` | n/a | hidden for warehouse, technician; write buttons hidden without `recipient.manage` | Deactivate disabled while holding devices `cur.deactivate.blockedReason` | `ErrorState` |
| CUR-S05 | n/a | form | n/a | form | n/a | Save disabled | "Saving…" | n/a | toast `cur.toast.saved` | `VALIDATION_FAILED` (duplicate employee ID `cur.field.employeeIdTaken`) | n/a | hidden without `recipient.manage` | Save until valid | `cur.error.generic` |
| CUR-S06 | n/a | form | n/a | form | n/a | Send disabled | "Sending code…" | n/a | → S07 (or toast if carried) | `VALIDATION_FAILED` (`cur.field.sameEmail`); `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | hidden without `contact.change` | Send until email valid and different | `cur.error.generic` |
| CUR-S07 | "Verifying…" | 6 empty cells | n/a | cells | n/a | Verify disabled | "Verifying…" | n/a | toast `cur.toast.contactChanged` | `OTP_INVALID` → `common.otp.invalid`; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | hidden without `contact.change` | Resend with countdown `common.otp.resendWait` | `cur.error.generic` |
| CUR-S08 | list skeleton | n/a | n/a | confirm or blocked list | n/a | Confirm disabled | "Deactivating…" | n/a | toast `cur.toast.deactivated` | `RECIPIENT_HOLDS_DEVICES` → `cur.error.recipientHoldsDevices` (shows list); `STALE_STATE` | n/a | hidden without `recipient.manage` | Deactivate disabled `cur.deactivate.blockedReason` | `cur.error.generic` |
| CUR-S09 | list skeleton | `cur.list.empty` | `cur.list.noMatch` | list / detail | `StaleLabel` | synced copy + banner | n/a | n/a | n/a | n/a | n/a | More item hidden for warehouse, technician | n/a | `ErrorState` |
| CUR-S10 | skeleton | `cur.devices.none` | n/a | detail | `StaleLabel` | synced copy | n/a | n/a | n/a | `NOT_FOUND` → `common.notAvailable` | n/a | hidden for warehouse, technician | n/a | `ErrorState` |

All commands in this spec are online-only, so the `Queued` column is `n/a` throughout.

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `cur.nav.customers` | Customers | Page title (nav label is `shl.nav.customers`) | 16 | none |
| `cur.list.new` | New customer | Primary | 20 | none |
| `cur.list.search` | Search name, GSTIN or person | Placeholder | 40 | none |
| `cur.list.empty` | No customers yet. Add the first business you rent to. | First run | 70 | none |
| `cur.list.noMatch` | No customers match these filters | Filtered empty | 40 | none |
| `cur.list.filterDevices` | Has active devices | Filter | 24 | none |
| `cur.list.filterUnverified` | Contact not verified | Filter | 24 | none |
| `cur.col.devices` | Devices out | Column | 16 | none |
| `cur.col.contact` | Contact | Column | 12 | none |
| `cur.contact.verified` | Verified | StateBadge label for `active` verified by code | 14 | none |
| `cur.contact.carried` | Verified earlier | Label when only name or phone changed | 20 | none |
| `cur.contact.unverified` | Not verified | Label (email or phone) | 14 | none |
| `cur.contact.pending` | Waiting for code | StateBadge for `pending_verification` | 18 | none |
| `cur.contact.superseded` | Replaced | StateBadge for `superseded` | 14 | none |
| `cur.contact.cancelled` | Cancelled | StateBadge | 14 | none |
| `cur.contact.expired` | Expired | StateBadge | 14 | none |
| `cur.contact.erased` | Erased | StateBadge | 14 | none |
| `cur.contact.noneBanner` | No verified contact. Notices are not being sent. | Banner on S02 (CUR-020) | 55 | none |
| `cur.contact.phoneNote` | Phone numbers are not verified. | Helper | 40 | none |
| `cur.detail.devicesOut` | {count, plural, one {# device out} other {# devices out}} | Header status | 30 | `count` |
| `cur.tab.recipients` | Recipients | Tab | 14 | none |
| `cur.tab.devices` | Devices out | Tab | 14 | none |
| `cur.tab.rentals` | Rentals | Tab | 12 | none |
| `cur.tab.history` | Contact history | Tab | 18 | none |
| `cur.recipients.empty` | No recipients yet. Add the people who will hold devices. | Empty | 65 | none |
| `cur.rentals.empty` | No rentals for this customer yet. | Empty | 40 | none |
| `cur.devices.none` | No devices with this person right now. | Empty | 45 | none |
| `cur.balance.title` | Balance | Tile; only with `finance.read` | 12 | none |
| `cur.history.pending` | Pending: code sent to {maskedEmail} | Top row of history | 50 | `maskedEmail` |
| `cur.history.proposedBy` | Proposed by {name} on {date} | History row | 45 | `name`, `date` |
| `cur.history.verifiedOn` | Verified on {date} | History row | 30 | `date` |
| `cur.history.method.code` | by code | Method | 12 | none |
| `cur.history.method.carried` | carried over | Method | 14 | none |
| `cur.form.title.create` | New customer | S03 | 20 | none |
| `cur.form.legalName` | Legal name | Field | 20 | none |
| `cur.form.gstin` | GSTIN (optional) | Field | 24 | none |
| `cur.form.gstinHelp` | Stored only. Gearlivo does not file or calculate GST. | Helper | 60 | none |
| `cur.form.billingAddress` | Billing address | Field | 24 | none |
| `cur.form.billingContact` | Billing contact | Section | 20 | none |
| `cur.form.contactName` | Name | Field | 12 | none |
| `cur.form.contactEmail` | Email | Field | 12 | none |
| `cur.form.contactPhone` | Phone (optional) | Field | 20 | none |
| `cur.form.emailLocked` | To change the email, use Change contact. | Edit mode helper | 50 | none |
| `cur.form.addresses` | Delivery addresses | Section | 24 | none |
| `cur.form.addAddress` | Add delivery address | Button | 24 | none |
| `cur.form.retireAddress` | Retire address | Button | 18 | none |
| `cur.form.prefs` | Notice preferences | Section | 24 | none |
| `cur.form.prefsNote` | Verification codes and contact-change notices are always sent. | Helper (CUR-028) | 70 | none |
| `cur.form.preferredLocale` | Preferred language | Field label (CUR-041); options are the seven language names, plus "Use organization default" | 30 | none |
| `cur.error.phoneVerifyUnavailable` | Phone verification is not available yet. Verify the email instead. | Field error (CUR-044) | 70 | none |
| `cur.phone.verified` | Phone verified | Label (CUR-043) | 20 | none |
| `cur.form.billingState` | State | Billing address field; options from the GST state and union-territory table (CUR-048) | 16 | none |
| `cur.field.stateMismatch` | This state is different from the state in the GSTIN. Check both. | Warning, never blocks (CUR-048) | 70 | none |
| `cur.field.stateRequired` | Choose the state for the billing address. | Field error (CUR-048) | 45 | none |
| `cur.form.save` | Save customer | Primary | 18 | none |
| `cur.field.gstinInvalid` | Check the GSTIN. It should be 15 characters. | Field error | 50 | none |
| `cur.field.sameEmail` | This is already the verified email. | Field error | 40 | none |
| `cur.field.employeeIdTaken` | Another active person at this customer has this employee ID. | Field error | 65 | none |
| `cur.field.pin` | Enter a 6-digit PIN code. | Field error | 30 | none |
| `cur.duplicate.warning` | Possible duplicate: {name} already exists. You can still save. | Inline warning (CUR-003) | 70 | `name` |
| `cur.recipient.add` | Add recipient | Button | 18 | none |
| `cur.recipient.title.create` | New recipient | S05 | 20 | none |
| `cur.recipient.name` | Name | Field | 12 | none |
| `cur.recipient.employeeId` | Employee ID (optional) | Field | 24 | none |
| `cur.recipient.address` | Delivery address | Field | 20 | none |
| `cur.recipient.save` | Save recipient | Primary | 18 | none |
| `cur.recipient.inactive` | Inactive | StateBadge | 12 | none |
| `cur.recipient.active` | Active | StateBadge | 12 | none |
| `cur.recipient.reactivate` | Reactivate | Button | 14 | none |
| `cur.change.title` | Change contact | S06 / button | 20 | none |
| `cur.change.current` | Current contact | Label | 20 | none |
| `cur.change.explainer` | We'll email a code to the new address. Until it is verified, notices keep going to the current contact. | Helper | 110 | none |
| `cur.change.send` | Send code | Primary | 14 | none |
| `cur.change.saveCarried` | Save | Primary when email unchanged | 10 | none |
| `cur.change.confirm` | Change the contact for {customer}? Notices keep going to {currentName} until the new email is verified. After that, the previous address gets a short notice. | `ConfirmDangerous` (CUR-037) | 170 | `customer`, `currentName` |
| `cur.verify.sentTo` | Code sent to {maskedEmail} | S07 | 40 | `maskedEmail` |
| `cur.verify.hint` | Ask the new contact to read you the code from their email. | S07 helper | 70 | none |
| `cur.verify.cancel` | Close | Link | 16 | none |
| `cur.verify.resend` | Send a new code | Link (reuses `common.otp.resend`) | 20 | none |
| `cur.verify.verify` | Verify | Primary | 10 | none |
| `cur.toast.saved` | Saved | Toast | 12 | none |
| `cur.toast.contactChanged` | Contact changed. We told the previous address. | Toast | 55 | none |
| `cur.toast.codeResent` | New code sent to {maskedEmail} | Toast | 40 | `maskedEmail` |
| `cur.toast.deactivated` | {name} deactivated | Toast | 30 | `name` |
| `cur.deactivate.action` | Deactivate | Danger button | 14 | none |
| `cur.deactivate.confirm` | Deactivate {name}? They won't appear when creating rentals and won't get notices. Their history stays. | `ConfirmDangerous` | 120 | `name` |
| `cur.deactivate.blockedTitle` | {name} still has {count, plural, one {# device} other {# devices}} | S08 blocked title | 45 | `name`, `count` |
| `cur.deactivate.blockedReason` | Collect the devices first. | `DisabledReason` | 30 | none |
| `cur.deactivate.proposeCollect` | Propose COLLECT | Per-row button | 20 | none |
| `cur.error.contactUnverified` | This contact has no verified email yet. Verify it first. | `CONTACT_UNVERIFIED` | 60 | none |
| `cur.error.recipientHoldsDevices` | This person still holds devices. Collect them before deactivating. | `RECIPIENT_HOLDS_DEVICES` | 70 | none |
| `cur.error.recipientInactive` | This person is inactive and can't be chosen. | `RECIPIENT_INACTIVE` | 50 | none |
| `cur.error.generic` | Something went wrong. Try again. | Fallback | 40 | none |
| `cur.mobile.editOnWeb` | Edit on the web app | Read-only note | 24 | none |
| `cur.mobile.call` | Call | Tap-to-call | 8 | none |

Shared keys used from other specs: `common.needsConnection`, `common.notAvailable`, `common.otp.title`, `common.otp.instruction`, `common.otp.invalid`, `common.otp.resend`, `common.otp.resendWait`, `cmd.error.rateLimited`, `cmd.error.staleState`.

### 6.6 Accessibility checklist

| Check | S01 | S02 | S03 | S04 | S05 | S06 | S07 | S08 | S09 | S10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined (first field focused on load) | ✓ (search) | ✓ (heading → primary → tabs) | ✓ (legal name) | ✓ | ✓ (name) | ✓ (trapped; new name) | ✓ (first OTP cell) | ✓ (trapped; heading) | ✓ | ✓ |
| Keyboard path (web): all actions without a mouse | ✓ (row → Enter) | ✓ (tabs by arrow keys) | ✓ | ✓ | ✓ | ✓ (Esc closes) | ✓ (paste fills all cells) | ✓ | n/a (mobile) | n/a (mobile) |
| Accessible names / labels | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ ("Digit 1 of 6") | ✓ | ✓ | ✓ |
| Polite live region for status and errors | ✓ (filter count) | ✓ (toasts) | ✓ | ✓ | ✓ | ✓ | ✓ (CUR-038) | ✓ | ✓ | ✓ |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (status labels have icon + text) | ✓ | ✓ (CUR-039) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (no shake) | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (cells wrap) | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | n/a | ✓ | n/a | ✓ | ✓ | ✓ | n/a | n/a | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| CUR-S01 | Table, all columns | hides "Last rental" | hides "Rentals" | stacked cards (`RecordList` style) | n/a | n/a | n/a |
| CUR-S02 | Two panes (main · side) | same | one pane, side below | one pane, `PrimaryActionBar` sticky | n/a | n/a | n/a |
| CUR-S03 | Form 720px max | same | same | full width, sticky save | n/a | n/a | n/a |
| CUR-S04 | Two panes | same | one pane | one pane | n/a | n/a | n/a |
| CUR-S05 | Dialog 480px | same | same | full-screen sheet | n/a | n/a | n/a |
| CUR-S06 | Dialog 480px | same | same | full-screen sheet | n/a | n/a | n/a |
| CUR-S07 | Step in the dialog, 480px | same | same | full-screen sheet; cells wrap at 200% | n/a | n/a | n/a |
| CUR-S08 | Dialog 560px | same | same | full-screen sheet | n/a | n/a | n/a |
| CUR-S09 | n/a | n/a | n/a | n/a | n/a | single column list and detail | same, more padding |
| CUR-S10 | n/a | n/a | n/a | n/a | n/a | single column | same |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| CUR-S01 | Read (synced copy) | New customer | full | full | hidden | hidden |
| CUR-S02 | Read | Change contact, Edit, Add recipient, Resend, Cancel | full (balance shown) | full (balance hidden) | hidden | hidden |
| CUR-S03 | No | Save customer | full | full | hidden | hidden |
| CUR-S04 | Read | Change contact, Edit, Deactivate, Reactivate | full | full | hidden | hidden |
| CUR-S05 | No | Save recipient | full | full | hidden | hidden |
| CUR-S06 | No | Send code, Save | full | full | hidden | hidden |
| CUR-S07 | No | Verify, Resend, Close | full | full | hidden | hidden |
| CUR-S08 | No | Deactivate | full | full | hidden | hidden |
| CUR-S09 | Read (synced copy) | none (read-only) | read-only | read-only | hidden | hidden |
| CUR-S10 | Read | none (read-only) | read-only | read-only | hidden | hidden |

The warehouse scoped view (recipient name and delivery address, CUR-029) appears inside screens owned by rental-golden-path and smart-actions (the DELIVER and COLLECT detail), not on a screen of this spec.

### 6.9 Instrumentation

`customer_created`, `recipient_created`, `contact_change_proposed`, `contact_change_verified` (time from proposal), `recipient_deactivation_blocked`, `contact_verification_failed`. These feed onboarding quality (verified-contact rate). No names, emails, phones, GSTINs or addresses in events (CUR-035).

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| CUT-001 | integration | **Given** an operations user **when** `customer.create` has legal name and billing contact name + email **then** the customer exists in the org with a pending-verification contact version and one code email queued. **When** the legal name or contact email is missing **then** `VALIDATION_FAILED` with field errors. | CUR-001 |
| CUT-002 | unit | **Given** the GSTIN validator **when** a valid-format lowercase value, a 14-character value and a value with a symbol are checked **then** the first is stored uppercased and the others fail. **And** no price, tax or network call is made using the GSTIN. | CUR-002 |
| CUT-003 | integration | **Given** "Acme Infra Pvt Ltd" exists with a GSTIN **when** another customer is created as "ACME infra pvt. ltd." or with the same GSTIN **then** the command succeeds with a `POSSIBLE_DUPLICATE` warning naming the match, and the audit event records the warning. **When** the name is changed to a duplicate **then** the same warning. | CUR-003 |
| CUT-004 | integration | **Given** a customer with 3 delivery addresses and a recipient using one **when** that address is removed **then** it is retired, still shows on the recipient and in history, and is not selectable. A new rental cannot pick it. | CUR-004 |
| CUT-005 | integration | **Given** two users editing the same customer **when** the second saves with a stale `expected_version` **then** `STALE_STATE`. **When** the billing email is sent in `customer.update` **then** `VALIDATION_FAILED`. Each accepted change writes an audit event. | CUR-005 |
| CUT-006 | integration | **Given** the command registry **when** it is listed **then** no command deletes a customer or recipient. **Given** a customer with rentals **when** a direct `DELETE` is attempted as `app_user` **then** it fails. | CUR-006 |
| CUT-007 | integration | **Given** customer A **when** `recipient.create` has name, email, and a delivery address of A **then** the recipient is active and belongs only to A. **When** the delivery address belongs to customer B, or a second active recipient of A has the same employee ID **then** `VALIDATION_FAILED`. | CUR-007 |
| CUT-008 | integration | **Given** a recipient **when** name, phone, employee ID and address are updated **then** they are saved and audited. **When** the email is in the payload **then** `VALIDATION_FAILED`. **When** `expected_version` is stale **then** `STALE_STATE`. | CUR-008 |
| CUT-009 | integration | **Given** a recipient who is the custodian of 2 laptops and linked to 1 reserved line **when** `recipient.deactivate` is submitted **then** `RECIPIENT_HOLDS_DEVICES` lists 3 items, the recipient stays active, and custody, lines and assets are unchanged. | CUR-009 |
| CUT-010 | e2e-web | **Given** the blocked deactivation (CUT-009) **when** S08 opens **then** it shows the device list, "Propose COLLECT" per row and a disabled Deactivate with the reason; there is no override button. **When** Propose COLLECT is used and the COLLECT is later completed with custody back at the stock location **then** `recipient.deactivate` succeeds. No COLLECT was created before the user submitted the propose form. | CUR-009, CUR-037 |
| CUT-011 | integration | **Given** a recipient who holds nothing **when** deactivated **then** they are `inactive`, absent from pickers, receive no notice (the send-time resolver returns none), and their history remains. **When** `recipient.update` reactivates them **then** they return to pickers. | CUR-010 |
| CUT-012 | integration | **Given** an inactive recipient, and a recipient of customer B **when** a rental of customer A links a line to either **then** `RECIPIENT_INACTIVE` and `VALIDATION_FAILED` respectively. **When** an active recipient of A is linked **then** the line shows recipient and paying customer, and each line has exactly one of each. | CUR-011 |
| CUT-013 | integration | **Given** a recipient holding 2 devices (one `overdue`) and a reserved line **when** recipient devices are read **then** all 3 appear with their derived labels, and a device held by another recipient does not. | CUR-012 |
| CUT-014 | integration | **Given** contact versions and events **when** any command runs, and when `UPDATE` or `DELETE` is attempted directly on version or event rows as `app_user` **then** no row is modified (the DB rejects direct changes), and every status change appears as a new event row. | CUR-013 |
| CUT-015 | integration | **Given** a contact with an active version and a pending proposal **when** a second proposal is submitted **then** the first becomes `cancelled`, the new one is the only pending version, and exactly one version is `active`. | CUR-014 |
| CUT-016 | integration | **Given** a new customer and a new recipient **when** each is created **then** each has one pending-verification version, no active version, and a code email queued to its email. | CUR-015 |
| CUT-017 | integration | **Given** an active contact `meera@acme.in` **when** `contact.change.propose` has `rohan@acme.in` **then** a pending version exists, one `otp` system email goes to `rohan@acme.in` only, nothing goes to Meera yet, and the code appears in no response, log line or audit event. The same email as the active one gives `VALIDATION_FAILED`. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the code-email clause is v1 with CUR-016) | CUR-016 |
| CUT-018 | integration | **Given** a pending proposal **when** 5 wrong codes are entered **then** the code is invalid (even the right code fails) and the 5th returns `RATE_LIMITED`. **When** resend is used 3 times **then** each succeeds and invalidates the previous code; the 4th returns `RATE_LIMITED`. **When** a code is older than 10 minutes, already used, or wrong **then** each returns the same `OTP_INVALID` message. **When** 24 hours pass without verification **then** the version is `expired`. (amended 2026-12-01, founder-accepted; CUR-OQ-11: runs against a first-contact code, CUR-015, and a changed-email proposal, both in v1) | CUR-017 |
| CUT-019 | integration | **Given** a pending proposal **when** `contact.verify` gets the correct code **then**, in one transaction, the pending version is `active`, the previous is `superseded`, verified-by and time are recorded, and an audit event exists. A concurrent read never sees zero or two active versions. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the `superseded` clause is v1) | CUR-018 |
| CUT-020 | integration | **Given** meera (active) and a pending proposal for rohan **when** a notice is sent for that customer **then** it goes to meera. **When** rohan is verified **then** the next send goes to rohan. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the clause after rohan is verified is v1) | CUR-019 |
| CUT-021 | e2e-web | **Scenario #12 end to end.** **Given** customer Acme with an `active` rental, billing contact meera@ (verified), and a `return_due_soon` notice enqueued for tomorrow **when** the operator proposes rohan@ and has not yet verified **then** a notice sent now goes to meera@ only. **When** rohan@ is verified **then** the pending notice (still unsent) goes to rohan@, a notice already sent to meera@ is unchanged, meera@ receives one "contact changed" notice, and the contact history lists both versions (meera: Replaced, rohan: Verified) with times. The rental, its lines and custody are unchanged throughout. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the steps from "When rohan@ is verified" on are v1) | CUR-019, CUR-020, CUR-022, CUR-023 |
| CUT-022 | integration | **Given** a contact with no active version, an inactive recipient, and a verified contact **when** the send-time resolver runs for each **then** it returns none, none, and the active email. **And** a "No verified contact" flag is set for the first and not the others. A notice already sent is not rewritten when the contact later changes. | CUR-020 |
| CUT-023 | integration | **Given** an active verified contact **when** only the phone or name changes **then** a new `active` version labelled "carried" is appended, the previous becomes `superseded`, no code email is sent, and the email is unchanged. | CUR-021 |
| CUT-024 | integration | **Given** a verification that replaces `meera@` with `rohan@` **when** it completes **then** exactly one `contact_changed` email goes to `meera@` with the customer name and date and no other detail. **When** the notice type is opted out in preferences **then** it is still sent. The first-ever verification sends none. (amended 2026-12-01, founder-accepted; CUR-OQ-11: v1, with CUR-022) | CUR-022, CUR-028 |
| CUT-025 | integration | **Given** a contact with 4 versions **when** the history is read **then** it returns 4 rows newest first, each with name, email, phone, status, proposer, times and method, and the old and new versions both appear. | CUR-023 |
| CUT-026 | integration | **Given** a recipient with no active version, and one with an active version **when** `link.issue` or a link OTP is requested for each **then** `CONTACT_UNVERIFIED` and success respectively. **Given** a link issued before a change **when** its OTP is requested after verification **then** the OTP goes to the new email. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the clause on a link issued before a change is v1) | CUR-024 |
| CUT-027 | e2e-web | **Given** a customer with 3 recipients, 5 rentals, a pending proposal and prior versions **when** S02 opens **then** it shows all required regions (CUR-025) and no notes or feed region. **Given** an unverified billing contact **then** the banner shows. | CUR-025 |
| CUT-028 | integration | **Given** a customer with 2 `out` lines on the same asset family, 1 `returned` line and 1 `reserved` line **when** the active asset count is read **then** it equals the number of distinct assets in `out` lines. | CUR-026 |
| CUT-029 | e2e-web | **Given** an owner, an operations user, and a stubbed rental-finance selector **when** each opens S02 **then** the owner sees the balance with its qualifier and operations sees no balance region (not zero). The page makes no balance calculation of its own. | CUR-027 |
| CUT-030 | integration | **Given** a customer billing contact **when** email is disabled, `return_overdue` is opted out, and the contact changes **then** the preferences persist across versions. **And** `otp` and `contact_changed` cannot be opted out (rejected `VALIDATION_FAILED`). | CUR-028 |
| CUT-031 | integration | **Given** a warehouse user with one assigned DELIVER action **when** they read customer data **then** only that action's recipient name and delivery address are returned. Another recipient, any email, phone, employee ID, GSTIN, billing contact, contact history or balance returns nothing or `FORBIDDEN`. | CUR-029 |
| CUT-032 | integration | **Given** sync rules for warehouse and technician devices **when** the sync bucket is dumped **then** the warehouse bucket holds only name and delivery address of assigned recipients, and the technician bucket holds no customer, recipient or contact table (a leak test per PowerSync rule change). | CUR-029, CUR-030 |
| CUT-033 | integration | **Given** orgs A and B **when** a user of A requests B's customer, recipient, contact version or command target IDs **then** `404 NOT_FOUND` with no B data. **And** with the `org_id` filter removed, queries return zero rows of B (RLS). | CUR-031 |
| CUT-034 | integration | **Given** each command in §5 and a denied attempt by a warehouse user **when** the audit log is read **then** one append-only entry exists per action, with actor and time, and contact-change entries hold version IDs and field names but no email or phone. | CUR-032 |
| CUT-035 | integration | **Given** owner, operations, warehouse and technician **when** each sends every command in §5 **then** owner and operations succeed (valid payloads) and warehouse and technician get `FORBIDDEN` for each. | CUR-033 |
| CUT-036 | integration | **Given** an operations user whose role is changed to warehouse while a customer page is open **when** they submit `contact.change.propose` **then** `FORBIDDEN` and an audit entry. On their next sync the customer data leaves the device within the token lifetime. | CUR-033, CUR-029 |
| CUT-037 | integration | **Given** an approved erasure for recipient R who held 3 devices in the past **when** the privacy procedure runs **then** R's name, email, phone, employee ID and address text are replaced with the pseudonym, contact versions get an `erased` event, and every custody event, rental line, date and asset link for R remains (unedited). The custody history still shows "Erased recipient 7F3A". The procedure is audited. | CUR-034 |
| CUT-038 | integration | **Given** a request log, analytics stream and error report from CUT-001..026 **when** they are scanned for the test's emails, phones and names **then** none are found outside the customer and contact tables. | CUR-035 |
| CUT-039 | e2e-web | **Given** 200 customers **when** an operator searches "acme", then a recipient's email, then filters "Contact not verified" and sorts by devices **then** results come from the server with pagination, the filtered-empty state shows `cur.list.noMatch`, and warehouse and technician cannot reach the page. | CUR-036 |
| CUT-040 | e2e-web | **Given** the deactivate and change-contact flows **when** each is submitted **then** `ConfirmDangerous` shows the §6.5 consequence text before any command is sent. | CUR-037 |
| CUT-041 | e2e-web | **Given** S07 **when** a code arrives, 6 digits are pasted, and a wrong code is entered **then** autofill is offered, all cells fill, the email is masked, the resend countdown shows, and the error is announced in a live region. | CUR-038 |
| CUT-042 | a11y | **Given** every CUR screen **when** axe runs, text is scaled to 200% and statuses are viewed in grayscale **then** there are no violations, no clipped text, and every status (Not verified, Waiting for code, Replaced, duplicate warning, No verified contact) has an icon and text. | CUR-038, CUR-039 |
| CUT-043 | e2e-mobile | *(v1.x, CUR-OQ-12)* **Given** an owner on mobile **when** they open More → Customers, a customer, and a recipient **then** the data shows, there is no write control, and "Edit on the web app" shows. **When** the device goes offline **then** the synced copy shows with `StaleLabel`. | CUR-040 |
| CUT-044 | e2e-web | **Given** the web app goes offline **when** S02 and S04 are opened **then** they show the synced copy with `StaleLabel`, and every command button is disabled with `common.needsConnection`. | CUR-040 |
| CUT-045 | e2e-web | **Given** each screen **when** forced into loading, first-run empty, filtered empty, rejected (`RECIPIENT_HOLDS_DEVICES`, `OTP_INVALID`, `STALE_STATE`), permission-hidden and error states **then** each shows the §6.4 copy and behaviour. | CUR-036, CUR-009, CUR-017 |
| CUT-046 | integration | **Given** a contact with `preferred_locale = ta-IN`, one with none in an org whose default is `hi-IN`, and one with none in an org with no default **when** `contact.locale` is read **then** it returns `ta-IN` (contact), `hi-IN` (organization) and `en-IN` (default). **When** only `preferred_locale` changes **then** a "carried" version is appended and no code is sent. An eighth locale value returns `VALIDATION_FAILED`. (amended 2026-12-01, slice audit: v1.x) | CUR-041, CUR-042 |
| CUT-047 | integration | **Given** phone verification enabled (`sms.dlt_registered` on, stubbed SMS) **when** a new phone is proposed **then** one code is sent to it, the code appears in no response, log or audit event, 5 wrong codes give `RATE_LIMITED`, the 4th resend gives `RATE_LIMITED`, and expired, used and wrong codes all give `OTP_INVALID`. **When** the right code is entered **then** the phone shows "Phone verified" and `contact.phoneVerified` returns true; changing the phone clears it. (amended 2026-12-01, slice audit: v1.x) | CUR-043, CUR-045 |
| CUT-048 | integration | **Given** `sms.dlt_registered` off **when** phone verification is requested **then** no SMS is sent, the phone stays "Not verified", and the field error `cur.error.phoneVerifyUnavailable` is returned. Email OTP verification (CUT-016..019) still works. | CUR-044 |
| CUT-049 | integration | **Given** a vendor with a proposed contact email **when** the vendor is created or its email changes **then** a pending version exists with `owner_kind = vendor`, one `otp` email goes to the new address only, the previous verified email stays active, and `contact.verify` with the right code activates it. **When** a link or OTP is requested for a vendor contact with no active version **then** `CONTACT_UNVERIFIED`. A customer-side `contact.change` permission is not needed. (amended 2026-12-01, slice audit: v1.x) | CUR-046 |
| CUT-050 | integration | **Given** an import that created 3 customers, 4 recipients and their contact versions **when** `import.revert` runs **then** each is marked `voided` by a new event, no row is deleted, and they are absent from lists, search, sync, the duplicate check, employee-ID uniqueness and the send-time resolver. **When** a customer is created afterwards with a voided one's legal name **then** no `POSSIBLE_DUPLICATE` warning appears, and the voided IDs are not reused. (amended 2026-12-01, slice audit: v1.x) | CUR-047 |
| CUT-051 | integration | **Given** `customer.create` with a billing address **when** the state is missing, or is free text not in the GST state table **then** `VALIDATION_FAILED` with `cur.field.stateRequired`; **with** a state from the table **then** it is stored as the table code. **Given** GSTIN `29…` (Karnataka) and state Telangana **then** the save succeeds with the `cur.field.stateMismatch` warning. A static check shows the customers module computes no tax. (Wave 7) | CUR-048, CUR-002 |
| CUT-052 | integration | **Given** a recipient whose last rental closed 3 years and 1 day ago, one whose last rental closed 2 years ago, and one who still holds a device **when** `retention.run` runs **then** only the first is pseudonymised by the CUR-034 procedure with an erasure-ledger entry and an audit event without personal values; custody events, rental lines and ledger rows are unchanged; the third is skipped and tried again the next day. A second run changes nothing. (Wave 7) | CUR-049, CUR-034 |
| CUT-053 | integration | **Given** a customer with no rental for 3 years who is named on an issued tax invoice inside its retention **when** `retention.run` runs **then** its contact persons are pseudonymised and its legal name and GSTIN stay. **Given** a customer that owes money **then** nothing is changed. **Given** a vendor contact whose last assignment closed 3 years ago **then** it is pseudonymised. (Wave 7) | CUR-049 |
## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| CUR-OQ-01 | Must a billing contact be verified before a rental can be reserved for the customer? | No. Reserving is allowed; notices are suppressed and flagged until verified (CUR-020). Revisit if suppressed notices cause disputes. | |
| CUR-OQ-02 | Can `operations` change a customer's contact, or is it owner-only? | Operations may, with audit and the notice to the previous address (CUR-022). | |
| CUR-OQ-03 | How long does an unverified proposal stay open? | 24 hours, then `expired`. | |
| CUR-OQ-04 | DPDP erasure request versus append-only custody history. | Pseudonymize the personal fields and keep the custody events (CUR-034): the custody facts are needed for asset accountability and legal claims, and carry no personal data after pseudonymization. Run as an owner-initiated, audited procedure in P0, exposed in `data-export-and-integrations` later. Needs legal review of retention periods before Approved. | Answered 2026-10-29 by privacy-terms-and-data-lifecycle: erasure requests run through LGL-018; a time rule pseudonymises after 3 years (CUR-049, LGL Appendix A row R08, conflict C7). The period stays a default until the lawyer confirms LGL-OQ-08. |
| CUR-OQ-05 | Does `operations` see the customer-level balance? | No in P0: the customer balance needs full-ledger `finance.read`; they see rental-level amounts on rentals. | |
| CUR-OQ-06 | Can customers be archived (hidden from lists) when no longer served? | Not in P0. They stay listed; the list can filter "has active devices". | |
| CUR-OQ-07 | Should a signed signer name on an acknowledgement (GP-016) be pseudonymized too on erasure? | Yes, replace it with the same pseudonym, and keep the signature image under evidence retention rules (decision in `evidence-video-ai`). | |
| CUR-OQ-08 | Should a contact change on a customer with `out` devices need owner approval above some value? | No. The previous-address notice and audit are the control in P0. | |
| CUR-OQ-09 | Can a device move from one recipient to another without a COLLECT? | Out of scope here. It is a custody transfer owned by rental-golden-path and smart-actions. | |
| CUR-OQ-10 | Which phone-proof method replaces SMS if DLT is slow: a call-back code or a missed-call check? | Keep email OTP only (CUR-044) until DLT is registered; decide the alternative with ai-voice-receptionist (AVR-OQ-05) and rental-messaging. | |
| CUR-OQ-11 | (added 2026-12-01, slice audit) launch-scope §7.1 moves OTP verification of a changed email to v1.x. In v1 a proposal then stays "Not verified", the old verified version keeps receiving notices and codes (CUR-019), and the proposal expires after 24 hours (CUR-017). A billing-contact email cannot change at all (CUR-005 sends every change through CUR-016), so the §1 job "send everything to Rohan from now on" cannot be finished in v1. Accept that, or keep changed-email verification in v1? (decided otherwise, see Decision) (amended 2026-12-01, review) | Keep it in v1: move the code clause of CUR-016, the changed-email clauses of CUR-017 and CUR-018, CUR-022 and secure-links LNK-018 / LNK-021 back to v1. The first-contact verification (CUR-015) is v1 anyway, because notices and acknowledgement links need a verified email (CUR-020, LNK-005), and it uses the same `contact.verify` command, code rules and CUR-S07 step; the extra work is the CUR-S06 dialog and the CUR-022 notice. Tags follow launch-scope until the founder decides. | Decided (founder, 2026-12-01): proposed default (changed-email verification stays in v1; CUR-016…018, CUR-022 and secure-links LNK-018, LNK-021 are v1) |
| CUR-OQ-12 | (added 2026-12-01, slice audit) Are the mobile read-only customer screens (CUR-S09, CUR-S10, the mobile half of CUR-040, CUT-043) v1? cto-review §8.6 cut 1 recommends no customer screens on mobile; launch-scope §7.1 and H-33 #7 do not settle it. | v1.x. The field app is a job runner (H-33 #7), and field staff already see the recipient name and delivery address on their own jobs (CUR-029, v1). Tags stay v1 until the founder decides. | Decided (founder, 2026-12-01): proposed default (mobile customer screens are v1.x; the web half of CUR-040 stays v1) |
| CUR-OQ-13 | (added 2026-12-18, S2-T15 review) Spec section 6 (CUR-S07) offers "Cancel change" on a pending proposal, and the contact history lists `cancelled` versions, but no command cancels one: the contracts have only `contact.change.propose`, `contact.verify` and `contact.resendVerification` (a new propose replaces a pending first email, see the explainer). Add a `contact.change.cancel` command (online-only, `contact.change`, appends the `cancelled` event, invalidates the code), or accept expiry after 24 hours (CUR-OQ-03) as the only way out? | Until decided the web dialog says "Close" (the proposal stays pending and expires after 24 hours); no Cancel button is shown on the pending history row. | |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.1. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| CUR-OQ-01 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no verification needed to reserve; notices are held and flagged until verified (CUR-020) | Reserving must not wait on a customer's inbox, and no mail goes to an unverified address |
| CUR-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): Keep: operations may change contacts, with audit and the notice to the old address (CUR-022) | Operations takes these calls every day; the old-address notice is the control |
| CUR-OQ-03 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 24 hours, then `expired` | A short window limits a redirect attempt and matches the OTP pattern |
| CUR-OQ-05 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no customer-level balance for operations in v1 | The balance needs full-ledger `finance.read`; operations see rental-level amounts |
| CUR-OQ-06 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no archive in v1; filter "has active devices" | Archiving adds a state; a filter is enough for small fleets |
| CUR-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Keep: pseudonymise the signer name too; the signature image follows evidence retention | Same personal-data rule as contacts; the custody fact stays |
| CUR-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no owner approval on contact changes | The old-address notice and audit are the control; an approval would block urgent fixes |
| CUR-OQ-09 | Decided 2026-12-18 (founder: all defaults accepted): Keep: out of scope; moving a device between recipients is a COLLECT then a DELIVER | Keeps every custody change a movement (PRD §5.1 #3) |
| CUR-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: email OTP only until DLT is registered | No SMS without DLT; the phone method is decided with rental-messaging later |

## 9. Traceability

All 49 requirements (CUR-001…049) are proven by at least one test (CUT-001…053); CUR-041…047 are proven by CUT-046…050, and the Wave 7 CUR-048 and CUR-049 by CUT-051…053. CUR-039 is also covered by design-review checklist §6.6 ("never colour alone"), and is proven by CUT-042. Every test proves at least one requirement. Every screen (CUR-S01…S10) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.
