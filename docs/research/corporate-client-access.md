# Research: corporate client access

- **Spec:** [corporate-client-access](../specs/corporate-client-access/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **RESHAPE → CLEAR.** A client portal is where "requests, replies and status" tend to grow into a helpdesk. After the reshapes below the client sees a read-only allocation view and sends typed requests that land as proposals. There is no thread, no free-text body, and no client roles. No employer material was read or used.

## Job to be done

A client admin (IT or HR) wants to see which laptops the company holds, with whom, until when, without calling the rental company. The operator wants fewer status calls. Large accounts may need their own manager to approve more devices first (PRD CUS-05, CUS-06).

## Public sources consulted

| Source | Used for |
|---|---|
| EZRentOut public site (ezo.io/ezrentout/) | Contrast only. Lists a customer portal as a feature of a rental ERP. Details were not on the page; we take only that clients expect self-view. |
| Booqable public site (booqable.com) | Contrast only. Customer-facing booking page, contracts with e-signature. The focus is booking, not post-rental status. |
| DPDP Act 2023, PRS summary (prsindia.org/billtrack/digital-personal-data-protection-bill-2023) | Notice before consent, purpose limit, erasure, breach notice, penalties. Applies because the viewer shows named employees (recipients). Bill summary, not the Act text. |
| Razorpay docs, "Payment links" (razorpay.com/docs/payments/payment-links/) | Pattern for an expiring capability link. Used for the OTP and session-expiry comparison only. |
| PRD §3, §5.1 invariant 10; scope-and-guardrails §2.1, §2.3; vocabulary §2 | Recipient is not a user; banned portal threads |

## Findings that shaped the spec

1. **The viewer is a projection, not a second app.** It shows what the recipient link page already shows plus the customer's own list (CCA-K04). Less surface means fewer ways to leak another customer's rates or staff notes (CCA-K01).
2. **Employee names are personal data held for the client.** The client company decides who its employees are; the rental operator only needs enough to hand over a device. Show name and device, not phone numbers or ID proofs, to client admins by default. This follows the DPDP purpose-limit idea; the exact Rules text was not opened.
3. **OTP to a verified contact is enough.** No passwords means no reset flow and no account directory (CCA-OQ-01). Sessions must be short and revocable (CCA-K03).
4. **Typed requests only.** Extension and return reuse the existing request purposes. A free-text body is how a portal becomes a helpdesk, so there is none (CCA-K02).
5. **The approver rule must be two-person.** Requester and approver cannot be the same person; a stale approval expires and allocates nothing (CCA-K07).
6. **Competitors offer a portal as a bullet, not a design.** Public pages do not describe limits. We cannot learn the shape from them, so the shape comes from our invariants.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Portal with request list, status updates and replies | Read-only view plus typed request that creates a proposal | CCA-K02 |
| Client users with roles, teams and assignments | External actors only, not org members | §2 |
| Configurable approval chain | One approver level, fixed list of action types, one decision | CCA-K06 |
| Notification feed for clients | None; existing transactional notices only | Drift table |
| Client reporting tool | Fixed lists and one statement download | Drift table |

## Open points

- DPDP Rules 2025 were announced as notified, but the official text was not opened (MeitY returned 403). Confirm the notice wording and retention needs before promotion.
- Whether a client company is a joint controller of its employees' data is a legal question, unverified.

## Proposed changes for the integrator

- **CCA-K04:** add "client admins see recipient name and device only; contact details and ID evidence are hidden by default".
- **CCA-OQ-03 / CCA-K09:** note that removing a recipient's data after return follows the org's retention setting (finding 2).
