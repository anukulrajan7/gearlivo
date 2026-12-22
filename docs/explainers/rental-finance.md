# Rental finance: pricing and the ledger core

- **Status:** Current
- **Last updated:** 2026-12-22
- **Owner area:** `packages/domain/src/{pricing,ledger,money,org-date}.ts`, `apps/api/src/modules/finance/`, `packages/db/migrations/0570`, `0571`, `0680` and `0690`, `apps/worker/src/invoice/`

## 1. What it does, in simple English

A price policy says "this laptop model costs this much per day (or week), from this date". A preview adds up a rental from those prices and gives back one price snapshot, which the rental stores so a later price change never touches it. The ledger is a book where money is only ever added: a posted charge, a recorded payment, or a reversal that cancels an earlier line. Nothing is edited or deleted. Rent is owed from the contract start date, so a rental that starts next week posts nothing today and posts its rent when the day arrives.

On top of that core, staff can charge for a late return, damage, a missing accessory or a service, and write down money that arrived outside the app. A big charge waits for a second person; a small one is billed at once. What a customer owes is added up from the ledger every time it is read, like totalling a khata, so there is no stored balance that could drift.

Staff can also turn billed charges into a numbered draft invoice and get it as a PDF (section 7). It is always marked "Draft, not a tax invoice".

The rental page on the web has the money panel: record a payment, propose a charge, reverse an entry ([rentals-web.md](rentals-web.md)).

Not built yet: the statement PDF, the draft invoice screen, monthly billing and tax invoices.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| RF-001, RF-002 | Policy fields; `pricePolicy.create` only when the model and basis have no policy | `apps/api/test/finance-pricing.test.ts` |
| RF-003 | Windows never overlap (exclusion constraint, advisory lock, `POLICY_WINDOW_OVERLAP`) | `apps/api/test/finance-pricing.test.ts`, `packages/db/test/slice2-tables.test.ts` |
| RF-004, RF-005 | `pricePolicy.supersede` ends the old window the day before; the only allowed UPDATE is `effective_to` once | `apps/api/test/finance-pricing.test.ts` |
| RF-006 | Rupees to paise, two decimals at most, never rounded | `packages/domain/test/pricing.test.ts` |
| RF-007, RF-008, RF-011 | `pricing.preview` is a read-only online read; policy effective on the start date; `NO_PRICE_POLICY` with no partial total | `apps/api/test/finance-pricing.test.ts`, `packages/domain/test/pricing.test.ts` |
| RF-009, RF-010 | Whole periods, end date counted; bigint paise; the one half-up rounding (late fee, not wired yet) | `packages/domain/test/pricing.test.ts` |
| RF-015 | `preview_hash` over the inputs and the resolved policy ids and rates | `packages/domain/test/pricing.test.ts`, `apps/api/test/finance-pricing.test.ts` |
| RF-016 | The snapshot shape; rent posts from the line snapshot, not from today's policy | `packages/domain/test/pricing.test.ts`, `apps/api/test/finance-ledger.test.ts` |
| RF-017, RF-033 | Append-only ledger, amount above zero, idempotency key per organization | `apps/api/test/finance-ledger.test.ts`, `packages/db/test/finance-posting.test.ts` |
| RF-018, RF-056 | Rent from the start date for daily and weekly lines; cancel after start reverses it | `apps/api/test/finance-ledger.test.ts`, `packages/domain/test/ledger.test.ts` |
| RF-019 | Online-only commands, same `command_id` returns the stored result | `apps/api/test/finance-pricing.test.ts` |
| RF-022, RF-025, RF-026 | The charge table and its database rules | `packages/db/test/finance-posting.test.ts` |
| RF-012..014 | Late, service and extension previews; they write nothing | `packages/domain/test/money.test.ts`, `apps/api/test/charges-payments.test.ts` |
| RF-020, RF-038 | Billed, collected, due and credit from the ledger; estimates and deposits shown apart | same |
| RF-021..027 | Propose, approve, reject and withdraw a charge | `apps/api/test/charges-payments.test.ts` |
| RF-029 | Only a signed-in person reaches the charge and payment commands | same |
| RF-030..037 | Record and reverse a payment; repeated reference; more money than is due | same |
| RF-039..041, RF-051, RF-057 | Statement, receivables, rental money, pending approvals, and who sees what | same |
| RF-028 | A reversal is a new row, linked, full amount, once | `apps/api/test/finance-ledger.test.ts`, `packages/db/test/finance-posting.test.ts` |
| RF-040 | `posted_on` is the organization-timezone date | `packages/db/test/finance-posting.test.ts`, `apps/api/test/finance-ledger.test.ts` |
| RF-043 | The SDK wrappers and hooks for charges, payments and invoices | `packages/sdk/test/core/money.test.ts` |
| RF-044 | A draft copies billed charges once and never changes; nothing billed is `INVOICE_EMPTY` | `apps/api/test/draft-invoices.test.ts` |
| RF-045 | Gapless numbers per organization; a failed create gives its number back | same |
| RF-046 | Each line says if its laptop came back; the rental and deposit do not change | `apps/api/test/draft-invoices.test.ts`, `apps/worker/test/invoice.test.ts` |
| RF-047 | The PDF, its DRAFT marks, stored versions and file hash. Only Latin and Devanagari fonts are bundled so far | same |
| RF-048 | No tax on a draft; a tax charge is left out | same |
| RF-050 | Permission first, two-organization isolation, 401, 403, 429, audit of denials | `apps/api/test/finance-pricing.test.ts` |

