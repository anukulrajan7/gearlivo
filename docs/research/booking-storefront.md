# Research: booking storefront

- **Spec:** [booking-storefront](../specs/booking-storefront/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** A booking request becomes a `draft` rental for staff review with a typed accept or decline. That is not an enquiry inbox. Keep it that way: no reply box, no email intake. No employer material was read or used.

## Job to be done

A rental business owner wants companies to see what can be rented, pick dates, and request or pay for a booking without calling. A corporate buyer wants availability and price for 25 laptops next month (PRD RNT-12).

## Public sources consulted

| Source | Used for |
|---|---|
| Booqable public site (booqable.com) | Contrast. Ready-made booking page, builder with 80+ templates, add-ons for WordPress and Shopify, online payments and deposits, real-time availability, contracts with e-signature, AI assistant, API, no commission on bookings, 14-day trial, from 29 per month billed yearly. |
| EZRentOut public site (ezo.io/ezrentout/) | Contrast. A customer portal is listed; details were not on the page. |
| DPDP Act 2023, PRS summary (prsindia.org/billtrack/digital-personal-data-protection-bill-2023) | A public form collects personal data. Notice before consent, withdraw at any time, erase when the purpose ends, breach notice, verifiable parental consent for under-18s. Bill summary, not the Act text. |
| Razorpay docs, "Payment links" and "Webhook best practices" (razorpay.com/docs) | Expiring links, duplicate-safe webhooks for checkout (BKS-K04, K06). |
| PRD §2.4, §5.1 invariants 1, 10; ADR-0001; scope-and-guardrails §2.1 | Single availability source, banned inbox |

## Findings that shaped the spec

1. **Self-service booking is table stakes in rental software.** Booqable sells a page that runs alone or on an existing site. We cannot win on the page; we win because a booking lands in the same reserve command and the same ops flow (BKS-K01, K02).
2. **Template builders are a trap.** Booqable's 80+ templates and plug-ins are a website product. We have one fixed template with limited branding (drift table), which also keeps us away from CMS territory.
3. **The form collects personal data from strangers.** Name, phone, company, OTP. Show a notice before the OTP step, record the consent and version of the notice, and let unverified drafts expire and be erased (BKS-K08). The exact DPDP Rules text was not opened.
4. **Children are out of scope.** The Act summary sets under-18 as child. The storefront is B2B; add a line that bookings are for businesses and the form asks for a company (BKS-OQ-04).
5. **Exposure is the other privacy risk.** Showing exact stock counts tells competitors the fleet size; BKS-K05 and BKS-OQ-06 (capped numbers) are right.
6. **Checkout needs idempotency and short holds.** Providers send duplicate callbacks and links can expire, so one booking per client key and a hold that releases (BKS-K04, K06).
7. **"No commission" is a competitor claim we should match.** The payment fee is the gateway's, recorded as an org cost (PTI-OQ-06).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Enquiry inbox with replies | `draft` rental, typed accept or decline, transactional notices | BKS-K08 |
| Website or CMS builder | One fixed template, limited branding | Drift table |
| Separate storefront stock | Not allowed; one availability source | BKS-K01 |
| Marketplace | Parked | §2 |

## Open points

- DPDP Rules 2025: notified per search results, text not opened (MeitY 403); need real wording on notice and retention.
- Bot protection and rate-limit numbers: not researched.
- Spam and fake-booking rates for B2B pages: unknown; needs trial evidence.
- Kivotex's own booking page could not be found.

## Proposed changes for the integrator

- **BKS-K08:** add a consent and notice-version record, and an expiry-and-erase rule for unverified drafts (finding 3).
- **BKS-OQ-04:** state that the storefront is for businesses only and asks for company name (finding 4).
