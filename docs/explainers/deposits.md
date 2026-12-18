# Deposits: record, release and deductions

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/deposits/`, `packages/domain/src/deposit.ts`, `packages/contracts/src/deposit-commands.ts`, `packages/db/migrations/0640`

## 1. What it does, in simple English

A deposit is money the customer leaves with you while they hold your laptops. Think of a cloakroom token: you hand over a bag, get a token, and at the end you return exactly what is left of what you took in. Three things can happen to a line's deposit. It can be **held** (the customer paid it), **released** (you paid it back), or **adjusted** (you keep part of it for a missing charger or damage). A deduction is never applied at once: someone proposes it, and a different person (the owner) approves or rejects it. The ledger is a book where money is only added, so the balance of a line is always worked out from its entries and never stored.

The spec names the commands `deposit.record` and `deposit.release` (the task brief called them collect and refund). They are the same ideas.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-029 | `deposit.record` posts one `deposit_held` entry per line, capped by the line's expected deposit | `apps/api/test/deposits.test.ts` |
| GP-030 | `deposit.release` posts `deposit_released` only for a returned line, never more than what is left | `apps/api/test/deposits.test.ts` |
| GP-031 | A deduction is a proposal; approval by another user posts `deposit_adjusted` | `apps/api/test/deposits.test.ts` |
| GP-032 | Deposit commands of one rental are serialised; released + adjusted never passes held | `apps/api/test/deposits.test.ts`, `packages/domain/test/deposit.test.ts` |
| GP-033 | Ledger rows cannot be updated or deleted; a reversal gives an amount back | `apps/api/test/deposits.test.ts` |
| GP-OQ-22 (A2) | `deposit.adjust.reject`: owner rejects, proposer withdraws, reason code required | `apps/api/test/deposits.test.ts` |
| GP-079 | `GET /v1/deposits/pending-adjustments` for Home, with `solo_eligible` | `apps/api/test/deposits.test.ts` |
| WSP-053, WSP-054, WSP-055 | A sole owner approves their own proposal with a reason; audited as `self_approved` | `apps/api/test/deposits.test.ts` |
| CMD-010, CMD-011, CMD-012 | Replay, payload mismatch, parallel duplicate | `apps/api/test/deposits.test.ts` |
| PRD 5.2 #10 | A repeated refund posts one entry only | `apps/api/test/deposits.test.ts` |

## 3. The step-by-step flow

```
Deposit panel (web) / Today "Needs your approval" (mobile)      [screens come later]
        |  SDK command (online-only, money gate)
        v
POST /v1/commands/batch  -> can() -> validate -> transaction
        |                       |
        |        lockRentalDeposits: pg_advisory_xact_lock(org, rental) + FOR SHARE on the rental
        |                       |
        |   deposit.record   -> checkDepositCollect  -> postLedgerEntry deposit_held
        |   deposit.release  -> lineBalance - pending -> postLedgerEntry deposit_released
        |   adjust.propose   -> finance.deposit_adjustment (no ledger)
        |   adjust.approve   -> decideApproval (member lock) -> postLedgerEntry deposit_adjusted -> decision row
        |   adjust.reject    -> decision row (rejected, reason_code) (no ledger)
        v
