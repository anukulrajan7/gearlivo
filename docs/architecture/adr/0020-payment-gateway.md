# ADR-0020: Payment gateway (v1.x)

- **Status:** Proposed (stub). Only the founder accepts. **Not needed for v1**: v1 collects manually (the founder records the invoice and the UPI or NEFT payment, SUB-021…026; operators record their own customer payments, rental-finance).
- **Founder note (2026-12-18):** Founder approved all specs on 2026-12-18; this ADR still needs its spike before acceptance.
- **Date:** 2026-12-01
- **Founder direction (2026-12-01):** online customer payments are planned for v1.x, with the money going straight to the operator's own account (D-12), and only after a CA or lawyer confirms the RBI payment-aggregator position in writing. This is a direction, not an acceptance: the ADR stays **Proposed** and v1 stays manual.
- **PRD drivers:** BIZ-12, BIZ-14 (Gearlivo subscription checkout); FIN-07 (an operator's customer pays rental dues by link); §5.1 #7 (retries never double-commit), #9 (money is append-only), #10 (links scoped, expiring, revocable). Founder decision **D-12** (H-31): Gearlivo never receives operators' customer money. Specs: [plans-and-subscription](../../specs/plans-and-subscription/spec.md) SUB-027, SUB-028, SUB-OQ-06; [payments-and-tax-invoices](../../specs/payments-and-tax-invoices/spec.md) PTI-101…113, PTI-OQ-01. Integration queue #69.

## Context

Two different money flows will need a gateway:

| Flow | Payer → payee | Who is the merchant | When |
|---|---|---|---|
| **F1: subscription** | Operator → Gearlivo | Gearlivo | v1.x, after about 5 paying orgs (SUB-OQ-06) |
| **F2: rental dues** | Operator's customer → operator | The operator | v1.x or later (FIN-07, P1) |

D-12 was adopted because receiving and passing on other businesses' customer money would make Gearlivo a payment aggregator, which in India needs RBI authorisation. **[unverified]**: the RBI payment-aggregator rules were not re-read for this stub; the founder and a CA or lawyer must confirm before F2 is built.

Rules every option must keep: card, UPI and bank details never touch Gearlivo (SUB-027); a browser redirect never grants anything, only a verified webhook does (SUB-028, PTI-104); webhooks are verified before processing and applied once per provider event id (CMD-051, STD-API-33); gateway money is an append-only ledger entry with fees as a separate entry (PTI-105); refunds are human-approved reversals (PTI-106); the gateway sits behind an adapter (PTI-113).

## Options considered

### Option A: hosted checkout; F1 on Gearlivo's own merchant account, F2 on each operator's own merchant account (recommended)

- **How it works:** F1: `checkout.start` creates a `checkout_session` and returns the gateway's hosted payment URL (SUB-027). F2: the operator connects their **own** gateway account (keys or the provider's account-connect flow); payment links are created on that account, so money settles straight to the operator's bank. Gearlivo stores the operator's credentials encrypted (PTI-107) and never holds funds. Webhooks arrive at `inbound-webhook` routes: F1 at one route with Gearlivo's secret; F2 at a per-org route (`/v1/webhooks/gateway/<org_ref>`) verified with that org's secret, then processed under `SET LOCAL app.org_id`.
- **Pros:** keeps D-12 by construction (Gearlivo is never in the money path for F2); PCI scope stays with the gateway; one adapter serves both flows.
- **Cons:** each operator must open a merchant account (KYC) before F2 works, which slows adoption; per-org secrets to store and rotate; the operator's gateway choice may vary, so the adapter must allow more than one provider later.
- **Failure mode:** a leaked per-org secret lets someone forge that org's webhooks; mitigated by re-querying the provider before posting (PTI-104) and per-org secret rotation with audit.

### Option B: Gearlivo as platform with split or marketplace settlement

- **How it works:** one Gearlivo platform account; the gateway's split or sub-merchant product routes each customer payment to the operator, minus fees.
- **Pros:** operators need little setup; one webhook secret; Gearlivo could take a fee per payment.
- **Cons:** Gearlivo becomes the platform account holder for other businesses' customer money, which is the arrangement D-12 rules out, and its regulatory status depends on provider terms and RBI rules **[unverified]**; refund and chargeback liability is unclear.
- **Failure mode:** a regulator or the provider treats Gearlivo as an aggregator. **Rejected** for F2 by D-12.

### Option C: embedded payment fields (gateway SDK in our pages)

- **How it works:** card or UPI fields rendered inside Gearlivo pages through the provider's SDK.
- **Pros:** smoother UX.
- **Cons:** brings Gearlivo pages into card-data compliance scope and widens CSP; conflicts with SUB-027 ("entered only on the gateway's page").
- **Failure mode:** a script injection on our page captures card data. **Rejected.**

### Option D: no integration; operators paste their own payment links

- **How it works:** the operator creates a link in their gateway dashboard and pastes it on the receivable; payment is recorded by hand, as in v1.
- **Pros:** zero integration, zero secrets; D-12 safe.
- **Cons:** no automatic "paid" state; reconciliation stays manual (what FIN-07 wants to remove).
- **Failure mode:** none beyond today's manual errors. **Kept as the fallback** while A is not built.

## Decision (recommended, pending founder)

**Option A**, F1 first. Provider chosen later, after reading each provider's current docs, against SUB-OQ-06's criteria: hosted checkout; UPI, netbanking and card; signed webhooks with an event id; settlement to the merchant's own account; e-mandate later; known fees. Candidates (none evaluated): Razorpay, Cashfree, PayU, Stripe India. Option D stays the F2 fallback.

Webhook handling (all providers):
1. Read the **raw** body; verify the signature before parsing. Example verified for Razorpay: header `X-Razorpay-Signature`, HMAC-SHA256 of the raw body with the webhook secret; "Do not parse or cast the webhook request body" first; during secret rotation, older retries still validate with the old secret (verified, Razorpay docs "Validate and Test Webhooks").
2. Insert the provider event id under a unique key; a duplicate returns `200` and does nothing (Razorpay sends `x-razorpay-event-id` and says duplicates are expected, verified).
3. Do not assume order: Razorpay says events "may not" arrive in sequence (verified). Apply a state machine that ignores stale transitions.
4. Re-query the provider for the payment and check amount and currency against the invoice before posting; a mismatch holds `needs_review` (SUB-028, PTI-104).
5. Acknowledge fast; post the ledger entry in a pg-boss job with an idempotency key from the provider payment id (ADR-0010).

## Consequences

- **Easier:** subscription renewal without the founder recording each UPI payment; D-12 holds by design.
- **Harder:** per-org secrets (F2) and their rotation; a reconciliation job comparing provider settlements to ledger entries.
- **Must test:** SBT-027, SBT-028 (bad signature, duplicate, wrong amount, browser return without webhook, declined); PTI-101 (reordered and replayed callbacks post once); a forged F2 webhook signed with org A's secret on org B's route is rejected; PRD §5.2 "repeated refund" applies to gateway refunds.
- **Revisit when:** auto-debit or e-mandate is wanted (SUB-OQ-07); an operator asks to use a provider the adapter lacks; RBI rules change.

## Review question for the founder

> Do you want F2 (operators' customers paying online) at all in v1.x, given that each operator must open their own merchant account? If yes, confirm with a CA or lawyer, in writing, that Option A keeps Gearlivo outside the payment-aggregator rules before any F2 code is written.
