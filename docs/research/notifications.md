# Research: notifications

- **Spec:** [notifications](../specs/notifications/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE.** As first imagined (a communications module with editable templates, replies and read state) it drifts into an email product. The spec keeps only outbound, fixed, typed system notices bound to a rental, action, contact or sign-in, plus a delivery log. COM-06 is cut to branding fields, COM-07 is outline-only, and COM-08 stays in `rental-messaging` (IP-gated). With that shape: no inbox, no compose, no reply processing, no read receipts, no free-text field. No employer material used.

## Job to be done

A rental business must tell its corporate customers, in their own language, what the system has verified (reserved, handed over, returned, due, overdue), and must know when a message did not arrive. Today this is manual WhatsApp or Gmail with no record (PRD §4.10).

## Public sources consulted

| Source | Used for |
|---|---|
| Resend docs: webhooks introduction, event types, verify webhook requests (`resend.com/docs/webhooks/...`) | Event names (`email.sent`, `delivered`, `delivery_delayed`, `bounced`, `failed`, `suppressed`, `complained`, `opened`, `clicked`, `received`, `scheduled`); Svix headers `svix-id`, `svix-timestamp`, `svix-signature`; verify against the **raw** body; events can be replayed |
| Resend docs: send email API (idempotency key, tags, headers) | Idempotency key per attempt; custom headers for `List-Unsubscribe` (verify current limits when building) |
| Svix docs: verifying webhooks | Signature scheme, timestamp tolerance (library default), dedupe on `svix-id` |
| RFC 8058 (one-click unsubscribe) and RFC 2369 (`List-Unsubscribe`) | Footer opt-out with a `POST` one-click and a human button; a `GET` must not act, because mail scanners prefetch links |
| TRAI commercial communications guidance, PRD refs [6] (advice to senders) and [7] (PIB, September 2026 update) | Future WhatsApp and SMS: sender registration (DLT), recorded consent, approved templates, service versus promotional treatment. Reviewed before activation; nothing is built in P0 |
| Meta WhatsApp Business: message templates and opt-in policy | Channel-ready design: approved templates per locale, consent record per contact. Not built in P0 |
| Digital Personal Data Protection Act, 2023 (India), public text | Address minimisation, erasure by pseudonymization (CUR-034), retention (NTF-OQ-06) |
| WCAG 2.1 AA; HTML email accessibility guidance | Semantic email, plain-text part, contrast (NTF-049) |
| PRD §4.10, §5.1 #7, §5.2 #6 and #12, §9.2; guardrails §2 and §5; ADR-0010, ADR-0016 | Scope, invariants, languages |

## Findings that shaped the spec

1. **Webhooks are at-least-once and unordered.** Resend can replay events, and delivery events can arrive in any order. So events are deduped on `svix-id` and applied by status precedence, not arrival order (NTF-023, NTF-024).
2. **Verify the raw body.** Parsing and re-serialising breaks the signature (NTF-022). The org is taken from the matched attempt, never the payload (tenant isolation).
3. **`email.received` exists on the same webhook surface.** It is the inbound path. We never subscribe and drop it unread (NTF-021). This is the one place email intake could creep in.
4. **No open or click tracking.** It is a privacy cost, unreliable, and a read receipt would invite chat-like behaviour. Delivery status is enough for COM-03.
5. **Bounce is permanent, retrying the same address is pointless.** So retry re-resolves the contact and refuses a bounced, unchanged address (NTF-030). Retries are capped (COM-04: no endless duplicates).
6. **Send-time resolution beats enqueue-time.** A contact can change between queue and send (§5.2 #12). Notices hold a contact reference, and the address is resolved at send (NTF-007, NTF-010).
7. **Secrets in emails** (links, codes) must not leak into logs. Encrypt in the outbox, redact after handoff (NTF-020). This makes `otp`, `link_issued`, `member_invite` non-retryable: the secret is gone, so a new one is issued instead.
8. **Scanners prefetch links.** Opt-out acts only on a button press, never on `GET` (NTF-035).
9. **Fact checks at send time.** An email that says "returned" must be true when it leaves, or it must not leave (NTF-006). This also covers scenario #6: no date for a replacement before the DELIVER is assigned (SVC-031).
10. **Language is part of correctness.** Each notice is a human-translated, versioned template per locale (H-24, guardrails §5). Runtime fallback to `en-IN` is a safety net that is logged, not the plan (NTF-012, NTF-013).
11. **Channel-ready, not channel-built.** The attempt carries a `channel`, and sending goes through an adapter. WhatsApp and SMS need consent, DLT registration and approved templates first (TRAI guidance), so they stay off and are specified in `reminders-and-channels`.

## Non-overlap verdict: RESHAPE (detail)

| Question (guardrails §2.3) | Verdict |
|---|---|
| Could the object exist without an asset or rental? | Notices tied to a rental, action or contact: no. The sign-in, invite and link emails are required system email ([guardrails §2.2](../product/scope-and-guardrails.md#22-allowed-with-these-exact-limits)) and have no log screen of their own. |
| Free-form messages between people? | No: no compose, no free text, no reply path, no read state. |
| At home in a generic tool? | A delivery log is generic infrastructure. It is kept rental-bound and read-only. |

Reshapes recorded: COM-06 template editor → branding fields only (H-16); COM-07 → outbound transactional only, channels outline-only; COM-08 two-way sync → `rental-messaging`, behind the IP gate (H-23), with no hook here.

## Open points carried to the spec

Quiet hours (NTF-OQ-01), Resend content retention (NTF-OQ-07), log retention (NTF-OQ-06). Verify against the Resend docs at build time: idempotency key lifetime (documented as 24 hours at the time of writing), webhook retry schedule, and the header names allowed for `List-Unsubscribe`.
