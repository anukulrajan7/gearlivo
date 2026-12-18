# Recurring billing and swaps: monthly billing schedule (v1 slice) — spec

- **Kind:** Full for the v1 slice (RNT-13). Everything marked **not in v1 slice** stays outline content (v1.x / P1) inside this file and is not buildable until promoted.
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01: RBS-036 says the schedule preview sits in the new-rental price summary (GP-082), not a "review step". No behaviour change. Status stays Draft.
- **PRD IDs owned:** RNT-13 (P0, v1 slice, per [prd-addendum-proposal](../../strategy/prd-addendum-proposal.md)) · RNT-10 (P1, narrowed to proration and mid-term changes: not in v1 slice) · RNT-11 (P1: not in v1 slice) · FIN-06 (P1: not in v1 slice)
- **PRD IDs contributed:** RNT-03 (the period maths of RF-009 are reused, not changed), FIN-01 (period charges are ordinary ledger entries), FIN-04 (a period charge is invoiceable on its own), RNT-06 (how an extension or shortening changes future periods)
- **§5.2 scenarios tested:** #9, schedule side only (an extension that conflicts with the next renter changes no period): RBT-021
- **Research:** [`docs/research/recurring-billing-and-swaps.md`](../../research/recurring-billing-and-swaps.md), non-overlap verdict **CLEAR**
- **ADRs:** [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) (scheduled posting job) · [ADR-0004](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md). No new ADR for the v1 slice. The swap part (not in v1 slice) also uses [ADR-0001](../../architecture/adr/0001-reservation-concurrency.md).
- **Depends on specs:** [rental-finance](../rental-finance/spec.md) (ledger, price snapshot, RF-009 period maths, RF-018, RF-056), [extensions](../extensions/spec.md) (date amendments), [rental-golden-path](../rental-golden-path/spec.md) (reserve, cancel, return), [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md)
- **Platforms:** Web admin (schedule, repost). Mobile (RN CLI): schedule read-only for owners. No external link page.
- **Prefixes:** requirements `RBS-` · tests `RBT-` · screens `RBS-S` · open questions `RBS-OQ-` · copy namespace `rbs.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md) §10 (money). New values are proposed in §5.z only.

**How to read this file.** Every requirement carries a **Slice** tag. `v1` is built for the first release (RNT-13). `v1.x` is kept from the outline so nothing is lost, and is **not in v1 slice**. A v1.x requirement has a test row too, but nobody builds it until its promotion criteria (§10) are met.

**Money rule for the whole file:** money is integer paise and append-only. A correction is a `reversal` plus, if needed, a new `charge_posted`. Nothing is edited in place.

## 1. Job to be done

**Priya** runs a laptop-rental business. Northwind rents 20 laptops for 6 months. Today (RF-018) the whole 6 months of rent is posted as one charge on day one, so she cannot send Northwind a bill for November and another for December. Her accountant raises a bill each month by hand.

What she wants (**v1 slice, RNT-13**):

- Reserve the rental once. The system splits the term into whole months and posts each month's rent on the first day of that month.
- See, on the rental, a list of months: which are billed and which are coming, with dates and amounts.
- When the rental is extended, shortened, returned early or cancelled, see the future months change, and see every correction as a reversal, never as an edit.
- Pick one month's charge and make a draft invoice for it (and, after CA sign-off, a GST tax invoice: [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md)).

**Later (not in v1 slice):** charge only for the days a unit was used when it is swapped mid-month, and price an upgrade or a downshift with a preview and an approval (RNT-10, RNT-11, FIN-06).

Evidence that would show the need for the later part (kept from the outline):

- Orgs with monthly or long-term rentals redoing invoices by hand after swaps or part-month changes.
- Disputes or write-offs caused by swap pricing.
- Requests for "auto monthly invoice" and "swap with price difference" in support or trial feedback.
- Prototype screens `swap` and `receivables` show the intended later flows.

## 2. Scope

### 2.1 In the v1 slice (RNT-13)

| In | Out of the v1 slice (and where it goes) |
|---|---|
| A billing schedule per **monthly** rental line: whole periods with dates and amounts, generated at reserve from the price snapshot | Daily and weekly lines keep one charge for the whole term (RF-018 unchanged). A schedule for them is v1.x (RBS-113) |
| A scheduled job that posts each period as its own `charge_posted` on its period start date, with `effective_from` | Proration, part periods, day-count basis → v1.x (RBS-101..104) |
| What happens to future periods on extend, shorten, early return and cancel. Corrections as reversals | Swap and upgrade/downshift pricing, approval, overlap days → v1.x (RBS-105..110) |
| The schedule shown on the rental (web, and read-only on mobile) | Receivables with recurring periods, aged buckets → v1.x (RBS-114) and `insights-and-analytics` |
| Repost of a period whose charge was reversed in error | Pause a schedule; auto-created draft invoice per period → v1.x (RBS-111, RBS-112) |
| An invoice of one period's charge through the existing draft invoice (RF-044) | Tax invoice per period → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) (FIN-11) |
| The change list for rental-finance and extensions (§5.z) | Editing rental-finance or extensions: not done here |

Never in this spec: collecting money. **RBS never debits a customer.** Generating or posting a period only creates what is owed. Any auto-debit belongs to [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) and must follow the RBI e-mandate framework (RBS-OQ-06).

### 2.2 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. A billing period belongs to one rental line (`rental_line_id` is `NOT NULL`). There is no free-standing plan or subscription. |
| Can people send free-form messages to each other here? | No. A repost carries a reason code and at most one short note (200 characters). No notices are sent in v1. |
| Would this look at home in a generic project or helpdesk tool? | No. It is the monthly rent of a specific laptop on a specific rental. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| A subscription-billing platform with plans, coupons and trials | Only rental-line periods generated from the rental's own snapshot rate and dates. No plans, coupons or free trials of rentals |
| Recurring schedules become generic repeating tasks | A schedule is a list of billing periods on one rental line, not a recurring work item |
| Swap becomes an open workflow builder | (Not in v1 slice.) One fixed swap pricing preview plus the existing typed REPLACE action |
| Proration rules become a user-defined formula editor | (Not in v1 slice.) One documented rule per org setting (day-count basis); no formulas |
| The schedule becomes a dunning or reminder engine | No reminders, no pre-bill notices, no collection in v1 |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | `finance.read` (full ledger), `billingSchedule.manage` (new), `charge.reverse` (RF) | Repost a period that is superseded (RBS-028) |
| `operations` | `finance.read` scoped to rental-level amounts: sees the schedule of a rental they can read | Repost, reverse, see a customer total (RF-051) |
| `warehouse` | none | Any money. The schedule is hidden, not shown as zero |
| `technician` | none | Any money |

Server-side checks are listed in §5. A hidden button is not a permission check. The posting job runs as actor `system` and has no user permission; it can only call the domain functions of §5, never `charge.propose` (RF-029).

### 3.1 Outline rules mapped to requirements

The outline key rules `RBS-K01…K11` and open questions keep their IDs. Where a rule is split or moved, this table says where.

| Outline rule | Now covered by | Slice |
|---|---|---|
| RBS-K01 unique periods, idempotent generator | RBS-004, RBS-011 | v1 |
| RBS-K02 org-timezone dates; day-count stored with the schedule version | RBS-005 (dates, rule id); RBS-101 (day-count setting) | v1 · v1.x |
| RBS-K03 corrections are reversals | RBS-021, RBS-022, RBS-023, RBS-027, RBS-028; RBS-103 (proration) | v1 · v1.x |
| RBS-K04 deterministic rounding, remainder to last period | RBS-009 (integer paise, exact sum); RBS-102 (proration remainder) | v1 · v1.x |
| RBS-K05 visibility ≥ 24 h ahead; estimated then approved; first change needs a human | RBS-008, RBS-014, RBS-017; RBS-104 (approval-gated estimated periods) | v1 · v1.x |
| RBS-K06 swap prices from a preview | RBS-105, RBS-110 | v1.x |
| RBS-K07 swap price approved apart from custody | RBS-106 | v1.x |
| RBS-K08 no-double-booking for old and new unit | RBS-107 | v1.x |
| RBS-K09 deposits kept apart | RBS-108 | v1.x |
| RBS-K10 online-only, `command_id`, retried command gives one outcome | RBS-028 (v1 command); RBS-109 | v1 · v1.x |
| RBS-K11 amend re-derives future unbilled periods only | RBS-018, RBS-020, RBS-021, RBS-025 | v1 |

| Outline open question | Status now |
|---|---|
| RBS-OQ-01 day-count basis | Not needed for whole periods (v1 uses anchored calendar months, RBS-002). Stays open for proration (v1.x) |
| RBS-OQ-02 advance or arrears | **Decided for v1: in advance.** A period posts on its start date (H-25, RBS-010). Arrears stays a v1.x setting |
| RBS-OQ-03 overlap day on swap | Open (v1.x) |
| RBS-OQ-04 auto-post or approval-gated | **Decided for v1 whole periods: post without a new approval** (rent was agreed at reserve, RBS-014). Open for prorated amounts (v1.x) |
| RBS-OQ-05 invoice per period | v1: invoiced on request from the period (RBS-029). Automatic draft per period stays v1.x (RBS-111) |
| RBS-OQ-06, 07, 08 | Unchanged, open (v1.x) |

## 4. Requirements (EARS)

Slice column: `v1` is built; `v1.x` is **not in v1 slice**.

### 4.1 Schedule model

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-001 | The system shall hold a billing schedule for every rental line whose `rate_basis` is `monthly`: an ordered list of billing periods, each with a sequence number, a period start date, a period end date, `amount_paise` and the schedule version that created it. Lines with `daily` or `weekly` basis shall have no schedule and keep the single rent charge of RF-018. | ubiquitous | RNT-13 | v1 |
| RBS-002 | When `rental.reserve` commits, the system shall, in the same transaction, generate the schedule from the line's price snapshot (RF-016). The period count k is the RF-009 monthly count. Period i starts on `addMonths(start, i−1)` and ends on `addMonths(start, i) − 1 day`, with `addMonths` always counted from the original start date and clamped to the month's last day (never chained from the previous period). Every period's amount is the snapshot rate. [Appendix A](#appendix-a-worked-period-examples) has worked rows. | event | RNT-13, H-17 | v1 |
| RBS-003 | The system shall bill whole periods only (H-17). If the contract end date falls inside a period, the whole period is billed; the schedule shall never hold a part period or a prorated amount. | ubiquitous | RNT-13, H-17 | v1 |
| RBS-004 | The system shall enforce with a database constraint, over live (not superseded) periods of one line, that a period start date is unique and that two periods never overlap (an exclusion constraint on the line and the date range). Generating a schedule again for the same line and version shall create no new rows. | ubiquitous | RNT-13 | v1 |
| RBS-005 | The system shall decide every period boundary, and "today" for posting, from org calendar dates in the org timezone, never server time (PRD §5.1 #8). It shall store the schedule rule id (`monthly_anchor_v1`) and the anchor date with each schedule version, so a later rule change never reinterprets old periods. | ubiquitous | RNT-13, §5.1 #8 | v1 |
| RBS-006 | The system shall make schedule rows insert-only. `UPDATE` and `DELETE` shall be revoked, except that a trigger shall allow exactly one update on a period row: setting `superseded_by_version` and `supersede_reason` from null, by a schedule change (RBS-018..025). A period's dates and amount are never edited. | ubiquitous | RNT-13, §5.1 #9 | v1 |
| RBS-007 | The system shall derive (never store) a period's status: `scheduled` (live, no live charge, start date after today), `billed` (live, has a live charge), `reversed` (its latest charge was reversed and it was not reposted), `superseded` (replaced by a later schedule version). A period whose start date has passed and that has no charge is `scheduled` with the "not posted yet" flag (RBS-017). | ubiquitous | RNT-13 | v1 |
| RBS-008 | The system shall make every period visible on the rental from the moment it is generated, which is at reserve or at the approval of an extension. Therefore a period is visible at least 24 hours before it falls due whenever the reserve or the extension was approved at least 24 hours before the period start. | ubiquitous | RNT-13, RBS-K05 | v1 |
| RBS-009 | The system shall hold every period amount as integer (bigint) paise with no floating point. The sum of the live period amounts of a line shall equal periods × snapshot rate, which is the line subtotal that `pricing.preview` showed at reserve (RF-008). | ubiquitous | RNT-13, §5.1 #9 | v1 |

### 4.2 Posting each period

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-010 | While a line's rental is `reserved`, `active`, `partially_returned` or `completed`, the system shall run the scheduled job `billing.postDuePeriods`. For every live period with no live charge, whose start date has been reached in the org timezone, and whose line is not `released`, it shall call `postRentCharges(period)`, which posts one `charge_posted` entry of kind `rent` (kind `extension` for a period added by an extension) with `effective_from` = the period start date, approver `system`, reason `scheduled_period`, and a link to the period. | state | RNT-13, FIN-01, H-25 | v1 |
| RBS-011 | The job shall be idempotent per period: a natural-key constraint allows at most one live charge per period, so running twice, running in parallel, or running again after a crash posts at most one entry. If a run fails, the job shall retry with back-off until it succeeds; a period that keeps failing is dead-lettered and visible (ADR-0010). | unwanted | RNT-13, §5.1 #7 | v1 |
| RBS-012 | If the job did not run for some days, then the next run shall post every missed period, each with its own start date as `effective_from` and the day of the actual posting as `posted_on` (RF-040). | unwanted | RNT-13, H-25 | v1 |
| RBS-013 | The system shall post no period before its start date. Period 1 starts on the contract start date, so rent is owed from the contract start (H-25): `rental.reserve` posts period 1 in its own transaction only when the start date is today or earlier in the org timezone, otherwise the job posts it on the start date. `rental.reserve` with a future start date posts nothing. | ubiquitous | RNT-13, H-25 | v1 |
| RBS-014 | The system shall post a period without a new approval, because the rate, term and quantity were agreed at reserve and extension approval. The job shall use the domain function `postRentCharges`, not `charge.propose`, so RF-029 still holds: no AI, vendor, link or `system` path reaches `charge.propose`, `charge.approve` or `payment.record`. Any change of rate, quantity or dates after reserve shall need a human through the existing commands (reserve, `rental.amendDates.*`). | ubiquitous | RNT-13, §5.1 #4, #5 | v1 |
| RBS-015 | The system shall not let a handover or return, online or offline, early or late, post, move, skip or duplicate a period charge (RF-056). Posting depends only on the period start date, the line's returned date (RBS-021) and the rental state. | ubiquitous | RNT-13, H-25 | v1 |
| RBS-016 | The system shall never debit, charge a card or collect money from a customer. Posting a period creates only a receivable in the ledger. | ubiquitous | RNT-13, RBS-OQ-06 | v1 |
| RBS-017 | While a live period's start date is at least one full day in the past and it has no live charge, the system shall show it as "Not posted yet, retrying" on the schedule, and shall offer the owner a Home exception row for it. | state | RNT-13 | v1 |

### 4.3 When the term changes

Rules used below: a period is **owed** when its start date is on or before the line's end of life (the new end date, or the return date). Periods that are not owed and have no live charge are superseded. A period that already has a charge is never regenerated or edited (RBS-K11).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-018 | When an approved extension (EXN-042) raises the RF-009 period count of a monthly line from k to k′, the system shall, in the approval's transaction, append schedule version v+1 that adds periods k+1…k′ using the original anchor. Added periods are kind `extension`. An added period whose start date is today or earlier posts in that transaction with its own start date as `effective_from` and the day of posting as `posted_on` (RF-040); later ones stay `scheduled`. Existing periods are not changed. | event | RNT-13, RNT-06, H-25 | v1 |
| RBS-019 | If an extension moves the end date but leaves the period count unchanged (the new end date falls in the last period), then the system shall change no period and post nothing. | unwanted | RNT-13, H-17 | v1 |
| RBS-020 | When an approved shortening lowers the period count from k to k′, the system shall, in the approval's transaction, append schedule version v+1 that supersedes periods k′+1…k that have no live charge, with reason `shortened`, and post nothing. A shortening never posts a partial reversal for a monthly line. | event | RNT-13, RNT-06, H-17 | v1 |
| RBS-021 | When a monthly line is returned on org date r, the job shall (a) supersede every live period with start date after r and no live charge, with reason `returned_early`, and (b) still post every period with start date on or before r that has no charge. A period that has started stays billed in full: no proration and no refund of a started period (H-17). | event | RNT-13, H-17 | v1 |
| RBS-022 | If a period charge exists for a period that starts after the line's new end date or return date (for example, a return recorded offline and synced after the job ran), then the system shall keep the charge, mark the period "Billed after the end date: review", and never reverse it automatically. The owner corrects it with `charge.reverse` (a reversal, reason `charged_in_error`). | unwanted | RNT-13, §5.1 #9 | v1 |
| RBS-023 | When `rental.cancel` is accepted (GP-007): before the start date the system shall supersede all live periods with reason `cancelled` and post nothing and reverse nothing. After the start date with no line dispatched, `reverseRentCharges` shall post a full `reversal` of each live period charge and supersede the periods without a charge. | event | RNT-13, H-25 | v1 |
| RBS-024 | When every line of a rental is returned, the system shall supersede any remaining live period with no charge and a start date after the last return date, and shall create no period after the rental is `completed`. | event | RNT-13 | v1 |
| RBS-025 | The system shall re-derive only future periods that have no live charge when dates change. A period with a live charge is corrected only by a `reversal` (RBS-027, RBS-022), never regenerated or edited in place. | ubiquitous | RNT-13, RBS-K11 | v1 |
| RBS-026 | If building or changing a schedule fails inside `rental.reserve`, an approved extension or `rental.cancel`, then the whole transaction shall roll back: no reservation, no date change, no approval and no ledger entry survives. | unwanted | RNT-13, §5.1 #9 | v1 |
| RBS-027 | When `charge.reverse` reverses a period's charge, the system shall show the period as `reversed`. The job shall not repost it. | event | RNT-13, FIN-01 | v1 |
| RBS-028 | When `billing.period.repost` is submitted by a user with `billingSchedule.manage` for a `reversed` period that is not superseded, with a reason code (`reversed_in_error`, `dispute_resolved`, `other`) and a `command_id`, the system shall post one new `charge_posted` for the period amount with `effective_from` = the period start date, at most one live charge per period at a time. If the period already has a live charge it shall answer `PERIOD_ALREADY_BILLED`. If the period is superseded, or starts after the line's end of life, it shall answer `PERIOD_NOT_REPOSTABLE`. The command is online-only; a retry with the same `command_id` returns the stored result. | event | RNT-13, RBS-K10 | v1 |

### 4.4 Invoicing and statements

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-029 | The system shall let a user with `invoice.manage` start `invoice.createDraft` (RF-044) from one period, with that period's live charge pre-selected. The draft line shall carry the period start date, end date and the label "Rent, {start}–{end}". RF-044 is unchanged: only posted charges are included, and the invoice-per-period is created on request, not automatically. | event | RNT-13, FIN-04 | v1 |
| RBS-030 | The system shall show periods that are `scheduled` in a separate "Scheduled" group on the rental money panel and the statement, with the display qualifier `scheduled`. They shall never appear inside a total, the net, the amount due or the receivables list (RF-020, RF-038, RF-055). | ubiquitous | RNT-13, FIN-01 | v1 |
| RBS-031 | The system shall add nothing to a customer's net, amount due or receivables for a period until its charge is posted. Posted period charges count exactly like any `charge_posted` entry (RF-038). | ubiquitous | RNT-13, FIN-01 | v1 |

### 4.5 Authorization, isolation, offline

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-032 | The system shall serve the schedule read `billing.schedule(rentalId)` to users with `finance.read` at rental scope or full scope, for that rental only. For `warehouse` and `technician` the schedule and its amounts shall be hidden, not shown as zero (SA-054). | ubiquitous | RNT-13, §9.2 | v1 |
| RBS-033 | The system shall isolate all schedule tables by `org_id` with forced row-level security, answer another organization's rental, line or period id with `404 NOT_FOUND`, and write an append-only audit entry for every post, supersede, repost and denied attempt, including those done by the job. | ubiquitous | RNT-13, FND-06 | v1 |
| RBS-034 | The system shall serve schedule reads online only, shall put no schedule or ledger table in any sync bucket, and shall show "needs connection" offline. Mobile shall show the schedule read-only to owners and shall have no control that invokes `billing.period.repost`. | ubiquitous | RNT-13, RF-043 | v1 |

### 4.6 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-035 | The schedule section on the rental (RBS-S01) shall list, per line, every period with dates, amount, status badge (icon and text) and, for billed periods, the invoice link; show the next posting date; and show superseded and reversed periods in a collapsed "History" group, never hidden. It shall show totals "Billed so far" and "Still to come" with the qualifier labels. | ubiquitous | RNT-13 | v1 |
| RBS-036 | The schedule preview (RBS-S06) shall appear in the new-rental price summary (GP-082) (amended 2026-12-01, integration) and in the extension preview before commit, listing the periods the customer will be billed with their post dates, and for an extension the periods added or removed. | event | RNT-13, RNT-01 | v1 |
| RBS-037 | Before `billing.period.repost`, the UI shall use `ConfirmDangerous` with the consequence text and require a reason code, keep one `command_id` across retries of the same dialog, and disable the button while pending. | event | RNT-13 | v1 |

### 4.7 Not in v1 slice (kept from the outline; v1.x / P1)

Do not build these. They keep the outline's rules alive until promotion (§10).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RBS-101 | Where the org setting "day-count basis" is set, the system shall prorate by calendar days of the actual month or by a 30-day month, and shall store the basis with the schedule version so history never reinterprets. | optional | RNT-10, FIN-06 | v1.x |
| RBS-102 | When a prorated amount is computed, the system shall use integer paise and assign the remainder paise to the last day or period, so the parts always sum to the period total. | event | FIN-06, RBS-K04 | v1.x |
| RBS-103 | When a mid-term change prorates a billed period, the system shall post a `reversal` of the affected period charge and a new `charge_posted` for the corrected amount, never editing the old amount. | event | FIN-06, RBS-K03 | v1.x |
| RBS-104 | Where the owner turned on auto-generation, the system shall generate prorated periods as `estimated` and post them only after the org's approval policy is satisfied; the first change in rate, quantity or dates always needs a human. | optional | RNT-10, RBS-K05 | v1.x |
| RBS-105 | When a swap is priced, the system shall use `pricing.preview` extended with a swap kind: the old unit stops at the swap effective time and the new unit starts, with explicit reconciled overlap. | event | RNT-11, RBS-K06 | v1.x |
| RBS-106 | The system shall approve the swap's financial impact separately from the physical execution (smart-actions): approving the price shall not move custody, and executing custody shall not post money by itself. | ubiquitous | RNT-11, RBS-K07 | v1.x |
| RBS-107 | The old and new reservation windows of a swap shall satisfy the no-double-booking exclusion constraint for both units (ADR-0001); a swap is the one modelled transfer that releases prior custody. | ubiquitous | RNT-11, RBS-K08 | v1.x |
| RBS-108 | A swap shall never silently adjust a deposit; any deposit change goes through the deposit commands with reason and approver (FIN-03). | ubiquitous | RNT-11, RBS-K09 | v1.x |
| RBS-109 | Every proration and swap command shall be online-only and carry a `command_id`; a retried generate, swap or approve shall produce one outcome. | ubiquitous | RNT-11, RBS-K10 | v1.x |
| RBS-110 | Where the org policy allows, the system shall charge one overlap day on a swap; by default the later unit starts when the earlier ends. | optional | RNT-11, RBS-OQ-03 | v1.x |
| RBS-111 | Where the owner turned it on, the system shall create a draft invoice per posted period automatically. | optional | RNT-13, RBS-OQ-05 | v1.x |
| RBS-112 | Where an owner pauses a schedule "until review", the system shall hold the posting of its unposted periods and show the pause on the schedule. | optional | RNT-10 | v1.x |
| RBS-113 | Where the org turns it on, the system shall split long `weekly` rentals into weekly periods with the same rules as RBS-002..025. | optional | RNT-13, RBS-OQ-09 | v1.x |
| RBS-114 | The system shall show a receivables view with recurring periods: due this cycle, partial, overdue (prototype `receivables`). | ubiquitous | FIN-06 | v1.x |
| RBS-115 | Where a pre-bill notice is turned on, the system shall send the approved `billing_period_upcoming` notice to the billing contact at least 24 hours before a period posts. | optional | RNT-13, RBS-K05 | v1.x |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md) (`CMD-`). `billing.period.repost` is **online-only** and carries a `command_id`.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `billing.period.repost` | online-only | `billingSchedule.manage` | One new `charge_posted` (billed) for a reversed period | `PERIOD_ALREADY_BILLED`, `PERIOD_NOT_REPOSTABLE`, `VALIDATION_FAILED`, `FORBIDDEN`, `NOT_FOUND`, `STALE_STATE` | RBS-028, RBS-037 |

Reads (online only, no side effects):

| Read | Permission | Used by | Requirements |
|---|---|---|---|
| `billing.schedule(rentalId)` | `finance.read` (rental scope or full) | RBS-S01, RF-S09 | RBS-032, RBS-035 |
| `pricing.preview` (extended by rental-finance, §5.z) | `finance.read` (any scope) | RBS-S06 in GP-S02 and extension previews | RBS-036 |

Job and domain functions (not commands; run inside another command's transaction or as actor `system`):

| Name | Called by | Requirements |
|---|---|---|
| `billing.postDuePeriods` (scheduled job, ADR-0010) | scheduler, every 15 minutes, per org when the org's local date has advanced, and as a retry | RBS-010..012, RBS-021, RBS-024 |
| `generateSchedule(line)` | `rental.reserve` | RBS-002, RBS-013 |
| `rescheduleLine(line, new_end)` | extensions, from `postExtensionDelta` | RBS-018..020 |
| `postRentCharges(period)` / `reverseRentCharges(rental)` | job, `rental.reserve`, `rental.cancel` (rental-finance functions, RF-018) | RBS-010, RBS-013, RBS-023 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `billing.period.repost` |
| CMD §5.2 errors | `409 PERIOD_ALREADY_BILLED` (`rbs.error.alreadyBilled`) · `409 PERIOD_NOT_REPOSTABLE` (`rbs.error.notRepostable`) |
| Permission keys | New: `billingSchedule.manage` (owner yes; operations, warehouse, technician no). Reuses `finance.read`, `charge.reverse`, `invoice.manage` |
| `_vocabulary.md` | `billing_period.status` (derived): `scheduled` · `billed` · `reversed` · `superseded`. `billing_period.supersede_reason`: `shortened` · `returned_early` · `cancelled`. `billing.repost_reason`: `reversed_in_error` · `dispute_resolved` · `other`. Amount qualifier (display) gains `scheduled`. Actor/approver `system` with reason `scheduled_period` on a `charge_posted`. `rbs.schedule_rule`: `monthly_anchor_v1` |
| Notice types | **None in v1.** `billing_period_upcoming` is a v1.x candidate (RBS-115) and needs a catalogue row in notifications first |
| Jobs (ADR-0010) | `billing.postDuePeriods`, idempotent per period id |

### 5.y Design-system requests

- `StateBadge` mapping for the four `billing_period.status` values, each with icon and text (`scheduled`: clock, `billed`: receipt, `reversed`: undo arrow, `superseded`: struck line).
- `MoneyAmount` qualifier `scheduled` (label "Scheduled"), shown apart from billed, collected and estimated and never summed into a due. No new composite: the schedule list uses `DataTable` (web) and `RecordList` (mobile).
- `PriceBreakdown` rows for the preview: period, dates, amount, post date.

### 5.z Cross-spec asks

Rental-finance and extensions are not edited here. This section is the exact change list for the integrator.

#### 5.z.1 rental-finance (`RF-`) changes requested

| # | Where | Change |
|---|---|---|
| RF-C1 | RF-016 (price snapshot) | Also store `schedule_rule` = `monthly_anchor_v1`, the anchor date and the period count k for monthly lines. |
| RF-C2 | RF-008, RF-012 (`pricing.preview`) | For monthly lines, also return `schedule[]`: `{seq, start, end, amount_paise, posts_on}`. An extension preview also returns `added[]` and `removed[]` periods. The totals and deltas stay as they are. |
| RF-C3 | RF-018, first and second sentence | Replace "one `charge_posted` entry of kind `rent` per line" with "one `charge_posted` entry of kind `rent` per billing period for a `monthly` line (RBS-010), and one per line for a `daily` or `weekly` line", each with `effective_from` = the period start date (the line's start date for a daily or weekly line). `postRentCharges` takes a period (or a line, for daily/weekly). In `rental.reserve` it posts only the periods whose start date is today or earlier. |
| RF-C4 | RF-018, cancel sentence | Replace with: "`rental.cancel` before the start date posts nothing. After the start date and before dispatch, `reverseRentCharges` posts a full `reversal` of each live period charge (each unique per charge) and the unposted periods are superseded (RBS-023)." |
| RF-C5 | RF-018, extension sentence | Keep as it is for daily and weekly lines. For monthly lines, `postExtensionDelta` calls `rescheduleLine` (RBS-018..020): a positive delta adds periods of kind `extension`, each posted on its own period start date (immediately if that date is today or earlier); a negative delta supersedes unposted periods and posts no partial reversal. |
| RF-C6 | RF-056 (start-date job) | Replace with: runs `billing.postDuePeriods` (RBS-010). The natural key becomes (period id, attempt) instead of (line, kind `rent`). Eligible rentals are `reserved`, `active`, `partially_returned` **and `completed`**. For a returned line, it posts only periods with start date on or before the return date and supersedes the rest (RBS-021). Statement "A handover before or after the start date neither posts nor moves rent" is kept. |
| RF-C7 | RF-022, Appendix B (entry shape) | Add `billing_period_id` (nullable) and `effective_from` (date) to the ledger entry; `rent` and `extension` charges link their period. |
| RF-C8 | RF-020, RF-038, RF-055, §5.y | Add the display qualifier `scheduled` and a "Scheduled" group: excluded from net, due, receivables and totals (RBS-030, RBS-031). RF-038's formula does not change. |
| RF-C9 | RF-039, RF-S04, RF-S09 | Rent and extension rows show the period ("Rent, 1–30 Nov"). RF-S09 hosts RBS-S01 as a section and groups Billed by period. |
| RF-C10 | RF-044, RF-S10 | A draft line for a period charge carries the period start and end. RF-S10 accepts a pre-selected charge id from RBS-S01 (RBS-029). |
| RF-C11 | RF-028 | Confirm that `charge.reverse` is allowed on `rent` and `extension` charges and leaves the period `reversed` (derived, no extra write). |
| RF-C12 | RF-029 | Add the job `billing.postDuePeriods` and the human command `billing.period.repost` to the list of actors and paths, so the "no system path to charge.propose / approve / payment.record" rule still reads true. |
| RF-C13 | RF-057 / Home | Request one exception row from home-and-reports: "Rent not posted" for periods flagged by RBS-017 (owner only, no amounts shown without `finance.read` full). |
| RF-C14 | Tests | Update RFT-021 (rent entries per period), RFT-068 (job natural key, `completed` rentals, returned lines), RFT-015 (extension on a monthly line now adds a period instead of a lump) and RFT-063 (Scheduled group). |

#### 5.z.2 Interaction with extensions (`EXN-`)

| Situation | Extensions rule | What RBS does | Wording change requested in extensions |
|---|---|---|---|
| Extension preview | EXN-011 shows the delta from `pricing.preview` | Preview adds the periods to be added or removed (RBS-036) | EXN-011: show them in the price panel |
| Extend, count rises | EXN-042 posts `postExtensionDelta` with `effective_from` = "the day after the old end date" | Periods are added from the **schedule anchor**, so the first added period starts on the next period boundary (the same date when the old end is the last day of a period, as in EXT-051) | EXN-042 and EXT-051: say "the start of the first added period"; for monthly lines call `rescheduleLine` |
| Extend inside the last period | A date change with a zero delta posts nothing | No schedule change (RBS-019) | None |
| Extend an overdue line | EXN-013 turns late days into ordinary rental periods and removes the estimated late charge for those days | An added period whose start date has passed posts at once in the approval transaction (RBS-018); posted late fees stay untouched | EXN-013: note that the catch-up post happens in the same transaction |
| Shorten | EXN-019 and EXN-002: new end date not before today | Unposted periods past the new count are superseded (RBS-020). Because the new end is on or after today, no period past the new count can already be posted | EXN-042: for monthly lines "a negative delta supersedes unposted periods"; the partial reversal stays for daily and weekly lines |
| All lines or none | EXN-015 | The reschedule is part of the same transaction (RBS-026) | EXN-015: include the schedule change |
| Conflict with the next renter (§5.2 #9) | EXN-016, EXN-017: nothing commits | No new schedule version, no ledger entry (RBT-021) | None |
| Amendment record | EXN-021 stores previous/new dates and price delta | Also store the schedule version id the change created | EXN-021 |
| Early return of an extended line | n/a | Uses the final schedule: started periods stay billed, later ones are superseded (RBS-021) | None |
| Customer extension request | Same path after approval (EXN-022..) | Same | None |

#### 5.z.3 Other specs

- **rental-golden-path:** `rental.reserve` calls `generateSchedule` and `postRentCharges` for periods due today or earlier; `rental.cancel` calls `reverseRentCharges`; expose the line's org-date `returned_on` for the job (RBS-021). Host RBS-S06 in the new-rental review step (GP-S02).
- **home-and-reports:** the exception row of RF-C13; export column "period" for rental-line CSV is optional.
- **payments-and-tax-invoices:** a tax invoice for a period selects the period's posted charge (single-use rule is PTI-019). A charge on a tax invoice cannot be reversed by `charge.reverse` or `reverseRentCharges`; `rental.cancel` after an invoice was issued must answer `CHARGE_ALREADY_INVOICED` ("issue a credit note first") instead of reversing, and the owner then credits the invoice (PTI-021..024). Add a test to RBT-024 when PTI is Approved.
- **workspace-and-team:** add `billingSchedule.manage` to Appendix A (owner only).
- **notifications:** no new notice type in v1 (confirmed).
- **design-system:** the requests in §5.y.
- **_vocabulary.md (integrator):** the rows in §5.x.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.** The v1 slice adds one section on rental detail, one dialog and one embedded preview. No new sidebar item.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs | Slice |
|---|---|---|---|---|---|---|---|---|
| RBS-S01 | Billing schedule (section) | W, M (read-only) | Rentals → rental detail → Money: `/rentals/:rentalId#schedule` | owner; operations (this rental) | "New draft invoice" for a period (W) | Rental detail; RF-S09 | RBS-029..035 | v1 |
| RBS-S02 | Swap or upgrade price preview | W | From REPLACE action or line menu | owner, operations | Approve price | REPLACE action | RBS-105..110 | v1.x, not specified here |
| RBS-S03 | Receivables with recurring periods | W | Finance | owner | Open statement | Finance | RBS-114 | v1.x, not specified here |
| RBS-S04 | Schedule settings | W | Settings → Billing | owner | Save | Settings | RBS-101, RBS-104, RBS-111 | v1.x, not specified here |
| RBS-S05 | Repost period (dialog) | W | Over RBS-S01 | owner | "Repost period" | Row action in RBS-S01 | RBS-028, RBS-037 | v1 |
| RBS-S06 | Schedule preview (embedded) | W; M online | In GP-S02 review step and in the extension preview panel | owner, operations | none (read) | New rental review; Extend or shorten | RBS-036 | v1 |