## 3. The step-by-step flow

```
price policy                                       rental
  Settings -> Rates                                  GP-001 shows a preview
  pricePolicy.create / .supersede  (batch route)     POST /v1/pricing/preview  (read)
        |                                                   |
        v                                                   v
  finance.price_policy  (own windows, one UPDATE)    buildRentalPreview(input, policies)  [domain, pure]
                                                            |
                                                            v   PriceSnapshot + preview_hash
rental.reserve (S2-T6) stores the snapshot on each rental_line
        |
        v   start date reached (at reserve, or by the daily job)
postRentCharges(tx, ctx, {today})  -> finance.charge (posted, approver system)
                                   -> finance.ledger_entry (charge_posted, source 'rent', key rent:<line>)
        |
        v   cancel after start, before dispatch
reverseRentCharges -> reverseCharge -> reverseLedgerEntry -> one 'reversal' row per charge, charge marked reversed
```

### Charges and payments

```
charge.propose  -> rental, line and item checks -> server works out the late fee again
      |
      v   "charges and fees" approval point (default: on, 2,000 rupees)
  below, or point off               at or above
      |                                 |
      v                                 v
  posted, approver "system"         proposed  -> charge.approve (not the proposer, or a solo owner with a reason) -> posted
      |                                       -> charge.reject  (owner, or the proposer withdraws)               -> rejected
      v
  one charge_posted entry  -> charge.reverse (owner) -> one reversal entry, charge marked reversed

payment.record -> reference already used? DUPLICATE_PAYMENT_REFERENCE  (send again with acknowledge_duplicate)
               -> more than the due?      OVERPAYMENT_NEEDS_CONFIRMATION (send again with acknowledge_overpayment)
               -> one payment_recorded entry -> payment.reverse (owner) -> one reversal entry
```

**Lock order** in every money command: rental row, customer balance, then charge row or payment reference. `rental.cancel` holds the rental row and then reverses rent, so a command that took the charge first could deadlock with it.

- SDK: `createMoneyCommands`, `createMoneyReads` and the hooks in `packages/sdk/src/react/money-hooks.ts`. The rental money panel uses them; see [rentals-web.md](rentals-web.md).
- Who reads what: the owner reads everything; operations reads one rental at a time and never a customer total; warehouse and technician get 403.
- API: `pricePolicy.create` and `pricePolicy.supersede` run through the batch route (pipeline order of CMD-008). `POST /v1/pricing/preview` is a plain authenticated read under `/v1/*`, so it gets the same body limit, rate limits and organization scope. It needs `finance.read` in any scope, so owner and operations pass, warehouse and technician get 403.
- DB: tenant tables with forced row-level security; the preview runs in a transaction set `READ ONLY`.
- Outbox: `finance.price_policy.created` and `finance.price_policy.superseded`. The worker leaves unknown topics pending until a consumer exists.

