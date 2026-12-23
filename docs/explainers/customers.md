# Customers, recipients and verified contacts: how it works

- **Status:** Current
- **Last updated:** 2026-12-23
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
| CUR-028, NTF-033 | Channel preferences persist; `otp`, `contact_changed`, `member_invite` and `link_issued` cannot be opted out (`VALIDATION_FAILED`) | `apps/api/test/customers.test.ts` |
| CUR-031, CUR-032, CUR-033, CUR-035, CUR-044 | Other org is `NOT_FOUND`; audit without personal values; permissions; no personal value in `command_log`; phone verification unavailable | `apps/api/test/customers.test.ts` |
| CUR-016, CUR-022 (mail) | The two email templates render | `apps/worker/test/customers-notifications.test.ts` |

Screens (S2-T15) test files: `apps/web/test/customers-list-form.test.tsx`, `apps/web/test/customers-detail.test.tsx`, `packages/sdk/test/core/customers.test.ts`, and the real-stack proof `tests/e2e-web/specs/cur-s03-s07-customer-recipient-verify.e2e.ts`.

Out of this task: CUR-025..027 and CUR-029/030 reads (served by sync in S2-T12), CUR-034 and CUR-049 pseudonymisation (privacy task), CUR-041..043, 045..047 (v1.x).

## 3. The step-by-step flow

1. **Screen (S2-T15):** `apps/web/src/routes/_app/customers/**` and `apps/web/src/app/customers/`. Routes: `/customers` (CUR-S01), `/customers/new` and `/customers/$customerId/edit` (CUR-S03), `/customers/$customerId` (CUR-S02, with the dialogs CUR-S05, S06, S07), `/customers/$customerId/recipients/$recipientId` (CUR-S04, with S05 and S08). `/customers/$customerId?verify=1` opens the verify step right after a create. Copy is `packages/i18n/locales/en-IN/cur.json` (office web is English only, SHL-059).
2. **SDK:** every command carries a client `command_id` (the screens send through `useAction`, which keeps one id for a retry of the same payload). Reads are replica hooks in `packages/sdk/src/react/slice2-hooks.ts` (`useCustomers`, `useCustomer`, `useCustomerRecipients`, `useRecipient`, `useRecipientDevices`, `useCustomerDevices`, `useContactHistory`, `useDuplicateCustomers`, `useCustomerAbilities`) over `customer.sql.ts` queries and `customer.selector.ts`. A contact version's status is derived from its events with the domain `contactVersionStatus`, never read from a column. `useSlice2Commands()` also carries typed wrappers (`customer.*`, `recipient.*`, `contact.*`).
3. **API:** `apps/api/src/modules/customers/commands/*.ts`. Pipeline order is fixed by `process-command.ts`: authenticate, org check, replay lookup, `can()`, validate, transaction. Permissions: `customer.manage`, `recipient.manage`, `contact.change` (owner and operations).
4. **DB:** inside one transaction with `SET LOCAL app.org_id`: lock the owner row (`FOR UPDATE`), read versions, write versions and events, write the audit row, add outbox rows, then the `command_log` row.
5. **Outbox:** `contact.verification.email` (carries the code until sent) and `contact.changed.email`. `apps/worker/src/notifications.ts` renders them; the relay removes `code` from the row after delivery (`secretPayloadKeys`).

Commands (all `online-only`): `customer.create`, `customer.update`, `recipient.create`, `recipient.update`, `recipient.deactivate`, `contact.change.propose`, `contact.verify`, `contact.resendVerification`.

Why wrong codes use the `onRejected` hook: a refused command rolls back its whole transaction, which would also undo "attempt 3 of 5". A command may declare `onRejected(context, rejection)`. The pipeline runs it after the main transaction has rolled back, in its own `withOrgTx` on a connection taken only once the first one is released, so a pool of one connection still works. `contact.verify` uses it to count the wrong guess and close a lapsed proposal, and it may return a replacement rejection (`RATE_LIMITED` instead of `OTP_INVALID` at the 5th guess). The API pool also has `connectionTimeoutMillis: 5000`, so a starved request fails fast.

Why `command_log` is an allow-list: the pipeline stores the command payload. Customer commands pass a `redact` function built from `pii.ts`, which keeps only the keys named for that command (ids, `expected_version`, `owner_kind`, `status`, `channel`, `delivery_address_id`) and drops everything else, so a new personal field cannot leak by being forgotten. The payload hash is computed before redaction, so replay and `IDEMPOTENCY_KEY_REUSED` still work. The result is stored too: `POSSIBLE_DUPLICATE` carries `customer_id` only, never a legal name. A command can also pass `redactResult` to trim the stored result copy; the first caller still gets the full result and a replay returns the stored copy.