### 6.2 Per-screen spec

#### RBS-S01 Billing schedule

- **Purpose:** *What's next* and *what to collect* for a long rental: which months are billed and which are coming.
- **Content priority:**
  1. Per line: the next period to post and its date, or "All periods billed"
  2. Totals: Billed so far, Still to come (qualifier `scheduled`)
  3. Period table: no., dates, amount, status badge, invoice link
  4. Flags: "Not posted yet, retrying"; "Billed after the end date: review"
  5. Collapsed History: reversed and superseded periods with the reason
- **Actions:** primary "New draft invoice" on a billed period (opens RF-S10 pre-selected). Secondary row actions: "Repost" on a `reversed` period (owner, opens RBS-S05); "Reverse" uses RF-S06.
- **Data:** `useBillingSchedule(rentalId)`; command `billing.period.repost` through RBS-S05.

```
Web RBS-S01 (section in rental detail, lg+)
┌ R-1031 · Northwind Tech · Money ─────────────────────────────────────────┐
│ Billing schedule                                                         │
│ Dell Latitude DL-0412 · monthly · ₹2,500.00 a month                       │
│ Billed so far ₹5,000.00    Still to come ₹2,500.00 (Scheduled)            │
│ Next: period 3 posts on 1 Jan 2027                                        │
│ #  Dates             Amount     Status                                    │
│ 1  1 Nov – 30 Nov    ₹2,500.00  ▤ Billed      [ New draft invoice ]       │
│ 2  1 Dec – 31 Dec    ₹2,500.00  ▤ Billed      [ New draft invoice ]       │
│ 3  1 Jan – 31 Jan    ₹2,500.00  ◷ Scheduled                               │
│ ▸ History (1)  Period 2 charge reversed 4 Dec · [ Repost ]                │
└───────────────────────────────────────────────────────────────────────────┘
Mobile RBS-S01 (read-only)
┌ Billing schedule ──────────────┐
│ Next: 1 Jan 2027               │
│ 1 Nov–30 Nov  ₹2,500  ▤ Billed │
│ 1 Dec–31 Dec  ₹2,500  ▤ Billed │
│ 1 Jan–31 Jan  ₹2,500  ◷ Sched. │
└────────────────────────────────┘
```

