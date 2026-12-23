# Notifications: how it works

- **Status:** Draft
- **Last updated:** 2026-12-23
- **Owner area:** `packages/contracts`, `packages/domain`, `packages/db`

**Nothing is connected yet.** The rules, the tables, the email package and, for part D of the [plan](../plans/2026-12-22-notifications.md), the planner ([worker section 10](worker.md#10-notice-planner-built-not-connected-yet)) and the sender ([worker section 11](worker.md#11-notice-sender-built-not-connected-yet)) exist, but the running worker calls neither. There is no webhook or screen, and nothing in the running system writes to the tables. The emails that go out today still come from [notices](notices.md), unchanged.

## 1. What it does, in simple English

Think of a post office rule book: which letters exist, who may refuse them, and by when each must leave. Unlike a post office, the list of letters is fixed in code, so nobody can write a new one. A *notice* is one such system email. *Send-by* is the latest time it is still worth sending.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| NTF-003 | Only catalogue types can be enqueued (the template half of the rule comes with part C) | `packages/contracts/test/notices.test.ts` |
| NTF-005 | Return reminder days at 09:00 org time, without holidays | `packages/domain/test/notice-rules.test.ts`, `notice-rules.property.test.ts` |
| NTF-011 | Locale: contact, then org default, then `en-IN` | `packages/domain/test/notice-rules.test.ts` |
| NTF-017, NTF-019 | Backoff with jitter, 5 retries, never past send-by | `packages/domain/test/notice-rules.test.ts` |
| NTF-024 | Delivery status follows rank, not arrival order | `packages/domain/test/notice-rules.test.ts` |
| NTF-033 | Opt-out check; four types can never be opted out | `notice-rules.test.ts`, `notices.test.ts`, `apps/api/test/customers.test.ts` |
| NTF-037 | Only the `email` channel is enabled | `packages/domain/test/notice-rules.test.ts` |
| NTF-051, NTF-052 | Platform catalogue with owner, recipient kind, storage, send-by | `packages/contracts/test/notices.test.ts` |
| NTF-057 | Which org types v1 sends | `packages/contracts/test/notices.test.ts` |

## 3. The step-by-step flow

Planned flow: business event in the outbox, planner, notice, send job, attempt, provider webhook.

1. **Screen:** the customer form (`apps/web/src/app/customers/customer-form.tsx`) offers the opt-out types from the catalogue.
2. **SDK:** n/a, unchanged.
3. **API:** `customer.*` and `recipient.*` payload schemas refuse the four essential types with `VALIDATION_FAILED`.
4. **DB:** the `comms` tables exist; only the unconnected planner and sender write to them. See [comms-tables](comms-tables.md).
5. **Outbox:** n/a until the planner is connected.

| Rule | File |
|---|---|
| Catalogues, v1 list, opt-out types, launch locales | `packages/contracts/src/notices.ts` |
| Status rank, channel, locale, preferences, reminder days, send-by, backoff | `packages/domain/src/notice-rules.ts` |
| The fact each type claims, what a retry may do | `packages/domain/src/notice-send-rules.ts` |

## 4. Where the data lives

Notices, attempts and the send queue live in the `comms` schema ([comms-tables](comms-tables.md)), empty in the running system. Opt-outs are the existing `opted_out_notice_types` column on `customers.customer` and `customers.recipient`.

A `link_issued` opt-out saved before this change stays in the row. `preferenceSuppression` ignores it, the form does not show it, and the next time a person saves preferences the list is written without it.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `VALIDATION_FAILED` when saving preferences | The list holds a type that cannot be opted out | `packages/contracts/src/notices.ts` | `request_id`, `org_id`, `command_id` |
| No return reminder days at all | The working-day set passed in is empty (an org that saved no working hours) | `returnReminderOccurrences` | n/a until part F |
| A send-by falls an hour before the end of the due day | The zone's clock skips midnight that night (for example `America/Santiago`) and the wrong one of two offset readings was taken | `orgInstantAt` in `packages/domain/src/notice-rules.ts` | n/a until part D |
| A test in `comms-catalogue.test.ts` fails after adding a notice type or status | The code list changed but the database list did not | Add a migration that changes the CHECK constraint | n/a |
| `sendByOf` returns `undefined` | The caller did not pass the fact the rule needs | `packages/domain/src/notice-rules.ts` | n/a until part D |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/domain test      # runs under UTC and Pacific/Kiritimati
pnpm --filter @gearlivo/contracts test
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| `Intl.DateTimeFormat` | ECMA-402 | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat | `formatToParts` with `timeZone` and `hourCycle: 'h23'` gives the wall clock of an instant |
