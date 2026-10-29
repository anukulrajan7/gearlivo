# Scheduled reminders, notice branding and approved channels — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/reminders-and-channels.md)
- **PRD IDs owned:** VND-06 (P1), COM-05 (P1), COM-06 (P1), COM-07 (P1), AI-08 (P1), per [COVERAGE.md](../COVERAGE.md). COM-08 belongs to [rental-messaging](../rental-messaging/spec.md) and AI-07 to [ai-voice-receptionist](../ai-voice-receptionist/spec.md); neither is owned here.
- **Reserved prefix:** `RCH-` (requirements, when promoted) · key rules `RCH-K`
- **Non-overlap verdict:** **RESHAPE** (H-16).
  - **COM-06** becomes **branding fields only**. There is no template editor.
  - **COM-07** is **outbound transactional only**, and only after consent and DLT/template registration.
  - **Reminders** are fixed types with timing and throttle, not a campaign or rules tool.
  - **AI-08** drafts are **approved by a human** before anything is sent.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

The operator wants the right person told at the right time without typing it: the customer before a return is due, the recipient before a pickup, the customer before an invoice falls due, and the vendor when a promised repair date has passed. The operator also wants it to arrive on the channel people read (WhatsApp in India), under the business's own name, and wants to see the history.

**Evidence that would show the need:**
- manual retries and escalations in the P0 delivery log (COM-04) caused by "customer did not see the email";
- email open and delivery rates on `return_due_soon` and `return_overdue` versus on-time return rates;
- overdue vendor jobs where the only follow-up is a phone call the operator makes by hand;
- pilot owners asking for WhatsApp, or sending their own WhatsApp after each system email.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Scheduled reminders (COM-05):** fixed reminder types for pickup/delivery appointment, invoice due, vendor promise overdue, and configurable timing and repeat for the existing return-due and return-overdue notices | A "create any reminder" feature, personal reminders, staff to-dos → banned ([guardrails §2.1](../../product/scope-and-guardrails.md#21-banned-never-build-even-small)) |
| **Vendor reminders and follow-up history (VND-06):** reminders to a vendor when a promised date passes, with a per-assignment history of what was sent | Vendor replies by message → the vendor answers through the vendor link (`vendor.updatePromise`), not by free text |
| **Branding fields (COM-06, reshaped):** display name, logo, footer address, support phone, sender contact, signature line, per-locale display name, and a preview in each locale | Editing notice wording, a template editor, variables, merge fields, marketing content → **not built**. Wording is code-defined and human-translated |
| **Approved channels (COM-07, reshaped):** WhatsApp (approved templates) and SMS (DLT-registered) as extra channels for the fixed notice types, outbound transactional only | Two-way status sync and conversations → [rental-messaging](../rental-messaging/spec.md) (COM-08, IP-gated). Promotional or marketing messages → not built |
| **AI drafts (AI-08):** AI proposes the filled-in notice (which type, which recipient, which locale, an optional short note) and a human approves | AI phone calls → [ai-voice-receptionist](../ai-voice-receptionist/spec.md) (AI-07). Autonomous sending → forbidden (PRD §6.3) |
| Consent capture, quiet hours, throttling, suppression, delivery log extension | Contact preference editing itself → [customers](../customers/spec.md) (CUS-03) and [notifications](../notifications/spec.md) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| RCH-K01 | **Fixed, code-defined reminder types.** Each has a trigger date (a field already on a rental, invoice or vendor assignment), a bounded offset, a time of day, a maximum count and a minimum gap. The owner can switch a type on or off and change its timing within bounds. There are no free-form types. New types arrive by a spec change. |
| RCH-K02 | **Idempotent jobs.** Each send is keyed by (reminder type, subject record, schedule slot, recipient, channel). A duplicate job execution, a restart or a clock change creates at most one send (COM-05, PRD §5.1 #7). |
| RCH-K03 | **Throttle and stop rules.** A reminder stops as soon as the condition is gone (returned, paid, vendor updated the promise or completed). It never exceeds the type's maximum count or minimum gap, and an org-wide daily cap per recipient applies. |
| RCH-K04 | **Outbound only.** Inbound messages are not read, parsed or classified here. Only delivery receipts and opt-out signals from providers are processed. Any inbound WhatsApp or SMS message gets one fixed automatic answer, "This number sends notices only" plus the org's support phone, because WhatsApp policy asks for a clear path to a human. Nothing else from the message is stored beyond opt-out keywords. Conversations belong to [rental-messaging](../rental-messaging/spec.md) behind the IP gate. |
| RCH-K05 | **Consent before activation, per channel and per contact.** WhatsApp and SMS need recorded consent (contact, channel, time, source, locale, wording version) before the first send, and the time of any revocation is stored, and cannot be turned on for an org until its sender setup is complete (RCH-K06). Email remains the default channel (CUS-03 verified contacts). |
| RCH-K06 | **Compliant sender before activation (COM-07).** For SMS, the org's entity, sender header and every content template are registered under the DLT/TRAI rules. For WhatsApp, the business account is verified and each template is approved for each locale. A channel shows as "needs setup" with the exact missing step until all are done. The owner explicitly activates. The SMS category and header suffix are recorded per notice type; which category applies is a legal call (RCH-OQ-09). |
| RCH-K07 | **Transactional only.** A notice states a fact about the recipient's own rental, action or invoice. It contains no offers, no upsell, no review requests. Anything promotional is out of scope. |
| RCH-K08 | **Only verified contacts and honoured opt-outs.** Sends use verified contact methods (CUS-03) and the contact's preferences. Opt-outs from a link or from a provider signal are applied at send time, and a suppressed notice is logged with its reason (NTF-036). Mandatory types (`otp` and similar) are never opted out. |
| RCH-K09 | **Quiet hours for WhatsApp and SMS.** The reserved `quiet_hours` field (NTF-038) is used. Default window is 09:00 to 20:00 in the recipient's timezone (org timezone as fallback). This is a product courtesy default, not a regulatory window; no source for a legal send-time window has been found. A held send moves to the next window, never silently dropped. Email has no quiet hours. |
| RCH-K10 | **Branding is data, not content.** A branding change applies to notices sent after it, never to those already sent. Sender contact addresses cannot be on a domain Gearlivo receives mail for (NTF-040). Logos pass type, size and contrast checks. |
| RCH-K11 | **Human approval for AI drafts (AI-08).** A draft is shown to staff with the filled variables and source record. It is sent only after an authorised human approves it (`ai.proposal.status` values `accepted` or `edited_and_accepted`). AI cannot send, cannot add a promise of a date, price or replacement, and cannot contact a person without scope and consent (PRD §6.3). |
| RCH-K12 | **Facts come from records, not from AI.** Dates, amounts, serials, names and addresses in a notice are slot-filled from the record and never typed by the model. An AI-written optional note is short, has no facts of its own, and is checked against a banned-promise list before display. |
| RCH-K13 | **Everything is logged.** Each attempt appears in the communications log linked to the rental, action or vendor assignment (COM-03), with channel, locale, template version, status, approver (for AI drafts) and provider ID. Retry and escalation rules follow COM-04. |
| RCH-K14 | **No reminders to staff.** Staff attention goes through Home exceptions and the action list. The system does not send personal reminders to staff in this outline. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [notifications](../notifications/spec.md) (outbox, delivery log, channel adapter, preferences, sender identity NTF-039/040, `quiet_hours` field), [customers](../customers/spec.md) (verified contacts, preferences), [vendors](../vendors/spec.md) (promised date, assignment, vendor link, vendor contact), [rental-finance](../rental-finance/spec.md) (invoice due dates), [rental-golden-path](../rental-golden-path/spec.md) (end dates, overdue), [secure-links](../secure-links/spec.md) (`preference_opt_out`, vendor links), [ai-intake](../ai-intake/spec.md) (proposal pipeline, ADR-0017), [commands-and-sync](../commands-and-sync/spec.md), [workspace-and-team](../workspace-and-team/spec.md). Pickup windows come from [courier-and-bulk-handover](../courier-and-bulk-handover/spec.md).
- **ADRs:** [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md), [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md), [0017 AI intake orchestration](../../architecture/adr/0017-ai-intake-orchestration.md), [0018 multilingual AI speech and text](../../architecture/adr/0018-multilingual-ai-speech-and-text.md), [0014 AI condition comparison](../../architecture/adr/0014-ai-condition-comparison.md) (only for the same human-review pattern).
- **External:**
  - **DLT/TRAI** registration for SMS: entity, sender header, content templates, consent registry.
  - **WhatsApp Business** account verification, and Meta approval of one template per notice type per locale (up to 7 locales).
  - A messaging provider selected through a spike, with cost per message.
  - Legal review of consent wording and of what counts as "transactional" (PRD §6.2 notes the treatment depends on context).

## 5. Non-overlap

This is the most important section of this outline. Reminders and channels are where an email product, a campaign tool or a chat inbox can grow in "just one more setting" steps.

| Drift risk | Reshape, or why it's parked |
|---|---|
| COM-06 **template editor** (rich text, variables, merge fields, drafts of notices) | **Reshaped to branding only.** Wording is code-defined, human-translated and versioned by the product. The owner edits identity fields (RCH-K10) and sees a preview. Not an email-template product feature ([guardrails §2.1](../../product/scope-and-guardrails.md#21-banned-never-build-even-small)). |
| COM-07 grows into an **email or messaging platform** (inbox, threads, shared mailbox, assignment) | **Reshaped to outbound transactional only.** Inbound is not read (RCH-K04). WhatsApp inbound free text, if ever wanted, is [rental-messaging](../rental-messaging/spec.md), bound to a rental, IP-gated. |
| Reminders turn into **to-dos, campaigns or automation rules** ("remind anyone about anything", "if X then send Y") | Fixed types with a trigger date already on a record (RCH-K01). No custom triggers, no audience lists, no scheduling of arbitrary text. |
| Vendor follow-up becomes **vendor chat** | One-way reminder with the vendor link. The vendor answers by changing the promised date or completing the job on the link. History is the log of sends (VND-06). |
| AI drafts become **autonomous messaging** or promise dates | Human approval each time (RCH-K11). Facts come from records (RCH-K12). Policy-based standing approval is not allowed in P1. |
| WhatsApp used for **marketing or reactivation** | Forbidden by RCH-K07. Meta and TRAI classify those differently; the product does not offer them. |
| Reminders go out **without consent or registration** | Activation gate (RCH-K05, K06). The channel stays visibly off until every item is complete. |
| Over-sending annoys customers and risks sender reputation | Stop rules, caps and quiet hours (RCH-K03, K09). |
| **Staff reminders** become a personal task list | Not built (RCH-K14). |
| Reminder timing per customer becomes **per-customer rule builder** | Org-level timing only. Per-contact preferences are on/off by type (NTF-033). |

## 6. UI sketch

Prototype: `reminders` (Scheduled reminders). Web admin only for settings; mobile shows read-only history on rentals, actions and vendor assignments (as in notifications).

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| RCH-S01 Scheduled reminders | Settings → Notices → `/settings/reminders` | `DataTable` (rows per type: timing, count, status), `StateBadge`, `DisabledReason`, `ConfirmDangerous` (turn on or off) |
| RCH-S02 Reminder type detail | Settings → Notices → type | `DetailLayout`, `OrgDate`, preview card per locale, `DisabledReason` |
| RCH-S03 Channels and setup checklist (includes a health check for an SMS header left unused, RCH-OQ-10) | Settings → Notices → Channels | `DataTable`, `StateBadge` (needs setup, active), `DisabledReason`, `ApprovalBanner` (activation) |
| RCH-S04 Consent log | Customer detail → Contacts | `DataTable`, `StatusChip` |
| RCH-S05 Branding | Settings → Business contact (extends the P0 sender identity form) | `DetailLayout`, preview per locale, `ErrorState` for failed checks |
| RCH-S06 AI draft for approval | Rental, invoice or vendor assignment page; Home exception list | `AISuggestionPanel`, `AIProposalCard`, `PrimaryActionBar` (Approve, Edit, Reject) |
| RCH-S07 Follow-up history | Vendor assignment detail | `ActionTimeline` (event log, no input box), `StateBadge` |
| RCH-S08 Delivery log (extended) | Notices → Delivery log (P0 screen, new columns channel and reminder type) | `DataTable`, `StatusChip`, retry button per COM-04 |

### 6.1 Languages (H-24)

- Every notice is sent in the **recipient's preferred language**, using the human-reviewed template for that locale. Falling back to English is allowed only when the locale template is missing, and it is logged and shown to the owner ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)).
- WhatsApp needs one approved template per type per locale, so the channel checklist shows per-locale approval status (7 × types). A locale without approval sends by email instead.
- SMS templates registered with DLT include the locale text exactly. Unicode SMS length and Indic script cost are shown in the channel setup.
- Branding display name can have a per-locale variant. The preview shows every locale, including long Indic text at 40% expansion.
- AI drafts: the staff member reads the draft and a summary in **their** language, while the recipient version is in the **recipient's** language. Both come from the same record facts. The approver sees both. The original is always kept. Dates, amounts and serials use Latin digits in every language.
- Numbers, serials and amounts are slot-filled and never translated.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| RCH-OQ-01 | How are STOP messages on WhatsApp or SMS handled if inbound is not read? | The provider's opt-out keyword handling is switched on and its signal is mapped to the contact's opt-out. No other inbound content is stored. Any other inbound message gets the fixed "notices only" answer with the support phone (RCH-K04). Confirm with the provider during the spike. |
| RCH-OQ-02 | Do vendors have notice preferences? | Yes, per vendor contact: on or off for `vendor_promise_overdue`. Default on, since the reminder relates to an active assignment. |
| RCH-OQ-03 | New `notice.type` values? | Proposed: `pickup_reminder`, `invoice_due`, `vendor_promise_overdue`, `appointment_confirmed`. For the integrator's vocabulary on promotion. |
| RCH-OQ-04 | Is the logo in COM-06 included? | Yes, one image, in notices that support it, with alt text and size limits. |
| RCH-OQ-05 | Default maximum counts and gaps? | Return due soon: 1. Return overdue: daily at 09:00, maximum 3 (as in the prototype). Invoice due: 1, plus 1 after due. Vendor promise overdue: 1 day after, then every 2 days, maximum 3. |
| RCH-OQ-06 | Which provider for WhatsApp and SMS? | Open. A spike compares price, DLT support, template tooling and delivery receipts. |
| RCH-OQ-07 | May an optional AI note be added to WhatsApp templates? | No. WhatsApp text is the approved template only. The note exists only on email. |
| RCH-OQ-08 | Who may approve AI drafts? | Owner and operations. Warehouse and technician cannot. |
| RCH-OQ-09 | Which TRAI category applies to each notice type: Service (header suffix "-S") or Transactional ("-T")? A return-due reminder does not fit "within thirty minutes of a customer action"; a type sent right after a booking (`appointment_confirmed`) might. | Working assumption: register Service for most types. Verify with legal before promotion; the 2025 amendment was read, later amendments were not |
| RCH-OQ-10 | After a customer revokes consent, is re-capture blocked for 90 days for DLT-registered consent, and is an SMS header deactivated after 90 days unused? | Verify with legal and the provider before promotion. Working assumption: block re-capture for 90 days after revocation, and add a "header unused" health check to the channel checklist (RCH-S03) |

## 8. Promotion criteria

- P0 notices are live for at least a quarter, and at least 5 orgs show repeat manual retries or manual WhatsApp follow-ups.
- At least 3 orgs ask for WhatsApp, and the sender, consent and DLT setup have been done once end to end with a pilot org.
- Legal review of consent wording and the transactional definition is complete.
- A provider spike (RCH-OQ-06) is done and costs fit the plan.
- Founder re-confirms the RESHAPE verdicts in §5, in particular that no template editor and no inbound reading are added.