#### RBS-S05 Repost period

- **Content:** the period (dates, amount), the reversed charge and who reversed it, reason (`Select`: reversed in error, dispute resolved, other), optional note (200 characters), consequence in `ConfirmDangerous`: "This adds {amount} back to the balance as rent for {dates}."
- **Primary:** "Repost period". Errors inline: `PERIOD_ALREADY_BILLED`, `PERIOD_NOT_REPOSTABLE`.
- **Data:** `billing.period.repost`.

#### RBS-S06 Schedule preview

- **Purpose:** *What's next.* Shows what the customer will be billed before the operator commits.
- **Content priority:** (1) per line, the period list with post dates; (2) total (equals the line subtotal); (3) for an extension: periods added and removed, and "Posts today" for a catch-up period.
- **Data:** `pricing.preview` (`schedule[]`, `added[]`, `removed[]`).

```
Web RBS-S06 (in the review step)
┌ Billing schedule · 3 months ──────────────────────────────────┐
│ Dell Latitude · ₹2,500.00 a month                              │
│ 1 Nov – 30 Nov  ₹2,500.00  billed on 1 Nov                     │
│ 1 Dec – 31 Dec  ₹2,500.00  billed on 1 Dec                     │
│ 1 Jan – 31 Jan  ₹2,500.00  billed on 1 Jan                     │
│ Total ₹7,500.00. Each month is billed in full, on its first day.│
└────────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Section and record headers | `Card` | `Card` | `RecordHeader` | RBS-S01 |
| Period table | TanStack Table + `Table` | `FlashList` rows in `Card` | `DataTable` / `RecordList` | Mobile read-only |
| Status | `Badge` | `Badge` | `StateBadge` | Icon and text (5.y) |
| Amounts | — | — | `MoneyAmount` (qualifier `scheduled`, `billed`) | `en-IN` grouping, Latin digits |
| Dates | — | — | `OrgDate` | Org timezone |
| Totals | `Card` | `Card` | `CountTile` | Billed so far, Still to come |
| Preview rows | `Table` | `Card` rows | `PriceBreakdown` | RBS-S06 |
| Repost dialog | `Dialog` | n/a (web only) | `ConfirmDangerous` | RBS-S05 |
| Reason | `Select`, `Textarea` | n/a | — | Typed codes; note 200 characters |
| Flags and reasons | `Alert` | `Alert` | `DisabledReason` | Visible text |
| Empty, error, loading, offline | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel` | — |

