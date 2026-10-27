# Research: rental messaging

- **Spec:** [rental-messaging](../specs/rental-messaging/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE → CLEAR by founder decision H-23, IP-gated.** Two-way messaging is the one feature in this repo that sits squarely in the employer's product category (messaging software). It was PARKED-DROP (H-16) and was un-parked by the founder on 2026-10-28. "CLEAR" here means *allowed by founder decision, and shaped as narrowly as the decision allows*. It does **not** mean the overlap risk is gone. No code may be written until the employment/IP agreement check passes.

## Job to be done

A B2B IT-rental coordinator gets a message such as "my laptop isn't charging, send a replacement by tomorrow" from a customer's employee, often in Telugu, Hindi or code-mixed text, on WhatsApp. Today it lands on a personal phone. Nobody else can see what was promised, the message is not tied to the rental or the serial number, and the history leaves with the staff member (PRD §2.2 market entry, §4.9 COM-08, §5.2 #11 on forwarded links).

They need the conversation to live **on the rental**, with the customer's own words kept, an understandable translation, a safe way to answer in the customer's language, and an AI that helps to *propose* a REPLACE action without ever doing it.

## Public sources consulted

Sources are public documents only. No employer material was read. The facts below come from the author's knowledge of these documents and were **not re-fetched in this session**. Every platform rule marked "re-verify" must be checked against the live page when the WhatsApp ADR is written, because Meta changes categories, windows and pricing often.

| Source | Used for |
|---|---|
| Meta, WhatsApp Business Platform documentation (Cloud API): "Messages", "Conversation / customer service window", "Message templates", "Webhooks" and "Phone numbers" | The 24-hour customer-service window opened by a customer's message; free-form messages only inside it; a business-initiated message outside it must be an approved template; template categories (utility, authentication, marketing) and per-locale approval; webhook signature header `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the app secret); webhook verification challenge; provider message IDs and status events (sent, delivered, read, failed); media is fetched by ID and retained by Meta only for a limited time (MSG-023, MSG-024, MSG-028, MSG-029, MSG-030, MSG-031) |
| Meta, WhatsApp Business Messaging Policy and Commerce Policy | Business must have opt-in before messaging; opt-in must say the business will message on WhatsApp and state what it will send; a way to opt out must be honoured; quality rating and blocks reduce sending limits (MSG-014..017, MSG-029) |
| Meta, WhatsApp Business Platform pricing documentation | Pricing moved to per-message by category in 2025. Service messages inside the window have been free of a template charge; this is context only. The spec makes no cost claim (re-verify before ADR) |
| TRAI, "Advice to senders", PRD reference [6], and PIB note on the September 2026 TRAI update, PRD reference [7] | Indian commercial-communication rules: sender and template registration (DLT), consent management and scrubbing, the difference between service/transactional and promotional messages. These are written for SMS and voice. How they apply to a WhatsApp-only sender is **not settled in the sources reviewed** (MSG-OQ-07). The spec therefore requires the owner's attestation of DLT/TRAI registration as a WhatsApp activation prerequisite (MSG-022), as PRD §9.5 asks. |
| MeitY, Digital Personal Data Protection Rules 2025, PRD reference [8], and India Code: DPDP Act 2023, PRD reference [9] | Consent that is free, specific, informed and withdrawable as easily as it is given; purpose limitation; erasure on withdrawal or when the purpose ends; data fiduciary duties for processing customers' employees' messages. Shapes MSG-014..017, MSG-046 (retention, redaction, erasure) |
| PRD §3.4, §5.1, §5.2 #11, §6.2, §6.3, §9.2, §9.4, §9.5; [guardrails §2, §2.4, §5](../product/scope-and-guardrails.md); ADR-0006, ADR-0009, ADR-0010, ADR-0018 | Owned IDs, invariants, links, retention, R2, outbox, multilingual AI rules |
| OWASP, "LLM01 Prompt Injection" (OWASP Top 10 for LLM Applications) and OWASP Cheat Sheet Series (Input Validation, Logging, Authorization) | Treat model input as untrusted data; give the model no authority; validate output against a schema; least privilege for tools (MSG-043, MSG-044) |

## Findings that shaped the spec

1. **The 24-hour window is a product rule, not a detail.** Free text is possible only after the customer wrote within 24 hours. Everything else needs a pre-approved template, per locale, from Meta. So the message entry area must *show* the window and *disable with a reason* instead of failing late (MSG-028, MSG-052). It also means the WhatsApp channel can never be the only channel: the link page works at any time (MSG-021).
2. **Consent must come from the customer, not from staff.** A staff-ticked box is not a record of a customer's consent and would not survive a DPDP or Meta review. Consent is therefore granted only by the contact, on the link page after an email code, with a one-time code to the WhatsApp number (MSG-014, MSG-015). The customers spec defers phone verification, so this spec owns it. Revocation is symmetric and immediate, including a stop keyword in every supported script (MSG-016, MSG-OQ-11).
3. **Unknown senders are the main inbox trap.** Any system that stores messages from unrecognised numbers needs a place for staff to triage them, and that place is an inbox. The reshape is to store *nothing* from them, reply once with a fixed line pointing to the business phone, and keep only a hashed number for 30 days for abuse control (MSG-026). The cost is real: a known customer who writes after the rental ended may be heard by nobody. That is an accepted trade-off, flagged in MSG-OQ-13.
4. **Translation is where trust breaks.** Machine translation can flip a date or an amount, or turn a deposit deduction into a promise. Three controls follow ADR-0018 and guardrails §5: staff review a back-translation before sending (MSG-036), a deterministic check compares amounts, dates, times and serials across the draft and the translation (MSG-037), and legal or financial statements are never machine-translated, only sent as human-translated templates or with an attestation by someone who reads the language (MSG-038). The original is always shown to the reader (MSG-034).
5. **AI must have no authority over a message.** A customer's text is attacker-controlled input. The AI path therefore has one tool ("create a draft proposal for this subject"), a fixed output schema, and a context limited to one organization, one subject and that customer's own records (MSG-044). Separately, a static test proves that no messaging code can write rental, custody or money tables, so even a successful injection has nothing to reach (MSG-043).
6. **Binding to a subject is enforceable in the database.** `num_nonnulls(rental_id, asset_id, action_id) = 1` and a mandatory counterparty make "a conversation with nothing attached" unrepresentable (MSG-003, MSG-011). The absence of an inbox is enforced the same way: no API, sync rule or index serves messages without a subject ID (MSG-004).
7. **Vendor and customer on one asset.** Mixing them in one conversation would leak customer data to a vendor and vendor pricing to a customer. The default is two conversations with no mutual visibility (MSG-013), pending MSG-OQ-01. Vendor conversations also conflict with the vendors spec's current "no message thread" wording, which is listed as a cross-spec ask.
8. **Email stays banned.** The only email involved is the existing outbound system notice "message waiting", with a fixed template and no message text, to a contact's already verified email (MSG-021). Replies to it are not processed.

## Non-overlap verdict

**RESHAPE → CLEAR by founder decision H-23, IP-gated.**

What the reshape changed from the generic shape of "customer messaging":

| Generic shape | Reshaped to |
|---|---|
| A shared inbox of customer conversations | No list of conversations anywhere; conversation exists only on its rental, asset or action |
| Conversation with status, assignee, priority, SLA, tags | `open` / `closed` that follows the subject; nothing else |
| Team chat on the side ("internal note", @mention) | Not built; staff can only write to the counterparty |
| Email, SMS and social channels | The link page, WhatsApp Business and read-only voice transcripts only; no email channel |
| Canned replies and chatbots | Only Meta-required approved templates; AI never drafts or sends a reply |
| Conversation drives workflow | AI creates draft proposals only; a message never changes state |

**Residual overlap risk, stated honestly:**

- Even narrowed this far, the *panel* (message list + entry box + translation) is, on the screen, a messaging UI. A reviewer who compares screenshots will see a conversation view. The difference lies in what is missing (no list, no inbox, no team features, no state beyond the subject) and in the founder's authorisation, not in the pixels.
- The "customer wrote back, needs response" Home exception is a mild queue. It is kept to a derived list of *rentals* with no message text and no assignment, but it is the closest thing to an inbox in the product and should be reviewed again at approval.
- Words such as "conversation", "message" and "send" are unavoidable here. The design-system lint that bans `chat`, `thread`, `inbox` and `reply` stays on for everything except the two scoped composites (`MessageList`, `MessageDraft`).
- This verdict is a product-scope judgement. It is **not legal advice** and says nothing about whether building the feature is permitted under the founder's employment or IP terms. That is the gate (H-23): the spec is written, status stays Draft, and the feature flag stays off in every environment until the founder records that the check passed (MSG-001, MSG-002).

## Open points carried into the spec

- MSG-OQ-06: WhatsApp access path (Cloud API directly or a provider) needs its own ADR, with Meta's current terms re-read.
- MSG-OQ-07: DLT/TRAI applicability to WhatsApp needs counsel before activation; the spec treats the registration as required until told otherwise.
- MSG-OQ-10: translation quality per locale depends on the `indic-language-eval` spike from ADR-0018.
- MSG-OQ-03: retention period and DPDP basis need legal review.
