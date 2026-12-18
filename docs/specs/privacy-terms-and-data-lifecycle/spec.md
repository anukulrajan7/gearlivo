# Privacy, terms and data lifecycle — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29 (Wave 7)
- **Amended (integration):** 2026-12-01, queue #88, #89, #90, #105: the four public commands are `public-api` (§5); the operator key is `platform.breach.notify` (§3, §5); `consent.purpose` adds `waitlist` and is the one purpose list (MKT drops `lead.purpose`) (LGL-039); the ten LGL notice types are registered as platform notices in notifications Appendix A.2; BIZ-16 ownership settled in COVERAGE §3. Changed text is marked "(amended 2026-12-01, integration)". Status stays Draft.
- **PRD IDs owned:** BIZ-16 (proposed in [prd-addendum-proposal](../../strategy/prd-addendum-proposal.md); the addendum names workspace-and-team as owner, but [WAVE-7-DECISIONS §3 #2](../../strategy/WAVE-7-DECISIONS.md) puts it here, and workspace-and-team only hosts the hooks WSP-047..049. Settled: [COVERAGE.md](../COVERAGE.md) §3 names this spec the owner after D-13 (H-31) adopted the addendum (amended 2026-12-01, integration))
- **PRD IDs contributed:** BIZ-15 (account closure and data takeout; billing side belongs to plans-and-subscription), BIZ-01 (legal pages), BIZ-10 (what happens after a trial), CUS-03 (erasure procedure CUR-034), FND-06 (audit), §9.2 (tenant isolation), §9.4 (privacy, retention)
- **§5.2 scenarios tested:** none directly. LGT-045 and LGT-046 are tenant-isolation tests for the purge and the privacy queue.
- **Research:** [`docs/research/privacy-terms-and-data-lifecycle.md`](../../research/privacy-terms-and-data-lifecycle.md), non-overlap verdict CLEAR (required before Approved). **Lawyer and CA review is also required before Approved.**
- **ADRs:** no new ADR. Asks: an ADR-0011 amendment for backup retention (LGL-024); the platform-schema ADR of platform-admin-and-support for the platform queue and archive access (§5.z).
- **Depends on specs:** [workspace-and-team](../workspace-and-team/spec.md) · [commands-and-sync](../commands-and-sync/spec.md) · [customers](../customers/spec.md) · [secure-links](../secure-links/spec.md) · [notifications](../notifications/spec.md) · [search-and-history](../search-and-history/spec.md) · [onboarding-and-import](../onboarding-and-import/spec.md) · [data-export-and-integrations](../data-export-and-integrations/spec.md) (outline) · [plans-and-subscription](../plans-and-subscription/spec.md) (SUB, written in parallel in Wave 7)
- **Platforms:** Web admin (full) · Mobile (accept terms, delete account) · External pages (legal pages, privacy request, recipient notice, unsubscribe)
- **Prefixes:** requirements `LGL-` · tests `LGT-` · screens `LGL-S` · open questions `LGL-OQ-` · copy namespace `lgl.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). New enum values are proposed in §5.z, not invented here. Every legal point is marked **(lawyer to confirm)** or sits in a section that is. Nothing here is legal advice.

**Tags:** `v1` = needed for the first public launch. `v1.x` = after launch. A spec can be Approved for its `v1` subset ([cto-review §6 #8](../../strategy/cto-review.md)).

## 1. Job to be done

A stranger signs up, accepts the Terms once, and the owner accepts the processing agreement for the company. Later a rental customer writes "delete my details". A staff member who left asks Gearlivo to delete their account. Google Play asks "where can a user delete their account?". An owner decides to stop using Gearlivo and wants their data out, and then gone.

Today none of that is written down. This spec makes each one a short, typed, auditable step, and it says plainly what Gearlivo keeps (money and custody facts, with the people removed) and why.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Versioned Terms, Privacy Notice and DPA; acceptance records; re-acceptance | Drafting the legal text itself → founder and lawyer (B1). The spec holds the mechanism, not the wording |
| DPDP role mapping; processor duties; sub-processor list; privacy contact | Subscription plans, trial length, invoices, payment → plans-and-subscription (SUB) |
| Data rights requests: access, correction, erasure, grievance, nominate; typed form, fixed notices | Founder console, owner-granted support access → platform-admin-and-support (ADM). This spec lists what it needs from ADM |
| One retention schedule for all specs; retention jobs; erasure ledger | Telemetry retention → product-telemetry (TEL). Listed here as "no personal data" |
| Breach notice duty: platform command, fixed notices, runbook timeline | Incident tooling, status page, backups → platform-operations-and-trust (OPS) |
| Account deletion: in app and on a public web page (Google Play) | The Play Data safety form itself → mobile-release-and-versioning (REL). This spec supplies the URL and the wording |
| Org close → export → purge; the anonymised archive | The export bundle contents → data-export-and-integrations (DXI-K01..K04, promoted FND-07 part) |
| Consent records for marketing and the free-tool lead form | The landing page, free tools and the sender for marketing mail → marketing-site-and-free-tools (MKT) |
| Recipient privacy notice page (link-page footer, SHL-OQ-08) | WhatsApp and voice consent records → rental-messaging, ai-voice-receptionist (IP-gated) |
| | Cookie banner. There are no non-essential cookies or third-party scripts by default ([landing design](../../strategy/landing-and-free-tools-design.md)). If one is ever added, MKT owns the banner |
| | iOS account-deletion rules → check before any iOS release |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: legal versions, acceptance records, requests, consent records. They are **account and compliance administration**, not work items. Nothing here can be assigned, tracked or discussed. |
| Can people send free-form messages to each other here? | **No.** A privacy request is a typed form: type, relation, name, email, and one bounded "details" field that goes one way. The system sends fixed notices only (received, new, outcome). There is no reply, no attachment, no thread. |
| Would this look at home in a generic project or helpdesk tool? | A "requests queue" could drift into a helpdesk. The reshape below keeps it a list of five types with a status and a due date, resolved by one command. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| The request detail grows a comment box or "ask for more information" | Outcome is a code from a fixed list (§5.z). Needing more information is `declined` with a fixed reason and a fixed sentence; the requester submits again |
| The queue becomes ticket categories, priorities, assignees | Five fixed types. No priority, no assignee, no custom status |
| Breach notice becomes announcements | Fixed fields only. A list per owner, read-only, no replies |
| Consent records turn into a CRM or drip tool | Two purposes only. No sequences. Marketing sends from a separate sender, outside the product |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| Anonymous (no account) | Read legal pages. Submit a privacy request (verified by email code). Use the public deletion page (verified by email code). Give or withdraw marketing consent | See any tenant data |
| Any signed-in user | `legal.accept` (own), `account.delete` (own) | Delete an account that is the sole owner of an open workspace (LGL-031) |
| `owner` | `legal.dpa.accept`, `org.close` (close and reopen), `privacyRequest.manage`, `securityNotice.read`, `org.settings.manage` (privacy contact) | Reopen after purge (LGL-035) |
| `operations` | `legal.accept`, `account.delete` | See or resolve privacy requests (owner only in v1; LGL-OQ-13) |
| `warehouse`, `technician` | `legal.accept`, `account.delete` | Same as operations |
| Platform operator (ADM identity, not an org role) | `platform.breach.notify` (for the command `breach.notify`; amended 2026-12-01, integration); read and resolve the platform privacy queue (no archive access in v1, LGL-038) | Read tenant data without an owner grant; read the anonymised archive (LGL-038) |

New keys are in §5.x. Server checks are mandatory for every command (CMD-008). A hidden button is not a permission check.

## 4. Requirements (EARS)

### 4.1 Legal documents and acceptance (BIZ-16)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-001 | The system shall publish three legal document kinds, `terms`, `privacy` and `dpa`, plus a sub-processor annex, each as immutable numbered versions with: kind, version, locale, `published_at`, `effective_at`, `change_kind` (`material`, `notice_only`, `minor`), a fixed "what changed" summary (at most 600 characters per locale) and a content hash. English is the authoritative text at launch (D-4). A published version shall never be edited; a change is a new version. Every past version shall stay readable at its own URL. Versions are registered by a release step, not by a runtime command. | ubiquitous | v1 | BIZ-16, BIZ-01 |
| LGL-002 | When a user submits `org.create` or `member.acceptInvite`, the system shall require that the user has accepted the current `terms` and been shown the current `privacy` notice, and shall otherwise reject with `LEGAL_ACCEPTANCE_REQUIRED`. Acceptance shall be a clear affirmative action (an unticked checkbox on the form), never pre-ticked and never bundled with marketing consent. | event | v1 | BIZ-16 |
| LGL-003 | When a user creates a workspace, the system shall record acceptance of the current `dpa` for that organization by the creating owner. When a `material` DPA version takes effect, the system shall require every active `owner` to accept it (LGL-006). Other roles are not asked to accept the DPA. | event | v1 | BIZ-16 |
| LGL-004 | The system shall store each acceptance as an append-only record: user, organization (for `dpa`), kind, version, content hash, locale shown, `accepted_at`, method (`signup`, `invite`, `reaccept`), network address and platform. `UPDATE` and `DELETE` shall be revoked from the app role. A user shall be able to list their own acceptances (WSP-S11) and an owner the organization's DPA acceptances (LGL-S07). | ubiquitous | v1 | BIZ-16 |
| LGL-005 | When a version with `change_kind` `material` is registered, the system shall set `effective_at` at least 30 days after `published_at` (LGL-OQ-06) and send the fixed notice `legal_update` to every affected user (terms and privacy: all active users; DPA: owners) at publication and again 7 days before `effective_at`. A `notice_only` version sends the notice but needs no acceptance. A `minor` version sends nothing and is only listed. | event | v1 | BIZ-16 |
| LGL-006 | While a user has not accepted a `material` version whose `effective_at` has passed, the system shall reject every command except `legal.accept`, `session.revoke` (own), `account.delete.request`, `account.delete.cancel` and read access to the legal pages with `LEGAL_ACCEPTANCE_REQUIRED`, and the apps shall show LGL-S01. Before `effective_at` the apps shall show a dismissible banner. A queued offline command whose device creation time is before the gate began shall be processed normally (custody is never trapped, CMD-023 still applies). Capability-link pages for recipients and vendors are never gated. | state | v1 | BIZ-16 |
| LGL-007 | The re-acceptance screen (LGL-S01) shall show the fixed "what changed" summary, links to the full text and to the previous version, one primary "Accept and continue", and secondary "Sign out" and "Delete my account". Declining shall have no effect beyond the gate in LGL-006. | ubiquitous | v1 | BIZ-16 |
| LGL-008 | The system shall serve the legal pages (LGL-S02) at stable public URLs, show "Last updated" and version, and link them from the sign-in screen, the workspace-creation form, every capability-link footer (SHL-036, answering SHL-OQ-08), every system email footer and the marketing site. The privacy page shall contain a section with the anchor `#deleting-your-data` stating what is deleted and what is kept (Appendix D). | ubiquitous | v1 | BIZ-01, BIZ-16 |

### 4.2 DPDP roles and processor duties

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-009 | The system shall treat the operator organization as the data fiduciary for its customers', recipients', vendor contacts', issue reporters' and call parties' personal data, and Gearlivo as the data processor for it. Gearlivo shall be the data fiduciary for operator staff accounts, its own billing contacts and marketing leads. The mapping in Appendix B shall be published in the Privacy Notice and the DPA. (Lawyer to confirm, LGL-OQ-02.) | ubiquitous | v1 | §9.4 |
| LGL-010 | As processor the system shall use operator personal data only to run the service the operator asked for. Gearlivo shall not sell it, use it for advertising, train models on it, or message the operator's customers, recipients or vendors for its own purposes. Platform operator access to tenant data shall only follow the owner-granted, time-boxed, audited path of platform-admin-and-support. | ubiquitous | v1 | §9.2, §9.4 |
| LGL-011 | The system shall publish the sub-processor annex (name, purpose, data categories, location) and a data-location statement, and shall register every addition as a `notice_only` DPA version (LGL-005). Statements shall be limited to verified facts and re-checked before each release. *Verified by review* with the release checklist in LGT-056. | ubiquitous | v1 | §9.4 |
| LGL-012 | Where an owner sets a privacy contact (name and email) the system shall use it on the recipient notice (LGL-S06) and in privacy-request notices. If none is set, the system shall use the business contact email (WSP-020). Gearlivo's own grievance contact shall be shown on LGL-S02 and LGL-S05. | optional | v1 | §9.4 |

### 4.3 Data principal rights

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-013 | The system shall provide a public, no-login form (LGL-S05) with these typed fields: request type (`access`, `correction`, `erasure`, `grievance`, `nominate`), relation (`customer_contact`, `recipient`, `vendor_contact`, `reporter`, `staff_user`, `lead`), name, email, organization name (when the relation is not `staff_user` or `lead` and no organization context came with the link), and one "details" field of at most 500 characters. It shall accept no attachment, offer no reply, and respond identically whether or not the email is known. It shall verify the email with a 6-digit single-use code valid for 10 minutes (same rules as WSP-001..005), allow at most 5 submissions per email per day and 20 per network per hour (`RATE_LIMITED`), and expire an unverified request after 24 hours. | event | v1 | §9.4 |
| LGL-014 | When the email is verified, the system shall create the request with a due date 30 days later (LGL-OQ-11) and route it. A request opened from a recipient notice (LGL-S06) goes to that organization's owners. Any other request goes to the platform queue. The system shall send the requester the fixed notice `privacy_request_received` (reference, type, due date, who handles it) and the handler the fixed notice `privacy_request_new` (type and reference only; no details text). Overdue requests shall be flagged on LGL-S07. | event | v1 | §9.4 |
| LGL-015 | When a handler resolves a request, the system shall record one outcome, `completed` or `declined`, and for `declined` one reason from a fixed list (`no_match`, `open_obligation`, `retention_required`, `out_of_scope`, `duplicate`). It shall send the requester the fixed notice `privacy_request_outcome` with the outcome and the fixed sentence for that reason. `no_match` shall use one sentence for "we could not match you to data we hold" and shall not reveal whether the person exists. There shall be no free-text outcome and no follow-up thread. | event | v1 | §9.4 |
| LGL-016 | When a handler prepares the summary for an `access` request, the system shall generate a file (CSV, UTF-8 with byte-order mark, formula-safe per ONB-018) listing the contact's data held, the activities (rentals, custody events, notices sent, counts of evidence items), and the sub-processors the data was shared with. It shall store the file under the organization's key prefix, offer it by a presigned URL valid 5 minutes, delete the file after 7 days (HOM-040), and send no email about it. The handler delivers it outside the product (LGL-OQ-15). | event | v1.x | §9.4 |
| LGL-017 | For a `correction` request the system shall offer a link to the matching customer, recipient or vendor record where the existing contact-change flow applies (CUR-013 versions, verification), and shall let the handler resolve the request `completed` once the new contact version is `active`. | event | v1 | §9.4 |
| LGL-018 | When a handler runs `privacyRequest.executeErasure` for the matched contact, the system shall apply the CUR-034 procedure and every row of the erasure matrix (Appendix A.3), append an `erased` event, write an erasure-ledger entry (LGL-024) and resolve the request `completed`. If the contact holds a device, owes or is owed money, or has a rental not yet closed, the system shall refuse with the outcome `declined` / `open_obligation`. If an issued tax invoice naming the contact is inside its retention, the system shall pseudonymise everything else and record `retention_required` for that part (LGL-OQ-13). | event | v1 | CUS-03, §9.4 |
| LGL-019 | For requests where Gearlivo is the fiduciary (`staff_user`, `lead`), the system shall use the same form, notices and fixed outcomes in the platform queue. An erasure for a staff account shall be handled as account deletion (§4.6). An erasure for a lead shall be handled as consent withdrawal and lead deletion (§4.8). A `grievance` or `nominate` request shall be answered by the fixed outcome notice and recorded; no discussion happens in the product. | event | v1 | §9.4 |

### 4.4 Retention

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-020 | The system shall treat Appendix A as the single retention schedule. No spec shall set a retention period that differs from it; a spec that needs a different period changes Appendix A through the integrator. The conflicts found in the existing specs are listed in Appendix A.2 with the resolution this spec proposes. | ubiquitous | v1 | §9.4 |
| LGL-021 | The system shall run retention actions in daily, idempotent, organization-scoped jobs that log counts only (no personal values), support a dry run, and change data only through one database function with a fixed allow-list of personal-data columns (the only exception to the insert-only rules, the same exception as CUR-013). Hard deletes shall remove object-storage keys under the organization prefix in the same job. | ubiquitous | v1 | §9.2, §9.4 |
| LGL-022 | If a retention or erasure action would change an amount, date, identifier, state or actor identifier of a money or custody row, then the system shall refuse it. Only personal-data columns and free text may change. Money and custody history stays append-only (AGENTS.md); anonymising removes the person, never the fact. | unwanted | v1 | §5.1 #3, #9 |
| LGL-023 | Where a spec lets an organization choose a retention period (voice audio, transcripts, messages), the system shall allow shortening and shall cap it at the maximum in Appendix A. | optional | v1 | §9.4 |
| LGL-024 | When a deletion or pseudonymisation runs, the system shall append an erasure-ledger entry holding only the record kind, internal id and time (no personal data), keep entries for at least the backup retention plus 30 days, and, after any restore from backup, replay the ledger before the system accepts traffic. (Backup retention: LGL-OQ-14.) | event | v1 | §9.4 |
| LGL-025 | The system shall keep personal values out of application logs (CUR-035), keep processing and access logs for 12 months and then delete them (a Rule 6 minimum per a secondary source; lawyer to confirm), and keep the `command_log` payload for the CMD-013 period only, retaining a payload-free stub (command type, ids, actor, time, status) for 12 months. | ubiquitous | v1 | §9.4 |

### 4.5 Breach notice duty

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-026 | When the platform operator confirms a personal-data breach and runs `breach.notify` with the affected organizations, the system shall create a `breach_notice` record and send the fixed notice `breach_notice` to every `owner` of each affected organization, and shall show the record read-only to those owners (LGL-S07). | event | v1 | §9.4 |
| LGL-027 | The breach notice shall contain only structured fields: kind (fixed list), time window, data categories affected, approximate record counts per category, fixed list of measures taken, and Gearlivo's contact. It shall have no free-text body and no reply. | ubiquitous | v1 | §9.4 |
| LGL-028 | The system shall target notifying affected operators within 24 hours of confirmation (LGL-OQ-04). For data where Gearlivo is the fiduciary, the runbook (Appendix C) shall record telling affected users and the Board. The runbook shall be rehearsed once before launch. *Verified by review* (tabletop drill, LGT-050). | ubiquitous | v1 | §9.4 |

### 4.6 Account deletion (Google Play)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-029 | The app shall offer "Delete account" in the account area: More → Profile & sessions (mobile) and `/account` (web) (WSP-050). When a signed-in user confirms with a fresh email code, `account.delete.request` shall schedule deletion 7 days later (LGL-OQ-03), revoke all of the user's sessions and push registrations at once, and send the fixed notice `account_deletion_scheduled`. The screen shall state what will be deleted and what is kept (Appendix D) before the confirm step. | event | v1 | BIZ-16 |
| LGL-030 | The system shall serve a public web page at `/account/delete` that works without the app and without being signed in. It shall name "Gearlivo" as on the store listing, ask for the email, verify it with a code, and then offer the same request. Its URL is the one entered in the Play Console data-deletion field. | ubiquitous | v1 | BIZ-16 |
| LGL-031 | If the user is the only active `owner` of an organization that is not `closed`, then the system shall reject `account.delete.request` with `ACCOUNT_DELETE_BLOCKED`, naming the organizations and offering "Make someone else owner" (WSP-S08) or "Close workspace" (LGL-S09). If the user has unsynced commands on this device, the CMD-029 dialog shall come first. | unwanted | v1 | BIZ-16 |
| LGL-032 | When the 7 days pass, the system shall: send the fixed notice `account_deleted` to the address; end every membership as `member.leave` does (WSP-015); delete the user's name, email, language, sessions, device and push records; free the email so the person can sign up again as a new user; relabel their authored records "Former member" (WSP-017); pseudonymise the address in their notice delivery attempts; append an erasure-ledger entry. It shall keep acceptance records for 3 years (LGL-OQ-07). A deletion of a user who is only a member leaves every organization's money, custody and audit rows unchanged. | event | v1 | BIZ-16 |
| LGL-033 | While an account is scheduled for deletion, the system shall allow sign-in only to a screen that shows the deletion date and `account.delete.cancel`. Cancelling shall restore the account and send no new notice. | state | v1 | BIZ-16 |

### 4.7 Org close, export, purge

Lifecycle state names and command gating are in [workspace-and-team](../workspace-and-team/spec.md) WSP-038..044. Plans, billing, refunds and the final subscription invoice belong to [plans-and-subscription](../plans-and-subscription/spec.md).

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-034 | When an owner submits `org.close.request` with a fresh email code and the typed organization name, the system shall move the organization to `closed` (WSP-039), record `closed_at` and `purge_at = closed_at + 30 days`, revoke every non-owner session, revoke every active capability link with reason `resource_closed`, stop scheduled notices other than the lifecycle notices in LGL-036, stop AI jobs, and queue the workspace data export (DXI-K01..K04). The close screen shall first show the count of units still `out`, the unpaid balances and the consequences, and shall require the owner to tick that they understand recipients' links stop working. | event | v1 | BIZ-15 |
| LGL-035 | While an organization is `closed` and before `purge_at`, an owner shall be able to sign in and see only LGL-S10: download the export, see the countdown, `org.reopen` (back to the state SUB says it may return to) and delete their own account. Every other command shall be rejected with `ORG_LIFECYCLE_BLOCKED`. After `purged_at`, `org.reopen` shall be impossible (`INVALID_TRANSITION`). | state | v1 | BIZ-15 |
| LGL-036 | The system shall send the fixed notices `org_closed` (at close), `org_deletion_warning` (7 days and 1 day before `purge_at`) and `org_deleted` (after purge) to every owner address. The `org_deleted` notice shall be sent before owner addresses are pseudonymised. | event | v1 | BIZ-15 |
| LGL-037 | When `purge_at` passes, the purge job shall, per Appendix D: delete the delete-set (evidence media and signatures, AI outputs, notice content and delivery logs, link records, contacts, free text, import and export files, call audio and transcripts, messages, sessions); pseudonymise personal fields of the keep-set; replace the organization name with a reference; set `purged_at`; write an `org_purge_record` of counts per table; and append erasure-ledger entries. It shall be idempotent, resumable after a crash, and shall touch no other organization. | event | v1 | BIZ-15, §9.2 |
| LGL-038 | After purge the system shall keep the **anonymised archive** (Appendix D, "kept and why") for R years from `purged_at`, where R is a placeholder of 8 that a CA must set (LGL-OQ-01), and then hard-delete it with an audited retention action (LGL-OQ-16). No tenant user can read the archive. In v1 no platform operator reads the archive: legal requests are answered only from the org's own export, and a request about a live org always goes to its owner ([ADR-0019](../../architecture/adr/0019-platform-operator-access.md) §5, Accepted; founder option (c), 2026-12-01). The hard delete at the end of R years runs only after the org is purged and the retention period has passed, only through the retention function, with an audit record that holds counts and no personal data (LGL-OQ-16). (amended 2026-12-01, integration; founder-accepted 2026-12-01) | state | v1 | BIZ-15, §5.1 #3 |

### 4.8 Consent records (marketing and free-tool lead form)

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-039 | When a visitor submits the optional contact form on a free tool or the marketing site, the system shall create one append-only consent record per ticked purpose (`send_requested_file`, `product_updates`, `waitlist`; the one purpose list, which marketing-site-and-free-tools' forms use directly; amended 2026-12-01, integration) with: contact (email and/or phone as given), purpose, notice version, locale, source (the tool or page), time. Boxes shall be unticked, one per purpose, never bundled with the Terms or signup, and the tool's result shall never depend on them. Signing up for Gearlivo shall not create a marketing consent. | event | v1 | BIZ-01 |
| LGL-040 | Every marketing email shall carry a one-click unsubscribe link to LGL-S11. When it is used, `consent.withdraw` shall append a `withdrawn` record, stop all marketing sends to that address immediately, and keep a one-way hash of the address so the withdrawal is honoured (LGL-OQ-12). Withdrawing shall be as easy as giving consent. | event | v1 | BIZ-01 |
| LGL-041 | The system shall delete a lead's contact fields 12 months after the last engagement or on withdrawal plus erasure, whichever is first, keeping only the consent history without contact values and the suppression hash. | state | v1 | §9.4 |
| LGL-042 | The consent notice (`ConsentNotice`) shall state: the data asked, the purpose, how to withdraw, Gearlivo's grievance contact, how to complain to the Data Protection Board, and the notice version. It shall be available in English and Hindi at launch (D-4) (lawyer to confirm, LGL-OQ-05). Marketing shall be sent from a sender separate from the product's system email. | ubiquitous | v1 | BIZ-01 |

### 4.9 UI behaviour

| ID | Requirement | Type | Tag | PRD |
|---|---|---|---|---|
| LGL-043 | When a user is about to request account deletion, close a workspace, execute an erasure, or decline an erasure, the UI shall use `ConfirmDangerous` with the consequence text from §6.5. | event | v1 | §3.4 |
| LGL-044 | The public pages (LGL-S02, S04, S05, S06, S11) shall be usable without JavaScript for reading, shall load no third-party script or font, and shall show their language switch with each language in its own script. | ubiquitous | v1 | §9.4 |
| LGL-045 | The system shall have no field, endpoint or screen in this spec that lets one party send free text to another (the one-way details field in LGL-013 is read only by the handler). *Verified by review* (non-overlap lint, LGT-057). | ubiquitous | v1 | guardrails §2 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Where an organization is closed, only the `lifecycle` gate class is allowed (WSP-040).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `legal.accept` (kind, version) | online-only | `legal.accept`; `legal.dpa.accept` for `dpa` | Acceptance appended | `STALE_STATE` (a newer version exists), `VALIDATION_FAILED` | LGL-002..004, 006 |
| `account.delete.request` | online-only | `account.delete` (own) | Deletion scheduled; sessions revoked | `ACCOUNT_DELETE_BLOCKED`, `OTP_INVALID`, `RATE_LIMITED` | LGL-029..031 |
| `account.delete.cancel` | online-only | own, signed-in | Deletion cancelled | `INVALID_TRANSITION` | LGL-033 |
| `account.delete.execute` | system job | — | Account deleted (LGL-032) | — | LGL-032 |
| `org.close.request` | online-only | `org.close` | Org `closed`; export queued | `OTP_INVALID`, `VALIDATION_FAILED`, `INVALID_TRANSITION` | LGL-034 |
| `org.reopen` | online-only | `org.close` | Org back to the allowed state | `INVALID_TRANSITION`, `PLAN_LIMIT_REACHED` (SUB) | LGL-035 |
| `org.purge.execute` | system job | — | Purge (LGL-037) | — | LGL-037, 038 |
| `privacyContact.update` | online-only | `org.settings.manage` | Contact saved + audit | `VALIDATION_FAILED` | LGL-012 |
| `privacyRequest.submit` | public-api (amended 2026-12-01, integration) | none; rate-limited | Pending request; code emailed | `VALIDATION_FAILED`, `RATE_LIMITED` | LGL-013 |
| `privacyRequest.verify` | public-api | none | Request created and routed | `OTP_INVALID`, `RATE_LIMITED` | LGL-013, 014 |
| `privacyRequest.prepareSummary` | online-only | `privacyRequest.manage` | Summary file ready | `NOT_FOUND`, `INVALID_TRANSITION` | LGL-016 |
| `privacyRequest.executeErasure` | online-only (job) | `privacyRequest.manage` | CUR-034 + matrix applied | `NOT_FOUND`, `INVALID_TRANSITION` | LGL-018 |
| `privacyRequest.resolve` (outcome, reason) | online-only | `privacyRequest.manage` | Outcome notice sent | `NOT_FOUND`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | LGL-015, 017 |
| `consent.record` | public-api | none; rate-limited | Consent appended | `VALIDATION_FAILED`, `RATE_LIMITED` | LGL-039 |
| `consent.withdraw` | public-api | signed unsubscribe token | `withdrawn` appended | `LINK_INVALID` | LGL-040 |
| `breach.notify` | online-only | `platform.breach.notify` (platform operator, ADM key table; amended 2026-12-01, integration) | `breach_notice` + fixed emails | `VALIDATION_FAILED` | LGL-026, 027 |
| `retention.run` | system job | — | Schedule applied | — | LGL-021 |
| `privacyRequests.openForOrg` (read) | read, online | `privacyRequest.manage` (owner) | Returns `{request_id, reference, type, due_on, overdue}` for each unresolved request routed to the viewer's organization (LGL-014, LGL-015), ordered by `due_on`. No requester name, email, relation or details text. Scoped to the organization by forced RLS; requests in the platform queue never appear. For Home row X24 (home-and-reports HOM-058) (amended 2026-12-01, integration) | `FORBIDDEN` | LGL-014, LGL-015 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 online-only | `legal.accept`, `account.delete.request`, `account.delete.cancel`, `org.close.request`, `org.reopen`, `privacyContact.update`, `privacyRequest.prepareSummary`, `privacyRequest.executeErasure`, `privacyRequest.resolve`, `breach.notify` |
| CMD §5.1 public-api (amended 2026-12-01, integration; was "link-api", which means a capability token) | `privacyRequest.submit`, `privacyRequest.verify`, `consent.record`, `consent.withdraw` (public, unauthenticated, rate-limited, idempotent by request key) |
| CMD §5.1 reads (amended 2026-12-01, integration) | `privacyRequests.openForOrg` (online, `privacyRequest.manage`; no sync stream; for home-and-reports X24) |
| CMD §5.1 system jobs | `account.delete.execute`, `org.purge.execute`, `retention.run` |
| CMD §5.2 errors | `428 LEGAL_ACCEPTANCE_REQUIRED` (`lgl.error.acceptanceRequired`) · `409 ACCOUNT_DELETE_BLOCKED` (`lgl.error.deleteBlocked`). Used from workspace-and-team: `403 ORG_LIFECYCLE_BLOCKED`, `402 PLAN_LIMIT_REACHED` |
| Permission keys (for the workspace-and-team matrix) | `legal.accept` (every role, own) · `account.delete` (every role, own) · `legal.dpa.accept` (owner) · `org.close` (owner; covers reopen) · `privacyRequest.manage` (owner) · `securityNotice.read` (owner). Operations and below: `no` for the last four |

### 5.y Design-system requests

- `ConsentNotice` (named in the landing design): data, purpose, withdrawal, notice version. Slots: `.Data` · `.Purpose` · `.Withdraw` · `.Contact` · `.Version`. Used by marketing and S05.
- `LegalDocViewer`: a read-only long-text layout with a version header and a table of contents. Built from existing text and heading primitives; no new composite if DS agrees.
- `CountdownLabel`: "Deleted on 28 Nov (in 12 days)" with text, not colour alone. Could reuse `OrgDate` plus text; request only if DS disagrees.
- Existing composites used: `ConfirmDangerous`, `OtpStep`, `DisabledReason`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `DataTable`, `RecordList`, `PrimaryActionBar`, `LinkPageShell`, `StateBadge`.

### 5.z Cross-spec asks

- **workspace-and-team:** lifecycle states and gating (WSP-038..044), legal-acceptance hooks (WSP-047..049), deletion entry points (WSP-050..052). Done in the same wave.
- **_vocabulary.md (integrator):** add `org.lifecycle_state` (`trial`, `active`, `past_due`, `custody_safe`, `closed`) · `legal_doc.kind` (`terms`, `privacy`, `dpa`) · `legal_doc.change_kind` (`material`, `notice_only`, `minor`) · `legal_acceptance.method` (`signup`, `invite`, `reaccept`) · `privacy_request.type` (`access`, `correction`, `erasure`, `grievance`, `nominate`) · `privacy_request.relation` (`customer_contact`, `recipient`, `vendor_contact`, `reporter`, `staff_user`, `lead`) · `privacy_request.status` (`awaiting_verification`, `open`, `completed`, `declined`, `expired`) · `privacy_request.decline_reason` (`no_match`, `open_obligation`, `retention_required`, `out_of_scope`, `duplicate`) · `consent.purpose` (`send_requested_file`, `product_updates`, `waitlist`; amended 2026-12-01, integration) · `breach.kind` (`unauthorised_access`, `loss`, `unauthorised_disclosure`, `other`) · `account.deletion_status` (`scheduled`, `cancelled`, `completed`). Add `notice.type` values: `legal_update`, `privacy_request_received`, `privacy_request_new`, `privacy_request_outcome`, `account_deletion_scheduled`, `account_deleted`, `org_closed`, `org_deletion_warning`, `org_deleted`, `breach_notice`. Add `history.class` `admin` events: `legal_accepted`, `org_closed`, `org_reopened`, `org_purged`, `privacy_request_resolved`. Add link purpose: none now (`data_request_result` is a v1.x idea, LGL-OQ-15).
- **notifications:** add the notice types above to the fixed catalogue (platform notices, as in cto-review §6 #10; done in notifications Appendix A.2 and NTF-051..056, amended 2026-12-01, integration); extend NTF-044 so that account deletion (LGL-032), reporter erasure (C3) and org purge also pseudonymise delivery-attempt addresses; use shortest provider retention (NTF-OQ-07).
- **customers:** CUR-034 stays the erasure mechanism; add the 3-year inactivity pseudonymisation (Appendix A row R08, LGL-OQ-08); CUR-OQ-04 is answered by this spec.
- **search-and-history:** SRH-OQ-10 is answered by Appendix A rows R02/R03 (events never purged while the org lives; anonymised archive after purge).
- **commands-and-sync:** CMD-013 gains the payload-free stub (LGL-025); `ORG_LIFECYCLE_BLOCKED` and `LEGAL_ACCEPTANCE_REQUIRED` added to the registry; the rate-limit catalogue gains `privacyRequest.submit`, `consent.record`.
- **evidence-video-ai:** EVD-OQ-06 clock = rental closed (completed or cancelled) or asset retired, plus 3 years (C2).
- **service-and-replacement / notifications:** SVC-054 and NTF-OQ-06 aligned (C3).
- **ai-voice-receptionist / ai-assistants-advanced:** audio 30 days by default, up to 90; transcripts 12 months by default, up to 36 (C1).
- **rental-messaging:** MSG-OQ-03 = rental closed + 3 years, cap 3 years (C9).
- **corporate-client-access:** CCA-OQ-06 follows Appendix A row R08, not an org-level retention setting (C8).
- **onboarding-and-import:** demo workspace time-to-live (R18); ONB-S01 route stays `/welcome` (WSP-058).
- **secure-links / app-shell:** SHL-036 footer privacy link points to LGL-S06 for the organization; SHL-OQ-08 is answered by LGL-008.
- **data-export-and-integrations:** the workspace export bundle (DXI-K01..K04) must be available while an org is `closed` and must include a media manifest; promote only that part for v1.
- **plans-and-subscription:** owns trial length, `past_due` grace, who can move an org to `custody_safe` or `closed` for non-payment, the abandoned-trial rule (LGL-OQ-09), and the final invoice at close. This spec owns what happens to the data.
- **platform-admin-and-support:** the platform privacy queue, the `breach.notify` console, and an ADR for the platform schema. The operator legal-request archive procedure is not built in v1 (ADM-OQ-16 option (c), 2026-12-01).
- **marketing-site-and-free-tools:** consent form calls `consent.record`; unsubscribe link calls `consent.withdraw`; no cookies or third-party scripts.
- **mobile-release-and-versioning:** Data safety form: account deletion offered in app and on web, URL = `/account/delete`, retained data listed (Appendix D).
- **home-and-reports:** optional Home row "Privacy request due" for owners (info severity).
- **product-telemetry:** events in §6.9; no personal data.
- **smart-actions / rental-finance / extensions / vendors / rental-golden-path:** see workspace-and-team WSP-053..055 (solo-owner approval).

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites and the [app-shell](../app-shell/spec.md) navigation. **Settings → Privacy & legal** (owner) and **Settings → General → Close workspace** are on web. Legal pages, privacy request, recipient notice and unsubscribe are public pages with the `LinkPageShell` frame and no navigation.

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| LGL-S01 | Accept updated terms | W, M | `/legal/accept`; shown at launch or sign-in when gated | any signed-in; owners also for DPA | Accept and continue | Gate (LGL-006), banner | LGL-005..007 |
| LGL-S02 | Legal pages | W (public) | `/legal/terms`, `/legal/privacy`, `/legal/dpa`, `/legal/subprocessors`, `/legal/:kind/:version` | anyone | Read | Footers, emails, S01, app sign-in | LGL-001, 008, 011 |
| LGL-S03 | Delete account (signed in) | W, M | `/account/delete` (signed in); More → Profile & sessions → Delete account | any signed-in | Request deletion | WSP-S11, S01 | LGL-029, 031, 033 |
| LGL-S04 | Delete account (public) | W (public) | `/account/delete` (signed out) | anyone | Send code, then Request deletion | Privacy page `#deleting-your-data`, Play listing | LGL-030 |
| LGL-S05 | Privacy request form | W (public), L | `/privacy/request` | anyone | Send request | S06, privacy page, footers | LGL-013 |
| LGL-S06 | Recipient privacy notice | W (public), L | `/privacy/org/:orgRef` | anyone | Make a request | Capability-link footer (SHL-036) | LGL-008, 009, 012 |
| LGL-S07 | Settings: Privacy & legal | W | `/settings/privacy` | owner | Save contact (tab-specific) | Settings tabs | LGL-004, 012, 014, 026 |
| LGL-S08 | Privacy request detail | W | `/settings/privacy/requests/:id` | owner | Resolve | S07 row, notice link | LGL-015..018 |
| LGL-S09 | Close workspace | W | `/settings/close` | owner | Close workspace | Settings → General, danger zone | LGL-034 |
| LGL-S10 | Closed workspace | W (M: info only) | `/closed` | owner of a closed org | Download export | Sign-in to a closed org | LGL-035..038 |
| LGL-S11 | Email preferences | W (public) | `/privacy/preferences/:token` | anyone with the link | Confirm unsubscribe | Marketing email footer | LGL-040 |

### 6.2 Per-screen spec

#### LGL-S01 Accept updated terms

- **Purpose:** keep legal acceptance current without blocking people for long (BIZ-16).
- **Content priority:**
  1. "We've updated our terms" and the effective date
  2. "What changed" (the fixed summary per document)
  3. Links: full text, previous version, compare
  4. Acceptance line(s): Terms and Privacy for everyone; DPA line for owners
  5. Primary "Accept and continue"
  6. Secondary "Sign out", "Delete my account"
- **Data:** `legalVersions.pending`; command `legal.accept`.

```
Mobile S01
┌──────────────────────────┐
│  We've updated our terms │
│  Effective 28 Nov 2026   │
│  What changed            │
│  • We list our hosting   │
│    and email providers   │
│  Read the full terms ›   │
│  [ ] I accept the Terms  │
│      (v3) and have read  │
│      the Privacy Notice  │
│  [ ] For Acme Rentals, I │
│      accept the DPA (v2) │
│  [ Accept and continue ] │
│  Sign out · Delete acct  │
└──────────────────────────┘
```

#### LGL-S02 Legal pages

- **Content:** version header (kind, version, last updated, "Other versions"), a table of contents, the text. The privacy page includes `#deleting-your-data`. The sub-processor page shows a table (name, purpose, data, location).
- **Actions:** none (read). Language switch.

#### LGL-S03 Delete account (signed in) / LGL-S04 Delete account (public)

- **Purpose:** satisfy Google Play's in-app and web deletion paths (LGL-029, LGL-030).
- **Content priority (S03):**
  1. "Delete your Gearlivo account"
  2. What is deleted / what is kept (short lists, link to `#deleting-your-data`)
  3. Blockers (organizations where you are the only owner) with actions
  4. Email-code step (`OtpStep`)
  5. Primary "Delete my account" (`ConfirmDangerous`)
- **S04:** same text plus an email field and "Send code" first. The page names Gearlivo, has the heading as its first element, and needs no app.
- **After request:** a screen "Your account is deleted on {date}. Sign in before then to cancel." (LGL-033).

```
Web S04 (public)
┌ Gearlivo — Delete your account ───────────────────────┐
│ We will delete: name, email, sign-in sessions, devices │
│ We keep: records you made in a workspace (shown as     │
│ "Former member"), and proof you accepted our terms     │
│ for 3 years. Details: Deleting your data               │
│ Email  [ a@acme.in ]            [ Send code ]          │
│ (code step appears here)                               │
└────────────────────────────────────────────────────────┘
```

#### LGL-S05 Privacy request form / LGL-S06 Recipient privacy notice

- **S05 content:** type radio (with one-line explanations), relation select, name, email, organization name (shown only when needed), details (500 characters, counter), `ConsentNotice`-style note on how the data is used, primary "Send request". After submit: code step; then a final screen with the reference and due date.
- **S06 content:** who decides how your data is used (the organization, by name and privacy contact), what data (name, contact, device handover records, photos), why, how long (Appendix A, plain words), who processes it for them (Gearlivo), your rights, "Make a request" (opens S05 with the organization filled), Gearlivo's grievance contact, how to complain to the Board.

#### LGL-S07 Settings: Privacy & legal

- **Tabs:** Requests · Legal & DPA · Security notices · Contact.
- **Requests:** `DataTable` (reference, type, relation, received, due, status). Overdue shows a text flag. Empty state explains what this list is.
- **Legal & DPA:** the organization's DPA acceptances (who, version, when) and the current versions with links.
- **Security notices:** read-only list of `breach_notice` records (date, kind, categories).
- **Contact:** privacy contact name and email, "Used on the recipient notice". Primary "Save".

#### LGL-S08 Privacy request detail

- **Content priority:** 1 `RecordHeader` (reference, type, status, due date) · 2 requester (name, verified email, relation; details text read-only) · 3 matched record(s) with links (search by verified email) · 4 actions by type: access "Prepare summary"; correction "Open record"; erasure "Run erasure" (`ConfirmDangerous`, shows what changes); any "Decline" (reason select).
- **Primary:** "Resolve as completed" or the type's action. No comment box, no reply.

#### LGL-S09 Close workspace

- **Content:** 1 consequences list (who loses access, links stop, 30 days to download, then deletion; kept and why, in plain words) · 2 counts (units out, unpaid balances) · 3 acknowledgement checkbox · 4 type the organization name · 5 email code (`OtpStep`) · 6 primary "Close workspace" (`ConfirmDangerous`).
- **Disabled with reason:** none; a warning, not a block, if units are out.

```
Web S09
┌ Close workspace ──────────────────────────────────────┐
│ Acme Rentals will close today. For 30 days only owners │
│ can sign in, to download your data. On 28 Nov it is    │
│ deleted. We keep money and custody records for 8 years │
│ with all names removed (why: tax records).             │
│ 6 units are still out. Their links stop working today. │
│ [ ] I understand      Type "Acme Rentals" [          ]│
│ Email code [ ______ ]        [ Close workspace ]       │
└────────────────────────────────────────────────────────┘
```

#### LGL-S10 Closed workspace

- **Content:** 1 "This workspace is closed" and `CountdownLabel` · 2 export download (state: preparing / ready / expired) · 3 "Reopen workspace" (SUB decides eligibility) · 4 "Delete my account". Mobile shows the first line and "Continue on web".

#### LGL-S11 Email preferences

- **Content:** "Stop Gearlivo updates for {email}?" one primary "Confirm". On success: "You won't get updates. Your tool results are not affected." A second line explains what is kept (a one-way hash).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Acceptance checkboxes | `Checkbox`, `Label` | `Checkbox`, `Label` | — | Never pre-ticked; label is the full sentence |
| Legal text | prose layout | — (web view link) | `LegalDocViewer` (DS request) | Version header |
| Code step | `InputOTP` | RNR input group | `OtpStep` | Same as WSP-S02 |
| Dangerous confirmations | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Consequence text |
| Request list | TanStack Table + `Table` | — | `DataTable` | Server-side sort |
| Request header | — | — | `RecordHeader` | S08 |
| Type / relation choice | `RadioGroup`, `Select` | `RadioGroup`, picker | — | Each type has a description |
| Details field | `Textarea` | `Input` multiline | — | 500 characters, live counter |
| Status labels | `Badge` | `Badge` | `StateBadge` | Text + icon |
| Consent note | text block | text block | `ConsentNotice` (DS request) | Used on S05, S11 and free tools |
| Countdown | text | text | `CountdownLabel` / `OrgDate` | Text, not colour |
| Public page frame | — | — | `LinkPageShell` | No navigation |
| Empty, error, loading | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton` | — |
| Disabled actions | — | — | `DisabledReason` | Reason as text |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ S11 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| LGL-S01 | skeleton | n/a | n/a | summary + lines | n/a | Accept disabled `common.needsConnection` | "Saving…" | n/a (online-only) | → app | `STALE_STATE` → reload newest version | newer version published: reload | DPA line hidden for non-owners | Accept until boxes ticked | `lgl.error.generic` |
| LGL-S02 | skeleton | n/a | n/a | text | n/a | cached page if loaded | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `ErrorState` |
| LGL-S03 | skeleton | no blockers | n/a | blockers + steps | n/a | disabled `common.needsConnection` | "Requesting…" | n/a | scheduled screen | `ACCOUNT_DELETE_BLOCKED` → `lgl.error.deleteBlocked`; `OTP_INVALID` → `wsp.error.codeInvalid`; `RATE_LIMITED` → `wsp.signin.tooMany` | n/a | n/a | Delete until code entered | `lgl.error.generic` |
| LGL-S04 | button spinner | form | n/a | form | n/a | disabled | "Sending…" | n/a | scheduled screen | same as S03 | n/a | n/a | Send until email valid | `lgl.error.generic` |
| LGL-S05 | button spinner | form | n/a | form | n/a | disabled | "Sending…" | n/a | confirmation with reference | `VALIDATION_FAILED` per field; `RATE_LIMITED`; `OTP_INVALID` | n/a | n/a | Send until required fields valid | `lgl.error.generic` |
| LGL-S06 | skeleton | n/a | n/a | notice | n/a | cached | n/a | n/a | n/a | `NOT_FOUND` → neutral page | n/a | n/a | n/a | `ErrorState` |
| LGL-S07 | table skeleton | `lgl.requests.empty` | `lgl.requests.noMatch` | tables | `StaleLabel` | read-only + banner | "Saving…" | n/a | toast `lgl.contact.saved` | `VALIDATION_FAILED` | n/a | hidden for non-owners | Save until changed | `ErrorState` |
| LGL-S08 | skeleton | n/a | n/a | detail | `StaleLabel` | read-only | "Working…" | n/a | toast `lgl.request.resolved` | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `NOT_FOUND` → `common.notAvailable` | already resolved: reload | hidden for non-owners | Erasure disabled with `lgl.request.erasureBlocked` when an obligation is open | `ErrorState` |
| LGL-S09 | skeleton | n/a | n/a | form | n/a | disabled | "Closing…" | n/a | → S10 | `OTP_INVALID`; `VALIDATION_FAILED` (name mismatch) | n/a | hidden for non-owners | Close until all checks done | `lgl.error.generic` |
| LGL-S10 | skeleton | export preparing `lgl.closed.preparing` | n/a | export ready | `StaleLabel` | read-only | "Reopening…" | n/a | → Home | `INVALID_TRANSITION` → `lgl.error.purged`; `PLAN_LIMIT_REACHED` → SUB copy | n/a | owners only | Reopen disabled with SUB reason | `ErrorState` |
| LGL-S11 | skeleton | n/a | n/a | confirm | n/a | disabled | "Saving…" | n/a | confirmation | `LINK_INVALID` → neutral page | n/a | n/a | n/a | `ErrorState` |

All commands are online-only or public-api (amended 2026-12-01, integration), so `Queued` is `n/a` throughout.

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU |
|---|---|---|---|---|
| `lgl.accept.title` | We've updated our terms | S01 heading | 40 | — |
| `lgl.accept.effective` | These changes apply from {date}. | Under heading | 60 | `date` |
| `lgl.accept.changed` | What changed | Section | 20 | — |
| `lgl.accept.termsLine` | I accept the Terms of Service (version {version}) and have read the Privacy Notice. | Checkbox label | 110 | `version` |
| `lgl.accept.dpaLine` | For {org}, I accept the Data Processing Agreement (version {version}). | Owner only | 100 | `org`, `version` |
| `lgl.accept.submit` | Accept and continue | Primary | 25 | — |
| `lgl.accept.banner` | New terms apply from {date}. Review them. | Banner before the gate | 60 | `date` |
| `lgl.error.acceptanceRequired` | Please accept the updated terms to continue. | `LEGAL_ACCEPTANCE_REQUIRED` | 60 | — |
| `lgl.legal.updated` | Last updated {date} · Version {version} | Page header | 50 | `date`, `version` |
| `lgl.legal.deleting` | Deleting your data | Anchor heading `#deleting-your-data` | 25 | — |
| `lgl.delete.title` | Delete your Gearlivo account | S03/S04 heading | 40 | — |
| `lgl.delete.deleted` | We will delete your name, email, sign-in sessions and devices. | Short list | 90 | — |
| `lgl.delete.kept` | We keep the records you made in a workspace; they show "Former member". We keep proof that you accepted our terms for {years} years. | Short list | 170 | `years` |
| `lgl.delete.blocked` | You are the only owner of {orgs}. Make someone else owner or close the workspace first. | Blocker | 120 | `orgs` |
| `lgl.delete.cooling` | Your account will be deleted on {date}. Sign in before then to cancel. | After request | 90 | `date` |
| `lgl.delete.confirm` | Delete this account? You'll be signed out everywhere now. On {date} your name and email are deleted. Your work stays in workspaces as "Former member". | `ConfirmDangerous` | 170 | `date` |
| `lgl.delete.cancelCta` | Cancel deletion | Button | 20 | — |
| `lgl.delete.publicIntro` | Use this page to delete your Gearlivo account if you can't open the app. | S04 | 90 | — |
| `lgl.delete.sendCode` | Send code | S04 primary | 15 | — |
| `lgl.delete.codeSent` | If this email has an account, we've sent a code. | Neutral (same for unknown email) | 70 | — |
| `lgl.error.deleteBlocked` | You can't delete this account yet. See the workspaces below. | `ACCOUNT_DELETE_BLOCKED` | 70 | — |
| `lgl.request.title` | Make a request about your personal data | S05 heading | 50 | — |
| `lgl.request.typeAccess` | See what data is held about me | Radio | 45 | — |
| `lgl.request.typeCorrection` | Correct my data | Radio | 30 | — |
| `lgl.request.typeErasure` | Delete my data | Radio | 30 | — |
| `lgl.request.typeGrievance` | Make a complaint | Radio | 30 | — |
| `lgl.request.typeNominate` | Name someone to act for me | Radio | 40 | — |
| `lgl.request.details` | Details (optional, up to {max} characters) | Label | 60 | `max` |
| `lgl.request.note` | We use these details only to handle your request. We send you a code to check your email. We don't reply by email; you'll get a fixed update when it's done. | Helper | 170 | — |
| `lgl.request.submit` | Send request | Primary | 20 | — |
| `lgl.request.done` | Request {ref} received. We'll respond by {date}. | Confirmation | 70 | `ref`, `date` |
| `lgl.request.outcomeNoMatch` | We could not match this request to data we hold. | Fixed sentence (LGL-015) | 70 | — |
| `lgl.request.outcomeOpenObligation` | We can't delete this yet because a rental or payment is still open. You can ask again when it's closed. | Fixed sentence | 110 | — |
| `lgl.request.outcomeRetention` | Some records must be kept by law. Everything else was removed. | Fixed sentence | 80 | — |
| `lgl.request.outcomeOutOfScope` | This request is outside what we can act on. | Fixed sentence | 60 | — |
| `lgl.request.outcomeDuplicate` | This repeats an earlier request, {ref}. | Fixed sentence | 60 | `ref` |
| `lgl.requests.empty` | No privacy requests yet. People can send a request from your privacy notice page. | Empty | 90 | — |
| `lgl.requests.noMatch` | No requests match these filters | Filtered | 40 | — |
| `lgl.requests.overdue` | Overdue since {date} | Flag | 35 | `date` |
| `lgl.request.erasureBlocked` | A rental or payment for this person is still open. | `DisabledReason` | 60 | — |
| `lgl.request.erasureConfirm` | Erase {name}'s personal data? Their name, email, phone and address are replaced everywhere. Rentals, dates and money stay without their name. This can't be undone. | `ConfirmDangerous` | 190 | `name` |
| `lgl.request.declineConfirm` | Decline this request? {name} gets a fixed message with the reason you chose. | `ConfirmDangerous` | 100 | `name` |
| `lgl.request.resolved` | Request resolved | Toast | 25 | — |
| `lgl.contact.label` | Privacy contact | Field | 20 | — |
| `lgl.contact.help` | Shown on the notice your customers see. Defaults to your business contact. | Helper | 90 | — |
| `lgl.contact.saved` | Privacy contact saved | Toast | 25 | — |
| `lgl.notice.title` | How {org} uses your data | S06 heading | 40 | `org` |
| `lgl.notice.processor` | {org} decides how your data is used. Gearlivo stores and processes it for {org}. | S06 | 110 | `org` |
| `lgl.notice.make` | Make a request | S06 button | 20 | — |
| `lgl.close.title` | Close workspace | S09 heading | 20 | — |
| `lgl.close.effects` | {org} closes today. Only owners can sign in, for 30 days, to download your data. On {date} it is deleted. | Consequences | 140 | `org`, `date` |
| `lgl.close.kept` | We keep money and custody records for {years} years with all names removed, because records may be needed for tax. | Kept and why | 140 | `years` |
| `lgl.close.unitsOut` | {count, plural, one {# unit is still out.} other {# units are still out.}} Their links stop working today. | Warning | 90 | `count` |
| `lgl.close.ack` | I understand | Checkbox | 20 | — |
| `lgl.close.typeName` | Type "{org}" to confirm | Field | 40 | `org` |
| `lgl.close.confirm` | Close {org}? Staff are signed out now and customer links stop. This starts a 30-day countdown to deletion. | `ConfirmDangerous` | 130 | `org` |
| `lgl.closed.title` | This workspace is closed | S10 heading | 30 | — |
| `lgl.closed.countdown` | Deleted on {date} ({days, plural, one {# day} other {# days}} left) | Countdown | 60 | `date`, `days` |
| `lgl.closed.preparing` | Your export is being prepared. | Empty | 40 | — |
| `lgl.closed.reopen` | Reopen workspace | Button | 25 | — |
| `lgl.error.purged` | This workspace has been deleted and can't be reopened. | `INVALID_TRANSITION` after purge | 70 | — |
| `lgl.prefs.title` | Stop Gearlivo updates? | S11 | 30 | — |
| `lgl.prefs.confirm` | Confirm | Primary | 15 | — |
| `lgl.prefs.done` | You won't get updates. Your tool results are not affected. | Success | 70 | — |
| `lgl.consent.sendFile` | Email me this file once | Unticked box | 35 | — |
| `lgl.consent.updates` | Tell me about Gearlivo updates | Unticked box | 40 | — |
| `lgl.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

### 6.6 Accessibility checklist

| Check | S01 | S02 | S03 | S04 | S05 | S06 | S07 | S08 | S09 | S10 | S11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined | ✓ (heading → summary → boxes → Accept) | ✓ (skip to content, TOC) | ✓ | ✓ | ✓ (type → fields → Send) | ✓ | ✓ (tabs → table) | ✓ | ✓ (consequences → inputs → Close) | ✓ | ✓ |
| Keyboard path (web) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (row Enter opens) | ✓ | ✓ | ✓ | ✓ |
| Accessible names / labels | ✓ (checkbox sentences) | ✓ | ✓ | ✓ | ✓ (radio descriptions) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Polite live region for status and errors | ✓ | n/a | ✓ | ✓ | ✓ (counter, errors) | n/a | ✓ | ✓ | ✓ | ✓ | ✓ |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (overdue and status have text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (overdue text) | ✓ | ✓ | ✓ (countdown text) | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | ✓ | n/a | ✓ | ✓ | ✓ | n/a | ✓ | ✓ | ✓ | n/a | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| LGL-S01 | Centered card 560px | same | same | full width | n/a | full width, sticky Accept | full width |
| LGL-S02 | Text column 720px + TOC | same | TOC collapses to top | single column | n/a | n/a (web view) | n/a |
| LGL-S03 | Card 560px | same | same | full width | n/a | one column, keyboard-aware | one column |
| LGL-S04 | Card 480px | same | same | full width | n/a | n/a | n/a |
| LGL-S05 | Form 560px | same | same | full width | single column | n/a | n/a |
| LGL-S06 | Text column 640px | same | same | full width | single column | n/a | n/a |
| LGL-S07 | Tabs + table, all columns | hides "Relation" | hides "Received" | stacked rows | n/a | n/a | n/a |
| LGL-S08 | Two columns (request · record) | same | one column | one column | n/a | n/a | n/a |
| LGL-S09 | Form 640px | same | same | full width | n/a | n/a | n/a |
| LGL-S10 | Card 640px | same | same | full width | n/a | info card | info card |
| LGL-S11 | Card 480px | same | same | full width | single column | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| LGL-S01 | No | Accept | full | full (no DPA line) | full (no DPA line) | full (no DPA line) |
| LGL-S02 | Cached if loaded | none | full | full | full | full |
| LGL-S03 | No | Delete my account | full | full | full | full |
| LGL-S04 | No | Send code, Delete | full | full | full | full |
| LGL-S05 | No | Send request | full | full | full | full |
| LGL-S06 | Cached if loaded | Make a request | full | full | full | full |
| LGL-S07 | Read (synced) | Save contact | full | hidden | hidden | hidden |
| LGL-S08 | Read | Resolve, Prepare, Erase | full | hidden | hidden | hidden |
| LGL-S09 | No | Close workspace | full | hidden | hidden | hidden |
| LGL-S10 | No | Download, Reopen | full | hidden (signed out) | hidden | hidden |
| LGL-S11 | No | Confirm | full | full | full | full |

### 6.9 Instrumentation

`legal_accepted` (kind, version), `reaccept_gate_shown`, `account_deletion_requested`, `account_deletion_cancelled`, `org_close_requested`, `org_reopened`, `privacy_request_received` (type only), `consent_given` (purpose, source), `consent_withdrawn` (purpose). No names, emails or free text. Feeds product-telemetry (no personal data).

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| LGT-001 | integration | **Given** a registered version **when** anyone tries to edit it **then** the database rejects it; a new version is a new row; the old version's URL still serves its text and hash. | LGL-001 |
| LGT-002 | integration | **Given** a user who has not accepted current `terms` **when** they send `org.create` or `member.acceptInvite` **then** `428 LEGAL_ACCEPTANCE_REQUIRED`. **When** they tick the box and retry **then** it succeeds. The checkbox is unticked on load. | LGL-002 |
| LGT-003 | integration | **Given** `org.create` **then** a `dpa` acceptance exists for the org by the creator. **Given** a material DPA version **when** it is effective **then** only owners are gated; an operations user is not. | LGL-003 |
| LGT-004 | integration | **Given** an acceptance **when** `UPDATE` or `DELETE` is run as the app role **then** it fails. The record holds kind, version, hash, locale, time, method, address and platform. The user sees their list; an owner sees DPA acceptances; another org's owner sees none. | LGL-004 |
| LGT-005 | integration | **Given** a `material` version **then** `effective_at` ≥ publish + 30 days, `legal_update` notices are queued to the right audience at publish and at −7 days. **Given** `notice_only` **then** notices but no gate. **Given** `minor` **then** none. | LGL-005 |
| LGT-006 | integration | **Given** a user past `effective_at` without acceptance **when** they send any command except the allowed ones **then** `428`. **Given** an offline command created before the gate **when** it syncs **then** it is processed. **Given** a capability link **then** it is not gated. | LGL-006 |
| LGT-007 | e2e-web | **Given** S01 **then** summary, full-text link, previous-version link, one primary and two secondary actions show; declining changes nothing else. | LGL-007 |
| LGT-008 | e2e-web | **Given** the sign-in, workspace-creation, link-page and email footers **then** each links the legal pages; the privacy page has `#deleting-your-data`; "Last updated" and version show. | LGL-008 |
| LGT-009 | review | The published Privacy Notice and DPA contain the Appendix B mapping. *Verified by review* (lawyer checklist). | LGL-009 |
| LGT-010 | review + integration | **Given** the code **then** no job or command reads customer, recipient or vendor contacts for a Gearlivo-originated message (static check on sender code). *Verified by review*. **Given** platform access to tenant data **then** it needs a grant. | LGL-010 |
| LGT-011 | review | Release checklist: sub-processor annex and location statement match ADR-0009/0010/0011 and live configuration; a new sub-processor registers a `notice_only` DPA version. *Verified by review*. | LGL-011 |
| LGT-012 | integration | **Given** a privacy contact set **then** S06 shows it; **given** none **then** the business contact shows; Gearlivo's contact shows on S02 and S05. | LGL-012 |
| LGT-013 | integration | **Given** valid form input **when** submitted **then** a pending request and one code email exist; an unknown and a known email give the same response; a 6th submission by one email in a day and a 21st from one network in an hour return `RATE_LIMITED`; an unverified request expires at 24 hours; an attachment or a 501-character details field is rejected. | LGL-013 |
| LGT-014 | integration | **Given** a verified request with org context **then** it is in that org's queue only and owners got `privacy_request_new` with no details text; **given** none **then** it is in the platform queue; the requester got `privacy_request_received` with reference and a due date 30 days out. | LGL-014 |
| LGT-015 | integration | **Given** each decline reason **when** resolved **then** the outcome notice uses the fixed sentence; `no_match` is identical for an existing and a missing person; no free-text field exists on the command. | LGL-015 |
| LGT-016 | integration | **Given** an `access` request **when** the summary is prepared **then** a CSV (BOM, formula-safe) lists the contact's data and sub-processors, is under the org prefix, the URL lasts 5 minutes, the file 7 days, and no email is sent about it. | LGL-016 |
| LGT-017 | integration | **Given** a `correction` request **then** S08 links to the record; **when** the new contact version is `active` **then** the request can be resolved `completed`. | LGL-017 |
| LGT-018 | integration | **Given** a contact with no open obligation **when** erasure runs **then** CUR-034 and every Appendix A.3 row apply, an `erased` event and a ledger entry exist, the amounts and dates of their rentals are unchanged (checksum), and history shows "Erased recipient". **Given** the contact holds a device **then** `declined / open_obligation` and nothing changes. | LGL-018, LGL-022 |
| LGT-019 | integration | **Given** a `staff_user` erasure request **then** it routes to the platform queue and the handler path is account deletion; **given** a `lead` request **then** consent is withdrawn and contact fields deleted. | LGL-019 |
| LGT-020 | review | Every retention period in a spec equals Appendix A or is listed in A.2 with its resolution. *Verified by review* with the spec-check script. | LGL-020 |
| LGT-021 | integration | **Given** data past its period **when** `retention.run` runs twice **then** the result is the same; logs hold counts only; a dry run changes nothing; only allow-listed columns change; R2 keys are removed in the same run. | LGL-021 |
| LGT-022 | integration | **Given** a retention or erasure action on a ledger row **when** it would change an amount, date, id, state or actor id **then** it is refused; a checksum of those columns is identical before and after every retention test. | LGL-022 |
| LGT-023 | integration | **Given** voice audio set to 120 days **then** `VALIDATION_FAILED` (cap 90); shortening to 14 days purges that night. | LGL-023 |
| LGT-024 | integration | **Given** an erasure at T and a restore from a backup older than T **when** the system starts **then** the ledger is replayed before traffic and the person is erased again; ledger rows hold no personal data. | LGL-024 |
| LGT-025 | integration | **Given** a command with a personal value **then** logs never contain it; the `command_log` payload is gone after the CMD-013 period while the stub remains for 12 months; access logs older than 12 months are deleted. | LGL-025 |
| LGT-026 | integration | **Given** `breach.notify` for two orgs **then** each org's owners get the fixed notice, other orgs get none, and the record is readable by those owners only (S07). | LGL-026 |
| LGT-027 | integration | **Given** a breach record **then** it has only the structured fields; the API has no free-text body or reply field. | LGL-027 |
| LGT-028 | review | A tabletop drill is run once before launch against Appendix C, with times recorded. *Verified by review*. | LGL-028 |
| LGT-029 | e2e-mobile | **Given** a signed-in user **when** they open More → Profile & sessions → Delete account, enter a fresh code and confirm **then** deletion is scheduled for +7 days, all sessions end now, the notice is queued, and the consequences list appeared first. | LGL-029 |
| LGT-030 | e2e-web | **Given** a signed-out visitor on `/account/delete` **then** the page names Gearlivo, needs no app, an unknown email gets the same message as a known one, and the verified flow schedules deletion. The URL appears in the REL Data safety checklist. | LGL-030 |
| LGT-031 | integration | **Given** a sole owner of an open org **when** they request deletion **then** `ACCOUNT_DELETE_BLOCKED` names the org and offers both actions; **given** two owners **then** it succeeds; **given** the org is `closed` **then** it succeeds. | LGL-031 |
| LGT-032 | integration | **Given** day 7 **when** the job runs **then** memberships end, name/email/sessions/devices are gone, the email can sign up again as a new user, authored records show "Former member" with unchanged amounts, notice addresses are pseudonymised, acceptances remain, a ledger entry exists, and the final notice was sent first. | LGL-032 |
| LGT-033 | integration | **Given** a scheduled account **when** it signs in **then** only the cancel screen is reachable; **when** cancelled **then** the account works as before. | LGL-033 |
| LGT-034 | integration | **Given** an owner **when** `org.close.request` succeeds **then** the state is `closed`, `purge_at` = +30 days, non-owner sessions and all links (`resource_closed`) are revoked, scheduled notices and AI jobs stop, and an export job is queued. A wrong name or code fails. The screen showed units out and unpaid balances first. | LGL-034 |
| LGT-035 | e2e-web | **Given** a closed org **when** an owner signs in **then** only S10 shows; every other command returns `ORG_LIFECYCLE_BLOCKED`; reopen works before purge and fails with `INVALID_TRANSITION` after. | LGL-035 |
| LGT-036 | integration | **Given** a closed org **then** `org_closed`, two `org_deletion_warning` notices (−7, −1 days) and `org_deleted` are sent to owner addresses; the last is sent before pseudonymisation. | LGL-036 |
| LGT-037 | integration | **Given** `purge_at` passed **when** the job runs, is killed halfway and re-run **then** the delete-set is gone, the keep-set is anonymised, the name is a reference, `purged_at` is set, the purge record holds counts only, and every other org's row count is unchanged. | LGL-037 |
| LGT-038 | integration | **Given** a purged org **then** no tenant user can read the archive; **no** role, including the platform operator, can read it in v1 and no `legal_request` grant can be opened; the hard delete is refused before `purged_at` plus R years and runs only through the retention function, with an audit record, after that date; checksums of money and custody facts in the archive equal the pre-purge values. | LGL-038 |
| LGT-039 | integration | **Given** the free-tool form with one box ticked **then** one consent record exists with notice version, locale and source; no box ticked **then** none and the tool still works; signup creates no marketing consent; the boxes are unticked. (amended 2026-12-01, integration) **Given** the waitlist form with its consent ticked **then** one record with purpose `waitlist`; **given** a purpose outside `send_requested_file`, `product_updates`, `waitlist` (for example `tool_link`) **then** `VALIDATION_FAILED` and nothing stored. | LGL-039 |
| LGT-040 | e2e-web | **Given** a marketing email **when** the unsubscribe link is used once **then** a `withdrawn` record exists, sends stop at once, and only a hash remains; an invalid token is neutral. | LGL-040 |
| LGT-041 | integration | **Given** a lead idle for 12 months or withdrawn **when** the job runs **then** contact fields are deleted, consent history without contact values and the hash remain. | LGL-041 |
| LGT-042 | review + e2e-web | **Given** the consent notice **then** it lists data, purpose, withdrawal, grievance contact, Board complaint route and version, in English and Hindi; marketing uses a separate sender. | LGL-042 |
| LGT-043 | e2e-web | **Given** request deletion, close, erasure and decline **then** each shows `ConfirmDangerous` with the §6.5 text before anything is sent. | LGL-043 |
| LGT-044 | a11y | **Given** each public page **when** loaded with scripts blocked and axe run **then** the content reads, no third-party request is made, no violations at 200% text. | LGL-044, LGL-008 |
| LGT-045 | integration | **Given** org A and org B **when** a user or owner of A reads or resolves B's privacy requests, acceptances, notices or closed state **then** `404 NOT_FOUND` with no B data (RLS). | LGL-014, LGL-026 |
| LGT-046 | integration | **Given** a purge of A **then** B's data, links and sessions are untouched, and A's R2 prefix is empty of delete-set keys. | LGL-037 |
| LGT-047 | integration | **Given** operations, warehouse and technician users **when** each sends `org.close.request`, `org.reopen`, `privacyRequest.*` or `privacyContact.update` **then** `FORBIDDEN`; `legal.accept` and `account.delete.request` succeed for all. | LGL-006, LGL-031, LGL-034 |
| LGT-048 | integration | **Given** a revoked owner role while an erasure job is queued **then** the command is rejected `FORBIDDEN` and audited. | LGL-018 |
| LGT-049 | review | **Given** Appendix A.2 **then** each conflict has a named owning-spec change in §5.z. *Verified by review*. | LGL-020 |
| LGT-050 | review | Tabletop drill record (same as LGT-028). | LGL-028 |
| LGT-051 | integration | **Given** a user in 2 orgs, owner of one with a second owner **when** they delete the account **then** both memberships end, history in both shows "Former member", and neither org's money or custody rows change. | LGL-032, LGL-022 |
| LGT-052 | integration | **Given** the audit log **then** one append-only event exists for `legal_accepted`, `org_closed`, `org_reopened`, `org_purged`, `privacy_request_resolved`, with no personal values. | LGL-004, LGL-037 |
| LGT-053 | integration | **Given** a request with an issued tax invoice naming the contact inside retention **when** erasure runs **then** everything else is pseudonymised and `retention_required` is recorded for the invoice part. (Needs the FIN-11 slice; skipped until promoted.) | LGL-018 |
| LGT-054 | e2e-mobile | **Given** an offline phone **when** Delete account is tapped **then** it is disabled with `common.needsConnection` and nothing is queued. | LGL-029 |
| LGT-055 | integration | **Given** an org with units `out` **when** it closes **then** the warning counted them, the links were revoked, and a recipient opening an old link sees the neutral invalid page. | LGL-034 |
| LGT-056 | review | Release checklist for LGL-011 (see LGT-011). | LGL-011 |
| LGT-057 | review | Non-overlap lint on this spec's screens, endpoints and strings: no thread, reply, inbox, ticket or free-text exchange. *Verified by review*. | LGL-045 |
| LGT-058 | integration | **Given** a user on S01 while a newer version is published **when** they submit the older version **then** `STALE_STATE`, nothing is recorded, and S01 reloads the newest version. | LGL-006 |
| LGT-059 | integration | **Given** org A with two unresolved privacy requests (due in 20 and 3 days), one resolved request and one request in the platform queue, and org B with one unresolved request **when** the owner of A calls `privacyRequests.openForOrg` **then** exactly the two unresolved requests return with `request_id`, `reference`, `type`, `due_on` and `overdue`, ordered by `due_on`, and no field holds a requester name, email, relation or details text; **when** a user without `privacyRequest.manage` calls it **then** `403 FORBIDDEN`; **when** the owner of B calls it **then** only B's request returns and none of A's. (amended 2026-12-01, integration) | LGL-014, LGL-015 |

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| LGL-OQ-01 | Is an anonymised archive of money and custody rows needed after purge, for how long (R), and on what basis? Which Indian tax-record rules apply to a tenant's books held by a processor? | Keep R = 8 years (placeholder), then hard delete. **A CA and a lawyer must confirm** the need and the period. | |
| LGL-OQ-02 | Where is the processor/fiduciary line for staff names inside an operator's records, issue reporters, and the organization's business contact? Any joint-fiduciary case? | Staff accounts: Gearlivo fiduciary; staff names in operator records: operator fiduciary. Lawyer to confirm. | |
| LGL-OQ-03 | Cooling-off before account deletion executes | 7 days, cancellable; sessions revoked at once. Shorter if Play or the lawyer wants "as soon as reasonable". | |
| LGL-OQ-04 | Breach clocks: operator notice target and Board timing | 24 hours to operators after confirmation; Board "immediately" and a detailed report within 72 hours, per a secondary summary of Rule 7. Lawyer to confirm against the Gazette; also check CERT-In. | |
| LGL-OQ-05 | Does English alone satisfy the notice-language rule (s.5(3)), or must Hindi (an Eighth Schedule language) be offered at launch? | English + Hindi for the consent notice and privacy notice at launch; app legal texts English until v1.x. Lawyer to confirm. | |
| LGL-OQ-06 | Lead time and grace for a `material` change | 30 days' notice; gate starts at `effective_at`. | |
| LGL-OQ-07 | Store the full network address in acceptance records, and keep acceptance records for 3 years after account deletion? | Full address (as the CTO review asked), 3 years (limitation period; lawyer to confirm), no other device data. | |
| LGL-OQ-08 | Pseudonymise a customer's or recipient's personal fields after how long with no open rental? | 3 years after the last rental closed, aligned with evidence. | |
| LGL-OQ-09 | Abandoned trial or `custody_safe` orgs with no owner sign-in | Close automatically after 90 days with notices at −30, −7, −1 days. Needs agreement with plans-and-subscription (launch-scope says "nothing is silently deleted"). | |
| LGL-OQ-10 | Demo workspace time to live | Remove 30 days after last activity (ONB-011 is manual only). | |
| LGL-OQ-11 | Target and outer limit for answering a request | 30 days target; 90 days outer limit (Rule 14 summary). | |
| LGL-OQ-12 | Consent basis for B2B cold outreach under [outreach-playbook](../../strategy/outreach-playbook.md), and keeping a one-way hash of withdrawn addresses | Outreach is outside the product; ask the lawyer before any send (B1 gates it anyway). Keep the hash. | |
| LGL-OQ-13 | Can `operations` see and resolve privacy requests? Retention of an issued tax invoice vs erasure of an individual buyer | Owner only in v1. Keep legal name and GSTIN of buyers on issued tax invoices for the tax period; pseudonymise individuals' contact details. CA to confirm. | |
| LGL-OQ-14 | Backup retention window | 35 days (point-in-time), ledger kept 65 days longer; the text is [ADR-0011 Amendment 2](../../architecture/adr/0011-hosting-and-operations.md) (Accepted, founder, 2026-12-01). | Decided (founder, 2026-12-01) |
| LGL-OQ-15 | How is an access file delivered to the requester? | The handler delivers it outside the product in v1; a single-use, code-protected link purpose `data_request_result` in v1.x. Does Gearlivo have to forward requests that name an operator it processes for? Default: yes, by a fixed notice from the platform queue. | |
| LGL-OQ-16 | Founder decision: is the audited hard delete of the anonymised archive after R years an acceptable exception to "money and custody are append-only"? | Yes. An audited hard delete of the anonymised archive is allowed only after the org is purged and the retention period has passed (R, a placeholder of 8 years until the CA confirms it, LGL-OQ-01), through the retention function, with an audit record. Release gate: the lawyer's view is still needed before release | Decided (founder, 2026-12-01). **Release gate:** the lawyer's view on the hard delete is still needed before release |

## 9. Traceability

All 45 requirements (LGL-001…045) are proven by at least one test (LGT-001…059) or marked *verified by review* (LGL-009, LGL-011, LGL-028, LGL-045 with LGT-009, LGT-011/056, LGT-028/050, LGT-057). Every test proves at least one requirement. Every screen (LGL-S01…S11) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

## Appendix A: One retention schedule

Rule: LGL-020. "Clock" is when the period starts. R = 8 years (placeholder, LGL-OQ-01). Status: **keep** = existing value confirmed, **changed** = existing value altered, **new** = no rule existed. Hard deletes remove object-storage keys too (LGL-021).

### A.1 Schedule

| # | Store | Clock | Period (default / max) | End action | Source | Status |
|---|---|---|---|---|---|---|
| R01 | Money ledger, charges, payments, invoice snapshots | Org purge | Life of org; then anonymised archive for R years | Anonymise at purge; hard delete after R | LGL-037/038 | new |
| R02 | Custody movements, rentals, lines, reservations, asset history | Org purge | Life of org; then archive R years | Same as R01 | LGL-037/038, SRH-OQ-10 | changed (SRH-OQ-10 answered) |
| R03 | Audit and history events | Org purge | Life of org; then archive R years (personal values scrubbed) | Same as R01 | SRH-025, WSP-059 | changed |
| R04 | Evidence media (photos, video, signatures) | Rental closed (completed or cancelled) or asset retired | 3 years / 3 years | Delete; signer name pseudonymised with the contact | EVD-OQ-06, EVD-017 | changed (adds cancel, retired, catalog photos) |
| R05 | AI condition findings | Same as R04 | 3 years | Delete | ADR-0014 | keep |
| R06 | AI intake: redacted prompts and outputs | Created | 90 days | Delete | ITK-OQ-06 | keep |
| R07 | AI intake: immutable original text | Rental closed | 3 years | Delete | ADR-0017 | changed (period made explicit) |
| R08 | Customer, recipient, vendor-contact personal fields | Last rental closed (or last activity) | 3 years | Pseudonymise (CUR-034) | CUR-034, CUR-OQ-04, CCA-OQ-06 | new |
| R09 | Reporter email (service) | Last attached action closed | 90 days | Erase email; delivery attempts for that address too (C3) | SVC-054 | keep |
| R10 | Notice delivery attempts (addresses) | Sent | 24 months | Pseudonymise address; keep type, time, status | NTF-OQ-06, NTF-044 | keep |
| R11 | Messages and attachments (IP-gated) | Rental closed | 3 years / 3 years | Tombstone | MSG-OQ-03, MSG-046 | keep |
| R12 | Voice call audio | Call end | 30 days / 90 days | Delete | AVR-036, AVR-049 | changed (AAD-OQ-03 conflict) |
| R13 | Voice transcripts and call metadata | Call end | 12 months / 36 months | Purge | AVR-036 | changed (AAD "stays") |
| R14 | `command_log` payload | Received | Max offline age + 7 days (10 days) | Delete payload | CMD-013, CMD-OQ-02 | keep |
| R15 | `command_log` stub (type, ids, actor, time, status) | Received | 12 months | Delete | LGL-025 | new |
| R16 | Import uploaded file | Upload | 30 days | Delete; report stays with org | ONB-018 | keep |
| R17 | Unfinished import draft | Created | 7 days | Delete | ONB-043 | keep |
| R18 | Demo workspace | Last activity | 30 days | Remove whole demo org | ONB-011 (manual only today) | new |
| R19 | Export files | Ready | 7 days | Delete (status `expired`) | HOM-040 | keep |
| R20 | Incomplete multipart uploads | Started | 7 days | Abort | EVD-OQ-04 | keep |
| R21 | Invites (email) | Expired, accepted or revoked | 90 days | Pseudonymise email | WSP-009 | new |
| R22 | Capability link token hash | Expired or revoked | 30 days | Delete hash; keep metadata (no personal data) | LNK-003 | new |
| R23 | Link and sign-in OTP codes | Issued | Expiry + 1 day | Delete | WSP-001, LNK-017 | new |
| R24 | Sessions | Expired or revoked | 30 days | Delete (devices, push registrations too) | WSP-OQ-03 | new |
| R25 | User account (name, email, language) | Account deletion | Life of account; 7 days after request | Delete | LGL-032 | new |
| R26 | Legal acceptance records | Account deletion or `dpa` supersede | 3 years after | Delete | LGL-004, LGL-OQ-07 | new |
| R27 | Privacy requests | Closed | Requester contact fields 12 months; record (type, dates, outcome) 3 years | Delete fields; then delete record | LGL-013..015 | new |
| R28 | Consent records (leads) | Last engagement | Contact fields 12 months | Delete fields; keep history without contact values | LGL-041 | new |
| R29 | Suppression hash (withdrawn) | Withdrawal | Indefinite | Keep | LGL-040 | new |
| R30 | Breach notices | Closed | 3 years | Delete | LGL-026 | new |
| R31 | Processing and access logs | Written | 12 months | Delete | LGL-025 | new |
| R32 | Backups | Written | 35 days | Expire; replay ledger on restore | ADR-0011, LGL-024 | new (LGL-OQ-14) |
| R33 | Erasure ledger | Written | Backup retention + 30 days (65 days) | Delete | LGL-024 | new |
| R34 | Closed org: export window | `closed_at` | 30 days | Purge | LGL-034/037 | new |
| R35 | Abandoned org (trial or `custody_safe`, no owner sign-in) | Last owner sign-in | 90 days, with notices | Close sequence | LGL-OQ-09 | new (with SUB) |
| R36 | Provider-held copies (email bodies at the email provider, error reports) | Sent | Shortest plan retention | Provider deletes | NTF-OQ-07 | keep |
| R37 | Local device database, recents, cache | Sign-out or `org.switch` | Immediate | Delete on device | SHL-024, CMD-029, SRH-004 | keep |
| R38 | Telemetry events | Written | Set by product-telemetry; no personal data | — | TEL | external |
| R39 | Gearlivo's own invoices to operators | Issued | Set by plans-and-subscription and a CA | — | SUB | external |

### A.2 Conflicts and gaps found (grep across specs and ADRs)

| # | Conflict or gap | Where | Resolution here | Owning spec change |
|---|---|---|---|---|
| C1 | Voice audio 30 days (AVR-036) vs 90 days after the proposal is decided (AAD-OQ-03); transcripts 12 months vs "transcript stays" | ai-voice-receptionist, ai-assistants-advanced | 30 days default, max 90; transcripts 12 months, max 36 | AAD-OQ-03 |
| C2 | Evidence "rental completion + 3 years" says nothing about cancelled rentals, retired assets, never-rented units, catalog photos | EVD-OQ-06 | Clock = rental closed or asset retired | EVD-OQ-06 |
| C3 | Reporter email erased at 90 days (SVC-054) but delivery attempts keep the same address for 24 months, and OTP notices to reporters too | service-and-replacement, notifications | Attempts for reporter contacts pseudonymised at the same 90-day mark | NTF-044, NTF-OQ-06 |
| C4 | Settings and member audit store old and new values (including contact email and phone) forever, while CUR-032 and SRH-029 keep personal values out of audit | WSP-020, WSP-030 | Personal fields: audit holds field name only (WSP-059) | WSP (this wave) |
| C5 | `command_log` payload kept 10 days (CMD-013), but processing logs must be kept 12 months (a Rule 6 minimum per a secondary source) | commands-and-sync | Payload-free stub 12 months | CMD-013 |
| C6 | "History never purged in P0" (SRH-OQ-10) vs deletion at org close and DPDP erasure | search-and-history | Events never purged while the org lives; scrubbed archive after purge | SRH-OQ-10 |
| C7 | Customers: pseudonymised only on request; no time-based rule | CUR-OQ-04 | 3 years after last rental closed | CUR-OQ-04 |
| C8 | "Follows the org's retention setting" but no org retention setting exists | CCA-OQ-06 | Follows R08; no per-org knob | CCA-OQ-06 |
| C9 | Org-editable message retention (MSG settings) vs a single schedule | rental-messaging | Shorten only; cap 3 years | MSG-OQ-03 |
| C10 | Launch scope: "nothing is silently deleted" when a trial ends; this spec adds a close timeline and an abandoned-org rule | launch-scope §5.1, BIZ-10, BIZ-15 | Deletion only after an explicit close or the notified 90-day rule | SUB, LGL-OQ-09 |
| C11 | Demo workspace is removed only by hand (ONB-011) | onboarding-and-import | 30-day time to live | ONB-011 |
| C12 | Backups: only RPO and RTO are stated; erased people would return on restore | ADR-0011 | 35-day backups, erasure ledger replay | ADR-0011 amendment |
| C13 | Email provider keeps bodies, including link text | NTF-OQ-07 | List as sub-processor; shortest plan retention | NTF-OQ-07 |
| C14 | No retention for invites, link tokens, OTP codes, sessions | WSP, LNK | Rows R21–R24 | WSP, LNK |

### A.3 Erasure matrix (what `privacyRequest.executeErasure` does per store)

| Store | Action | Why this action |
|---|---|---|
| Customer, recipient, contact versions | Pseudonymise name, email, phone, employee ID, address text (CUR-034) | Keeps the IDs that rentals and custody point to |
| Custody movements, rental lines, ledger, audit events | Unchanged; names are rendered from the pseudonymised record | Append-only (LGL-022) |
| Notice delivery attempts | Pseudonymise address and name (NTF-044) | Keep type, time, status |
| Reporter email | Erase | SVC-054 |
| Acknowledgement signer name | Pseudonymise (CUR-OQ-07); keep the signature image to its evidence retention unless the matter is `retention_required` | Dispute defence |
| Voice audio, transcripts | Delete audio; redact turns (AVR-036) | Personal content |
| Messages and attachments | Tombstone (MSG-046) | Immutable but redactable |
| Evidence media showing the person | Not edited. Deleted at its own clock (R04) | Operator's dispute defence; `retention_required` if asked |
| Issued tax invoices | Keep business identity (legal name, GSTIN) for the tax period; pseudonymise contact persons | Tax record (LGL-OQ-13) |
| Backups | Not edited; ledger replayed on restore | LGL-024 |

## Appendix B: Who is responsible for which data (DPDP roles, lawyer to confirm)

| Data | Gearlivo is | Operator is | Basis (to confirm) | Who answers a rights request |
|---|---|---|---|---|
| Operator staff accounts: name, email, language, sessions, devices | Fiduciary | — | Data given to use the service (s.7(a)); contract | Gearlivo |
| Organization business contact | Fiduciary (account), processor (when printed on rental documents) | Fiduciary for documents | Contract | Gearlivo for the account; the operator for documents |
| Customer, recipient, vendor contact personal data | Processor | Fiduciary | Operator's own basis (s.7(a), contract); DPA (s.8(2)) | The operator |
| Issue reporters (public QR form) | Processor | Fiduciary | Voluntarily provided for the report | The operator |
| Evidence media and signatures | Processor | Fiduciary | Rental contract | The operator |
| Call audio and transcripts, messages (IP-gated) | Processor | Fiduciary | Notice and consent on the call/channel | The operator |
| Access logs (network address, user agent) of staff | Fiduciary | — | Security safeguards (s.8(5)) | Gearlivo |
| Access logs of recipients opening a capability link | Processor | Fiduciary | Security safeguards | The operator |
| Marketing leads and consent records | Fiduciary | — | Consent (s.6) | Gearlivo |
| Gearlivo billing contacts and invoices | Fiduciary | — | Contract, tax law | Gearlivo |
| Telemetry | Not personal data (by design) | — | — | — |

## Appendix C: Breach timeline (runbook skeleton, lawyer to confirm every clock)

| Step | Target | Who |
|---|---|---|
| Detect and contain | Immediately | Founder |
| Decide whether personal data is affected, which orgs, which categories (by `org_id`) | Within 24 hours of detection | Founder |
| Notify affected operator owners with `breach.notify` (fixed notice) | Target within 24 hours of confirmation | Founder |
| Data where Gearlivo is fiduciary (staff accounts, leads): tell affected users with details and a contact; tell the Board | Users: without delay. Board: "immediately", detailed report within 72 hours (per Rule 7 summary) | Founder |
| Operator's own Board and principal notices | Their duty (s.8(6)); we supply the facts in the notice | Operator |
| Record, post-incident review, keep record 3 years | Within 30 days | Founder |

## Appendix D: Close, export, purge, and what is kept

**Timeline.** Day 0 close → export window 30 days (owners only) → warnings at day 23 and day 29 → day 30 purge → archive R years → hard delete.

| Set | Contents | Why |
|---|---|---|
| **Deleted at purge** | Evidence photos, videos, signatures; AI outputs; notice content and delivery logs; link records; customer, recipient, vendor contact details; free text (notes, reasons, observations); import and export files; call audio and transcripts; messages; sessions and devices; staff names and emails; the organization name and business contact | Personal or sensitive; not needed to prove money or custody facts; the operator has the export |
| **Kept, anonymised, for R years** | Ledger entries, charges, payments (method, amount, date, reference), deposits; rentals and lines (dates, rates, totals, status); custody movements (asset, from/to type, method, time); asset identity (model, serial, business ID); audit and history events (type, actor id, time); issued tax invoices (buyer legal name and GSTIN, if issued) | Tax and accounting records, and a defence if a dispute or a legal request arrives; money and custody are append-only. **A CA or lawyer must confirm whether any of this is needed and for how long** (LGL-OQ-01, LGL-OQ-13) |
| **Kept, with people removed** | Every person in the kept set shows as "Erased recipient", "Former member" or "Closed workspace {ref}" | DPDP erasure (s.8(7)) with retention only where law requires |
| **Not kept** | Anything not listed above | — |