### The price snapshot (what `rental.reserve` stores)

```json
{
  "snapshot_version": 1,
  "rate_basis": "weekly",
  "start_on": "2026-12-15",
  "end_on": "2027-01-05",
  "lines": [
    { "line_index": 0, "model_id": "<uuid>", "policy_id": "<uuid>", "policy_version": 1, "rate_basis": "weekly",
      "rate_paise": 250000, "billable_periods": 4, "subtotal_paise": 1000000, "late_fee_bp": 10000, "expected_deposit_paise": 1000000 }
  ],
  "total_paise": 1000000,
  "expected_deposit_total_paise": 1000000,
  "policies": [ { "policy_id": "<uuid>", "version": 1 } ],
  "preview_hash": "<64 hex>"
}
```

Each line maps one to one to the `rental.rental_line` snapshot columns of migration 0510 (`policy_id`, `rate_basis`, `rate_paise`, `billable_periods`, `late_fee_bp`, `expected_deposit_paise`). Paise are JSON integers kept below 2^53 by the caps (rate at most 10,000,000,000 paise, at most 3,660 periods, at most 100 lines). `expected_deposit_paise` is null when the policy has none.

## 4. Where the data lives

```
finance.price_policy   (0530)  window EXCLUDE (org, model, basis, daterange); trigger: one UPDATE of effective_to
finance.charge         (0570)  rental_id NOT NULL; state proposed|posted|rejected|reversed; UPDATE only on decision columns
finance.ledger_entry   (0530 + 0571)  append-only; + source, idempotency_key, posted_on; charge_id -> finance.charge
                       (0680)  + received_on, note, duplicate_of_entry_id; finance.charge gains note
finance.invoice_counter    (0690)  one row per organization: prefix and last number; the only invoice table with UPDATE
finance.invoice_draft      (0690)  insert-only; number unique per organization; snapshot of the customer
finance.invoice_draft_line (0690)  insert-only; one row per charge, amount and return status copied
finance.invoice_document   (0690)  insert-only; one stored PDF per draft, locale and versions, with its SHA-256
```

Ledger entry types (a deposit entry always names a line; sign comes from the type, amounts are above zero):

| Type | Written by | Counts in the customer net? |
|---|---|---|
| `charge_posted` | `postRentCharges`, `charge.propose` (auto-posted), `charge.approve` | yes (adds) |
| `payment_recorded` | `payment.record` | yes (subtracts) |
| `reversal` | `reverseLedgerEntry`, `reverseCharge` | yes, undoes its target |
| `deposit_held` | `deposit.record` (S2-T9, [deposits.md](deposits.md)) | no, shown apart (RF-038) |
| `deposit_released` | `deposit.release` (S2-T9) | no |
| `deposit_adjusted` | `deposit.adjust.approve` (S2-T9) | no |

Database rules that back the API checks (the database is the last word):

- One rent charge per rental line (`charge_one_rent_per_line`); one live charge per discrepancy or finding (RF-025).
- One `charge_posted` entry per charge; one reversal per entry (0530); a reversal never exceeds the entry it reverses and never crosses customers (`ledger_reversal_guard`).
- `(org_id, source, idempotency_key)` is unique, so a repeated command or a later provider callback cannot post twice.
- `posted_on` is filled by a trigger from `occurred_at` and the organization timezone, UTC when the organization has no row.
- A charge takes its customer from its rental (AFTER INSERT trigger, so the row-level security check on `org_id` runs first).

Choices where the spec was not exact (founder review):

