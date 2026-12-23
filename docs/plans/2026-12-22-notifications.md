# Notifications plan (S3-T5)

- **Date:** 2026-12-22
- **Status:** Working plan. It changes no spec status and accepts no ADR.
- **Spec:** [`docs/specs/notifications/spec.md`](../specs/notifications/spec.md), Approved. v1 rows only, server and web.

## 1. Design

Business event in the outbox, then planner, then `comms.notice`, then a send job, then an attempt, then provider events by webhook. The status of a notice is derived from its events; `comms.send_job` is the only mutable queue state. Address, locale and preferences are resolved when the notice is sent, not when the event is written (NTF-007, NTF-010, NTF-033).

Migrations use 0700 to 0739. Nothing in `comms` is published to PowerSync.

| Table | Key points | `app_user` grants |
|---|---|---|
| `comms.notice` | type, subject, recipient reference, `not_before`, `send_by`, dedupe key; unique (org, event, recipient kind) | SELECT, INSERT |
| `comms.delivery_attempt` | attempt number, channel `email`, address, locale, template version, reply-to used | SELECT, INSERT |
| `comms.delivery_event` | status, reason, provider message ID; unique (org, svix_id) | SELECT, INSERT |
| `comms.send_job` | lane, tries, next try, sealed secret, done time | SELECT, INSERT, UPDATE on those columns |
| `comms.org_sender` | display name, reply-to, footer, phone, unused `quiet_hours` | SELECT, INSERT, UPDATE |
| `comms.preference_event` | type, on or off, source, reason, actor | SELECT, INSERT |
| `comms.org_hold_event` | hold set or cleared | SELECT |
| `comms.send_daily_count` | day, subdomain, counts | SELECT, INSERT, UPDATE, DELETE |

SECURITY DEFINER lookups return IDs only, under ADR-0022 (accepted 2026-12-23): due send jobs, organizations with lines out, and provider message ID to attempt.

## 2. Parts, one PR each

| Part | What | Requirements | After |
|---|---|---|---|
| A (built) | Notice catalogue in `packages/contracts`, pure rules in `packages/domain` | NTF-003, 024, 037, 057; pure half of 005, 011, 033 | none |
| B (built) | Tables, RLS, lookups | NTF-028, 041; storage for 038 | none |
| C (built) | `packages/email`: Resend adapter, versioned templates | NTF-004, 012, 014, 015, 016, 049 | A |
| D | Planner and sender in the worker | NTF-001, 002, 006 to 010, 017, 018, 036, 038, 057 | A, B, C |
| E | Codes, invites and links on the pipeline, sealed | NTF-019, 020 | D |
| F | Return reminders scan | NTF-005 | E |
| G | Provider webhook | NTF-021 to 026 | D |
| H | Sender settings screen (NTF-S04) | NTF-039, 040, 042, 048 | D |
| I | Contact preferences (NTF-S05) | NTF-033, 034, 043, 048 | H |
| J | Stop link (NTF-S06) | NTF-035 | E, I |
| K | Counters and hold | NTF-055 | E, G |

D must ignore old `rental.reserved` rows past their send-by time, or the first deploy mails old reservations. J lands before optional notices reach real customers.

## 3. Not buildable yet

- NTF-051 (sending), 052, 053, 054, 056: their triggers and `platform_ops` do not exist. Only the code catalogue ships.
- NTF-044: the erasure and retention jobs do not exist.
- NTF-055 operator action: there is no operator console.
- NTF-012 release gate: needs human-approved Hindi templates.
- NTF-016 and NTF-021 against the live provider: need the founder's account, domain and DNS.
- NTF-005 holidays: holiday dates are not built.

## 4. How this plan reads the spec where it leaves room

1. `line_returned` is in neither NTF-057 list: record the event, send nothing.
2. Each email carries its own stop link, so the notice ID is part of the link's resource key; reissuing would end the link in the previous email (LNK-008).
3. A retry after the address changed closes that attempt and opens the next number.
4. The first scan creates only occurrences still inside their send-by time.
5. Customer notices are `en-IN` in v1, because the contact locale is v1.x.

Rules for part D:

- The stop-link URL is a secret like other link URLs (NTF-020). A retry must reuse the same URL, or the provider refuses it under the same key.
- The sign-in code is in the subject, so subjects are never logged.
- Cut the serial's last four from the normalised serial key.
- The worker image must build `packages/tokens`.
- For quota errors, use our own backoff, not the provider's wait.
- A stored name must never stop a notice. The API accepts characters in names that `packages/email` refuses. Before rendering, remove control characters, line and paragraph separators, `Bidi_Control` and lone surrogates from names, make and model, and shorten by code points. Keep ZWJ and ZWNJ: Indic names need them. If nothing visible is left, record the failure and alert.
- The database accepts any footer address, phone and reply-to within its length. Part H saves them through `noticeSenderSchema`, after turning special spaces and dashes in the phone into plain ones. Part D drops an invalid footer or phone and alerts; it does not fail the notice.
- An organization name can have 120 characters and the sender display name 60. Shorten the name when it stands in for a missing display name.

What the provider means for parts D and J (checked in its docs on 2026-12-23, links in [`email-templates.md`](../explainers/email-templates.md)):

- It forgets an idempotency key after 24 hours. An attempt whose outcome is unknown must not be repeated after that, or the customer can get it twice.
- The same key with a changed address or text is refused, so that needs the next attempt number.
- 401 and 403 are our own setup errors: alert, and never mark the recipient's address as bad.
- Mail apps send a `POST` to the stop link, so that must opt the contact out. `GET` still changes nothing.

## 5. For the founder

1. An email provider account, sending domain, DNS and secrets. Production sends no email until then, including sign-in codes.
2. Sign-in codes have no organization, but NTF-041 requires one. Proposed: keep the current direct path, without a delivery log.
3. Hindi templates: name a translator, or launch English only (changes NTF-OQ-14).
4. `return_due_soon` tells customers to use a link that is v1.x. Proposed: drop that sentence for v1.
5. New organizations have no working hours, which reads as closed every day, so no reminder would be sent. Proposed: Monday to Saturday.
6. No v1 screen shows delivery status, though the launch scope mentions it.
7. `member_invite` has a subject but no body in the spec. Invites stay on the current path until there is approved text.
8. `link_issued` needs a title per link purpose. Proposed for the handover link: "Receipt of your device", as on the link page. A draft until then.
