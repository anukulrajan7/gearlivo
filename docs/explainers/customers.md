# Customers, recipients and verified contacts: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/customers`, `packages/domain/src/customer-rules.ts`, `packages/contracts/src/customer-commands.ts`, `apps/worker/src/notifications.ts`, migration `0560`

## 1. What it does, in simple English

A customer is the company that rents. A recipient is the person at that company who holds a laptop. Each has a contact (name, email, phone). Changing a contact is like changing the name on a courier's delivery slip: the old slip stays in the file, a new slip is written, and the courier only starts using the new slip after the new person confirms they exist. Unlike paper, the confirmation here is a 6-digit code emailed to the new address, valid for 10 minutes.

Nothing is ever edited in place. Every contact change is a new row (a version) plus appended events (`proposed`, `verified`, `superseded`, ...). The current contact is whichever version has been verified and not replaced. Until a new email is verified, notices keep going to the old one, so a typo can never redirect mail.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| CUR-001, CUR-002, CUR-003, CUR-005, CUR-006, CUR-048 | Create and update a customer; GSTIN stored uppercase; duplicate warning, never a block; state from the GST table; no delete | `apps/api/test/customers.test.ts` |
| CUR-004 | A delivery address is retired, never removed | `apps/api/test/customers.test.ts` |
| CUR-007, CUR-008, CUR-009, CUR-010, CUR-011 | Recipient create, update, deactivate (blocked while holding devices), reactivate, link rule | `apps/api/test/customers.test.ts` |
| CUR-013, CUR-014, CUR-015 | Insert-only versions and events; one active and one pending version; first contact is pending | `apps/api/test/customers.test.ts`, `packages/db/test/slice2-tables.test.ts` |
| CUR-016, CUR-017, CUR-018 | Code to the new email only, hashed, 10 minutes, 5 wrong tries, 3 resends, 24-hour expiry, atomic switch | `apps/api/test/customers.test.ts`, `packages/db/test/customers-verification.test.ts` |
| CUR-019, CUR-020, CUR-021, CUR-022, CUR-023, CUR-024 | Old contact stays active while pending; send-time resolver; carried version; notice to old address; history; `CONTACT_UNVERIFIED` | `apps/api/test/customers.test.ts` |
| CUR-028 | Channel preferences persist; `otp` and `contact_changed` cannot be opted out | `apps/api/test/customers.test.ts` |
| CUR-031, CUR-032, CUR-033, CUR-035, CUR-044 | Other org is `NOT_FOUND`; audit without personal values; permissions; no personal value in `command_log`; phone verification unavailable | `apps/api/test/customers.test.ts` |
| CUR-016, CUR-022 (mail) | The two email templates render | `apps/worker/test/customers-notifications.test.ts` |

Out of this task: CUR-025..027 and CUR-029/030 reads (served by sync in S2-T12), CUR-034 and CUR-049 pseudonymisation (privacy task), CUR-041..043, 045..047 (v1.x).

## 3. The step-by-step flow

1. **Screen:** not built yet (S2 web tasks). It will send commands through the SDK.
2. **SDK:** n/a yet. Every command carries a client `command_id`.
3. **API:** `apps/api/src/modules/customers/commands/*.ts`. Pipeline order is fixed by `process-command.ts`: authenticate, org check, replay lookup, `can()`, validate, transaction. Permissions: `customer.manage`, `recipient.manage`, `contact.change` (owner and operations).
4. **DB:** inside one transaction with `SET LOCAL app.org_id`: lock the owner row (`FOR UPDATE`), read versions, write versions and events, write the audit row, add outbox rows, then the `command_log` row.
5. **Outbox:** `contact.verification.email` (carries the code until sent) and `contact.changed.email`. `apps/worker/src/notifications.ts` renders them; the relay removes `code` from the row after delivery (`secretPayloadKeys`).

Commands (all `online-only`): `customer.create`, `customer.update`, `recipient.create`, `recipient.update`, `recipient.deactivate`, `contact.change.propose`, `contact.verify`, `contact.resendVerification`.

Why wrong codes use a second connection: a refused command rolls back its whole transaction, which would also undo "attempt 3 of 5". `contact.verify` therefore records the wrong guess (and a lapsed proposal) in its own short transaction on another pooled connection, then returns `OTP_INVALID` or `RATE_LIMITED`.

