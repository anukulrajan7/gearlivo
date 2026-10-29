# Research: plans and subscription

- **Spec:** [plans-and-subscription](../specs/plans-and-subscription/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** Account administration for Gearlivo's own revenue: plans, limits, orders, invoices to operators. Every object is typed and has a fixed state machine. No messaging, tasks or tickets. Built from public sources and the internal strategy notes; no employer material used.

## Job to be done

An owner of a 300-laptop rental business has a 30-day trial. They want to know three things without asking anyone: how many days are left, what they pay, and what happens to laptops that are out if they do not pay. The founder, who is one person, must be able to take money by UPI or NEFT in the first weeks, issue a GST invoice from an accounting tool, and set the plan, without editing the database.

## Public sources consulted (pages I opened on 2026-10-29)

| # | Source | Used for |
|---|---|---|
| S1 | Kivotex, [pricing page](https://www.kivotex.com/pricing) | A direct India rental-software competitor: 30-day trial, no card, "cancel anytime", plans billed annually, extra user prices, one tier "paid only" |
| S2 | Booqable, [pricing page](https://booqable.com/pricing/) | 14-day full-access trial, no card, what happens after the trial, no refund for unused time, per-user pricing |
| S3 | Stripe docs, [Subscription trials](https://docs.stripe.com/billing/subscriptions/trials) | Trial-end events and reminders, and the "what happens when a trial ends without a payment method" choice (cancel or pause) |
| S4 | Stripe docs, [Automate payment retries / Smart Retries](https://docs.stripe.com/billing/revenue-recovery/smart-retries) | Retry practice, and the note that India-issued cards are not retried |
| S5 | RBI circular DPSS.CO.PD.No.447/2019-20 (21 Aug 2019), [Processing of e-mandate on cards for recurring transactions](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11668) | The first RBI e-mandate rule: authentication at registration, a pre-transaction notice, a per-transaction cap |
| S6 | Internal: business-model, launch-scope §5 and §7, cto-review §2 and §8, ux-review §3 and §5, prd-addendum-proposal §1.2, WAVE-7-DECISIONS | Plans, limits, founding offer, v1 manual collection, custody-safe rule, composites |

**Tried, no usable content:** the CBIC GST rates page (`cbic-gst.gov.in`) loaded but its rate table is script-rendered, so I could not read it.

**Unverified (not opened). Do not rely on these until checked:**
- the GST SAC code and 18% rate for a software subscription, the invoice contents rule, and the time limit to issue an invoice;
- place-of-supply rules for a B2B service to an Indian business;
- the current RBI Master Direction on recurring payments and its current per-transaction cap (the 2019 circular was later changed; I did not open the later text);
- UPI AutoPay rules (NPCI);
- gateway provider documents (Razorpay, Cashfree, PayU, Stripe India) for hosted checkout, webhook signing and e-mandate support;
- TDS on partner commission;
- DPDP duties on retention after cancellation (owned by the privacy spec).

**A CA must confirm every GST point** before the first invoice. The spec keeps the GST rate, the SAC code and the place-of-supply rule as data, not code.

## Findings that shaped the spec

1. **Both competitors use a trial with no card.** Kivotex: 30 days, no card (S1). Booqable: 14 days, full access, no card (S2). So 30 days with no card matches the nearest India competitor, and a card up front would be a disadvantage. This supports D-2 and the default in SUB-OQ-01.
2. **Booqable restricts after the trial; we do not.** After the trial, "your account stays inactive until you choose a plan. You can log in, but features are restricted" (S2). For a rental operator that is risky: laptops are still out with customers. Our custody-safe mode keeps returns, collections, payments and export working (D-3). This is a real difference to show on the pricing page.
3. **Stripe makes trial end an explicit setting.** After a trial with no payment method the subscription is cancelled or paused, by configuration (S3). Custody-safe is our "pause" with a defined list of what still works. Stripe sends a "trial ending" event 3 days before by default, and its own reminder emails go 7 days before (S3). We send two owner notices (7 and 2 days, as data), which brackets that practice.
4. **Automatic retries do not carry over to India.** Stripe does not retry India-issued cards (S4). So the failed-payment plan in India cannot be "retry the card for two weeks". It must be notice-driven: tell the owner, give a grace period, keep custody working, and let them pay by any method. This fits the v1 manual flow too.
5. **Auto-debit is a regulated feature, not a launch need.** The 2019 RBI circular (S5) required authentication at registration, a notice to the cardholder at least 24 hours before each debit, and a cap of ₹2,000 per transaction (as written in that circular; later changes are unverified). A Growth plan with GST is above that cap, and the current rule is not read. So v1.x online checkout is a hosted payment per period with a renewal reminder; recurring auto-debit is a separate later step behind the gateway ADR (SUB-OQ-06) and a separate decision on auto-debit (SUB-OQ-07).
6. **Cancel keeps access to the end of the paid period; reactivation window is a product choice.** Kivotex: "You keep access until the end of your current billing period. Cancelled accounts can be reactivated within 90 days" (S1). Booqable: "We don't offer refunds for unused time" (S2). We copy the first idea (cancel at period end, nothing deleted) and set our own refund rule only for the founding prepay (BIZ-26).
7. **Add-ons are per user and per pack in this market.** Kivotex sells extra users at ₹199 and ₹399 a month (S1); Booqable prices users per month (S2). The ₹199 extra user in business-model matches S1. Prices stay hypotheses.
8. **Manual collection needs an idempotency key.** With UPI or NEFT, the only stable key is the bank reference (UTR). The founder may type it twice. The record must be keyed on (org, method, reference) so a repeat changes nothing (same idea as RF-033).
9. **The founder is the support desk, so billing must not create a queue of free-form requests.** Every owner request is a typed plan order with a fixed state machine. The cancel reason is a fixed list plus one short note that nobody replies to inside the product.

## Non-overlap verdict: CLEAR (detail)

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: plans, subscriptions, orders, invoices to operators. They are account administration, like orgs and members (workspace-and-team §2.1). None can be assigned to a person, discussed or tracked as a to-do. |
| Can people send free-form messages here? | No. Notices are eight fixed types with typed fields. The cancel note is one 140-character field that no one is notified about. |
| Would it look at home in a helpdesk or project tool? | Billing and plan pages exist in every SaaS. The risk is the founder's **order queue** looking like a ticket list. Guardrail: orders have a fixed state machine, no assignee, no comments, no custom statuses. |

## Open points carried to the spec

- GST registration and the legal entity (D-3 in the PRD addendum) decide whether v1 invoices carry GST: SUB-OQ-02.
- The gateway choice needs an ADR: SUB-OQ-06 (proposed, not written here).
- The founding-offer refund date and the "price lock" meaning: SUB-OQ-08, SUB-OQ-09.
- B1 gates every collection of money. Nothing in this spec is switched on before the employment/IP check passes.
