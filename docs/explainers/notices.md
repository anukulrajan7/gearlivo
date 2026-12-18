# Transactional notices: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/notices`, `apps/worker/src/notices`, `apps/worker/src/notifications.ts`, `apps/api/src/modules/rentals/commands/reserve.ts`

## 1. What it does, in simple English

A notice is a small receipt email. When a rental is reserved, a handover is done, or a return is received, the customer's billing contact gets one fixed message that states facts: who, which rental, which dates, how many devices. Think of the carbon copy a shop clerk hands over with a parcel: same wording every time, no prices, no links, nothing the clerk could type freely.

The reserve command only writes a row in the outbox table, in the same transaction. The worker sends the mail later. If the reserve rolls back, no mail exists.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-034 | Reserve, handover and return each queue one fixed email to the verified billing contact, facts only | `apps/api/test/notices.test.ts`, `apps/worker/test/notices.test.ts`, `apps/worker/test/outbox-relay.test.ts` |
| CUR-020, CUR-024 | The address is read at enqueue time (inside the reserve transaction), not at send time, from the active verified version; none means skip | `apps/api/test/notices.test.ts` |
| CUR-028 | `email_enabled` and `opted_out_notice_types` are honoured | `apps/api/test/notices.test.ts` |
| NTF-016 | The outbox row stays after delivery as the audit trail | `apps/worker/test/outbox-relay.test.ts` |

`handover_done` is queued by `handover.acknowledge` (`apps/api/src/modules/handover/acknowledge.ts`) and `return_received` by `return.scanIn` (`apps/api/src/modules/returns/commands/scan-in.ts`).

## 3. The step-by-step flow

1. `rental.reserve` finishes its rules and calls `enqueueNotice(tx, context, { type: 'reservation_confirmed', rentalId })`.
2. The function reads the rental, the customer's channel preferences and the organization name in one query.
3. It skips (and writes a `notice.skipped` audit row with a reason) when the customer is missing, `email_enabled` is false, the type is opted out, or there is no verified contact (`resolveContact`).
4. Otherwise it adds one outbox row through `ctx.outbox.add(..., { onConflict: 'ignore' })` (the helper keeps the `tx:outbox` trace step and says whether a row was inserted), topic `notice.<type>.email`, payload of display facts. The row key is `notice:<rentalId>:<type>`.
5. The worker relay polls the three topics, renders the fixed template and calls `email.send` (Mailpit in dev, SMTP in production).

## 4. Where the data lives

| Place | What |
|---|---|
| `platform.outbox` | One row per notice, topic `notice.<type>.email`, key `notice:<rentalId>:<type>`. The row stays after delivery as the audit trail (NTF-016). Payload: display facts only |
| `platform.audit_log` | Action `notice.skipped` with the reason, when no mail was queued |
| `customers.*` (read only) | The channel preferences and the active verified contact version, read inside the command's transaction |

Code: `apps/api/src/modules/notices/index.ts` (`enqueueNotice`, topic names, skip reasons), `apps/worker/src/notices/templates.ts` (three fixed English templates and the payload schema), `apps/worker/src/notifications.ts` (registers the topics in `RELAY_TOPICS`). The tables are under the normal org RLS.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| No mail after a reserve, handover or return | No verified billing contact, `email_enabled` false, or the type is opted out | `platform.audit_log` rows with action `notice.skipped` (reason `contact_unverified` and others) | `org_id`, `rental_id`, `reason` |
| Mail queued but never arrives | The worker is not running, or the payload is malformed so the template throws and the relay retries up to its limit | `platform.outbox` row attempts and error; worker log | `topic`, `idempotency_key`, `attempts` |
| The same mail twice | Delivery is at-least-once | The `Message-ID` is stable per outbox row, so a mail client can drop the duplicate | `message_id` |
| Subject looks wrong or the send is refused | A line break in `orgName` or `customerName` (header injection guard) | `apps/worker/src/notices/templates.ts` | `topic` |
| A saved opt-out does not stop a mail | The opt-out name differs: the contract stores `rental_reserved`, `handover_acknowledged`, `line_returned` and the code maps the three notice types onto them | `apps/api/src/modules/notices/index.ts` | `notice_type` |

## 6. How to debug it locally

```
pnpm --filter @gearlivo/api exec vitest run test/notices.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/notices.test.ts test/outbox-relay.test.ts
```

In the e2e stack the worker relays the topics to Mailpit (`http://localhost:18025`). Read the row with `SELECT topic, idempotency_key, payload FROM platform.outbox WHERE topic LIKE 'notice.%' ORDER BY created_at DESC` as the superuser.

## 7. Official docs used

zod 4.6.7 validates the payload (already in `pnpm-lock.yaml`; docs: https://zod.dev). No mail library is added here; delivery uses the existing `email.send` port.

## 8. Decisions and why

- **Idempotency by the existing outbox key.** `UNIQUE (org_id, topic, idempotency_key)` plus the helper's `onConflict: 'ignore'` mode (`ON CONFLICT DO NOTHING`) gives one notice per (rental, type). No new table or migration.
- **Skips go to `platform.audit_log`** as action `notice.skipped` with the reason, so a missing mail can be explained.
- **Opt-out names.** The customers contract stores `rental_reserved`, `handover_acknowledged`, `line_returned`. The code maps `reservation_confirmed`, `handover_done`, `return_received` onto them, so a saved opt-out really works.
- **Rental reference (interim).** A rental has no business id column yet, so the payload field `rentalRefInterim` carries `R-` plus the first 8 characters of its id. It is not the staff-visible ID and must switch to the rental business ID (GP-083, style `R-1042`) when that lands (GP-OQ-28, follow-up in §9).
- **Header injection guard.** The worker refuses a line break in `orgName` or `customerName`, because both go into the subject.
- **No i18n catalogue.** Wording is fixed English (GP-OQ-14), so no `notice` prefix was added to the catalogue.
- **No money, no token, no free text** in the payload; a test asserts the exact key list.

## 9. Follow-ups

| What | Why | Where |
|---|---|---|
| Replace `rentalRefInterim` with the rental business ID (GP-083, `R-1042`) | The uuid slice is not the ID staff see, so a customer quoting it cannot be found by staff | GP-OQ-28, `apps/api/src/modules/notices/index.ts`, `apps/worker/src/notices/templates.ts` |