Why `command_log` is redacted: the pipeline stores the command payload. Customer commands pass a `redact` function (`pii.ts`) so email, phone, names, employee ID, address lines and the code are stored as `[redacted]`. The payload hash is computed before redaction, so replay and `IDEMPOTENCY_KEY_REUSED` still work.

Rules other modules call: `resolveContact` (send-time target), `requireVerifiedContact` (`CONTACT_UNVERIFIED`), `assertRecipientLinkable` (`RECIPIENT_INACTIVE`, wrong customer), `readContactHistory`. All exported from `modules/customers/index.ts`.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `customers.customer` | Legal name, normalized name key, GSTIN, billing address (state is a GST code), preferences, `row_version` | `tenant_isolation` on `org_id` | no (no DELETE) |
| `customers.customer_address` | Delivery addresses; `retired_at` retires one | `tenant_isolation` | no (no DELETE) |
| `customers.recipient` | Employee ID, delivery address, active or inactive, preferences, `row_version` | `tenant_isolation` | no (no DELETE) |
| `customers.contact_version` | One immutable row per contact change: name, email, phone, method (`code` or `carried`) | `tenant_isolation` | yes |
| `customers.contact_event` | `proposed`, `verified`, `superseded`, `cancelled`, `expired`, `erased`. Status is derived from these | `tenant_isolation` | yes |
| `customers.verification_code` | Salted hash, attempts, expiry, used or invalidated time. One row per issued code | `tenant_isolation` | no: `UPDATE` only on `attempts`, `used_at`, `invalidated_at`; no DELETE |

A 6-digit code has only a million values, so the hash alone would not stop an attacker who steals the table. The real controls are the 10-minute expiry, the 5-try limit and the 3-resend limit.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `OTP_INVALID` for a correct code | Code older than 10 minutes, proposal older than 24 hours, already used, or replaced by a resend or a newer proposal | `customers.verification_code` (`used_at`, `invalidated_at`, `expires_at`) | `request_id`, `org_id`, `command_id` |
| `RATE_LIMITED` on verify | 5 wrong tries on that code; send a new code | `verification_code.attempts` | same |
| `RATE_LIMITED` on resend | 3 resends already used for this proposal; propose again | count rows per `contact_version_id` | same |
| Customer shows "No verified contact" | First code never confirmed, or the recipient is inactive | `contact_event` for the owner | same |
| Verification email not received | Outbox row not relayed: worker down, or topic missing from `RELAY_TOPICS` | `platform.outbox` (`published_at`, `attempts`) | `outboxId`, `topic` |
| A proposal stays "pending" after 24 hours in a raw query | `expired` is appended on the next command that touches the contact; screens must derive status with `contactVersionStatus` | `packages/domain/src/customer-rules.ts` | n/a |
| `RECIPIENT_HOLDS_DEVICES` | Latest custody movement is to the recipient, or a `reserved` or `out` line names them | `catalog.movement`, `rental.rental_line` | same |
| `VALIDATION_FAILED` with `cur.field.stateRequired` | Billing or delivery state is not a GST table code or name | `GST_STATES` in `customer-rules.ts` | same |
| Two admins change a contact at the same time | The owner row is locked; the second waits, then sees the first result | `lockOwner` in `shared.ts` | same |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/api exec vitest run test/customers.test.ts      # Testcontainers Postgres
pnpm --filter @gearlivo/db exec vitest run test/customers-verification.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/customers-notifications.test.ts
```

Find the code that was sent (dev only, before the relay strips it):

```sql
SELECT payload->>'to' AS to_address, payload->>'code' AS code FROM platform.outbox
 WHERE topic = 'contact.verification.email' ORDER BY created_at DESC LIMIT 1;
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| zod | 4.6.7 | https://zod.dev/api | `z.strictObject` rejects unknown keys; `z.never({ error })` gives a custom message for a forbidden key |
| PostgreSQL | 17 **[unverified: version taken from the test container]** | https://www.postgresql.org/docs/current/sql-grant.html | Column-level `GRANT UPDATE (col, ...)`; partial unique index; `SELECT ... FOR UPDATE` serializes writers |
| GST state codes | n/a | https://www.gst.gov.in | The two-digit state code is the first two characters of the GSTIN. The list in `GST_STATES` is a stand-in for the reference table owned by payments-and-tax-invoices **[unverified against the official list]** |
