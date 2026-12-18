# Secure links — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-27 · amended 2026-10-29 (Wave 7 integration: the "Powered by" badge with referral code BIZ-31 from [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) §5.z; link-token and link-OTP retention from [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A rows R22 and R23, conflict C14). New requirements LNK-051 and LNK-053 (tag `v1`) and LNK-052 (tag `v1.x`); new tests LNT-054…LNT-056.
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SC-LNK-01, SC-LNK-02 and LNK-C1 (H-33 #3 and #4: English and Hindi on link pages, one-way sharing through the OS share sheet). SC-LNK-01 and LNK-C1 are the same change and are applied once. Changed requirements are marked "(amended 2026-10-30, design)"; new requirements LNK-054 and LNK-055 carry the tag `v1`; new tests are LNT-057…061. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #110): the stale "default rule, pending D-6" tag on the "Powered by" removal rule reworded to "(D-6, H-31)"; the decision is in force (H-31). No requirement changed. Status stays Draft.
- **Amended (slice audit):** 2026-12-01 (queue #109 follow-up): tags checked against the v1 cut ([launch-scope §7.1](../../strategy/launch-scope.md#71-what-is-in-what-is-manual-what-waits): one staff-issued purpose, `handover_ack`, plus the shared mechanism; `preference_opt_out` also stays v1 because notifications NTF-035 issues it). LNK-021 and LNK-027 move v1 → v1.x; LNK-018, LNK-047, LNK-050, LNK-051 and LNK-055 get clause-level v1.x notes; tests that need a v1.x purpose say so; Appendix A.2 gains a Slice column; LNK-OQ-12 added. Changed rows are marked "(amended 2026-12-01, slice audit)". No behaviour changed; links stay scoped, expiring and revocable. Status stays Draft.
- **PRD IDs owned:** CUS-04, BIZ-31 ("Powered by" badge; proposed ID, owned here once the founder adopts D-13)
- **PRD IDs contributed:** HND-03 / GP-017, GP-018 (acknowledgement links), EVD-014 (vendor upload links), SRV-01 (issue report page), VND-03 (vendor link), §5.1 #10 (external links are scoped, expire, can be revoked), §9.2 identity and tenant isolation
- **§5.2 scenarios tested:** #11 Vendor link forwarded to third party (the generic mechanism; [vendors](../vendors/spec.md) and [rental-golden-path](../rental-golden-path/spec.md) test their own uses)
- **Research:** [`docs/research/secure-links.md`](../../research/secure-links.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0008 realtime and Valkey](../../architecture/adr/0008-realtime-and-valkey.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md) (permission matrix)
- **Platforms:**
  - External link page (L): full, 360–480 px first.
  - Web admin (W): issue and revoke panel.
  - Mobile: none (staff on mobile issue links through the owning spec's screen, which calls the same online command).
- **Prefixes:** requirements `LNK-` · tests `LNT-` · screens `LNK-S` · open questions `LNK-OQ-` · copy namespace `lnk.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md) (`link.purpose`, `link.state`, `LinkPageShell`, `OtpStep`). The role defaults for `link.issue` and `link.revoke` are in [Appendix A](#appendix-a-link-permission-defaults-and-purpose-catalog) and are merged into the workspace-and-team matrix by the integrator.

## 1. Job to be done

A customer's employee has a rented laptop and no Gearlivo account. They tap a link from an email or WhatsApp that the rental team gave them. They want to see "my laptop, due back 12 Nov", then say "charger stopped working" or "I need it two more weeks", without calling anyone or learning a new app.

The rental team wants three guarantees. The link works for that person and that device only. It stops working when they say so. And if the link is forwarded to someone else, that person gets no useful data and cannot act.

Today this is a WhatsApp forward of a Google Form, a phone call, or a screenshot of a serial number.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| The generic capability-link mechanism: issue, resolve, optional OTP step-up, revoke, re-issue, audit, rate limits | The per-purpose submit endpoint and its form: acknowledgement → [rental-golden-path](../rental-golden-path/spec.md); issue report and the `/q/<public_code>` page → [service-and-replacement](../service-and-replacement/spec.md); extension and return requests → [extensions](../extensions/spec.md) (*Planned*); vendor updates → [vendors](../vendors/spec.md); vendor upload limits → [evidence-video-ai](../evidence-video-ai/spec.md) |
| The envelope and check order every purpose submit must follow | Link frame, headers, bundle budget, four states → [app-shell](../app-shell/spec.md) (SHL-035…040); this spec supplies the rules behind them |
| The **recipient device page** (CUS-04): own current devices, fixed typed actions, status of own typed requests | Corporate client viewer for a whole customer's fleet → [corporate-client-access](../corporate-client-access/spec.md) (P1 outline) |
| Staff **Links panel** and issue / revoke dialogs on a record | Verified contact data and how a contact becomes verified → [customers](../customers/spec.md) (*Planned*, CUR) |
| Optional email delivery of a link (system email, fixed template) | The email template engine, delivery log, preferences → [notifications](../notifications/spec.md) (*Planned*) |
| Audit events and rate limits for links | The audit history UI → `search-and-history` |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every link is scoped to resource IDs (a rental, a handover, an action, or a recipient's current custody). A link with an empty scope is rejected at issue (LNK-002). |
| Can people send free-form messages to each other here? | No. The recipient page has no message box, chat, comment or free-text conversation (LNK-043; the only exception is the IP-gated `conversation` purpose in rental-messaging). Typed requests are created by the purpose specs, and any bounded text field in them (for example the issue description) belongs to a typed request. Emails are outbound system emails with fixed wording (LNK-009). |
| Would this look at home in a generic project or helpdesk tool? | A "customer portal" or "ticket status page" would. This page is not that: it lists the recipient's own devices, offers four fixed actions, and shows the status of their own typed requests only. There is no request history beyond those, no login, and no inbox. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Recipient page grows a "Contact us" box, notes, or a conversation per request | Not allowed (LNK-043). Page footer shows only the operator's name and a fixed line to contact them directly. |
| Request status becomes a timeline with staff replies | Status is one fixed label per request (LNK-042). No staff names, notes or comments are exposed. |
| Page shows invoices, deposits, past rentals ("a portal") | Exclusion list in LNK-040. Only current devices and open or recently closed own requests. |
| Vendor link becomes a job board | One assignment per link (LNK-002). The vendors spec owns what the page shows. No job list. |
| A "Share" or "Send message" feature on links | Staff can copy the URL or send the fixed system email. No custom message text (LNK-009). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `link.issue`, `link.revoke`, `link.read` | Read a token after issue (nobody can: only a hash is stored) |
| `operations` | `link.issue`, `link.revoke`, `link.read` | Same |
| `warehouse` | none (LNK-OQ-03: a scoped "issue acknowledgement link for my handover" is proposed, not default) | Issue, revoke or list links |
| `technician` | none | Issue, revoke or list links |
| `recipient` (external, not a user) | Holds one link: acts only within that link's scope and purpose operations | Anything outside scope; no `can()` role |
| `vendor` (external, not a user) | Same as recipient, for vendor purposes | Same |

Server-side checks are listed in §4. A hidden button is not a permission check; every staff command is checked by `can()` (CMD-008). Link-api calls are checked by the link envelope (LNK-022, LNK-023), not by `can()`.

## 4. Requirements (EARS)

### 4.1 Issue and scope

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-001 | When a user with `link.issue` issues a link, the system shall generate the token from 32 bytes of a cryptographically secure random source, store only its SHA-256 hash with `scope`, `purpose`, `expires_at`, `revoked_at`, `use_count`, `max_uses`, `requires_otp` and a non-secret `link_ref`, return the full URL once in the command result, and never store or log the token itself. The token shall not be a JWT or contain any readable data. | event | §5.1 #10, ADR-0006 | v1 |
| LNK-002 | The system shall define a link's scope as resource IDs plus the allowed operations. At issue it shall verify that every resource belongs to the session's organization and to the recipient (or, for a vendor purpose, to that one assignment), that the allowed operations are a subset of the purpose's catalog (Appendix A), and that the scope names exactly one handover, one action, one report or one recipient. A scope with no resource, or with another organization's resource, shall be rejected (`VALIDATION_FAILED`; another organization's resource gives `NOT_FOUND`). | ubiquitous | §5.1 #10, CUS-04 | v1 |
| LNK-003 | The system shall store `expires_at` as a UTC instant, shall require it to be at least 1 hour and at most 30 days after issue (LNK-OQ-11), and shall default it per purpose (Appendix A). When the issuer picks a calendar day, the system shall set `expires_at` to the end of that day (23:59:59.999) in the organization timezone. | ubiquitous | §5.1 #10, §5.1 #8 | v1 |
| LNK-004 | The system shall store `max_uses` as a positive integer, or unlimited (null) only for purposes whose catalog allows it, and shall default it per purpose (Appendix A). | ubiquitous | §5.1 #10 | v1 |
| LNK-005 | When a link is issued to a recipient, the system shall accept only a contact that is currently **verified** for the system-email channel (customers spec, CUR). If the contact has no verified email, then the system shall reject the issue with `CONTACT_UNVERIFIED`. A link is bound to the contact **record** (recipient or vendor contact ID), never to an email address copied onto the link. | event | CUS-03, §5.2 #12 | v1 |
| LNK-006 | Where a report arrives from a non-recipient reporter on the public report page (decision H-13), the system shall issue, by an internal system call and not by `link.issue`, an `issue_report` link with `requires_otp = true`, a scope limited to that one report's status, and the reporter-supplied email as a reporter contact proven only by the OTP. That link shall never expose customer, rental or other asset data, and staff shall see the report flagged "Unverified reporter" (owned by the service spec). | event | SRV-01, H-13 | v1.x |
| LNK-007 | The system shall enforce a minimum `requires_otp` per purpose (Appendix A) and shall reject an issue that sets it lower with `VALIDATION_FAILED`. Where `requires_otp` is true, the recipient contact must have a verified email. | ubiquitous | §9.2, ADR-0006 | v1 |
| LNK-008 | When a link is issued for the same purpose and the same resource key as an existing `active` link, the system shall revoke the earlier link with reason `reissued`, in the same transaction as the new link's insert, so that at most one link per purpose and resource is `active` even under concurrent issues. | event | §5.1 #10 | v1 |
| LNK-009 | Where the issuer chooses "Email it", the system shall queue one system email from a fixed template (organization name, purpose title, the link, expiry in the organization timezone) to the recipient's verified email, with no free-text field. Because the outbox holds the token until sent, the outbox payload shall be encrypted with the application key and redacted by the worker once the email is handed to the provider, and no delivery log shall store the URL. | optional | §3.1, ADR-0010 | v1 |
| LNK-010 | When `link.issue` is replayed with the same `command_id`, the system shall return the original `link_ref` and state without creating a second link, and shall mark the URL as unavailable (the token cannot be recovered). The issuer then re-issues, which revokes the first link (LNK-008). | event | CMD-011 | v1 |

### 4.2 Resolve

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-011 | The system shall never consume a use, change `use_count`, change `link.state` or write any business record on a GET: neither on the shell page `/l/:token` (static markup with no token-dependent data, SHL-039) nor on `link.resolve`. `link.resolve` shall be a safe, idempotent GET that reads the token from an `Authorization: Link <token>` header and never from a URL, and only a POST of a purpose action may consume a use. | ubiquitous | §5.2 #11, SHL-039 | v1 |
| LNK-012 | If a link is expired, revoked, used (use count at `max_uses`), unknown, malformed, for a different purpose than the endpoint, or out of scope, then the system shall return the same `404 LINK_INVALID` response (same body, status and headers, same timing class) and the page shall show the neutral invalid page without the organization name, product data or the reason. | unwanted | §5.1 #10, SHL-038 | v1 |
| LNK-013 | The system shall derive `link.state` at read time from the stored columns with the precedence `revoked` (`revoked_at` set) → `used` (`use_count` ≥ `max_uses`) → `expired` (UTC now ≥ `expires_at`) → `active`. There is no stored state column that can drift. | ubiquitous | §5.1 #10 | v1 |
| LNK-014 | When a link is `active` and `requires_otp` is true and the caller has no valid grant (LNK-019), `link.resolve` shall return only the organization name, the purpose title and a masked contact, and no recipient, device, rental or action data. When the caller has a valid grant, or `requires_otp` is false, it shall return the purpose-limited view model for that scope only. | event | §9.2, ADR-0006 | v1 |
| LNK-015 | If a link without OTP is opened by someone other than the recipient (forwarded), then the system shall show only the purpose-limited data of that one scope and shall let them do only that link's operations; a link that exposes recipient data or accepts a sensitive operation shall have `requires_otp = true` (Appendix A), so that a third party cannot see or act. | unwanted | §5.2 #11 | v1 |
| LNK-016 | While a link with `requires_otp = false` and more than one possible use has been resolved from three or more distinct client networks within 24 hours (LNK-OQ-04), the system shall require an OTP for its next consuming action, shall flag it "Opened from several places" in the staff panel, and shall write an audit event. | state | §5.2 #11 | v1 |

### 4.3 OTP step-up

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-017 | When `link.otp.request` is called for an `active` link with `requires_otp`, the system shall send a 6-digit code by system email (`notice.type = otp`) valid for 10 minutes and single-use, with a 30-second resend cooldown and at most 3 requests per link per hour. The email shall contain the code and the organization name only. | event | ADR-0006, §9.4 | v1 |
| LNK-018 | When a code is requested, the system shall send it to the recipient contact record's **current** verified email, resolved at request time. If the contact was changed after the link was issued, the code goes to the new verified contact and never to an address stored on the link. If the contact has no verified email now, then the system shall reject with `LINK_CONTACT_UNAVAILABLE` and send nothing. A verified email changes only through customers' changed-email verification (CUR-016…018, v1; CUR-OQ-11). (amended 2026-12-01, founder-accepted) | event | CUS-03, §5.2 #12 | v1 |
| LNK-019 | When `link.otp.verify` receives the correct code, the system shall create a grant bound to that link, valid for 15 minutes or until the link's `expires_at`, whichever is earlier, stored as a hash; after 5 wrong attempts on a code the system shall invalidate that code; a wrong, expired or used code shall give `OTP_INVALID` without saying which. | event | §9.4 | v1 |
| LNK-020 | If a link expires or is revoked while an OTP is outstanding or after a grant is issued, then the next `link.otp.verify`, `link.resolve` or purpose submit shall return `LINK_INVALID` and the grant shall be unusable. | unwanted | §5.1 #10 | v1 |
| LNK-021 | When the recipient contact's verified email changes, the system shall invalidate all outstanding grants and codes for that contact's links. (amended 2026-12-01, founder-accepted; CUR-OQ-11: back in v1 with CUR-016…018, which ship with it.) | event | CUS-03 | v1 |

### 4.4 Purpose-action submit (envelope)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-022 | The system shall require every purpose-action endpoint to be a `link-api` command with a client `command_id`, to carry the token in `Authorization: Link <token>` and any grant in `X-Link-Grant`, to be registered with exactly one `link.purpose` and a list of operations, and to declare whether it **consumes** a use. The server shall derive the organization, resources and recipient from the link, never from the request body. | ubiquitous | CMD-004, §5.1 #10 | v1 |
| LNK-023 | When a purpose action is submitted, the system shall run these checks in this order and stop at the first failure: (1) rate limits; (2) token format; (3) hash lookup; (4) link state; (5) purpose, operation and scope match; (6) OTP grant when `requires_otp`; (7) payload validation; (8) atomic consume plus the purpose's effects. Failures at 2 to 5 give `LINK_INVALID`; 6 gives `LINK_OTP_REQUIRED`; 7 gives `VALIDATION_FAILED`. | event | §5.1 #10 | v1 |
| LNK-024 | When a consuming action commits, the system shall consume the use with one conditional update (`use_count + 1` where not revoked, not expired and `use_count < max_uses`) inside the same transaction as the effects, so that with `max_uses = 1` and two simultaneous submissions exactly one commits and the other gets `LINK_INVALID`. After the last use the link is `used`; the done state comes from the submit response, and any later resolve shows the invalid page. | event | §5.1 #10, §5.1 #7 | v1 |
| LNK-025 | If a purpose action is rejected after the checks (validation or a domain rule), then the system shall roll back and shall not consume the use. | unwanted | §5.1 #7 | v1 |
| LNK-026 | When a consuming action is retried with the same `command_id` and the same payload, the system shall return the stored result without consuming another use; with a different payload it shall return `IDEMPOTENCY_KEY_REUSED`. A flaky connection must not turn a successful submit into "link no longer valid". | event | CMD-011, §5.1 #7 | v1 |
| LNK-027 | Where a purpose endpoint is declared non-consuming (for example resumable upload parts), the system shall still apply checks 1 to 6, shall not consume a use, and shall stop accepting it once the link is not `active`. (amended 2026-12-01, slice audit: moved from v1. The only non-consuming endpoint is `vendor.evidence.createUpload` of `vendor_upload`, a v1.x purpose; the v1 purposes `handover_ack` and `preference_opt_out` consume on every submit.) | optional | EVD-014 | v1.x |
| LNK-028 | The system shall make every link-originated write a typed request or fact for that purpose only (origin `link_request`, actor type `link` with the `link_ref`), and shall never let a link approve, post or adjust money, change reservations or availability, or change custody beyond its purpose (§5.1 #4, #5). | ubiquitous | §5.1 #4, #5, #10 | v1 |
| LNK-029 | When a link-originated action commits, the system shall notify the recipient's verified contact through the existing notice types (`handover_acknowledged`, `action_status_changed`), so that a recipient whose link was misused is told. | event | §5.2 #11 | v1 |

### 4.5 Revoke

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-030 | When a user with `link.revoke` revokes a link, the system shall set `revoked_at` and the reason (`manual`), invalidate its grants, and make the revoke effective from the next request. Revoking an already revoked link shall succeed without change. Owning specs may revoke links through the same service when the resource closes (reason `resource_closed`). | event | §5.1 #10 | v1 |
| LNK-031 | If a link is revoked while the recipient is mid-flow (page open, form half-filled, or a submit in flight), then the next request shall return `LINK_INVALID`, nothing shall be saved, and the page shall move to the invalid state. | unwanted | §5.2 #11 | v1 |

### 4.6 Audit, privacy, limits and isolation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-032 | The system shall write an append-only audit event, with `link_ref`, actor (user, or `link`/`system`) and time, for: issue, re-issue revoke, revoke, first successful resolve, OTP requested/verified/failed/locked, each consumed use, forwarding-signal elevation, rate-limit denials (counted by network, not by token), and denied staff attempts. Audit events shall never contain the token, the OTP or the grant. | ubiquitous | FND-06, §9.4 | v1 |
| LNK-033 | The system shall keep the token out of server logs (access logs record the route template `/l/:token`, and `Authorization` and `X-Link-Grant` are scrubbed), error reports, traces, analytics events, page titles and queue payloads after send. Link-page analytics events carry no URL and no contact data. | ubiquitous | §9.3, ADR-0006 | v1 |
| LNK-034 | The system shall send `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex` and the strict CSP on link responses (SHL-037), shall load no third-party resource, and shall mark every outbound link on a link page `rel="noreferrer noopener"`. | ubiquitous | §9.3, SHL-037 | v1 |
| LNK-035 | When the link page has read the token, the script shall remove it from the address bar with `history.replaceState` (to `/l`), keep it only in memory and tab-scoped `sessionStorage` so a reload still works, and never write it to `localStorage`, cookies or the DOM (LNK-OQ-01). | event | §9.3 | v1 |
| LNK-036 | The system shall rate-limit link traffic in Valkey (ADR-0008): per IP, 120 link-api requests per minute and 20 failed token lookups per 10 minutes; per token hash, 30 resolves and 10 submits per minute; per link, 3 OTP requests per hour and 10 verify attempts per hour. Over a limit it shall return `429 RATE_LIMITED` with `Retry-After`; if Valkey is unavailable, link endpoints shall fail closed (ADR-0008). Per-IP limits shall apply before any token lookup, so a 429 never confirms that a token exists. | unwanted | §9.3, ADR-0008 | v1 |
| LNK-037 | The system shall resolve a link's organization only from the link row, run every query under `SET LOCAL app.org_id` of that organization, re-check at resolve time that each scoped resource still belongs to it, and never reveal any other organization's data or name, including in the invalid page. | ubiquitous | §9.2, AGENTS tenant isolation | v1 |
| LNK-038 | The system shall evaluate expiry in UTC and show every link time in the organization timezone, so that a link whose expiry day is 28 Oct (Asia/Kolkata) is valid at 23:59 IST on 28 Oct and invalid at 00:00 IST on 29 Oct, although 28 Oct is still the UTC date at that moment. | ubiquitous | §5.1 #8 | v1 |

### 4.7 Recipient device page (CUS-04)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-039 | When a valid `recipient_device_page` link is opened (and OTP passed where required), the system shall show only the devices **currently in the recipient's custody**: model, serial last 4 characters, due date in the organization timezone, and accessories issued. The full serial shall never leave the server. | event | CUS-04 | v1.x |
| LNK-040 | The recipient page shall not show prices, rates, deposits, invoices, other recipients or their contacts, other rentals, staff names, internal notes, evidence, condition grades, AI findings, vendor information or any asset not in this recipient's custody. | ubiquitous | CUS-04, §5.1 #10 | v1.x |
| LNK-041 | The system shall offer, per device, only these fixed typed actions, each routed to the owning command, and shall compute availability on the server: **Report a problem** (`issue.report`), **Request extension** (`extension.request`), **Request return or collection** (`return.request`, LNK-OQ-09), **Acknowledge receipt** (`handover.acknowledge`, only while that device's handover awaits acknowledgement). An unavailable action is shown disabled with its reason. | ubiquitous | CUS-04 | v1.x |
| LNK-042 | The system shall show the status of the recipient's **own** typed requests for devices on the page, as one fixed label per request (for example "Extension requested, waiting for approval"), for open requests and those closed within 14 days, at most 5 per device (LNK-OQ-05), with no staff names, notes or comments. | ubiquitous | CUS-04 | v1.x |
| LNK-043 | The recipient page shall contain no message box, chat, comment, reply, note or other free-text conversation. **Sole exception (H-23, IP-gated):** on a link with `link.purpose = conversation`, owned by [rental-messaging](../rental-messaging/spec.md), the only free text is the contact's message to the one subject's staff. That exception is valid only inside rental-messaging and exists only once its IP gate has passed; no other purpose, and no other part of any page, may add a free-text control. | ubiquitous | scope-and-guardrails §2, §2.4 | v1.x |
| LNK-044 | The system shall build the device list from custody at each resolve, so a returned device disappears and a replacement appears. When there is none, the page shall show the empty state and the operator's name, not an error. | event | CUS-04 | v1.x |

### 4.8 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| LNK-045 | The link pages shall use `LinkPageShell` and `OtpStep` and render exactly the shell's four states (valid, OTP, invalid, done); the code for this spec in the link bundle shall keep it at or under 150 KB gzipped (SHL-035) and shall import nothing from the SDK sync or admin code. | ubiquitous | SHL-035, SHL-038 | v1 |
| LNK-046 | The web Links panel shall list a record's links with purpose, state `StateBadge`, recipient name, whether a code is required, expiry in organization time, uses, last opened and issuer, never any part of a token, and shall let a user with `link.revoke` revoke an `active` link after a `ConfirmDangerous` that states the consequence. "Last opened" is informational and does not prove a person opened the link. | ubiquitous | CUS-04 | v1 |
| LNK-047 | The issue dialog shall let the user choose only purposes valid for the record, a verified contact, expiry (preset or date) and, where allowed, uses and OTP; shall tell them when it will replace an active link (LNK-008); and shall show the URL once with Share link, Copy link and, optionally, "Email it" (LNK-054), with a warning that it cannot be shown again. (amended 2026-10-30, design) In v1 the only purpose the dialog offers is `handover_ack`; the other staff-issued purposes of Appendix A.2 appear as they ship in v1.x. (amended 2026-12-01, slice audit) | ubiquitous | CUS-04 | v1 |
| LNK-048 | The link pages shall be designed at 360 to 480 px first, with 44 px targets, one `h1` per state, focus moved to the `h1` on state change, a polite live region for status and errors, OTP autofill (`autocomplete="one-time-code"`), no horizontal scroll at 200% text, and state never shown by colour alone. Layouts shall also hold at Devanagari length and a 1.6 line height (LNK-055). (amended 2026-10-30, design) | ubiquitous | §9.4 | v1 |
| LNK-049 | While the link page has no connection, it shall show "No connection" with a retry control and shall disable actions with the reason; it shall not queue or silently retry any submit (SHL-040). | state | SHL-040 | v1 |
| LNK-050 | The link bundle shall load only these copy namespaces: `lnk.`, `exn.link.` (extensions link strings), `shl.link.` and `common.`, plus the link-page strings of any purpose spec that lists its namespace here. It shall not load the staff `exn.` strings or any other namespace, and the 150 KB budget (LNK-045) includes the `exn.link.` strings and the locale switcher of LNK-055. It shall load the strings of one locale at a time. (amended 2026-10-30, design) The `exn.link.` part is v1.x, with the extension request page (EXN-022…027). (amended 2026-12-01, slice audit) | ubiquitous | SHL-035, SHL-038 | v1 |
### 4.9 Badge and retention (added 2026-10-29, Wave 7)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| LNK-051 | The link page footer (SHL-036) shall show the badge "Powered by Gearlivo" as a plain text link, with no script, image beacon or tracking parameter, to `https://<site>/`, or to `https://<site>/?ref=<code>` where the organization has a referral code (SUB-045; the code is opaque and names no organization), opened with `rel="noreferrer noopener"` (LNK-034). The badge shall carry no token, link id, organization id, contact data or other visitor data. It shall always show on the vendor purposes (`vendor_assignment`, `vendor_upload`). On the customer-facing purposes it shall show unless LNK-052 removes it. The vendor-purpose clause is v1.x, with those purposes; in v1 the badge shows on the `handover_ack` and `preference_opt_out` pages. (amended 2026-12-01, slice audit) | ubiquitous | BIZ-31, §9.3 | v1 |
| LNK-052 | Where the organization holds the plan feature `badge_removal` (the L2 add-on on Growth, or included in Advanced; D-6, H-31), read at render time from the plan catalogue of plans-and-subscription, the system shall hide the badge on customer-facing purposes only (`handover_ack`, `recipient_device_page`, `issue_report`, `extension_request`, `preference_opt_out`, and any later customer purpose). Vendor-purpose links shall always keep it, whatever the plan. | optional | BIZ-31 | v1.x |
| LNK-053 | The retention job (`retention.run`, LGL-021) shall delete a link's token hash 30 days after the link expired or was revoked, keeping the link row's metadata (purpose, scope ids, state, times, uses count), which holds no personal data (LGL Appendix A row R22), and shall delete link OTP codes one day after their expiry (row R23). A token whose hash was deleted shall get the neutral invalid page (LNK-031), the same as any unknown token. | state | §5.1 #10, §9.4 | v1 |

### 4.10 Design changes (2026-10-30)

From [spec-change-list](../../design/spec-change-list.md) SC-LNK-01, SC-LNK-02 and LNK-C1 (H-33 #3, #4). They add a share action and a second language. The link stays scoped to one purpose and resource, expiring and revocable, with the purpose's OTP rule; nothing about scope, `max_uses`, OTP or revocation changes.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| LNK-054 | Where a link is issued (the issue dialog LNK-S06 on web, and the staff flow of a purpose spec that issues one, for example the field handover for `handover_ack`), the result step shall offer "Share link" and "Copy link" beside "Email it", with the line "Works once, until {date}. Share it only with {name}." ("Until {date}. Share it only with {name}." when `max_uses` is not 1). "Share link" shall open the operating system or browser share sheet with the URL and no message field. Sharing is one-way: the system shall send nothing through WhatsApp or any messenger, read no replies, create no thread, read no contact list and store no share target; the share action itself shall write nothing. The issue rules are unchanged: the contact must still be verified for email (LNK-005), the OTP rule of the purpose still applies (LNK-007), the URL is shown once (LNK-010), and a forwarded link is covered by LNK-015 and LNK-016. Issuing stays online-only; offline, issue is disabled with "Needs connection", and an issued link can still be shared. | optional | CUS-04, §5.1 #10 | v1 |
| LNK-055 | The link pages (LNK-S01…S04 under `/l/`) shall ship in English and Hindi (`en-IN`, `hi-IN`) at launch (H-33 #3). The page language shall be the recipient's preferred language if set, otherwise the organization default, and the page header shall carry a `LocaleSwitcher` (English, हिन्दी, each in its own script) that changes the language without a reload of the token flow and without exposing anything before `link.resolve`. The neutral invalid page (LNK-012) shall be available in both languages and shall name no organization. Layouts shall be tested at Devanagari length and a 1.6 line height with no clipping, and the email code (OTP) email shall use the same language. The recipient-preferred-language clause reads `preferred_locale` (customers CUR-041, v1.x); until that ships, the page opens in the organization default and the `LocaleSwitcher` changes it. (amended 2026-12-01, slice audit) | ubiquitous | CUS-04, H-33 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). `link.issue` and `link.revoke` are online-only staff commands with `command_id`. The link-api commands are unauthenticated by session; they are authorized by the token (LNK-022).

| Command | Path (online-only / offline-capable / link-api) | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `link.issue` | online-only | `link.issue` | Link created; URL returned once; earlier same-purpose link revoked | `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `CONTACT_UNVERIFIED`, `RATE_LIMITED` | LNK-001..010 |
| `link.revoke` | online-only | `link.revoke` | `revoked_at` set; grants invalid | `FORBIDDEN`, `NOT_FOUND` | LNK-030, LNK-031 |
| `link.resolve` | link-api (GET, safe read, token in header) | link token | Purpose-limited view model, or OTP stub; **never consumes** | `LINK_INVALID`, `RATE_LIMITED` | LNK-011..016, LNK-039..044 |
| `link.otp.request` | link-api (POST) | link token | Code emailed to current verified contact | `LINK_INVALID`, `LINK_CONTACT_UNAVAILABLE`, `RATE_LIMITED` | LNK-017, LNK-018 |
| `link.otp.verify` | link-api (POST) | link token + code | Grant issued | `LINK_INVALID`, `OTP_INVALID`, `RATE_LIMITED` | LNK-019..021 |

Staff panel data comes from the online query `link.list` (by record; not synced, so no sync-rule leak surface). It needs `link.read`.

### 5.1 Purpose submits (cross-spec, owned elsewhere)

Each follows the envelope in LNK-022..027. This spec owns the envelope, checks order and errors. The owner owns the payload, effects and copy.

| Purpose (`link.purpose`) | Command | Owner spec | Consumes? | Notes |
|---|---|---|---|---|
| `handover_ack` | `handover.acknowledge` | rental-golden-path (GP-016..018) | yes | Single use |
| `issue_report` | `issue.report` | service-and-replacement (SRV-01) | yes | Also the public `/q/<public_code>` flow with an unverified reporter (LNK-006, H-13) |
| `extension_request` | `extension.request` | extensions (*Planned*) | yes | Creates a typed request, never changes dates |
| `recipient_device_page` | routes to the three above and `return.request` | this spec for routing | per command | `return.request` owner pending (LNK-OQ-09) |
| `vendor_assignment` | `vendor.accept`, `vendor.decline`, `vendor.updatePromise`, `vendor.reportDone` | vendors (*Planned*) | per vendors spec | One assignment per link |
| `vendor_upload` | `vendor.evidence.createUpload` / `.completeUpload` | evidence-video-ai (EVD-014) | `completeUpload` yes, `createUpload` no | Limits owned by EVD |
| `preference_opt_out` | `preference.optOut` (name per notifications) | notifications (*Planned*) | yes | Unlimited uses allowed |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 path registry | link API: `link.resolve`, `link.otp.request`, `link.otp.verify`. (`link.issue` and `link.revoke` are already registered online-only.) Purpose commands are registered by their owners with path link-api. |
| CMD §5.2 errors | `401 LINK_OTP_REQUIRED` (`lnk.error.otpRequired`) · `409 LINK_CONTACT_UNAVAILABLE` (`lnk.error.contactUnavailable`) · `409 CONTACT_UNVERIFIED` (code owned by customers; 409 per CMD registry resolution) (`lnk.error.contactUnverified`) · `501 LINK_ACTION_NOT_AVAILABLE` (`lnk.error.actionNotAvailable`; temporary until S2-T7 registers `handover.acknowledge`, then removed) · `422 OTP_INVALID` (already requested by workspace-and-team as `wsp.error.codeInvalid`; link pages use `lnk.error.otpInvalid` because the link bundle loads only the `lnk.`, `shl.link.` and `common.` namespaces). `LINK_INVALID`, `RATE_LIMITED`, `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN`, `IDEMPOTENCY_KEY_REUSED` are used as registered. |
| Permission keys | `link.issue`, `link.revoke` (already in the matrix; defaults in Appendix A), plus new `link.read` |
| Audit actor types | `link` and `system` alongside user actors (for LNK-028, LNK-032) |

### 5.y Design-system requests

- `StateBadge`: confirm role, icon and label mapping for the four `link.state` values (`active`, `used`, `expired`, `revoked`) and for the fixed request status labels in §6.5.
- `OtpStep`: a masked-contact line in the `.Instruction` slot, and a "locked" state for a rate-limited link that reveals nothing more.
- `LinkPageShell`: a `.Meta` line (for "Valid until …") below the title, inside the 150 KB budget. If DS prefers, this stays in `.Footer`.
- No new composite: the copy-once URL field is `Input` (read-only) plus `Button`.

### 5.z Cross-spec asks

- **app-shell:** SHL-S05 and the 5.z ask say "POST `link.resolve`". This spec defines `link.resolve` as a **safe GET with the token in an `Authorization` header** (a GET that reads a header is still safe; the POST wording would block caching rules and idempotency). Please align the wording. Also confirm that the script calls `history.replaceState` (LNK-035) and that the link bundle imports a small `sdk/link` entry point (no sync, no db) rather than adding a second client.
- **commands-and-sync:** merge the registry rows in 5.x. No change to CMD requirements.
- **workspace-and-team:** add `link.read` to Appendix A.6 (owner yes, operations yes, warehouse no, technician no). LNK-OQ-03 asks whether warehouse may issue an acknowledgement link for their own handover.
- **customers (CUR):** expose `verifiedEmail(contactId)` as the only source for OTP delivery and issue checks; emit `contact.verifiedEmailChanged` so LNK-021 can invalidate grants; define how a contact becomes verified (LNK-OQ-07).
- **rental-golden-path:** GP-017 and GP-018 become uses of this mechanism: purpose `handover_ack`, `max_uses = 1`, expiry per GP-OQ-01 (72 h), OTP optional. GPT-016/017 can cite LNT-025 and LNT-012 for the generic behaviour.
- **service-and-replacement:** own `issue.report`, the `/q/<public_code>` page and the "Unverified reporter" flag; use the internal `issue_report` reporter link (LNK-006) for status.
- **extensions:** own `extension.request`; `return.request` is owned by rental-golden-path (GP-084; LNK-OQ-09 closed 2026-12-01).
- **vendors:** own the vendor page; one assignment per link; `vendor_assignment` has `requires_otp` minimum true; scenario #11 tests there only the vendor-specific effects.
- **evidence-video-ai:** declare `createUpload` non-consuming and `completeUpload` consuming (LNK-027).
- **notifications:** add `notice.type = link_issued` (**vocabulary ask**); implement the encrypted-then-redacted outbox payload (LNK-009); send the confirmation notices of LNK-029; own `preference_opt_out`.
- **purpose specs and app-shell (2026-10-30, design):** every purpose spec that lists link-page strings (rental-golden-path, extensions, vendors, service-and-replacement) supplies them in English and Hindi at launch (LNK-055); app-shell SHC-09 provides the `LocaleSwitcher` and the language rule; design-system provides the share-link pattern (`common.share.share`, `common.share.copy`, `common.share.forWhom`; DSC-32).
- **vocabulary:** add `link.revoke_reason` = `manual` · `reissued` · `resource_closed`, and the audit actor types `link` and `system`.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) link shell (SHL-S05) as the frame for L screens. The staff Links panel is an embedded section on records owned by other specs (rental detail, recipient detail, action detail); it is not a standalone page. Link screens use the shell's strings (`shl.link.*`) for loading, offline, invalid and the footer.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| LNK-S01 | Recipient device page (valid state) | L | `/l/:token`, then `/l` after load | recipient | Per device: Report a problem | Emailed or shared link | LNK-011, LNK-014, LNK-039..044, LNK-048, LNK-055 |
| LNK-S02 | Code step (OTP state) | L | same URL, state change | recipient, vendor | Continue | Link with `requires_otp` | LNK-014, LNK-017..021, LNK-048, LNK-055 |
| LNK-S03 | Link not valid (invalid state) | L | same URL, state change | anyone | none (no data, no navigation) | Expired, revoked, used, unknown, wrong scope | LNK-012, LNK-020, LNK-031, LNK-037, LNK-055 |
| LNK-S04 | Done (done state) | L | same URL, state change | recipient, vendor | none | After a consuming action | LNK-024, LNK-028, LNK-055 |
| LNK-S05 | Links panel | W | Section on rental, recipient and action detail | owner, operations | Issue link | Record detail | LNK-046 |
| LNK-S06 | Issue link (dialog) | W (the same result step is reused by the field handover for `handover_ack`, LNK-054) | Over LNK-S05 | owner, operations | Create link | LNK-S05; owning specs' "Send link" buttons | LNK-001..010, LNK-047, LNK-054 |
| LNK-S07 | Revoke link (confirmation) | W | Over LNK-S05 | owner, operations | Revoke link | LNK-S05 row | LNK-030, LNK-046 |

Slice (amended 2026-12-01, slice audit): LNK-S01 is v1.x, with LNK-039…044. In v1 the valid state of a `handover_ack` link is the acknowledgement page owned by rental-golden-path (GP-052), and of a `preference_opt_out` link the notifications page NTF-S06. LNK-S02…S07 are v1.

### 6.2 Per-screen spec

#### LNK-S01 Recipient device page

- **Purpose:** answers "what do I have, and when is it due?" for the recipient (who has it, what's next).
- **Content priority:**
  0. Header: `LocaleSwitcher` (English · हिन्दी), the same on every link state (LNK-055)
  1. Org name (banner) and title "Your devices"
  2. Device cards: model, "Serial ending 4821", due date (with "Overdue" `StateBadge` if past), accessories issued
  3. Per-device fixed actions; "Acknowledge receipt" first when pending, otherwise "Report a problem"
  4. "Your requests" for that device: one line each
  5. "Valid until …" and "For anything else, contact {org} directly."
- **Actions:** one primary per device card (the most relevant action); other three as secondary buttons. No other navigation. Each action opens the owning spec's form inside the same shell. A request already open for the same type disables that action with the reason.
- **Data:** `link.resolve` (view model `recipientDevices`); the actions call the commands in §5.1.

```
Link 360–480
┌──────────────────────────────┐
│ Acme Rentals   English · हिन्दी│
│ Your devices                 │
├──────────────────────────────┤
│ Dell Latitude 5440           │
│ Serial ending 4821           │
│ Due back 12 Nov 2026         │
│ Includes: charger, bag       │
│                              │
│ Extension requested, waiting │
│ for approval                 │
│                              │
│ [ Report a problem        ]  │
│ [ Request extension  (off)]  │
│ [ Request return/collect. ]  │
├──────────────────────────────┤
│ Valid until 18 Nov, 11:59 pm │
│ Contact Acme Rentals for     │
│ anything else.               │
│ Privacy · Powered by Gearlivo│
└──────────────────────────────┘
```

#### LNK-S02 Code step

- **Purpose:** prove control of the verified email before showing or accepting anything.
- **Content priority:** 1) org name and "Enter your code" 2) "We sent a 6-digit code to a•••@•••.in" 3) six cells (`OtpStep`) 4) Continue 5) Resend with countdown.
- **Actions:** Continue (primary); Resend (cooldown 30 s, max 3 per hour). The page shows nothing of the rental behind the code.
- **Data:** `link.otp.request` (automatic on first show, or by a "Send code" button if the recipient came back after a lockout), `link.otp.verify`.

#### LNK-S03 Link not valid

- **Purpose:** the one neutral page for every failure (LNK-012).
- **Content:** exactly `shl.link.invalid.title` and `shl.link.invalid.body` from the shell. No organization name, no reason, no contact link, no "request a new link" button (that would confirm the link existed).
- **Actions:** none.

#### LNK-S04 Done

- **Purpose:** confirm what was just sent.
- **Content:** `shl.link.done.title` with a body supplied by the purpose spec (for example "Your extension request was sent. {org} will confirm."). If more uses remain on a device page link, a "Back to your devices" control re-renders LNK-S01 from fresh data.
- **Actions:** none or "Back to your devices".

#### LNK-S05 Links panel

- **Purpose:** what links exist for this record and who can still use them (what changed).
- **Content priority:** 1) rows: purpose, `StateBadge`, recipient name, "Code required", expires (org timezone), uses "0 of 1 used", last opened, "Opened from several places" flag, issued by 2) primary "Issue link" 3) per-row Revoke on `active` links.
- **Data:** `link.list` (online query); commands `link.issue`, `link.revoke`.

```
Web (lg+)
┌ Secure links ───────────────────────────────────────── [ Issue link ] ┐
│ Purpose          State     To          Code   Expires        Uses     │
│ Device page      Active    Priya (Acme) Yes   18 Nov 23:59   2 used   │
│ Acknowledgement  Used      Priya (Acme) No    3 Nov 11:00    1 of 1   │
│ Issue report     Revoked   Priya (Acme) No    -              0 of 1   │
│ Active row actions:  Revoke                                           │
└───────────────────────────────────────────────────────────────────────┘
```

#### LNK-S06 Issue link dialog

- **Purpose:** create a link for the right person, scope and lifetime.
- **Fields:** 1) Purpose (only valid for this record) 2) Send to (verified contacts only; others shown disabled with "No verified email") 3) Expires (24 hours · 72 hours · 7 days · pick a date; org timezone) 4) Uses (where allowed) 5) Ask for a code (locked on when the purpose requires it).
- **Notes:** an inline note appears when an active link of the same purpose exists ("This replaces the active link").
- **Primary:** "Create link". **Result step:** the URL in a read-only field, "Share link" (primary; opens the share sheet, LNK-054), "Copy link", "Email it to {name}", the line "Works once, until {date}. Share it only with {name}.", and "You can't view this link again." (amended 2026-10-30, design)
- **Data:** command `link.issue`.

#### LNK-S07 Revoke link

- **Purpose:** stop a link now.
- **Content:** `ConfirmDangerous` with "Revoke this link? Anyone holding it will see 'This link isn't working' straight away. Anything already submitted stays." Buttons: Revoke link, Cancel.
- **Data:** command `link.revoke`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| LNK-S01 frame, title, footer | link kit `Card` | n/a (link pages are web) | `LinkPageShell` (`.Brand`, `.Title`, `.Body`, `.Footer`) | LNK-S01 within 150 KB budget |
| LNK-S01 device card | `Card` | n/a | — | No `AssetCard` (it carries staff data and exceeds the bundle budget) |
| LNK-S01 due date | text | n/a | `OrgDate` | Org timezone |
| LNK-S01 overdue / request status | `Badge` | n/a | `StateBadge` | Text + icon |
| LNK-S01 actions | `Button` | n/a | — | 44 px, disabled with visible reason |
| LNK-S01 disabled reason | text | n/a | `DisabledReason` | Reason in text, not only a tooltip |
| LNK-S01 empty device list | — | n/a | `EmptyState` | |
| LNK-S02 code entry | `InputOTP` | n/a | `OtpStep` | `.Instruction`, `.Input`, `.Error`, `.Resend`, `.Submit` |
| LNK-S03 invalid page | — | n/a | `LinkPageShell.Neutral` | Same for every cause |
| LNK-S04 done | `Card` | n/a | `LinkPageShell`, `EmptyState` (done variant) | |
| LNK-S01..S04 loading / offline | — | n/a | `LoadingSkeleton`, `ErrorState` | Shell strings |
| LNK-S05 table | TanStack Table + `Table` | n/a | `DataTable` | Server-side |
| LNK-S05 state and flags | `Badge` | n/a | `StateBadge` | `link.state` mapped by DS |
| LNK-S05 empty / error | — | n/a | `EmptyState`, `ErrorState`, `LoadingSkeleton` | |
| LNK-S06 dialog | `Dialog`, `Form`, `Select`, `RadioGroup`, `Switch`, `Calendar` in `Popover` | n/a | `DateRangeField` (single-date), `PrimaryActionBar` | Calendar in org timezone |
| LNK-S06 locked OTP switch | `Switch` disabled | n/a | `DisabledReason` | |
| LNK-S06 URL result | `Input` readOnly + `Button` | n/a | — | Copy once |
| LNK-S06 share | `Button` (Web Share API where available, else Copy link) | Android share sheet (field flow) | — | Share link, one-way; no message field; shows the scope line (LNK-054) |
| LNK-S01..S04 language | `Select` or toggle | n/a | `LocaleSwitcher` | English, हिन्दी in their own scripts (LNK-055); counts toward the 150 KB budget |
| LNK-S07 confirmation | `AlertDialog` | n/a | `ConfirmDangerous` | Consequence text |

Screen coverage: LNK-S01 ✓ LNK-S02 ✓ LNK-S03 ✓ LNK-S04 ✓ LNK-S05 ✓ LNK-S06 ✓ LNK-S07 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. All link-api calls are online, so `Queued` is `n/a` throughout.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| LNK-S01 | `shl.link.loading` skeleton | `lnk.device.empty.title` | n/a | device cards | n/a (fetched fresh on open) | `shl.link.offline`, actions disabled | "Sending…" on an action | n/a | n/a | `RATE_LIMITED` → `lnk.error.tooMany` | n/a | n/a | `lnk.action.alreadyRequested`; other reasons come from the owning command | `ErrorState` + `shl.link.retry` |
| LNK-S02 | "Sending code…" | 6 empty cells | n/a | cells | n/a | Continue disabled; `shl.link.offline` | "Checking…" | n/a | → LNK-S01 or purpose form | `OTP_INVALID` → `lnk.error.otpInvalid`; `LINK_CONTACT_UNAVAILABLE` → `lnk.error.contactUnavailable`; `RATE_LIMITED` → `lnk.error.tooMany`; `LINK_INVALID` → LNK-S03 | n/a | n/a | Resend with countdown `lnk.otp.resendIn` | `shl.link.retry` |
| LNK-S03 | n/a | the page itself | n/a | n/a | n/a | `shl.link.offline` | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a (it is the error) |
| LNK-S04 | n/a | n/a | n/a | `shl.link.done.title` + purpose body | n/a | page already loaded stays | n/a | n/a | the state itself | n/a | n/a | n/a | n/a | n/a |
| LNK-S05 | table skeleton | `lnk.panel.empty` | n/a | rows | `StaleLabel` | read-only + banner | n/a | n/a | n/a | n/a | n/a | hidden for warehouse, technician | Issue disabled offline `common.needsConnection`; Revoke hidden unless `active` | `ErrorState` |
| LNK-S06 | n/a | form | n/a | form | n/a | Create disabled `common.needsConnection`; Share and Copy of an already issued link still work | "Creating…" | n/a | result step `lnk.issue.result.title` with Share link | `CONTACT_UNVERIFIED` → `lnk.error.contactUnverified`; `VALIDATION_FAILED` per field; `NOT_FOUND` → `common.notAvailable`; `FORBIDDEN` → `cmd.error.forbidden` | n/a | hidden without `link.issue` | Create until valid; OTP locked `lnk.issue.otpLocked`; unverified contacts `lnk.issue.noVerifiedContact` | `ErrorState` |
| LNK-S07 | n/a | n/a | n/a | dialog | n/a | Revoke disabled `common.needsConnection` | "Revoking…" | n/a | toast `lnk.revoke.done` | `NOT_FOUND` → `common.notAvailable`; `FORBIDDEN` → `cmd.error.forbidden` | n/a | hidden without `link.revoke` | n/a | `ErrorState` |

### 6.5 Copy

Shared link strings (`shl.link.loading`, `shl.link.offline`, `shl.link.retry`, `shl.link.invalid.*`, `shl.link.done.title`, `shl.link.footer.*`) and `common.otp.title` come from the app-shell and design-system specs and are not repeated. A cause-specific string on the invalid page is forbidden (LNK-012).

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `lnk.device.title` | Your devices | LNK-S01 title | 24 | none |
| `lnk.device.serial` | Serial ending {last4} | Last 4 only (LNK-039) | 30 | `last4` |
| `lnk.device.due` | Due back {date} | `date` formatted by `OrgDate` | 30 | `date` |
| `lnk.device.overdue` | Overdue | `StateBadge` label | 12 | none |
| `lnk.device.accessories` | Includes: {items} | `items` is a list formatted by locale | 80 | `items` |
| `lnk.device.noAccessories` | No accessories issued | | 30 | none |
| `lnk.device.empty.title` | No devices with you right now | Empty state | 40 | none |
| `lnk.device.empty.body` | If you expected one, contact {org}. | Empty state | 60 | `org` |
| `lnk.device.contactHint` | For anything else, contact {org} directly. | Footer line; replaces any message box | 60 | `org` |
| `lnk.page.validUntil` | Valid until {datetime} | Org timezone | 40 | `datetime` |
| `lnk.action.report` | Report a problem | Button | 22 | none |
| `lnk.action.extend` | Request extension | Button | 22 | none |
| `lnk.action.return` | Request return or collection | Button | 32 | none |
| `lnk.action.ack` | Acknowledge receipt | Button; only when pending | 24 | none |
| `lnk.action.alreadyRequested` | Already requested. See status below. | `DisabledReason` | 45 | none |
| `lnk.requests.title` | Your requests | Section | 20 | none |
| `lnk.type.report` | Problem reported | Request type label | 24 | none |
| `lnk.type.extension` | Extension requested | Request type label | 24 | none |
| `lnk.type.return` | Return requested | Request type label | 24 | none |
| `lnk.status.received` | received | Mid-sentence, lowercase | 20 | none |
| `lnk.status.waitingApproval` | waiting for approval | Mid-sentence | 24 | none |
| `lnk.status.approved` | approved | Mid-sentence | 20 | none |
| `lnk.status.scheduled` | scheduled | Mid-sentence | 20 | none |
| `lnk.status.inProgress` | in progress | Mid-sentence | 20 | none |
| `lnk.status.done` | done | Mid-sentence | 20 | none |
| `lnk.status.closed` | closed | Mid-sentence | 20 | none |
| `lnk.request.line` | {type}, {status} | Joins the two labels above; e.g. "Extension requested, waiting for approval" | 60 | `type`, `status` |
| `lnk.otp.instruction` | We sent a 6-digit code to {maskedEmail}. | Masked (LNK-OQ-06) | 60 | `maskedEmail` |
| `lnk.otp.continue` | Continue | Primary | 15 | none |
| `lnk.otp.resend` | Send a new code | Link | 20 | none |
| `lnk.otp.resendIn` | New code in {seconds}s | Countdown; announced only at start and end | 25 | `seconds` |
| `lnk.error.otpInvalid` | That code didn't work. Check the latest email or ask for a new code. | Does not say why (LNK-019) | 90 | none |
| `lnk.error.otpRequired` | Enter the code we emailed you to continue. | `LINK_OTP_REQUIRED` | 60 | none |
| `lnk.error.contactUnavailable` | We couldn't send a code. Ask {org} for a new link. | `LINK_CONTACT_UNAVAILABLE`; org is shown because the link is valid | 70 | `org` |
| `lnk.error.tooMany` | Too many attempts. Try again in {minutes, plural, one {# minute} other {# minutes}}. | `RATE_LIMITED`; identical for any token | 80 | `minutes` |
| `lnk.panel.title` | Secure links | LNK-S05 | 20 | none |
| `lnk.panel.empty` | No links have been issued for this record. | Empty | 50 | none |
| `lnk.panel.issue` | Issue link | Primary | 15 | none |
| `lnk.panel.uses` | {used} of {max} used | Uses column | 20 | `used`, `max` |
| `lnk.panel.usesOpen` | {used, plural, one {# use} other {# uses}} | Unlimited-use links | 15 | `used` |
| `lnk.panel.lastOpened` | Last opened {when} | Informational only (LNK-046) | 30 | `when` |
| `lnk.panel.neverOpened` | Not opened yet | | 20 | none |
| `lnk.panel.codeRequired` | Code required | Column value | 15 | none |
| `lnk.panel.multiPlace` | Opened from several places | Flag (LNK-016) | 30 | none |
| `lnk.panel.revoke` | Revoke | Row action | 10 | none |
| `lnk.state.active` | Active | `link.state` label | 12 | none |
| `lnk.state.used` | Used | `link.state` label | 12 | none |
| `lnk.state.expired` | Expired | `link.state` label | 12 | none |
| `lnk.state.revoked` | Revoked | `link.state` label | 12 | none |
| `lnk.issue.title` | Issue a secure link | LNK-S06 | 30 | none |
| `lnk.issue.purpose` | What the link is for | Field | 30 | none |
| `lnk.issue.recipient` | Send to | Field; verified contacts only | 20 | none |
| `lnk.issue.noVerifiedContact` | No verified email | `DisabledReason` on a contact | 30 | none |
| `lnk.issue.expiry` | Expires | Field | 15 | none |
| `lnk.issue.uses` | Number of uses | Field | 20 | none |
| `lnk.issue.otp` | Ask for an email code | Switch | 30 | none |
| `lnk.issue.otpLocked` | Always required for this link type. | `DisabledReason` | 45 | none |
| `lnk.issue.replaces` | This replaces the active link for this record. The old one stops working. | Inline note (LNK-008) | 90 | none |
| `lnk.issue.submit` | Create link | Primary | 15 | none |
| `lnk.issue.result.title` | Link created | Result step | 20 | none |
| `lnk.issue.result.once` | Copy it now. You can't view it again. | Warning | 50 | none |
| `lnk.issue.copy` | Copy link | Button | 15 | none |
| `lnk.issue.copied` | Link copied | Toast | 15 | none |
| `lnk.issue.share` | Share link | Button; opens the OS or browser share sheet (LNK-054) | 15 | none |
| `lnk.issue.shareScope` | Works once, until {date}. Share it only with {name}. | Line under the result buttons when `max_uses` is 1 (from `common.share.forWhom`, DSC-32) | 70 | `date`, `name` |
| `lnk.issue.shareScopeMany` | Until {date}. Share it only with {name}. | Same line when `max_uses` is not 1 | 60 | `date`, `name` |
| `lnk.issue.email` | Email it to {name} | Button; fixed system email | 30 | `name` |
| `lnk.locale.switch` | Language | Accessible name of the `LocaleSwitcher` (LNK-055); the options are shown as English and हिन्दी | 12 | none |
| `lnk.issue.emailed` | Link emailed to {name} | Toast | 40 | `name` |
| `lnk.error.contactUnverified` | {name} has no verified email yet. Verify the contact first. | `CONTACT_UNVERIFIED` | 70 | `name` |
| `lnk.revoke.confirm` | Revoke this link? Anyone holding it will see "This link isn't working" straight away. Anything already submitted stays. | `ConfirmDangerous` | 130 | none |
| `lnk.revoke.action` | Revoke link | Danger button | 15 | none |
| `lnk.revoke.done` | Link revoked | Toast | 15 | none |
| `lnk.otp.email.subject` | Your code for {org} | OTP email subject, fixed template | 40 | `org` |
| `lnk.otp.email.body` | Your code is {code}. It works for 10 minutes. If you did not ask for it, ignore this email. | OTP email body, no rental details | 100 | `code` |

### 6.6 Accessibility checklist

| Check | LNK-S01 | LNK-S02 | LNK-S03 | LNK-S04 | LNK-S05 | LNK-S06 | LNK-S07 |
|---|---|---|---|---|---|---|---|
| Focus order defined (focus to `h1` on state change) | ✓ | ✓ (first OTP cell) | ✓ (`h1`) | ✓ (`h1`) | ✓ (heading → Issue → table) | ✓ (trapped in dialog) | ✓ (Cancel first) |
| Keyboard path (web): all actions without a mouse | ✓ | ✓ (paste fills all cells) | ✓ | ✓ | ✓ | ✓ (Esc closes) | ✓ |
| Accessible names / labels | ✓ (action names include the device, "Report a problem for Dell Latitude 5440") | ✓ ("Digit 1 of 6") | ✓ | ✓ | ✓ | ✓ | ✓ |
| Polite live region for status and errors | ✓ | ✓ (countdown only at start and end) | ✓ | ✓ | ✓ (toasts) | ✓ (copied) | ✓ |
| Targets ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Colours from tokens only; contrast passes | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| State never by colour alone (overdue, request status, link state have text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ (no shake on error) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping or horizontal scroll | ✓ | ✓ (cells wrap to two rows) | ✓ | ✓ | ✓ (table scrolls) | ✓ | ✓ |
| Errors associated with fields | n/a | ✓ | n/a | n/a | n/a | ✓ | n/a |
| Landmarks: banner, main, contentinfo; one `h1` | ✓ | ✓ | ✓ (no banner org name) | ✓ | n/a | n/a | n/a |
| Autofill `one-time-code`, numeric keyboard | n/a | ✓ | n/a | n/a | n/a | n/a | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| LNK-S01 | Centred column, max 480 | same | same | same | **Design target.** Single column; device cards stack; actions full width | n/a | n/a |
| LNK-S02 | Centred column, max 480 | same | same | same | Single column; OTP cells 44 px; keyboard-aware | n/a | n/a |
| LNK-S03 | Centred column, max 480 | same | same | same | Single column; text only | n/a | n/a |
| LNK-S04 | Centred column, max 480 | same | same | same | Single column | n/a | n/a |
| LNK-S05 | Table, all columns | hides "Issued by" | hides "Last opened" (under state) | stacked rows (card list) | n/a | n/a (web only) | n/a |
| LNK-S06 | Dialog 480 | same | same | full-screen sheet | n/a | n/a | n/a |
| LNK-S07 | Dialog 400 | same | same | full-screen sheet | n/a | n/a | n/a |

### 6.8 Offline and permission variants

External actors are not roles, so the role columns for LNK-S01..S04 are `n/a (external)`.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| LNK-S01 | No (page already loaded stays readable) | every action; no queue (LNK-049) | n/a (external) | n/a (external) | n/a (external) | n/a (external) |
| LNK-S02 | No | Continue, Send a new code | n/a (external) | n/a (external) | n/a (external) | n/a (external) |
| LNK-S03 | Yes (static text) | none | n/a (external) | n/a (external) | n/a (external) | n/a (external) |
| LNK-S04 | Yes (already shown) | Back to your devices | n/a (external) | n/a (external) | n/a (external) | n/a (external) |
| LNK-S05 | Read only (not synced; last fetched list with `StaleLabel`) | Issue link, Revoke | full | full | hidden | hidden |
| LNK-S06 | No | Create link, Email it | full | full | hidden | hidden |
| LNK-S07 | No | Revoke link | full | full | hidden | hidden |

### 6.9 Instrumentation

`link_issued` (purpose), `link_opened` (state shown, no URL), `link_otp_verified`, `link_action_submitted` (purpose), `link_invalid_shown` (count only), `link_revoked` (reason). These feed the activation view of customer-facing links (PRD §8.1). No token, URL, email, name or IP in any event (LNK-033).

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| LNT-001 | integration | **Given** an operations user **when** they issue a `recipient_device_page` link **then** one row exists with a 32-byte token's SHA-256 hash, `scope`, `expires_at`, `use_count = 0`, `max_uses`; the URL is in the command result once; a full DB dump, the logs and the audit event contain neither the token nor any value that decodes to it; the token is not a JWT. **Given** warehouse and technician users **then** `link.issue` returns `FORBIDDEN` and an audit entry exists. (amended 2026-12-01, slice audit: in v1 the same assertions run on a `handover_ack` link; `recipient_device_page` is v1.x) | LNK-001 |
| LNT-002 | integration | **Given** org A **when** a link is issued with an empty scope, with a rental of the wrong recipient, with an operation outside the purpose catalog, or with an org B resource **then** the first three give `VALIDATION_FAILED` and the last gives `NOT_FOUND`; a vendor link naming two assignments is rejected. (amended 2026-12-01, slice audit: the vendor-link clause is v1.x) | LNK-002, LNK-037 |
| LNT-003 | unit | **Given** expiry inputs of 30 minutes, 1 hour, 30 days and 31 days, and a calendar day picked in Asia/Kolkata **when** `expires_at` is computed **then** bounds are enforced, defaults match Appendix A, and a picked day becomes 23:59:59.999 IST (18:29:59.999 UTC). | LNK-003 |
| LNT-004 | integration | **Given** each purpose **when** a link is issued with `max_uses` of 0, -1, 2 (for a single-use purpose), and null **then** only values permitted by the catalog are stored, and defaults match Appendix A. | LNK-004 |
| LNT-005 | integration | **Given** a recipient contact with an unverified email, one with a verified email, and a deleted contact **when** a link is issued to each **then** only the verified one succeeds; the others give `CONTACT_UNVERIFIED` (or `NOT_FOUND`); the link row stores the contact ID and no email address. | LNK-005 |
| LNT-006 | integration | **Given** an unverified reporter submits a report on the public page (H-13) **when** the system issues the status link **then** it has `requires_otp = true`, scope of that report only, and the link view contains no customer, rental or other asset data until the OTP passes; `link.issue` cannot create such a link. (amended 2026-12-01, slice audit: v1.x, with LNK-006) | LNK-006 |
| LNT-007 | integration | **Given** `vendor_assignment` and `recipient_device_page` (OTP minimum true) **when** an issue sets `requires_otp = false` **then** `VALIDATION_FAILED`; **given** `handover_ack` **then** both values are accepted; **given** `requires_otp = true` and a contact with no verified email **then** `CONTACT_UNVERIFIED`. (amended 2026-12-01, slice audit: the `vendor_assignment` and `recipient_device_page` cases are v1.x; v1 runs the `handover_ack` and unverified-contact cases) | LNK-007 |
| LNT-008 | integration | **Given** an active acknowledgement link for handover H **when** a second one is issued for H, even with 10 concurrent issue commands **then** exactly one link is `active`, the others are `revoked` with reason `reissued`, and the revoke and insert are in one transaction (no moment with zero or two active links is observable). | LNK-008 |
| LNT-009 | integration | **Given** "Email it" **when** the link is issued **then** one system email from the fixed template is queued with no free-text field; the outbox payload is encrypted; after send the payload is redacted; no delivery log row holds the URL. | LNK-009, LNK-033 |
| LNT-010 | integration | **Given** `link.issue` succeeded **when** the same `command_id` is replayed **then** the same `link_ref` returns with the URL marked unavailable, and no second link exists. | LNK-010 |
| LNT-011 | integration | **Given** an active link with `max_uses = 1` **when** 50 GET requests hit `/l/:token` and `link.resolve` (as a chat-app unfurl bot and a prefetcher would) **then** `use_count` stays 0, `link.state` stays `active`, the shell HTML contains no token-dependent data, and the token never appears in a query string (a request with `?token=` is not accepted). | LNK-011 |
| LNT-012 | e2e-web | **Given** an expired, a revoked, a used, an unknown, a malformed, a wrong-purpose and an out-of-scope token **when** each is opened **then** the response body, status, headers and page are identical (same `404 LINK_INVALID`), median response time differs by less than 10 ms across the seven classes, and neither HTML nor API response contains the organization name or any rental text. | LNK-012 |
| LNT-013 | unit | **Given** all combinations of revoked, used, expired **when** `link.state` is derived **then** precedence is revoked → used → expired → active, and an unlimited-use link is never `used`. | LNK-013 |
| LNT-014 | integration | **Given** an active link with `requires_otp` **when** `link.resolve` is called without a grant **then** the body holds only organization name, purpose title and masked contact; **given** a valid grant **then** the full purpose view model returns. | LNK-014 |
| LNT-015 | integration | **Given** scenario #11: a `handover_ack` link (no OTP) forwarded to a third party **when** they open it **then** they see only that one handover's device, accessories and terms version (GP-017), no other rental, customer or contact data; **when** they request any other asset or operation through the same token **then** `LINK_INVALID`. | LNK-015, LNK-037 |
| LNT-016 | integration | **Given** scenario #11: a device-page link with `requires_otp` forwarded to a third party **when** they open it and try to submit `extension.request` without a grant **then** they get the code step with no data and `LINK_OTP_REQUIRED` on submit; the code goes to the recipient's verified email, never to the third party; a guessed code fails with `OTP_INVALID`. (amended 2026-12-01, slice audit: v1.x, needs the `recipient_device_page` and `extension_request` purposes; in v1, LNK-014 and LNK-023 are proven by LNT-014 and LNT-024, and scenario #11 by LNT-015, LNT-017 and LNT-021) | LNK-014, LNK-023 |
| LNT-017 | integration | **Given** a non-OTP, multi-use link resolved from 3 distinct networks within 24 hours **when** a consuming action is submitted **then** `LINK_OTP_REQUIRED`, an audit event is written, and the panel shows "Opened from several places"; **given** two networks only **then** no elevation. | LNK-016 |
| LNT-018 | integration | **Given** an OTP link **when** a code is requested 4 times in an hour, and twice within 30 s **then** the 3rd per hour succeeds, the 4th and the early repeat give `429 RATE_LIMITED`; the email holds only the code and the organization name; the code works once and expires at 10 minutes. | LNK-017 |
| LNT-019 | integration | **Given** a link issued when the contact email was a@x.in **when** the verified email is changed to b@x.in and a code is requested **then** the email goes to b@x.in only; **given** the contact now has no verified email **then** `LINK_CONTACT_UNAVAILABLE` and nothing is sent. (amended 2026-12-01, founder-accepted; CUR-OQ-11: the changed-email clause is v1) | LNK-018 |
| LNT-020 | integration | **Given** a requested code **when** 5 wrong codes are entered then the right one **then** all fail with identical `OTP_INVALID` (invalidated); **given** a new code entered correctly **then** a 15-minute grant bound to this link is created, stored hashed, and does not work on another link or after the link's `expires_at`. | LNK-019 |
| LNT-021 | integration | **Given** a link whose expiry passes between code request and verify, and another revoked after a grant was issued **when** verify, resolve and submit are called **then** each returns `LINK_INVALID`. | LNK-020 |
| LNT-022 | integration | **Given** an outstanding code and a live grant **when** the contact's verified email changes **then** the code and grant are invalid on the next request. (amended 2026-12-01, founder-accepted; CUR-OQ-11: v1, with LNK-021) | LNK-021 |
| LNT-023 | integration | **Given** each registered purpose endpoint **when** its registration is checked and a request is sent with the token in the body, query or `Authorization` **then** only the `Authorization` form is accepted; an endpoint without a declared purpose or consume flag fails CI; the organization and resources used are the link's, whatever the body says. | LNK-022 |
| LNT-024 | integration | **Given** a table of failing requests, each failing exactly one check, and then several at once **when** submitted **then** the response matches the first failing check in the order rate limit → format → lookup → state → scope → OTP → validation → consume (a revoked link with an invalid payload returns `LINK_INVALID`, a link needing a code, with no grant and an invalid payload, returns `LINK_OTP_REQUIRED`). | LNK-023 |
| LNT-025 | integration | **Given** a link with `max_uses = 1` **when** two tabs (20 parallel requests) submit a consuming action with different `command_id`s **then** exactly one commits with its effects, the others get `LINK_INVALID`, `use_count = 1`, and the link is `used`; a later resolve shows the invalid page. | LNK-024 |
| LNT-026 | integration | **Given** a link with `max_uses = 1` **when** the purpose effect fails validation or a domain rule **then** the transaction rolls back, `use_count` stays 0, and the same link can submit a corrected payload. | LNK-025 |
| LNT-027 | integration | **Given** a committed consuming action **when** the same `command_id` and payload are retried **then** the stored result returns, `use_count` stays 1 and no duplicate effect exists; **given** the same `command_id` with a different payload **then** `IDEMPOTENCY_KEY_REUSED`. | LNK-026 |
| LNT-028 | integration | **Given** a `vendor_upload` link **when** `createUpload` is called repeatedly **then** `use_count` stays 0 and each call checks state; **when** `completeUpload` commits **then** `use_count = 1`; **when** the link is revoked **then** the next `createUpload` gives `LINK_INVALID`. (amended 2026-12-01, slice audit: v1.x, with LNK-027) | LNK-027 |
| LNT-029 | integration | **Given** any valid link **when** it is used to call a staff command, an approval, a money command, or a reservation command **then** each is rejected and none of those tables changes; **given** a committed link action **then** the new row has origin `link_request` and actor type `link` with the `link_ref`. | LNK-028 |
| LNT-030 | integration | **Given** a consuming link action commits **when** the notice outbox is read **then** one notice of an existing type is queued to the recipient's current verified email, with no free text from the submitter. | LNK-029 |
| LNT-031 | integration | **Given** an active link **when** an operations user revokes it **then** `revoked_at` and reason `manual` are set, its grants stop working on the next request, revoking again succeeds with no change, and a warehouse user gets `FORBIDDEN`. **Given** an owning spec closes the resource **then** its links are revoked with reason `resource_closed`. | LNK-030 |
| LNT-032 | e2e-web | **Given** a recipient has the page open with a half-filled form **when** staff revokes the link and the recipient submits **then** `LINK_INVALID`, the page moves to the neutral invalid page, and no request row, custody change or notice exists. | LNK-031 |
| LNT-033 | integration | **Given** every action in LNK-032 including denied staff attempts and failed OTPs **when** the audit log is read **then** one append-only entry exists per action with `link_ref` and actor, none contains the token, OTP or grant, rate-limit denials are counted per network, and `UPDATE`/`DELETE` on the log fails. | LNK-032 |
| LNT-034 | integration | **Given** a canary token **when** a full flow runs (shell GET, resolve, OTP, submit, errors, an unhandled exception) **then** the canary and the `Authorization`/`X-Link-Grant` values appear in none of: the app and access logs, error reports, traces, analytics events, page title, or queue payloads after send. | LNK-033 |
| LNT-035 | e2e-web | **Given** a link page that contains an outbound link and loads a canary-instrumented resource **when** the user follows it **then** the request carries no `Referer` header and no token; responses carry `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex` and the strict CSP; the page makes no third-party request; every outbound anchor has `rel="noreferrer noopener"`. | LNK-034 |
| LNT-036 | e2e-web | **Given** a link opened at `/l/<token>` **when** the page has loaded **then** the address bar and history entries show `/l` with no token, the token is in `sessionStorage` of that tab only (not `localStorage` or cookies or the DOM), a reload still shows the page, and a new tab with `/l` shows the invalid page. | LNK-035 |
| LNT-037 | integration | **Given** the limits in LNK-036 **when** one IP makes 21 failed lookups in 10 minutes, one token is resolved 31 times in a minute, and one link has 11 verify attempts in an hour **then** each gets `429 RATE_LIMITED` with `Retry-After`; a 429 from the IP limit is returned for valid and unknown tokens alike; **given** Valkey is down **then** link endpoints fail closed. | LNK-036 |
| LNT-038 | integration | **Given** two organizations **when** a link of A is used with B's resource IDs, or B's data is created after issue, or A's link row is read with B's `app.org_id` **then** `LINK_INVALID` or no rows, and the invalid page shows no organization name; the two-org isolation suite includes the link tables. | LNK-037 |
| LNT-039 | unit | **Given** a link with `expires_at` 18:29:59.999Z on 28 Oct (end of 28 Oct IST) **when** evaluated at 18:29:59Z and 18:30:00Z **then** it is `active` then `expired`; **given** the page and panel **then** both show 28 Oct in Asia/Kolkata and 29 Oct is never shown as the valid day; **given** the org timezone changes **then** `expires_at` does not move. | LNK-038, LNK-003 |
| LNT-040 | e2e-web | **Given** a recipient with 2 devices out, one other recipient with 1 device and one returned device **when** the device page loads **then** exactly the 2 devices show, each with model, serial last 4 only, due date in org time and accessories, and the full serial is absent from the payload. (amended 2026-12-01, slice audit: v1.x) | LNK-039 |
| LNT-041 | integration | **Given** the `recipientDevices` view model **when** its JSON is compared with the allowed-fields schema **then** no field outside the schema exists, and no price, deposit, other recipient, staff name, note, evidence, grade, AI finding or vendor field appears (schema snapshot test). (amended 2026-12-01, slice audit: v1.x) | LNK-040 |
| LNT-042 | e2e-web | **Given** a device with a pending handover acknowledgement, one without, and one with an open extension request **when** the page loads **then** "Acknowledge receipt" shows only on the first, "Request extension" is disabled with `lnk.action.alreadyRequested` on the third, and each enabled action opens the owning command's form. (amended 2026-12-01, slice audit: v1.x) | LNK-041 |
| LNT-043 | e2e-web | **Given** a recipient with an open extension request, a request closed 3 days ago, one closed 30 days ago, 7 closed requests on one device, and another recipient's request **when** the page loads **then** it shows the open one as "Extension requested, waiting for approval", the 3-day one, at most 5 per device, not the 30-day one, and not the other recipient's; no staff name or note is present. (amended 2026-12-01, slice audit: v1.x) | LNK-042 |
| LNT-044 | e2e-web | **Given** the device page in every state **when** the DOM is audited **then** there is no `textarea`, no text input, no "message", "comment", "reply" or "chat" control; free text exists only inside an owning spec's typed form. (amended 2026-12-01, slice audit: v1.x) | LNK-043 |
| LNT-045 | integration | **Given** a page open for a recipient **when** a device is returned and another issued as a replacement **then** the next resolve drops the first and shows the second; **given** no devices **then** the empty state shows `lnk.device.empty.title` and the organization name. (amended 2026-12-01, slice audit: v1.x) | LNK-044 |
| LNT-046 | integration | **Given** the link bundle build **when** CI measures it **then** the JavaScript is at most 150 KB gzipped, imports no sync, database or admin module, and renders exactly the four states (valid, OTP, invalid, done). | LNK-045 |
| LNT-047 | e2e-web | **Given** a rental with three links **when** operations opens the Links panel **then** purpose, `StateBadge`, recipient, code required, expiry in org time, uses, last opened and issuer show with no token fragment; Revoke appears only on `active` rows, opens `ConfirmDangerous` with the §6.5 text, and warehouse and technician do not see the panel. | LNK-046 |
| LNT-048 | e2e-web | **Given** the Issue dialog **when** the user issues a link **then** only valid purposes and verified contacts are offered, OTP is locked on where required, the replace note shows when an active link exists, the URL appears once with Share link, Copy link and Email it, and closing the dialog warns; reopening the panel shows no URL. **Amended 2026-10-30, design:** the Share link button and the scope line are present (LNT-057). | LNK-047, LNK-008 |
| LNT-049 | a11y | **Given** LNK-S01..S04 at 360, 414 and 480 px and at 200% text **when** axe runs and a keyboard walks every action **then** there are no violations, no horizontal scroll, targets are at least 44 px for primary actions, focus lands on the `h1` at each state change, OTP autofill is offered, and state is never shown by colour alone. | LNK-048 |
| LNT-050 | e2e-web | **Given** a link page **when** the connection drops and an action is tapped **then** "No connection" with retry shows, the action is disabled with the reason, nothing is queued, and no automatic retry fires on reconnect. | LNK-049 |
| LNT-051 | e2e-web | **Given** a first-time recipient with an OTP link and a valid contact **when** they open the link, enter the emailed code, open the page and request an extension **then** the flow completes in 3 screens (code, page, done) and the staff panel then shows 1 use. (amended 2026-12-01, slice audit: v1.x, needs the extension request flow; in v1, LNT-014, LNT-020, LNT-025 and LNT-046 cover these requirements) | LNK-014, LNK-019, LNK-024, LNK-045 |
| LNT-052 | e2e-web | **Given** the `conversation` purpose is not built (IP gate not passed) or a link with any other purpose **when** the DOM is audited **then** LNT-044 holds with no exception. **Given** a `conversation` link inside rental-messaging **then** exactly one message field exists, addressed to the one subject's staff, and the audit finds no other free-text control. | LNK-043 |
| LNT-053 | integration | **Given** the link bundle build **when** CI lists the loaded copy namespaces **then** they are exactly `lnk.`, `exn.link.`, `shl.link.` and `common.` (plus any listed purpose namespaces), no staff `exn.` key is present, and the bundle stays at or under 150 KB gzipped. **And** the opt-out purpose is named `preference.optOut` in every table. (amended 2026-12-01, slice audit: the `exn.link.` namespace is v1.x; in v1 the list is `lnk.`, `shl.link.` and `common.` plus any listed purpose namespaces) | LNK-050, LNK-045 |
| LNT-054 | e2e-web | **Given** a `vendor_assignment` link and a `recipient_device_page` link of an org with referral code `K7Q2` **when** each page renders **then** the footer badge is a plain `<a>` to `https://<site>/?ref=K7Q2` with `rel="noreferrer noopener"`, no script, image or other parameter is added, and the DOM and request log hold no token, link id or org id in the badge; **given** an org with no referral code **then** the target is `https://<site>/`. (Wave 7) (amended 2026-12-01, slice audit: both purposes are v1.x; in v1 the same assertions run on a `handover_ack` page) | LNK-051, LNK-034 |
| LNT-055 | integration | **Given** an org with `badge_removal` (v1.x) **when** a `recipient_device_page`, an `issue_report` and a `vendor_upload` page render **then** the badge is hidden on the first two and shown on the vendor page; **when** the feature ends **then** the next render shows it again on all three. *(v1.x)* | LNK-052 |
| LNT-056 | integration | **Given** links revoked 29 and 31 days ago, a link expired 31 days ago, and link OTP codes expired 2 days and 2 hours ago **when** `retention.run` runs **then** the token hashes of the 31-day links are deleted with their metadata kept, the 29-day hash stays, the 2-day OTP code is deleted and the 2-hour one stays; opening a deleted-hash token shows the same neutral invalid page as an unknown token. (Wave 7) | LNK-053, LNK-031 |
| LNT-057 | e2e-web | **Given** an issued `handover_ack` link and a recipient with a verified email **when** the staff user taps Share link **then** the share sheet opens with the URL and no message field, the line "Works once, until {date}. Share it only with {name}." shows, Copy link and Email it still work, no outbound message to any messenger or contact list read is made, no reply endpoint exists, nothing is stored about the share target, and the audit log has no share event; **given** a recipient with no verified email **then** issue is still refused with `CONTACT_UNVERIFIED`; **given** `max_uses` above 1 **then** the line reads "Until {date}. Share it only with {name}.". (2026-10-30, design) | LNK-054, LNK-005, LNK-047 |
| LNT-058 | integration | **Given** a shared `handover_ack` link opened by a third person and a link without OTP that has more than one use, opened from three networks **when** each is resolved and submitted **then** LNK-015 and LNK-016 apply unchanged (only that scope; an OTP is required for the next consuming action), a second use is refused with `LINK_INVALID`, and a revoked link is invalid whoever holds it. (2026-10-30, design) | LNK-054, LNK-015, LNK-016, LNK-024 |
| LNT-059 | e2e-mobile | **Given** the field handover **when** staff issue the link while online and then go offline **then** the share sheet is the Android sheet with the same scope line, issuing offline is disabled with "Needs connection", and an already issued link can still be shared or copied. (2026-10-30, design) | LNK-054 |
| LNT-060 | e2e-web | **Given** a recipient with a preferred language of Hindi, one with none in an organization whose default is English, and the `LocaleSwitcher` **when** each opens a link **then** the first page shows Hindi, the second English, switching language keeps the token flow and shows nothing before `link.resolve`, the invalid page is neutral in both languages and names no organization, and the OTP email uses the page language. (2026-10-30, design) | LNK-055, LNK-012, LNK-017 |
| LNT-061 | visual | **Given** LNK-S01…S04 in `en-IN` and `hi-IN` at 360, 414 and 480 px with a 1.6 line height and 200% text **when** snapshots are taken **then** nothing clips or overlaps, the switcher stays in the header, and the link bundle with one locale loaded stays within 150 KB gzipped (LNT-053). (2026-10-30, design) | LNK-055, LNK-048, LNK-045, LNK-050 |
## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| LNK-OQ-01 | Strip the token from the address bar after load (LNK-035)? It protects shoulder-surfing and screenshots, but a "bookmark" or a copy from the address bar then no longer works. | Yes: `replaceState` to `/l`, token kept in tab `sessionStorage` | |
| LNK-OQ-02 | Should the recipient device page always require an OTP, and for how long is its link valid? | `requires_otp` always on; default expiry 7 days; unlimited uses | |
| LNK-OQ-03 | May `warehouse` issue an acknowledgement link for their own handover (they are at the customer's door)? | No in P0 (matches Appendix A); on-device signature is the fallback | |
| LNK-OQ-04 | Forwarding-signal threshold (LNK-016) | 3 distinct client networks within 24 hours | |
| LNK-OQ-05 | How long do closed requests stay visible on the recipient page? | 14 days, at most 5 per device | |
| LNK-OQ-06 | Masking of the email on the code step | First character of the local part and of the domain, rest hidden: `a•••@•••.in` | |
| LNK-OQ-07 | A brand-new customer has no verified email at handover, so no link can be issued (LNK-005). Is that acceptable? | Yes: use the on-device signature. How contacts become verified is a customers question (CUR) | |
| LNK-OQ-08 | Revoke a contact's non-OTP links when their verified email changes? | No: OTP and grants follow the new contact (LNK-018, LNK-021); non-OTP links expose purpose-limited data only | |
| LNK-OQ-09 | Which spec owns `return.request` (typed COLLECT/RETURN request, origin `link_request`)? | `rental-golden-path` (GP-084; it creates a COLLECT/RETURN proposal; v1.x link). Registered in commands-and-sync §5.1 | Decided (founder, 2026-12-01). Closed |
| LNK-OQ-10 | Keep the token encrypted in the outbox until sent (LNK-009), or send "Email it" in the issue request path to avoid storing it at all? | Encrypted then redacted; avoids sending email on the request path (ADR-0010) | |
| LNK-OQ-11 | Maximum link lifetime | 30 days | |
| LNK-OQ-12 | (added 2026-12-01, slice audit) Does v1 ship the OTP step-up (LNK-014, LNK-017…020, LNK-S02)? `handover_ack` has OTP minimum "no" (Appendix A.2), so the v1 acknowledgement works without it, and launch-scope §7.1 does not say. | Keep it in v1 (tags unchanged). It reuses the email-OTP path that workspace-and-team sign-in already builds for v1; it lets the issuer require a code on an acknowledgement (GP-074 "OTP step-up where required"); and it is the step-up that LNK-016 needs on the v1 `preference_opt_out` link (many uses, no OTP). If the founder cuts it, LNK-014 and LNK-017…020 move to v1.x, "Ask for a code" is locked off in v1, and LNK-016 moves too (the opt-out link then has no step-up; acceptable, because opting out only changes that contact's own notices). | Decided (founder, 2026-12-01): proposed default |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.2. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| LNK-OQ-01 | Decided 2026-12-18 (founder: all defaults accepted): Keep: `replaceState` to `/l`, token kept in tab `sessionStorage` | Keeps the token out of screenshots and history; single-purpose links gain little from bookmarks |
| LNK-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): Keep: device page always asks for a code; 7-day expiry; unlimited uses (v1.x page) | That page shows more data than an acknowledgement, so it needs the step-up |
| LNK-OQ-03 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no; warehouse uses the on-device signature | Matches Appendix A; issuing a link is an online command with customer data |
| LNK-OQ-04 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 3 distinct client networks within 24 hours | Catches a forward without flagging a normal Wi-Fi to mobile switch |
| LNK-OQ-05 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 14 days, at most 5 per device (v1.x page) | Enough to see a recent request without becoming a history feed |
| LNK-OQ-06 | Decided 2026-12-18 (founder: all defaults accepted): Keep: `a•••@•••.in` | Shows enough to recognise the address, not enough to harvest it |
| LNK-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Keep: yes, a brand-new customer uses the on-device signature | First-contact verification can lag the first delivery; the signature is equal evidence (GP-047) |
| LNK-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no revoke of non-OTP links on an email change | Grants follow the new contact (LNK-018, LNK-021); non-OTP links show purpose-limited data only |
| LNK-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: encrypted in the outbox, redacted after send | ADR-0010: no email on the request path. Reuse the same pattern to close the raw invite token item (NTF-016) |
| LNK-OQ-11 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 30 days maximum | Long enough for a slow customer, short enough that old links die |

## 9. Traceability

All 55 requirements (LNK-001…055) are proven by at least one test (LNT-001…061; the Wave 7 LNK-051…053 by LNT-054…056; design changes 2026-10-30: LNK-054 by LNT-057, LNT-058 and LNT-059, LNK-055 by LNT-060 and LNT-061, the amended LNK-047, LNK-048 and LNK-050 by LNT-048, LNT-049, LNT-061); LNK-043 is now also proven by LNT-052 and LNK-050 by LNT-053. Every test proves at least one requirement. Every screen (LNK-S01…S07) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. §5.2 scenario #11 (link forwarded to a third party) is proven by LNT-015, LNT-016, LNT-017 and LNT-021, with vendor- and golden-path-specific effects tested in their own specs.

## Appendix A: Link permission defaults and purpose catalog

### A.1 Permission defaults

These are the defaults for the workspace-and-team matrix ([Appendix A.6](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix)). The integrator merges them there. `link.read` is new.

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `link.issue` | yes | yes | no (LNK-OQ-03) | no | secure-links |
| `link.revoke` | yes | yes | no | no | secure-links |
| `link.read` | yes | yes | no | no | secure-links |

`link.resolve`, `link.otp.request` and `link.otp.verify` are authorized by the link token, not by roles.

### A.2 Purpose catalog (defaults and limits)

Owning specs may choose values within the limits. `OTP min` is the lowest allowed `requires_otp` (LNK-007). Expiry is capped at 30 days (LNK-003). The Slice column was added 2026-12-01 (slice audit, launch-scope §7.1); the owner spec's own tag decides when its purpose ships. The `conversation` purpose (rental-messaging) is IP-gated (H-23) and is not in this catalog.

| `link.purpose` | Scope (one of) | Operations | Default expiry | Default `max_uses` | `OTP min` | Owner spec | Slice |
|---|---|---|---|---|---|---|---|
| `handover_ack` | one handover | acknowledge | 72 h (GP-OQ-01) | 1 | no | rental-golden-path | v1 |
| `recipient_device_page` | one recipient's current custody | view; report problem; request extension; request return/collection; acknowledge | 7 days | unlimited | **yes** | secure-links (page), purposes elsewhere | v1.x |
| `issue_report` | one report (recipient link) or one report status (reporter link) | submit report; view status | 7 days | 1 for submit; unlimited for reporter status | no for recipient; **yes** for reporter (LNK-006) | service-and-replacement | v1.x |
| `extension_request` | one rental line | request extension | 7 days | 1 | **yes** | extensions | v1.x |
| `vendor_assignment` | one assignment | accept; decline; update promise; report done | 14 days | unlimited | **yes** | vendors | v1.x |
| `vendor_upload` | one action | upload evidence within EVD limits | 72 h | 1 (on `completeUpload`) | no | evidence-video-ai | v1.x |
| `preference_opt_out` | one contact preference | opt out of one notice type | 90 days | unlimited | no | notifications | v1 (NTF-035) |