platform.outbox: deposit.recorded / released / adjustment_proposed / adjusted / adjustment_rejected
```

- API: five commands through the batch route, all `online-only`, gate class money. One staff read, `GET /v1/deposits/pending-adjustments` (`x-route-kind: 'staff-read'`, READ ONLY transaction).
- Permissions: `deposit.record`, `deposit.release`, `deposit.adjust.propose` (owner, operations); `deposit.adjust.approve` (owner, not the proposer, or the solo exception); `deposit.adjust.reject` (owner; operations only for their own proposal, a deferred scope checked by the handler).
- Cancelled rental: a held deposit does not block `rental.cancel`. After the cancel, `deposit.release` is allowed for any line of that rental (line `returned` or rental `cancelled`), so the money goes back through the same command; an active, unreturned line stays refused.
- Reversals: `reverseEntry` takes the deposit lock of the rental first and the `ledger_reversal:` lock second (this order everywhere), so a reversal and a release queue. Reversing a hold is refused (`VALIDATION_FAILED`, "hold already released or adjusted") when the balance would go negative. `depositBalance` never clamps; `checkDepositReversal` is the guard that returns a typed refusal before the reversal is posted.
- Rejection and withdrawal are one command. The proposer who rejects is "withdrawing" (`withdrawn: true` in the result, reason code `withdrawn` is typical).

### The numbers

Per line: `remaining = held - released - adjusted`, where a reversal of an entry undoes it (`depositBalance`, pure, in `packages/domain`). A new release or deduction may take at most `remaining - pending`, where `pending` is the sum of undecided proposals on that line. This is why approving a deduction cannot fail later because someone released the money in between. All amounts are integer paise (`bigint`), at most `MAX_LEDGER_AMOUNT_PAISE`.

## 4. Where the data lives

```
finance.ledger_entry               deposit_held | deposit_released | deposit_adjusted (+ reversal); INSERT and SELECT only; trigger blocks UPDATE and DELETE
finance.deposit_adjustment         the proposal: line, amount, reason, discrepancy_id or finding_id (foreign keys, 0634), detail jsonb (0640, now unused)
finance.deposit_adjustment_decision  one row per adjustment (UNIQUE): approved (+ ledger_entry_id, solo fields) or rejected (+ reason_code, 0640)
```

All three have `org_id`, forced row-level security and INSERT and SELECT grants only. The state of an adjustment is derived: no decision row means pending.

Idempotency keys (ledger source `deposit`): `deposit_held:<command_id>:<line>`, `deposit_released:<command_id>:<line>`, `deposit_adjusted:<adjustment_id>`. The last one means an adjustment can only ever post once, even if two approvals race past the decision row check.

Choices where the spec was not exact (founder review):

- Command and entry names follow the spec (`deposit.record`, `deposit.release`, `deposit_held`, `deposit_released`), because the database CHECK on `ledger_entry.type` and the permission matrix already use them.
- `deposit.release` without an amount releases the whole remaining balance; a partial amount is allowed (GP-030 says "at most"). A repeat after the line is paid out is `DEPOSIT_ALREADY_RELEASED` (new code, spec section 5.2 row added). A partial repeat of the same amount is indistinguishable from a real second partial release, so it is allowed while balance remains.
- The cap on `deposit.record` is the line's `expected_deposit_paise` (set at reserve). A line with no expectation takes no deposit; set one with `deposit_total_paise` at reserve.
- Deposit adjustment is always on (WSP-023), so every proposal needs approval. The approval point's `thresholdPaise` is not used for deposits.
- Typed reasons: a proposal carries free text `reason` (3 to 200 characters) plus a discrepancy or finding id; a rejection carries `reason_code` of `wrong_amount`, `not_justified`, `duplicate` or `withdrawn`. The list is agent-proposed and now also a database CHECK in 0640; the founder confirms it in GP-OQ-30.
- One item (discrepancy or finding) can have one live deduction (pending or approved); a rejected one frees it (RF-025 spirit).
- `discrepancy_id` and `finding_id` are real composite foreign keys (migration 0634) to `rental.discrepancy (org_id, id)` and `rental.inspection_finding (org_id, id)`. `discrepancyExists` and `findingExists` in `shared.ts` answer with a plain yes or no, so an unknown or foreign-org id is `VALIDATION_FAILED` before the insert. The old `discrepancy_ref_unverified` flag is gone from the proposal result.
- GP-030: `deposit.release` is refused with `INVALID_TRANSITION` while the line has a discrepancy with no `rental.discrepancy_resolution` row (the spec names no code for it). No command writes a resolution yet (GP-OQ-33), so a line with any discrepancy cannot be released until that command exists, including after a deduction for it is approved. An undecided finding does not block a release yet, because a finding has no decision record.
- Not built here: RF-032 duplicate payment reference check on deposit entries (waits for the shared payment-reference helper of `payment.record`).
- The read returns, for a viewer who may approve, the pending items they did not propose, plus their own when they are the only possible approver. Operations gets an empty list (200), warehouse and technician 403.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `DEPOSIT_ALREADY_RELEASED` | The line's balance is zero after a release (a repeat refund, PRD 5.2 #10) | `finance.ledger_entry` for the line | `request_id`, `org_id`, `command_id` |
| `VALIDATION_FAILED` "only N paise can be released" | A pending deduction holds back part of the balance | `finance.deposit_adjustment` without a decision | same |
| `VALIDATION_FAILED` "more than its expected deposit" | Collecting twice, or a line with no expected deposit | `rental.rental_line.expected_deposit_paise` | same |
| `INVALID_TRANSITION` on release | The line is not `returned` and its rental is not `cancelled` | `rental.rental_line.status`, `rental.rental.status` | same |
| `VALIDATION_FAILED` "hold already released or adjusted" on a reversal | Reversing a `deposit_held` entry whose money was already released or adjusted would make the balance negative | `reverseEntry` in `finance/ledger.ts`, ledger entries of the line | same |
| `STALE_STATE` "already decided" | Approve and reject raced, or a double tap | `finance.deposit_adjustment_decision` | same |
| `FORBIDDEN ... solo_eligible: true` | Owner approving their own proposal without `soloApproval` | request payload | same |
| `FORBIDDEN` on reject (audit `scope_denied`) | Operations rejecting a proposal of someone else | `deposit_adjustment.proposed_by` | same |
| `VALIDATION_FAILED` "no longer covers this deduction" | A reversal lowered the held amount after the proposal | ledger entries of the line | same |
| `permission denied` / `append-only` on the ledger | A raw UPDATE or DELETE; use a reversal | `finance.append_only_guard` | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/domain exec vitest run test/deposit.test.ts
pnpm --filter @gearlivo/api exec vitest run test/deposits.test.ts
```

To see a line's balance, list its entries in order: `SELECT type, amount_paise, reverses_entry_id FROM finance.ledger_entry WHERE rental_line_id = '<id>' ORDER BY seq;` Then held minus released minus adjusted, with reversals undoing their target.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL advisory locks | 17 | https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS | `pg_advisory_xact_lock` queues transactions and releases at commit |
| PostgreSQL `SELECT ... FOR SHARE` | 17 | https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE | Share lock on the rental row makes a concurrent cancel wait |
| Spec `rental-golden-path` | Approved 2026-12-18 | `docs/specs/rental-golden-path/spec.md` | GP-029..033, GP-055, GP-077, GP-079, GP-OQ-22 |
| Spec `workspace-and-team` | Approved 2026-12-18 | `docs/specs/workspace-and-team/spec.md` | WSP-023, WSP-053..055, Appendix A.5 |