Rules other modules call: `resolveContact` (send-time target), `requireVerifiedContact` (`CONTACT_UNVERIFIED`), `assertRecipientLinkable` (`RECIPIENT_INACTIVE`, wrong customer), `readContactHistory`. All exported from `modules/customers/index.ts`.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `customers.customer` | Legal name, normalized name key, GSTIN, billing address (state is a GST code), preferences, `row_version` | `tenant_isolation` on `org_id` | no (no DELETE) |
| `customers.customer_address` | Delivery addresses; `retired_at` retires one | `tenant_isolation` | no (no DELETE) |
| `customers.recipient` | Employee ID, delivery address, `display_name`, active or inactive, preferences, `row_version`. `display_name` is the name of the current verified contact version (the proposed name until the first verification). `recipient.create`, `recipient.update` and `contact.verify` set it in the same transaction; a pending change never does. It exists so the warehouse sync stream can show a name without reading contact history (CUR-029) | `tenant_isolation` | no (no DELETE) |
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
| The new customer page shows "We can't find that." for a second after Save | The create committed but the replica has not synced the new `customer` row yet; the page reads only the replica | `useCustomer` in `slice2-hooks.ts` | `customer_id` |
| The verify step says "No code is waiting" | The proposal row has not synced yet, or the proposal expired (24 hours) | `useContactHistory`, `contact_version` and `contact_event` in the replica | `owner_id` |
| Customers is missing from the sidebar | The role is warehouse or technician: `customer.read` is scoped for them and the screens are hidden (CUR-029, CUR-030) | `canSeeEntry` in `packages/sdk/src/core/can.ts` | n/a |
| `RECIPIENT_HOLDS_DEVICES` | Latest custody movement is to the recipient, or a `reserved` or `out` line names them | `catalog.movement`, `rental.rental_line` | same |
| `VALIDATION_FAILED` with `cur.field.stateRequired` | Billing or delivery state is not a GST table code or name | `GST_STATES` in `customer-rules.ts` | same |
| The code cells are greyed and the dialog says "Too many requests" | `RATE_LIMITED` on `contact.verify`: 5 wrong entries voided the code (CUR-017). The cells stay locked until a new code is sent; Send a new code clears the lock | `useAction('contact.verify')` failure in `contact-change-dialog.tsx`, `verification_code.attempts` | `request_id`, `command_id` |
| Send a new code or Resend code is gone and "Too many requests" shows | The screen counts 3 resends in this session (`OTP_MAX_RESENDS`) and waits 30 seconds between them; the server counts too and answers `RATE_LIMITED` after the third (CUR-017). Propose the email again to start over | `ResendCode` in `contact-history.tsx`, `VerifyStep` in `contact-change-dialog.tsx` | same |
| "That code didn't work" after typing a code that looks right | `OTP_INVALID` is the same answer for wrong, expired (10 minutes, or the proposal is 24 hours old) and already used codes | `customers.verification_code` | same |
| A pending proposal cannot be cancelled | No `contact.change.cancel` command exists (CUR-OQ-13). The dialog says "Close"; the proposal expires after 24 hours or a new propose replaces it | `packages/contracts/src/registry.ts` | n/a |
| Save worked but the form stays with "Possible duplicate" | The server returned `POSSIBLE_DUPLICATE` in the committed result (ids only, CUR-003). The form shows the matches and waits for Continue; nothing failed | `customer-form.tsx` `duplicateIdsOf` | `command_id` |
| Deactivate opens a list instead of a confirmation | The person holds a `reserved` or `out` line (CUR-009). Each `out` row links to Propose COLLECT; a `reserved` row links to its rental. The confirm button is never enabled there | `recipientDevicesQuery` in `customers.sql.ts` | `recipient_id` |
| Two admins change a contact at the same time | The owner row is locked; the second waits, then sees the first result | `lockOwner` in `shared.ts` | same |
| `payload_hash` of `contact.verify` can be brute-forced offline | The hash is SHA-256 of the real payload, 6 digits and the owner ids, so anyone who can read `command_log` can try all million codes. Low impact: a code is single-use and dies after 10 minutes or 5 wrong tries, so a recovered code is already useless | `platform.command_log.payload_hash` | n/a |
| The outbox still shows `to` and `customerName` after delivery | The relay strips the code but keeps the rest of the payload on the row (NTF-016 decides retention) | `platform.outbox` | `outboxId`, `topic` |
| Same email proposed again as a first contact | A pending first email can be proposed again with `contact.change.propose`: the earlier proposal is cancelled and a fresh code is sent. `customer.update` and `recipient.update` cannot carry the email (CUR-005) | `contact_event` (`cancelled`, `proposed`) | same |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/api exec vitest run test/customers.test.ts      # Testcontainers Postgres
pnpm --filter @gearlivo/db exec vitest run test/customers-verification.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/customers-notifications.test.ts
```

Find the code that was sent (dev only, before the relay strips it). The code sits in clear text in `platform.outbox.payload` from the moment the command commits until the worker relays the row and strips it (CUR-016 founder note: accepted until NTF-016 seals it). Never copy it into a log or a ticket:

```sql
SELECT payload->>'to' AS to_address, payload->>'code' AS code FROM platform.outbox
 WHERE topic = 'contact.verification.email' ORDER BY created_at DESC LIMIT 1;
```

The browser test (`tests/e2e-web/specs/cur-s03-s07-customer-recipient-verify.e2e.ts`) does not read the outbox. The worker runs in the shared e2e stack and strips the code after delivery, so `verificationCodeFor` in `tests/e2e-web/src/mailpit.ts` polls Mailpit for the "Your code is 123456" email sent to the address and returns the newest code.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| zod | 4.6.7 | https://zod.dev/api | `z.strictObject` rejects unknown keys; `z.never({ error })` gives a custom message for a forbidden key |
| PostgreSQL | 17 (the `postgres:17` image in `packages/db/src/testing/index.ts`) | https://www.postgresql.org/docs/current/sql-grant.html | Column-level `GRANT UPDATE (col, ...)`; partial unique index; `SELECT ... FOR UPDATE` serializes writers |
| GST state codes | n/a | https://www.gst.gov.in | The two-digit state code is the first two characters of the GSTIN. The list in `GST_STATES` is a stand-in for the reference table owned by payments-and-tax-invoices **[unverified against the official list]** |
| Radix Tabs (`@radix-ui/react-tabs` 1.2.4, through `radix-ui` 1.8.4) | 1.2.4 | https://www.radix-ui.com/primitives/docs/components/tabs | The customer detail page tabs: Arrow keys move focus and select, Home and End jump to the first and last tab, and Tab moves focus from the tab list into the open panel (the panel is focusable) |