Screen coverage: RBS-S01 ✓ RBS-S05 ✓ RBS-S06 ✓ (v1 screens). RBS-S02, S03, S04 are not in v1 slice.

### 6.4 States matrix

All commands are online-only, so **Queued** is `n/a`. `n/a` = not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RBS-S01 | `LoadingSkeleton` rows | `rbs.schedule.none` (daily/weekly line or no lines) | n/a | table + totals | `StaleLabel` | `rbs.offline.unavailable` | n/a | n/a | n/a | n/a | n/a | hidden for warehouse, technician | Repost hidden for operations | `ErrorState` |
| RBS-S05 | skeleton | n/a | n/a | form + consequence | n/a | Repost disabled `common.offline.needsConnection` | "Reposting…" | n/a | toast `rbs.repost.saved` | `PERIOD_ALREADY_BILLED` → `rbs.error.alreadyBilled`; `PERIOD_NOT_REPOSTABLE` → `rbs.error.notRepostable`; `VALIDATION_FAILED` per field | `STALE_STATE` → `cmd.error.staleState`, reload the row | hidden for non-owner | Repost until reason chosen | `rbs.error.generic` |
| RBS-S06 | skeleton rows | n/a | n/a | period list | `StaleLabel` (inputs changed) | `rbs.offline.unavailable` | n/a | n/a | n/a | `NO_PRICE_POLICY` → `rf.error.noPolicy` | n/a | hidden without `finance.read` | n/a | `ErrorState` |

