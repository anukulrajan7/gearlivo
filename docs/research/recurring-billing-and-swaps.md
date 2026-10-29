# Research: recurring billing and swaps

- **Spec:** [recurring-billing-and-swaps](../specs/recurring-billing-and-swaps/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** A schedule is a list of billing periods on one rental line, and a swap is a price preview plus the existing typed REPLACE action. It is not a recurring task or a workflow. No employer material was read or used.

## Job to be done

An owner of a monthly-rental business wants to bill the same customer on the right date each month, and when a laptop is swapped mid-month, charge each unit only for its days (PRD RNT-10, RNT-11, FIN-06).

## Public sources consulted

| Source | Used for |
|---|---|
| RBI circular RBI/2020-21/118 of 31 March 2021, "Framework for processing of e-mandates for recurring online transactions" (rbi.org.in notification page 12051) | The e-mandate framework exists for cards, wallets and UPI, issued under the Payment and Settlement Systems Act, 2007. Mandates that do not follow it cannot be newly registered. |
| Chargebee docs, "RBI e-mandate" (chargebee.com/docs/rbi-e-mandate.html) | A vendor's reading of the framework: extra authentication at set-up, a pre-debit notice at least 24 hours before each charge, post-debit details, one mandate per subscription, withdraw any time, no fee to the customer. |
| Business Today, 21 April 2026 report on the 2026 e-mandate framework (businesstoday.in, story 526759) | News report only, not the circular: debits up to Rs 15,000 can run after one registration; higher needs authentication; Rs 1 lakh for insurance, mutual funds and card bills; 24-hour pre-debit notice; customers can modify, pause or revoke. The effective date is not stated. |
| EZRentOut public site (ezo.io/ezrentout/); Kivotex as quoted in PRD §2.4 | Contrast only. EZRentOut lists recurring billing; Kivotex is quoted for swaps and deposits. We could not open Kivotex pages. |
| PRD §5.1 invariants 8 and 9; H-17, H-25; vocabulary §10 | Calendar dates in org timezone, append-only ledger, rent owed from contract start |

## Findings that shaped the spec

1. **Auto-generating a charge is not auto-debiting a card.** RBS only generates billing periods and drafts. Collecting money automatically is the RBI e-mandate world and is parked in PTI. Keeping the two apart stops us entering regulated territory by accident (RBS-OQ-04, PTI scope table).
2. **If auto-debit comes later, the rules shape the product.** A 24-hour pre-debit notice, a revoke path and one mandate per subscription mean a period must be known at least a day before it is charged. Period generation should therefore run ahead of the due date (RBS-K01, K10).
3. **Variable amounts need care.** Proration changes the amount mid-term. The 2026 report says customers can cap variable debits, so a swap mid-term must not exceed a mandate cap without a new authorization. This is from a news report only (unverified).
4. **Reversal plus repost fits the ledger.** Billed periods are corrected by `reversal` and a new `charge_posted` (RBS-K03, K11).
5. **Determinism beats cleverness.** One documented day-count rule, remainder paise on the last period (RBS-K04), is enough. No formula editor.
6. **Competitors list recurring billing as a plain feature.** That confirms demand without prescribing a design; we stay with rate times periods.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Subscription platform with plans, coupons, trials | Periods from the rental's own rate and dates only | §2 |
| Recurring item as repeating task | Period list on one rental line | Drift table |
| Swap as workflow builder | One preview plus typed REPLACE | RBS-K06, K07 |
| User-defined proration formula | One org setting for day-count basis | RBS-OQ-01 |

## Open points

- The RBI 2026 framework itself was not opened; use the primary circular before any auto-debit work.
- Whether B2B laptop customers pay by mandate at all is unknown; most may pay by bank transfer. Unverified, needs evidence from trial orgs.
- GST on a swap difference (same SAC, two periods) is for the PTI accountant review.

## Proposed changes for the integrator

- **RBS-OQ-04 / §2:** state in one line that RBS never debits a customer; any auto-debit belongs to PTI and must follow the RBI e-mandate framework (finding 1).
- **RBS-K05:** add that generated periods are visible at least 24 hours before their due date, so a later mandate flow can notify in time (finding 2).

## Wave 7 promotion notes (2026-10-29): RNT-13 slice

No new sources were consulted. The v1 slice is the whole-period monthly schedule only; findings 1, 2, 4 and 5 above shaped it, and findings 3 (variable debits and mandate caps) and 6 stay with the not-in-v1 parts.

- Finding 1 (generating a charge is not debiting): RBS-016 says RBS never debits.
- Finding 2 (24-hour visibility): periods are visible from the moment they are generated (RBS-008); no pre-bill notice in v1.
- Finding 4 (reversal plus repost): corrections are reversals (RBS-022, RBS-023, RBS-027) and an owner-only repost (RBS-028).
- Finding 5 (determinism): v1 has no rounding at all, because every period is the snapshot rate; remainder-paise rules wait for proration (RBS-102).
- New reshape: a long rental is a list of whole periods on one rental line, posted by a scheduled job on each period's start date. It is not a subscription and not a repeating task.
- Open points added: weekly rentals (RBS-OQ-09), anchoring on the start day versus the 1st of the month (RBS-OQ-10), late-synced returns (RBS-OQ-11).
