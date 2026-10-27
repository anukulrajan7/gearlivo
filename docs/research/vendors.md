# Research: vendors

- **Spec:** [vendors](../specs/vendors/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE → CLEAR.** Vendor management in helpdesk and procurement tools means a vendor portal with a job list, ticket threads, ratings and payables. Built that way, this feature would be generic project software and, with vendor messages, would drift into chat. After the reshapes below, a vendor is a directory record; the only vendor job is one assignment tied to an approved REPAIR action; the vendor gets one capability link with five structured operations and no free text; and nothing the vendor sends can finalize a repair, a cost or a custody change.

## Job to be done

A small IT-rental operator sends devices to outside repair shops. They need to know which shop holds which device, what was promised, and whether "done" was ever checked before the device is rented again (PRD §2.3 external vendor and technician jobs, §4.8 VND-01..05, §5.1 #4, §5.2 #7 and #11). The vendor must not need an account or an app (PRD §1.4).

## Public sources consulted

| Source | Used for |
|---|---|
| PRD §2.4 competitor table (Kivotex, Booqable, EZRentOut, Rentman, SPURGE), official public positioning | Contrast only. EZRentOut lists service workshops, maintenance and work orders; Rentman lists repairs. They keep repair as an internal record type. None is described publicly as giving an external shop a no-login, scoped link that can only claim. We took the lesson that repair is a feature of the asset record, not a separate ticket product |
| Public product pages of generic helpdesk and IT-service tools (for example Freshservice and Zendesk vendor and supplier management, Jira Service Management external collaborators) | The shape to avoid: vendor portals, queues, comment threads, ratings and SLA timers. Used to define the drift list in spec §2.1 |
| W3C TAG, "Good Practices for Capability URLs" | The vendor link is a bearer secret for one resource: narrow scope, expiry, revocation, no leaking via Referer or logs. Detailed in secure-links; here it justifies one link per assignment and no job list |
| OWASP Cheat Sheet Series: Authorization, Insecure Direct Object Reference Prevention, Logging | Check access per resource on the server, not by hiding URLs; never log tokens. Applied to VEN-047, VEN-048, VEN-049 |
| NIST SP 800-63B, out-of-band authenticators (short-lived single-use codes to a verified channel) | The forwarded-link defence for #11: the code goes only to the vendor contact's current verified email (VEN-028, VEN-003) |
| RFC 9110 (HTTP Semantics), safe methods and idempotency | GET never changes state; vendor claims are idempotent by `command_id` (VEN-021) |
| Amazon S3 documentation, multipart upload (and presigned parts) | Large repair videos upload in resumable parts from a phone browser; the upload belongs to the assignment (VEN-030, EVD-027) |
| Unicode CLDR plural rules and ICU MessageFormat | Counts such as "{count, plural, …}" in 7 locales (copy table) |
| WCAG 2.1 SC 1.4.1, 1.4.4, 2.5.5; WAI-ARIA Authoring Practices | Icon plus text for every status and check; 200% text; 44px targets on the link page |
| Scope-and-guardrails §2, §2.4, §5; PRD §3.3, §3.4, §4.8, §5.1, §5.2; smart-actions, secure-links, evidence-video-ai, asset-catalog specs | Owned IDs, banned list, H-23 gate on any vendor conversation, H-24 languages, the verified rule, link purposes and OTP minimum |

## Findings that shaped the spec

1. **A vendor "done" is a claim, not a fact.** The same rule that stops the spec from trusting a vendor is already in the product: `verified` needs an internal user, stored evidence and a passing inspection after receipt (SA-011, SA-012, SA-014). So `vendor.reportDone` only appends an event, and `vendorAssignment.verify` is the single place where the action becomes `verified` (VEN-026, VEN-033).
2. **Custody must stay true while the vendor is slow.** If the vendor never returns the device, custody stays with the vendor until a staff member records receipt. Overdue is derived at read time and never stored (VEN-044), so a timezone change or a late scan cannot leave a stale label.
3. **Decline after pickup is a custody problem, not a status problem.** The assignment closes as `declined`, but the device is still at the shop. The spec derives "Device still with vendor" from custody and keeps receipt allowed after decline (VEN-022, Appendix B).
4. **The estimate and the bill are different facts.** The vendor claims a number; staff accept a number; anything over the estimate needs a second person under the existing approval point (WSP-023, WSP-024). Because the action is `executing` when the bill arrives and `action.amend` is not allowed there (SA-029), vendors uses its own cost commands on the shared approval function (VEN-039, VEN-040).
5. **One link is enough.** A single `vendor_assignment` link, with OTP always on, covers accept, decline, promise, upload and report done. Reissuing revokes the old one, so a long repair can outlive a 14-day link without leaving two live links (VEN-010, VEN-030).
6. **Forwarding is assumed.** WhatsApp forwards happen. The page shows nothing useful before the code, the code goes to the vendor's registered email, and even with a grant the holder can only make claims for one job (VEN-028).
7. **Seven languages is a release gate, not polish.** Repair shops in Hyderabad, Pune or Chennai often work in Telugu, Marathi or Tamil. The page, status labels, reason codes and link emails exist in all seven locales; there is no AI or machine-translated text on the page (VEN-031).
8. **Typed reasons replace chat.** Decline, promise changes, reopen and withdraw all use fixed reason codes, so the vendor can say "waiting for parts" without a message box (VEN-032).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Vendor portal with login and job list | No account. One link per assignment; the page shows one job and cannot list others | VEN-006, VEN-010, VEN-020 |
| Messages or comments between staff and vendor | None. Typed reason codes and a fixed status line; any future conversation belongs to IP-gated `rental-messaging` | VEN-032, VEN-050 |
| Free "vendor notes" log | One 500-character internal note on the vendor record, never shown to the vendor | VEN-001 |
| Standalone vendor ticket or job | Assignment requires an approved REPAIR action by a non-null FK, plus a database check | VEN-007, VEN-008 |
| Vendor marks the job complete | Vendor reports done as a claim; internal verification after receipt and a passing inspection | VEN-025, VEN-026, VEN-033 |
| Vendor sets the repair cost | Vendor claims a bill; staff accept an amount; over-estimate needs a second approver | VEN-039, VEN-040 |
| Vendor ratings and scorecards | Factual per-vendor counts with denominators; scorecard stays P1 (VND-07) | VEN-045 |
| Auto-chasing vendors | Derived overdue label and a Home row; reminders stay P1 (VND-06) | VEN-044, VEN-046 |
| Purchase orders and payables | Accepted cost is repair spend on the asset, never a ledger entry; VND-08 stays P2 | VEN-041 |
| Courier jobs in P0 | Directory trade only; courier proof and appointments are HND-07 (P1) | VEN-058 |

## Open points carried into the spec

See VEN-OQ-01…12, especially whether one link carries the upload operations (VEN-OQ-01), whether a vendor-held unit is `repair` or `out` (VEN-OQ-02), whether a reissued link can resume an earlier upload (VEN-OQ-03), and whether the vendor should see the estimate (VEN-OQ-04).
