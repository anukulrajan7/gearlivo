# Corporate client access — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Amended:** Wave 7 integration 2026-10-29: CCA-OQ-06 aligned with the single retention schedule (conflict C8).
- **Research:** [notes](../../research/corporate-client-access.md)
- **PRD IDs owned:** CUS-05 (P1), CUS-06 (P2)
- **Reserved prefix:** `CCA-` (requirements, when promoted) · key rules `CCA-K01…CCA-K09`
- **Non-overlap verdict:** RESHAPE, CLEAR after the reshape per the research note (a read-only allocation view plus typed requests; never a client helpdesk portal. CUS-06 is a fixed approval step, not a workflow builder.)

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Client admin at a corporate customer (IT or HR):** "Which laptops does my company have, with whom, until when?" without phoning the rental company.
- **Rental operator:** stop answering "where are our 40 laptops?" calls.
- **Large-account approver (CUS-06):** "My manager must approve before 30 more devices are added."
- **Evidence that would show the need:**
  - Repeated status calls from large accounts.
  - Customers with 20 or more devices asking for lists or regular reports.
  - Customers who require an internal sign-off before rentals.
- Prototype screen `client-view` shows the idea.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Client viewer: the client's own allocation (devices by recipient), current rentals, due dates, read-only (CUS-05) | A client portal with threads, support requests or inbox → never (guardrails §2.1). Per-device issue reporting via QR/link already exists → [service-and-replacement](../service-and-replacement/spec.md) |
| Client admin identity: invited corporate contacts verified by OTP, scoped to one customer | Staff accounts or roles for client users → never; client users are not org members (`recipient` actors are not users, vocabulary §2) |
| Typed client requests from the viewer: extension request, return request (reuse existing request purposes) | Free-text requests, new rental self-booking → [booking-storefront](../booking-storefront/spec.md) (RNT-12) |
| Approval hierarchy for large accounts: a named customer approver confirms designated typed actions before the operator proceeds (CUS-06) | A general approval or workflow engine → never. Internal staff approvals stay in `smart-actions` and WSP approval policy |
| Client-side statement download (read-only) | Online payment by the client → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| CCA-K01 | Client access is scoped to exactly one `customer` of one org. Row-level security enforces it: no other customer's rentals, rates, deposits, staff notes or evidence can be returned, even by a crafted request ([ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md), PRD §5.1 invariant 10). |
| CCA-K02 | The viewer is read-only. Every change a client wants is a typed request that creates a proposal in the operator's queue (`origin = link_request`); it never changes rental dates, custody or money by itself. |
| CCA-K03 | Client admins sign in by OTP to a verified contact on that customer (CUS-03). Sessions are short, revocable by the operator, and every sign-in and view is audited. |
| CCA-K04 | A client user sees what the recipient link page would reveal, plus the customer's own list. It never sees internal fields: cost, vendor, condition grade, discrepancy detail, AI findings. Client admins see the recipient's name and the device only; contact details and ID evidence are hidden by default. |
| CCA-K05 | An approval from a customer approver (CUS-06) is recorded as a distinct event with approver identity, timestamp and the exact typed action approved. It satisfies only the customer-side condition; it never replaces the org's own approval (invariant 5, separation of duties). |
| CCA-K06 | Designated actions needing customer approval are a fixed list chosen by the operator from typed action types (for example adding devices above N units). No free-form conditions. |
| CCA-K07 | The approver cannot be the requester of the same action. A pending customer approval expires, and an expired approval does not allocate assets or money. |
| CCA-K08 | Approval requests and viewer pages are retry-safe: a repeated approval submit returns the first result (idempotency). |
| CCA-K09 | Removing a contact or approver immediately revokes access and invalidates their pending approvals. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [customers](../customers/spec.md) (organization customers, contacts, verified channels, recipients), [secure-links](../secure-links/spec.md) (OTP, link scopes, revocation), [extensions](../extensions/spec.md) (extension request), [rental-golden-path](../rental-golden-path/spec.md) (rental and custody read models), [smart-actions](../smart-actions/spec.md) (`link_request` origin and approval states), [rental-finance](../rental-finance/spec.md) (statement), [app-shell](../app-shell/spec.md) (external link shell).
- **ADRs:** [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md), [ADR-0008](../../architecture/adr/0008-realtime-and-valkey.md) (freshness of read views), [ADR-0016](../../architecture/adr/0016-i18n-and-content.md).
- **External:** consent and data-processing wording for client users (privacy review). OTP delivery via existing channels.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Becomes a client helpdesk portal with a request list, status updates and replies | Read-only allocation view plus typed requests only. No thread, no reply box, no free-text body; requests are the existing typed purposes |
| Client users get roles, assignments and teams | They are external actors, not members. No assigning work to anyone |
| Approval hierarchy turns into a configurable workflow engine | One optional approver level, fixed list of action types, one approve/decline decision |
| Client dashboard with notifications feed | No feed or bell. Operator sends existing transactional notices only |
| Client views grow into reporting tool | Fixed lists and a statement download |

## 6. UI sketch

- **Client side (link/web shell, not the staff app):** `CCA-S01` Client allocation view (list by recipient with `StatusChip` and `OrgDate`), `CCA-S02` Rental list and rental detail (read-only), `CCA-S03` Request extension or return (typed form), `CCA-S04` Approval screen for the customer approver. Uses `LinkPageShell`, `OtpStep`, `RecordList`/`DataTable`, `ApprovalBanner`, `EmptyState`, `ErrorState`.
- **Staff side:** `CCA-S05` Client access panel on the customer detail (Customers in the [app shell](../app-shell/spec.md) sidebar): invite or revoke client admins, choose designated approval actions, see access audit.

## 7. Languages (H-24)

- Client pages open in the contact's preferred language with an on-page switcher; all 7 locales.
- Device names, serials and dates stay unambiguous (Latin digits, `OrgDate` with the org timezone).
- Notices to client users use approved per-locale templates. Terms and consent text shown to client users are human-translated.
- Client-typed notes (if any) are kept as entered and never auto-translated.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| CCA-OQ-01 | Own login (account) or only OTP-link sessions? | OTP sessions bound to a verified contact; no passwords |
| CCA-OQ-02 | Can a client admin see invoice and balance? | Statement and receivables summary only if the operator enables it per customer |
| CCA-OQ-03 | Can the client admin reassign a device to another employee? | No: view only; changes come through typed requests to the operator |
| CCA-OQ-04 | Multiple approvers or levels? | One approver level in the first release; revisit with evidence |
| CCA-OQ-05 | Which actions are approvable by default? | Adding devices to a rental above a threshold; extensions above a duration |
| CCA-OQ-06 | How long does a client admin keep seeing a recipient's name after the device is returned, and is the client company a joint controller of its employees' data? | **Updated 2026-10-29 (Wave 7):** follows the single retention schedule, [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A row R08 (conflict C8): the recipient's personal fields are pseudonymised 3 years after their last rental closed (customers CUR-049); there is no per-organization retention setting. The joint-controller question still needs the legal / privacy review before promotion (the DPDP Rules text was not opened) |

## 9. Promotion criteria

- CUS-05: at least 5 paying orgs have customers with 20 or more devices who ask for a status view, or support calls on status exceed an agreed threshold.
- CUS-06: at least 2 customers require a named internal approver, and CUS-05 is live.
- P0 secure-links OTP and scoping proven; privacy review done.