### 6.5 Copy

Amounts use `MoneyAmount`; dates use `OrgDate`. No string concatenation. Plan for 40% text expansion (Hindi). Money wording is plain; no legal text is added here (invoice legal text belongs to rental-finance and payments-and-tax-invoices). Contract wording for recurring terms (auto-renewal, proration clause) is not in v1.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `rbs.schedule.title` | Billing schedule | Section heading | 20 | — |
| `rbs.schedule.none` | This rental is billed as one charge. | Daily or weekly line | 45 | — |
| `rbs.schedule.next` | Next: period {n} posts on {date} | Next-post line | 40 | `n`, `date` |
| `rbs.schedule.allBilled` | All periods billed | Next-post line | 24 | — |
| `rbs.schedule.billedSoFar` | Billed so far | Tile | 16 | — |
| `rbs.schedule.stillToCome` | Still to come | Tile | 16 | — |
| `rbs.schedule.line` | {basis, select, monthly {{rate} a month} other {{rate}}} | Line header; `rate` is `MoneyAmount` | 28 | `basis`, `rate` |
| `rbs.status` | {status, select, scheduled {Scheduled} billed {Billed} reversed {Reversed} other {Replaced}} | Badge text | 12 | `status` |
| `rbs.flag.notPosted` | Not posted yet, retrying | Flag on a late period | 28 | — |
| `rbs.flag.afterEnd` | Billed after the end date: review | Flag (RBS-022) | 40 | — |
| `rbs.history.title` | {count, plural, one {History (#)} other {History (#)}} | Collapsed group | 16 | `count` |
| `rbs.history.reason` | {reason, select, shortened {Rental shortened} returned_early {Returned early} cancelled {Rental cancelled} other {Replaced}} | Reason on a superseded period | 28 | `reason` |
| `rbs.period.label` | Rent, {start}–{end} | Invoice and ledger label | 32 | `start`, `end` |
| `rbs.invoice.new` | New draft invoice | Row action | 20 | — |
| `rbs.repost.title` | Repost period | Dialog heading | 16 | — |
| `rbs.repost.consequence` | This adds {amount} back to the balance as rent for {dates}. | `ConfirmDangerous` text | 70 | `amount`, `dates` |
| `rbs.repost.reason` | {reason, select, reversed_in_error {Reversed in error} dispute_resolved {Dispute resolved} other {Other}} | Reason select | 24 | `reason` |
| `rbs.repost.submit` | Repost period | Primary | 16 | — |
| `rbs.repost.saved` | Period reposted | Toast | 16 | — |
| `rbs.preview.title` | {n, plural, one {Billing schedule · # month} other {Billing schedule · # months}} | Preview heading | 30 | `n` |
| `rbs.preview.postsOn` | Billed on {date} | Row | 20 | `date` |
| `rbs.preview.postsToday` | Billed today | Catch-up period | 16 | — |
| `rbs.preview.note` | Each month is billed in full, on its first day. | Under the list | 50 | — |
| `rbs.preview.added` | {count, plural, one {# month added} other {# months added}} | Extension preview | 24 | `count` |
| `rbs.preview.removed` | {count, plural, one {# month removed} other {# months removed}} | Shorten preview | 24 | `count` |
| `rbs.offline.unavailable` | The schedule needs a connection. | Offline | 36 | — |
| `rbs.error.alreadyBilled` | This period is already billed. | `PERIOD_ALREADY_BILLED` | 40 | — |
| `rbs.error.notRepostable` | This period can't be reposted. | `PERIOD_NOT_REPOSTABLE` | 40 | — |
| `rbs.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

### 6.6 Accessibility checklist

| Check | RBS-S01 | RBS-S05 | RBS-S06 |
|---|---|---|---|
| Focus order defined | ✓ (heading → table → row actions) | ✓ (reason) | ✓ (heading → list) |
| Keyboard path (web) | ✓ | ✓ (Esc closes) | ✓ |
| Accessible names / labels | ✓ ("Period 2, 1 to 31 December, ₹2,500, billed") | ✓ | ✓ |
| Polite live region for status and errors | ✓ (flag changes) | ✓ | ✓ (total changes) |
| Targets ≥ 24px web, 44px primary; ≥ 48dp mobile | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (status has icon and text) | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ |
| Errors associated with fields | n/a | ✓ | n/a |
| Amounts spoken in full | ✓ | ✓ | ✓ |
| Scan / signature alternatives | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| RBS-S01 | Section in side pane, all columns | Same | Section in main flow, hides "Invoice" column | Stacked period cards | n/a | Stacked rows, read-only | Rows, read-only |
| RBS-S05 | Dialog 480px | Dialog 480px | Dialog 480px | Full-screen sheet | n/a | n/a | n/a |
| RBS-S06 | Table in review step | Same | One column | One column | n/a | Stacked rows (online) | Stacked rows (online) |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| RBS-S01 | No (reads online, RBS-034) | New draft invoice, Repost | full (web); read-only (mobile) | read-only (this rental, web) | hidden | hidden |
| RBS-S05 | No | Repost | full | hidden | hidden | hidden |
| RBS-S06 | No | none (read) | full | read-only | hidden | hidden |

### 6.9 Instrumentation

Funnel events, no personal data, no amounts: `schedule_generated` (period count only), `period_posted` (by job), `period_reposted`, `period_flag_shown`, `draft_invoice_from_period`. They feed whether long rentals are really billed monthly in product.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| RBT-001 | integration | **Given** a rental with one monthly line, one weekly line and one daily line **when** `rental.reserve` commits **then** only the monthly line has a schedule; the weekly and daily lines have none and post one charge for the term (RF-018). | RBS-001 |
| RBT-002 | unit | **Given** the rows of Appendix A **when** periods are generated **then** every row matches: 1 Nov–15 Jan gives 3 periods; 31 Jan–30 Apr gives 4 periods (31 Jan–27 Feb, 28 Feb–30 Mar, 31 Mar–29 Apr, 30 Apr–30 May); the day counts are chained from the anchor, never from the previous period. | RBS-002 |
| RBT-003 | unit | **Given** a rental ending 15 Jan **when** the schedule is built **then** the last period ends 31 Jan, its amount is the full rate, and no row has a part-period amount. | RBS-003 |
| RBT-004 | integration | **Given** a generated schedule **when** SQL inserts a second live period with the same start date, or an overlapping range, for the line **then** the constraint rejects it. Running `generateSchedule` again for the same line and version adds no rows. A superseded period and a new live period with the same start date can coexist. | RBS-004 |
| RBT-005 | unit | **Given** org tz `Asia/Kolkata` and an instant 2026-10-31T19:00:00Z **when** the job decides whether a period starting 1 Nov is due **then** it is due (org date 1 Nov). With `America/New_York` it is not due. The schedule version stores `monthly_anchor_v1` and the anchor date. | RBS-005 |
| RBT-006 | integration | **Given** the app database role **when** it runs `UPDATE` or `DELETE` on a period row, except setting `superseded_by_version` and `supersede_reason` from null once **then** each fails; changing amount or dates fails; a second supersede fails. | RBS-006 |
| RBT-007 | unit | **Given** a period with no charge and start in the future, one with a live charge, one whose charge was reversed, and one superseded **when** statuses are derived **then** they are `scheduled`, `billed`, `reversed`, `superseded`. A past-start period with no charge is `scheduled` with the not-posted flag. | RBS-007 |
| RBT-008 | integration | **Given** a rental reserved on 28 Oct with period 3 starting 1 Jan **when** `billing.schedule` is read the same day **then** period 3 is listed at once. For a reserve on 31 Oct 12:00 with a 1 Nov start, period 1 is also listed at once. | RBS-008 |
| RBT-009 | unit | **Given** random rates and period counts **when** the schedule is built **then** the sum of period amounts equals periods × rate as bigint, and equals the RF-008 subtotal for the same inputs. | RBS-009 |
| RBT-010 | integration | **Given** a reserved rental with periods starting 1 Nov, 1 Dec, 1 Jan **when** the job runs on 1 Nov, 1 Dec and 1 Jan **then** each run posts exactly one `charge_posted` of kind `rent` with approver `system`, reason `scheduled_period`, `effective_from` = the period start, and the period link. A line that is `released` gets none. | RBS-010 |
| RBT-011 | integration | **Given** a due period **when** the job runs twice in sequence, ten times in parallel, and once more after a worker crash mid-run **then** exactly one live charge exists. A forced failure retries with back-off and the period is dead-lettered visibly after the limit. | RBS-011 |
| RBT-012 | integration | **Given** the job was down from 1 Nov to 12 Dec **when** it next runs **then** periods 1 and 2 post, each with `effective_from` equal to its own start date and `posted_on` equal to 12 Dec. | RBS-012 |
| RBT-013 | integration | **Given** a reserve with a future start date **when** it commits **then** no entry exists. **Given** a reserve with start date today **then** period 1 posts in the same transaction and the job later posts nothing for it. A reserve that fails with `RESERVATION_CONFLICT` leaves no schedule and no entry. | RBS-013, RBS-026 |
| RBT-014 | integration | **Given** the AI-suggestion actor, a vendor session, a capability link and the `system` actor **when** each calls `charge.propose`, `charge.approve` or `payment.record` **then** each is `FORBIDDEN`; a static check shows the job imports `postRentCharges` and not the `charge.propose` handler. A period posts with no approval record. | RBS-014 |
| RBT-015 | integration | **Given** a reserved rental whose handover is completed offline 5 days early and synced late **when** the job runs on the start date **then** one entry exists per period; the handover posted nothing and moved nothing. | RBS-015 |
| RBT-016 | integration | **Given** the whole codebase **when** a static check lists payment-provider and debit code paths **then** none exists in the billing module; the command registry has no debit or mandate command. | RBS-016 |
| RBT-017 | integration | **Given** a period whose start date was 2 days ago and the job is failing **when** the schedule is read **then** it is `scheduled` with the flag "Not posted yet, retrying", and the Home exception row is returned for the owner only. | RBS-017 |
| RBT-018 | integration | **Given** a 3-period line (1 Nov–15 Jan) **when** an extension to 5 Feb is approved on 20 Dec **then** in the approval transaction schedule v2 adds period 4 (1 Feb–28 Feb) of kind `extension`, still `scheduled`, and no existing period changed. **Given** the same extension approved on 3 Feb **then** period 4 posts in the same transaction with `effective_from` 1 Feb. | RBS-018 |
| RBT-019 | integration | **Given** the same line **when** an extension to 20 Jan is approved **then** no period is added and nothing is posted; the amendment record still exists (EXN-021). | RBS-019 |
| RBT-020 | integration | **Given** the 3-period line on 5 Dec **when** a shortening to 20 Dec is approved **then** period 3 is superseded with reason `shortened`, no ledger entry is written (no partial reversal) and periods 1 and 2 are unchanged. | RBS-020 |
| RBT-021 | integration | **Given** a unit reserved for the next renter **when** an extension that adds a period conflicts **then** `RESERVATION_CONFLICT` returns, no schedule version v+1 exists and no ledger entry was written (§5.2 #9, schedule side). | RBS-018, RBS-026 |
| RBT-022 | integration | **Given** the 3-period line, periods 1 and 2 posted **when** the line is returned on 12 Dec and the job runs **then** period 3 is superseded with reason `returned_early`, periods 1 and 2 stay billed in full, and no refund or partial reversal is written. A return on 1 Dec (the start of period 2) before the job ran still posts period 2. | RBS-021 |
| RBT-023 | integration | **Given** the job posted period 3 on 1 Jan and a return dated 28 Dec then syncs **when** the schedule is read **then** period 3 is billed with the flag "Billed after the end date: review", nothing is reversed automatically, and `charge.reverse` by the owner creates one reversal and sets the period `reversed`. | RBS-022, RBS-027 |
| RBT-024 | integration | **Given** a reserved rental **when** `rental.cancel` runs before the start date **then** all periods are superseded with reason `cancelled`, and the ledger has no entry. **Given** the start date passed, periods 1 and 2 posted, nothing dispatched **when** it is cancelled **then** one full `reversal` exists per posted period charge, later periods are superseded, and a second cancel changes nothing. | RBS-023 |
| RBT-025 | integration | **Given** a rental whose lines are all returned **when** the job runs **then** unposted periods starting after the last return are superseded and no period is created after `completed`. A `completed` rental with an unsettled period is still processed by the job. | RBS-024, RBS-010 |
| RBT-026 | integration | **Given** a line with period 1 billed **when** dates change **then** only periods without a live charge are replaced; period 1's row and charge are untouched and no row is regenerated in place. | RBS-025 |
| RBT-027 | integration | **Given** a failure injected into the reschedule step **when** an approved extension, a `rental.cancel` and a `rental.reserve` each run **then** each rolls back whole: dates, approval, reservation and ledger are unchanged. | RBS-026 |
| RBT-028 | integration | **Given** a billed period **when** the owner reverses its charge **then** the period shows `reversed` and a later job run does not repost it. | RBS-027 |
| RBT-029 | integration | **Given** a `reversed` period **when** the owner sends `billing.period.repost` with a reason **then** one new `charge_posted` exists with `effective_from` = the period start, and a second send with the same `command_id` returns the stored result. A new `command_id` returns `PERIOD_ALREADY_BILLED`. A superseded period, or one starting after the line's end of life, returns `PERIOD_NOT_REPOSTABLE`. Operations gets `FORBIDDEN`. | RBS-028 |
| RBT-030 | integration | **Given** a billed period **when** the user starts a draft invoice from it **then** the charge is pre-selected, the draft line carries the period dates and the label, estimated and proposed charges stay excluded, and no draft is created automatically. | RBS-029 |
| RBT-031 | integration | **Given** a customer with two billed periods and three scheduled ones **when** the statement and receivables are read **then** the scheduled amounts appear only under "Scheduled" with qualifier `scheduled`, and net, due, receivables and totals count only the two billed periods. | RBS-030, RBS-031 |
| RBT-032 | integration | **Given** owner, operations, warehouse and technician sessions **when** `billing.schedule` is read **then** owner and operations succeed for their scope, operations sees no customer total, warehouse and technician get no money fields (hidden, not zero). Revoking `finance.read` mid-session makes the next read `FORBIDDEN`. | RBS-032 |
| RBT-033 | integration | **Given** org A and org B **when** org A asks for a rental, line or period id of org B, or a query runs with no `app.org_id` **then** `404 NOT_FOUND` or zero rows return. Each post, supersede, repost and denied attempt, including the job's, has an audit entry. | RBS-033 |
| RBT-034 | integration | **Given** the PowerSync sync rules **when** a leak test enumerates every bucket for every role **then** no schedule, period or ledger table appears. Offline, the schedule shows the unavailable state; mobile has no repost control. | RBS-034 |
| RBT-035 | e2e-web | **Given** a rental with billed, scheduled, reversed and superseded periods **when** RBS-S01 renders **then** each period has dates, amount and a badge with icon and text, the next posting date shows, "Billed so far" and "Still to come" are correct, and reversed and superseded periods are in History. | RBS-035 |
| RBT-036 | e2e-web | **Given** the new-rental review step and an extension preview **when** they render **then** the period list with post dates shows before commit, the total equals the line subtotal, and an extension shows the added and removed periods. | RBS-036 |
| RBT-037 | e2e-web | **Given** the Repost dialog **when** the user double-clicks and then retries after a network error **then** one entry exists and the retry reused the `command_id`; "Repost period" stays disabled until a reason is chosen; `ConfirmDangerous` shows the consequence. | RBS-037 |
| RBT-038 | e2e-mobile | **Given** an owner on the phone **when** the schedule section opens **then** it is read-only with no money control, and offline it shows `rbs.offline.unavailable`. | RBS-034, RBS-035 |
| RBT-039 | a11y | **Given** RBS-S01, S05, S06 **when** axe and the keyboard script run on web and the screen reader script on mobile **then** focus order, names, live regions, field-linked errors and icon-plus-text status pass. | RBS-035..037 |
| RBT-040 | visual | **Given** RBS-S01 and S06 in `hi-IN` with 40% longer strings **when** rendered **then** nothing clips and amounts stay Latin with `en-IN` grouping. | RBS-035, RBS-036 |
| RBT-101 | unit | **Given** the org setting 30-day month and a 1 Nov–15 Nov part period **when** it is prorated **then** the amount follows the chosen basis and the basis is stored with the schedule version. *(v1.x)* | RBS-101 |
| RBT-102 | unit | **Given** a period total of ₹2,500.00 split over 30 days **when** prorated for 17 days **then** the integer parts sum to the exact total and the remainder paise sit on the last day. *(v1.x)* | RBS-102 |
| RBT-103 | integration | **Given** a billed period **when** a mid-term change prorates it **then** one `reversal` and one new `charge_posted` exist, and the old amount is unchanged. *(v1.x)* | RBS-103 |
| RBT-104 | integration | **Given** auto-generation is on **when** a prorated period is generated **then** it is `estimated` and posts only after the approval policy; a first change in rate, quantity or dates needs a human. *(v1.x)* | RBS-104 |
| RBT-105 | integration | **Given** a swap on 10 Nov **when** `pricing.preview` runs with the swap kind **then** the old unit stops at the effective time, the new unit starts, and any overlap is explicit. *(v1.x)* | RBS-105, RBS-110 |
| RBT-106 | integration | **Given** a swap price approved **when** no custody action ran **then** custody is unchanged and no money moved from execution. *(v1.x)* | RBS-106 |
| RBT-107 | integration | **Given** a swap **when** the new unit is reserved elsewhere in the window **then** the exclusion constraint rejects it for either unit. *(v1.x)* | RBS-107 |
| RBT-108 | integration | **Given** a swap **when** it completes **then** no deposit entry is written without the deposit commands. *(v1.x)* | RBS-108 |
| RBT-109 | integration | **Given** a retried swap or proration command **when** it is sent twice with one `command_id` **then** one outcome exists. *(v1.x)* | RBS-109 |
| RBT-111 | integration | **Given** auto-draft is on **when** a period posts **then** one draft invoice is created for it. *(v1.x)* | RBS-111 |
| RBT-112 | integration | **Given** a schedule paused **when** the job runs **then** unposted periods stay unposted until resumed. *(v1.x)* | RBS-112 |
| RBT-113 | integration | **Given** a weekly line with the option on **when** reserved **then** weekly periods are generated by the same rules. *(v1.x)* | RBS-113 |
| RBT-114 | e2e-web | **Given** recurring periods **when** the receivables view opens **then** due this cycle, partial and overdue groups show. *(v1.x)* | RBS-114 |
| RBT-115 | integration | **Given** the pre-bill notice is on **when** a period is 24 hours from posting **then** one approved notice goes to the billing contact. *(v1.x)* | RBS-115 |

Coverage of the required areas:
- Happy paths and failure paths: RBT-001..013, RBT-018..030.
- Offline behaviour: RBT-034, RBT-038.
- A revoked permission: RBT-029, RBT-032.
- Tenant isolation: RBT-033.
- §5.2 #9 (schedule side): RBT-021.
- UI states from §6.4: RBT-035..040.

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

Outline questions keep their IDs. New ones are appended.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| RBS-OQ-01 | Day-count basis for monthly proration: calendar days or 30-day month? | Calendar days of the actual month; org setting later. Not needed for whole periods | Open (v1.x) |
| RBS-OQ-02 | Billing in advance or in arrears? | In advance: each period posts on its start date | **Decided for v1** (H-25, RBS-010). Arrears stays a v1.x setting |
| RBS-OQ-03 | Do swaps charge an overlap day? | No overlap charge by default; the later unit starts when the earlier ends | Open (v1.x) |
| RBS-OQ-04 | Are generated periods auto-posted or approval-gated? | Whole periods post without a new approval; prorated periods are estimated, then approval-gated | **Decided for v1 whole periods** (RBS-014). Open for prorated (v1.x) |
| RBS-OQ-05 | Are invoices auto-created per period? | Not in v1: the operator makes a draft from the period on request (RBS-029). Auto draft is v1.x | **Decided for v1** |
| RBS-OQ-06 | If auto-debit is ever added, which RBI e-mandate limits and authentication rules apply, and must a mid-term swap that raises the amount get a new authorization? | Verify against the primary RBI circular and the current 2026 framework (only a news report was read) before any auto-debit work. Until then RBS never debits | Open (v1.x) |
| RBS-OQ-07 | Do B2B laptop customers pay by mandate at all? | Unknown; most may pay by bank transfer. Collect evidence from trial orgs before building anything for mandates | Open (v1.x) |
| RBS-OQ-08 | GST on a swap difference (same SAC, two periods)? | Verify with the accountant in the PTI review (PTI-OQ-05) before promotion | Open (v1.x) |
| RBS-OQ-09 | Should long weekly or daily rentals also get a schedule? | No in v1; monthly only. Ask trial orgs whether weekly rentals run longer than 8 weeks | Open |
| RBS-OQ-10 | Periods are anchored on the contract start day (a rental starting 15 Nov bills on the 15th). Do operators want billing on the 1st of the month instead? | Anchored on the start day. A calendar-month alignment would need proration (v1.x) or a changed start date | Open |
| RBS-OQ-11 | A return recorded offline and synced after the job posted a later period: reverse automatically, or flag for the owner? | Flag and let the owner reverse (RBS-022), because system reversal of money has no approver | Open |
| RBS-OQ-12 | Should the Home exception row "Rent not posted" be owner-only or also operations? | Owner only (amounts need `finance.read`) | Open (home-and-reports) |
| RBS-OQ-13 | Does rent accrue on the days between the contract end and a late return? | No: late days are an estimated late fee (RF-013), not extra periods | Open (rental-finance to confirm) |
| RBS-OQ-14 | Which accountant check is needed on "bill in advance on the period start" for GST time of supply? | Covered by the CA review of payments-and-tax-invoices (PTI-OQ-13) | Open |

## 9. Traceability

All 37 v1 requirements (RBS-001…037) are proven by at least one test (RBT-001…040). The 15 v1.x requirements (RBS-101…115) each have a test row (RBT-101…115; RBT-110 is unused because RBS-110 is proven by RBT-105). Every test proves at least one requirement. Every v1 screen (RBS-S01, S05, S06) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. RBS-S02, S03 and S04 are v1.x and are specified when promoted. Registry additions are in §5.x; the rental-finance change list is in §5.z.1; the extensions interaction is in §5.z.2.

Counts: v1 = 37 requirements, 40 tests. v1.x = 15 requirements, 14 tests (RBS-110 shares RBT-105).

## 10. Promotion criteria for the v1.x parts (kept from the outline)

- At least 5 paying orgs run monthly or longer rentals and request prorated invoices, or show manual re-invoicing after swaps in more than 10% of monthly rentals.
- The v1 slice, P0 rental-finance ledger, extension repricing and replacement swap custody are shipped without reconciliation corrections.
- Accountant review of the proration convention is done.

## Appendix A: Worked period examples

Rule (RBS-002): period i starts `addMonths(start, i−1)`, ends `addMonths(start, i) − 1 day`. `addMonths` counts from the original start date and clamps to the last day of the month. Count k is the smallest value with `addMonths(start, k) − 1 day ≥ end` (RF-009).

| Case | Start | End | k | Periods | Amount at ₹2,500.00 |
|---|---|---|---|---|---|
| A: normal | 1 Nov 2026 | 15 Jan 2027 | 3 | 1 Nov–30 Nov · 1 Dec–31 Dec · 1 Jan–31 Jan | 3 × 2,50,000 = 7,50,000 paise |
| B: month-end anchor | 31 Jan 2027 | 30 Apr 2027 | 4 | 31 Jan–27 Feb · 28 Feb–30 Mar · 31 Mar–29 Apr · 30 Apr–30 May | 10,00,000 paise |
| C: extend A to 5 Feb | 1 Nov 2026 | 5 Feb 2027 | 4 | adds 1 Feb–28 Feb (kind `extension`, posts 1 Feb) | +2,50,000 |
| D: extend A to 20 Jan | 1 Nov 2026 | 20 Jan 2027 | 3 | unchanged | 0 |
| E: A returned 12 Dec | 1 Nov 2026 | returned 12 Dec | 2 owed | period 3 superseded `returned_early` | 5,00,000 billed |
| F: A shortened to 20 Dec on 5 Dec | 1 Nov 2026 | 20 Dec | 2 | period 3 superseded `shortened` | 5,00,000 |
| G: A cancelled 4 Nov, undispatched | 1 Nov 2026 | n/a | 0 | period 1 reversed (full); periods 2, 3 superseded `cancelled` | net 0 |

Case B shows the whole-period consequence of RF-009: a contract end that lands on the first day of a period bills that whole period (H-17).

## Appendix B: Dependencies and external points (kept from the outline)

- **External:** accountant view on proration conventions (calendar versus 30-day month), v1.x. GST treatment of recurring invoices belongs to [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md).
- **Languages (H-24):** all screens in the 7 locales; money in `en-IN` grouping with Latin digits; dates via `OrgDate` with the org timezone. Legal and contract wording for recurring terms (auto-renewal, proration clause) is **not** part of v1, and when added must be human-translated per locale and versioned (guardrails §5 rule 4).
