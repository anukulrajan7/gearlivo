# Research: reminders, notice branding and approved channels

- **Spec:** [reminders-and-channels](../specs/reminders-and-channels/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **RESHAPE.** Scheduled reminders, a branding form, WhatsApp and SMS, and AI drafts are exactly the features that grow into a campaign tool, a template editor or a chat inbox, which is email and messaging software. The outline keeps fixed code-defined reminder types with a trigger date already on a record, branding fields only (no wording editor), outbound transactional only, and a human approving every AI draft. Research agrees. It finds one conflict between "inbound is never read" and WhatsApp's own policy (finding 5), and it makes the regulatory basis for SMS more precise. No employer material was read or used.

## Job to be done

The operator wants the right person told at the right time without typing: the customer before a return is due, the recipient before a pickup, the customer before an invoice falls due, and the vendor when a promised repair date has passed. It should arrive on the channel people read (WhatsApp), under the business's own name, with a history (PRD COM-05, COM-06, COM-07, VND-06, AI-08).

## Public sources consulted

| Source | Used for |
|---|---|
| TRAI, Telecom Commercial Communications Customer Preference (Second Amendment) Regulations 2025, gazette dated 12 February 2025 (trai.gov.in), amending the 2018 regulations | Definitions of Promotional, Service and Transactional messages, consent, header suffixes, consent re-acquisition. Read from the gazette text. Later amendments are unverified |
| TRAI "Advice to Senders" page | The steps: register as a Principal Entity, register a header (alphanumeric, up to 11 characters), register content templates, register consent through a consent template |
| WhatsApp Business Messaging Policy (whatsappbusiness.com/policy) | Opt-in is required, opt-outs must be honoured, businesses start conversations only with approved templates, and "any automation must offer clear escalation paths to a human agent" |
| Meta developer docs, "Template fundamentals" | Template categories (authentication, marketing, utility), automatic review that can take up to 24 hours, only APPROVED templates can be sent, one language per template, no translation by Meta, and each language counts as its own template toward the limit |
| Meta developer docs, "Pricing" | Per-message pricing since 1 July 2025 by category (marketing, utility, authentication, service). Marketing rates in India rose on 1 January 2026. From 1 October 2026, service messages beyond a free tier and utility messages sent inside an open window are charged. India's per-message rates are not on that page |
| Digital Personal Data Protection Act 2023, text on dpdpa.in (chapter 2) | Section 5 notice, section 6 consent: free, specific, informed, unconditional, unambiguous, a clear affirmative action, withdrawal as easy as giving, and the burden of proof sits with the sender. Notices in English or a scheduled language |
| Notifications research note (Resend webhooks, RFC 8058) | The delivery log, outbox and unsubscribe design this spec extends |
| PRD §2.4 competitors, public positioning only; PRD §4.10, §6.2, §6.3; scope-and-guardrails §2 and §5 | Contrast and limits. We found no competitor page on WhatsApp reminders and make no claim about them |

## Findings that shaped the spec

1. **A return-due reminder is not "transactional" under TRAI.** The 2025 text defines a Transactional message as one sent "within thirty minutes" of a customer-initiated transaction (OTPs, confirmations, refunds). A reminder days before a return does not fit. It fits a **Service** message, defined to include "information regarding delivery of goods or services" and warranty or safety notices, which "do not require Explicit Consent" under limb (i). Limb (ii), facilitating or completing a commercial transaction, does need explicit consent that lasts seven days. So the classification of each reminder type is a legal call, and the outline already asks for that review (RCH-K06, §4 External).
2. **Mixing promotion turns a notice into a promotional message.** The gazette says promotional content mixed into a Transactional or Service message makes the whole message Promotional. That is a hard reason for RCH-K07 (no offers, no upsell, no review requests) and for RCH-OQ-07 (no free-text note on SMS or WhatsApp).
3. **Headers carry the category.** SMS headers are suffixed "-P", "-S", "-T" or "-G" for Promotional, Service, Transactional and Government. We would register as Service ("-S") for most types. An unused header is deactivated after ninety days, so a quiet org needs a reactivation step in the channel checklist.
4. **Consent has a 90-day rule.** After a customer revokes consent, the sender may re-acquire it only after ninety days. The consent log (RCH-S04) must keep revoke time and block re-capture inside that window for DLT-registered consent. Under the DPDP Act the sender must also be able to prove notice and consent, so the log stores wording version, locale, time and source (RCH-K05).
5. **WhatsApp wants a human path, and the outline reads no inbound.** The WhatsApp policy says automation must offer a clear escalation path to a human. RCH-K04 says inbound messages are not read. A customer will reply to a reminder ("I returned it yesterday"). Ignoring it risks blocks and reports, which limit sending volume. A fixed, non-reading answer is needed: a template line "This number sends notices only. Contact <support phone>", which also makes RCH-OQ-01 (STOP handling) concrete. Free replies inside the 24-hour window are allowed, but fixed text still avoids a chat.
6. **Template count is 7 locales times types.** Meta treats each language as a separate template and does not translate. With 4 new notice types plus the existing return types, that is dozens of approvals. The channel checklist per locale (RCH-S03) and "no approval means email" (outline §6.1) are the right design.
7. **Category matters for cost and policy.** Marketing templates cost more in India since 1 January 2026, and Meta may classify a reminder as marketing if it reads as promotion. Utility is the right target, and the wording must stay factual. Cost per message is a promotion input (RCH-OQ-06). The India rate card was not on the pricing page, so the figures are unverified.
8. **Quiet hours of 09:00 to 20:00 are our default, not a rule.** We found no TRAI text for it in the gazette we read. It is a sensible courtesy default (RCH-K09), but must not be described as a legal requirement.
9. **AI drafts: only the human gate and slot-filling are defensible.** With facts slot-filled from records (RCH-K12) and a human approving, an AI draft has no more legal weight than a person writing it.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| COM-06 template editor with rich text and merge fields | Branding fields only. Wording is code-defined and human-translated | RCH-K10 |
| COM-07 inbox, threads or shared mailbox | Outbound transactional only. Inbound not read | RCH-K04 |
| "Remind anyone about anything" and if-then rules | Fixed reminder types with a trigger date already on a record | RCH-K01 |
| Vendor follow-up as vendor chat | One-way reminder with the vendor link. Answer by changing the promised date | VND-06 |
| AI sends messages or promises dates | Human approval each time. Facts from records. No standing approval | RCH-K11, K12 |
| WhatsApp for marketing or reactivation | Forbidden | RCH-K07 |
| Personal reminders for staff | Not built | RCH-K14 |

## Open points carried into the spec

RCH-OQ-01 (STOP handling), RCH-OQ-05 (default counts), RCH-OQ-06 (provider spike). Unverified: whether the 2025 amendment has been amended again, India's per-message Meta rates, the template limit number, and whether TRAI sets any send-time window for SMS.

## Proposed changes for the integrator

1. **RCH-K04 and RCH-OQ-01.** Add a fixed auto-reply for inbound WhatsApp or SMS: "This number sends notices only" plus support contact, never read or stored beyond opt-out keywords and delivery receipts. Needed for the WhatsApp human-escalation policy.
2. **RCH-K06 and §4 External.** Name the SMS category per notice type (Service, header suffix "-S") and state that a type with a "within thirty minutes" trigger (for example `appointment_confirmed` right after booking) could be Transactional. Legal review decides.
3. **RCH-K05.** Add: consent revocation time is stored, and re-capture inside ninety days is blocked for DLT-registered consent. Add the DPDP proof fields (notice version, locale, source).
4. **RCH-K09.** Reword as a product default, not a regulatory window, until a source is found.
5. **RCH-S03.** Add "header unused for ninety days" to the channel health checks.