- Monthly is deferred: the preview refuses it (`VALIDATION_FAILED`), `rentDueOn` skips monthly lines, and the one-rent-per-line index only covers rows without a `billing_period_id`. The recurring-billing task drops and recreates that index and adds the period link.
- The basis of a rental is the one asked for; the preview never picks the cheaper of daily and weekly.
- `pricePolicy.create` answers `POLICY_WINDOW_OVERLAP` (naming the existing window and pointing to supersede) whenever the model and basis already have any policy, because RF-002 lists no other code for it.
- `pricePolicy.supersede` copies the old deposit and late-fee setting unless the new payload sets them (a null deposit clears it). The new version is the old version plus one.
- `supersede` of a policy that is already closed is `STALE_STATE`; a start date before today in the organization timezone, or on or before the current start, is `POLICY_DATE_INVALID`.
- The ledger grants no UPDATE, so `FOR UPDATE` is not available on it; concurrent reversals of one entry queue on a transaction advisory lock.
- No new permission keys: all eight already exist in the matrix. `PRICE_CHANGED` is not added here; `rental.reserve` (S2-T6) owns it.
- The pg-boss job for RF-056 is not wired. `postRentCharges` is its body (call it once per organization inside `withOrgTx`, actor `system`, reason `scheduled_period`).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `POLICY_WINDOW_OVERLAP` on create | The model and basis already have a policy | `finance.price_policy` rows for the model | `request_id`, `org_id`, `command_id` |
| `23P01` on `price_policy_no_window_overlap` | A raw insert, not the command; the command pre-checks under an advisory lock | the constraint | same |
| `NO_PRICE_POLICY` on preview | No policy for that model and basis covers the start date | detail names the line number | `request_id`, `org_id` |
| `permission denied` on `FOR UPDATE` of the ledger | The ledger is append-only; use the advisory lock | `reverseLedgerEntry` | n/a |
| Rent not posted | Line has no snapshot, is released, is monthly, rental is draft or cancelled, or the start date is in the future | `postRentCharges` SQL filter and `rentDueOn` | `org_id`, `rental_id` |
| `23505` on `ledger_entry_idempotency_key` | A second post with the same source and key; the helper returns the first entry instead | `postLedgerEntry` | same |
| `a reversal cannot exceed ...` or `... belongs to the rental ...` | Reversal amount above the original, or a different rental | trigger `ledger_reversal_guard` | same |
| `VALIDATION_FAILED` mentioning `reverseCharge` | `reverseLedgerEntry` was given a `charge_posted` entry | use `reverseCharge` | same |
| `CHARGE_DUPLICATE_LINK` | The discrepancy or finding already has a live charge or deposit deduction | the id in the problem extensions | same |
| `VALIDATION_FAILED` on a late fee | The amount differs from the server's estimate, or the line already has a late fee; send `amount_reason` | `estimate_paise` or `charge_id` in the extensions | same |
| `INVALID_TRANSITION` on `charge.approve` | Already decided, or the rental was cancelled after the proposal | `finance.charge.state`, `rental.rental.status` | same |
| An estimate disappeared | Its late fee was proposed or billed, or the rental was cancelled | `loadEstimates` in `finance/balance.ts` | n/a |
| `40P01` deadlock | A new command broke the lock order above | `shareRental` must come first | `request_id` |
| `INVOICE_EMPTY` | None of the chosen charges is billed: they are waiting, rejected, reversed or tax | `finance.charge.state` and `kind` | same |
| A chosen charge is missing from the draft | It was not billed, or it is tax; the result lists it in `excluded_charge_ids` | `finance/commands/invoice.ts` | `command_id` |
| Drafts of one organization are slow to create | Another create holds the counter row until it commits | `finance.invoice_counter` locks | `org_id` |
| The PDF link stays 404: job not queued | The `invoice.pdf.render` outbox row is unpublished, because the worker is down, has no `S3_*`, or used up its attempts | `platform.outbox` (`published_at`, `attempts`) | `orgId`, worker log |
| The PDF link stays 404: job failed | The render failed 4 times (first try and 3 retries); send `invoice.renderPdf` again after the cause is fixed | `pgboss.job` where `name = 'invoice-render'` and `state = 'failed'`, column `output` | `orgId`, `invoiceId`, `outcome` |
| Empty boxes in a name on the PDF | The name is in Telugu, Tamil, Kannada or Bengali, whose fonts are not bundled yet | `apps/worker/assets/fonts/` | n/a |
| A render failed with "browser has been closed" | Fixed 2026-12-22: the browser was replaced while another queue was still printing. It is now replaced only when idle | `apps/worker/src/contract/chromium.ts` | `invoiceId` |
| `charge_amount_paise_max` / `ledger_entry_amount_paise_max` | Amount above 9007199254740991 paise (RF-010) | the caller should have refused it first | same |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/domain test                       # pricing and ledger rules, no database
pnpm --filter @gearlivo/db exec vitest run test/finance-posting.test.ts
pnpm --filter @gearlivo/api exec vitest run test/finance-pricing.test.ts test/finance-ledger.test.ts test/charges-payments.test.ts test/draft-invoices.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/invoice.test.ts   # needs Docker, Chromium and pdftotext
```

To see why a balance is what it is, list the customer's rows of `finance.ledger_entry` ordered by `seq`: charges add, payments subtract, and a reversal undoes the row in `reverses_entry_id`. Deposit rows do not count.

To see what a preview returns, send a signed-in `POST /v1/pricing/preview` with `{ "start_on", "end_on", "rate_basis": "daily", "lines": [{ "model_id": "..." }] }`. The same input always gives the same JSON and the same `preview_hash`.

`preview_hash` covers exactly `rate_basis`, `start_on`, `end_on` and, per line, `model_id`, `policy_id`, `policy_version`, `rate_paise`, `late_fee_bp` and `expected_deposit_paise`; it does not cover totals, periods or `line_index`, so `rental.reserve` (S2-T6) must re-run the preview and compare this hash before it prices anything.

The preview route is declared `x-route-kind: 'staff-read'`: an authenticated, org-scoped read that needs `finance.read` and runs in a READ ONLY transaction (`withReadOnlyOrgTx`). There is no route-kind registry or CI check in the repo yet (STD-API-50 asks for one), so nothing is registered.

## 7. Draft invoices

A draft is a photo of the bill, not the bill itself: later changes to the customer, the rental or a charge never reach it.

1. `invoice.createDraft` locks the rentals, then the charges, keeps the billed ones, takes the next number from `finance.invoice_counter` and inserts `finance.invoice_draft` with its lines.
2. The counter row stays locked until commit. So drafts of one organization are created one at a time, and in exchange numbers have no gaps.
3. `invoice.renderPdf` adds an `invoice.pdf.render` outbox row. The worker (`apps/worker/src/invoice/`) prints the stored snapshot, uploads the file and inserts `finance.invoice_document` with its versions and SHA-256.
4. `GET /v1/finance/invoices/{id}/pdf` signs a link that works for 120 seconds, and answers 404 until the file exists.

No ledger entry is written, and no tax is computed (RF-048). Tests: `apps/api/test/draft-invoices.test.ts` and `apps/worker/test/invoice.test.ts`.
The web screens (RF-S10) are in [rentals-web.md](rentals-web.md).

## 8. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL exclusion constraints | 17 | https://www.postgresql.org/docs/17/sql-createtable.html#SQL-CREATETABLE-EXCLUDE | Window overlap is refused by the index; a concurrent insert waits, then fails `23P01` |
| PostgreSQL `INSERT ... ON CONFLICT` | 17 | https://www.postgresql.org/docs/17/sql-insert.html#SQL-ON-CONFLICT | Partial unique index as arbiter needs the same `WHERE` predicate; `DO NOTHING` returns no row |
| PostgreSQL `SET TRANSACTION` | 17 | https://www.postgresql.org/docs/17/sql-set-transaction.html | `READ ONLY` makes any write in the transaction fail |
| PostgreSQL explicit locking | 17 | https://www.postgresql.org/docs/17/explicit-locking.html | `FOR UPDATE` needs UPDATE privilege; advisory transaction locks release at commit |
| MDN `Intl.DateTimeFormat` | n/a | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat | `en-CA` formats `YYYY-MM-DD`; `timeZone` converts an instant to an org date without the host zone |
| Spec `rental-finance` | Approved 2026-12-18 | `docs/specs/rental-finance/spec.md` | RF-001..011, 015..019, 056; decided defaults RF-OQ-01..04 |
