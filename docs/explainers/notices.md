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

`handover_done` and `return_received` are exported and tested for wording, but no command calls them yet (S2-T7 and S2-T8 will).

## 3. The step-by-step flow

1. `rental.reserve` finishes its rules and calls `enqueueNotice(tx, context, { type: 'reservation_confirmed', rentalId })`.
2. The function reads the rental, the customer's channel preferences and the organization name in one query.
3. It skips (and writes a `notice.skipped` audit row with a reason) when the customer is missing, `email_enabled` is false, the type is opted out, or there is no verified contact (`resolveContact`).
4. Otherwise it adds one outbox row through `ctx.outbox.add(..., { onConflict: 'ignore' })` (the helper keeps the `tx:outbox` trace step and says whether a row was inserted), topic `notice.<type>.email`, payload of display facts. The row key is `notice:<rentalId>:<type>`.
5. The worker relay polls the three topics, renders the fixed template and calls `email.send` (Mailpit in dev, SMTP in production).

## 4. Where the code lives

| File | Job |
|---|---|
| `apps/api/src/modules/notices/index.ts` | `enqueueNotice`, topic names, skip reasons |
| `apps/worker/src/notices/templates.ts` | The three fixed English templates and the payload schema |
| `apps/worker/src/notifications.ts` | Registers the topics in `RELAY_TOPICS` and routes them to the templates |

## 5. Decisions and why

- **Idempotency by the existing outbox key.** `UNIQUE (org_id, topic, idempotency_key)` plus the helper's `onConflict: 'ignore'` mode (`ON CONFLICT DO NOTHING`) gives one notice per (rental, type). No new table or migration.
- **Skips go to `platform.audit_log`** as action `notice.skipped` with the reason, so a missing mail can be explained.
- **Opt-out names.** The customers contract stores `rental_reserved`, `handover_acknowledged`, `line_returned`. The code maps `reservation_confirmed`, `handover_done`, `return_received` onto them, so a saved opt-out really works.
- **Rental reference (interim).** A rental has no business id column yet, so the payload field `rentalRefInterim` carries `R-` plus the first 8 characters of its id. It is not the staff-visible ID and must switch to the rental business ID (GP-083, style `R-1042`) when that lands (GP-OQ-28, follow-up in §8).
- **Header injection guard.** The worker refuses a line break in `orgName` or `customerName`, because both go into the subject.
- **No i18n catalogue.** Wording is fixed English (GP-OQ-14), so no `notice` prefix was added to the catalogue.
- **No money, no token, no free text** in the payload; a test asserts the exact key list.

## 6. What can go wrong

- No verified contact: nothing is sent, an audit row says `contact_unverified`.
- A malformed payload makes the template throw; the relay counts a failed attempt and retries up to its limit.
- Mail delivery is at-least-once; the `Message-ID` is stable per outbox row so a duplicate can be dropped.

## 7. How to check it

```
pnpm --filter @gearlivo/api exec vitest run test/notices.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/notices.test.ts test/outbox-relay.test.ts
```

Libraries: none new. The worker validates the payload with zod 4.6.7, already in `pnpm-lock.yaml` (docs: https://zod.dev). No mail library is added here; delivery uses the existing `email.send` port.

## 8. Follow-ups

| What | Why | Where |
|---|---|---|
| Replace `rentalRefInterim` with the rental business ID (GP-083, `R-1042`) | The uuid slice is not the ID staff see, so a customer quoting it cannot be found by staff | GP-OQ-28, `apps/api/src/modules/notices/index.ts`, `apps/worker/src/notices/templates.ts` |
