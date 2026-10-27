# Research: customers

- **Spec:** [customers](../specs/customers/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** Master data for the paying business and the people who hold devices, plus versioned contacts. No notes, deal stages, conversation log, tasks or inbox. The only emails are fixed system emails (verification code, contact-changed). Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A rental operator must change who receives notices for a corporate client (people leave, teams change) without breaking rentals already out and without letting a wrong or hostile change redirect notices. When an employee leaves holding a device, the system must force a collect-first decision (PRD §5.1 #3, #9; §5.2 #12).

## Public sources consulted

| Source | Used for |
|---|---|
| Digital Personal Data Protection Act, 2023 (PRD ref [9], India Code) | Roles (Data Fiduciary, Data Processor), right to correction and erasure, erasure when purpose is served unless law requires retention, security safeguards. Section numbers (for example 8(5), 8(7), 12) are from memory and must be re-checked against the India Code text before this spec is Approved. |
| DPDP Rules, 2025 (PRD ref [8], MeitY) | Notified with phased commencement; notice, consent and breach-reporting detail. Dates and exact duties to be confirmed against the MeitY text; not relied on for any hard requirement yet. |
| OWASP Authentication Cheat Sheet, section on changing a registered email address | Verify the new address with a token sent to it, and notify the old address (basis of CUR-016, CUR-018, CUR-022). |
| OWASP Authentication and Forgot Password cheat sheets | Short-lived single-use codes, hashed storage, attempt and resend limits, identical error for wrong, used and expired codes (CUR-017). |
| OWASP Logging Cheat Sheet | Do not log secrets or unnecessary personal data (CUR-016, CUR-035). |
| GST portal public description of the GSTIN structure (15 characters: state code, PAN, entity number, `Z`, check character) | Format check only (CUR-002). No lookup, no tax logic. |
| PRD §2.3, §4.3 (CUS-01..06), §4.10 (COM-02), §5.1, §5.2 #12, §9.4; ADR-0006; ARCHITECTURE §9 (SMS deferred for TRAI DLT) | Owned IDs, invariants, email-only verification |

## Findings that shaped the spec

1. **Verify the new address, not the old one.** Proof of control of the *new* mailbox is what stops typos and mistaken redirects; the old contact may be gone. A courtesy notice to the old address (CUR-022) is the OWASP-recommended detection control for hijack or error.
2. **Resolve the target at send time.** This is the whole of scenario #12: while a proposal is pending the old verified contact keeps receiving notices, and the switch happens atomically at verification. Resolving at enqueue time would send stale or premature mail.
3. **Versions plus events, not edits.** Append-only versions match the custody and money rules (PRD §5.1 #3, #9) and make "who was the contact on 3 March" answerable. Audit entries reference version IDs so personal values live only in rows that an erasure can pseudonymize.
4. **Erasure versus append-only custody.** DPDP erasure applies to personal data; custody facts (which asset, when, by what method) are not personal once the identity fields are pseudonymized. Pseudonymize in place of deletion keeps accountability for assets. Retention periods need legal review (CUR-OQ-04); this is not legal advice.
5. **Phone numbers stay unverified in P0.** SMS and WhatsApp verification need TRAI DLT or provider registration (PRD §9.5), so only email is verified; the UI says so (CUR-039).
6. **Deactivation never drops custody.** A recipient who still holds devices cannot be deactivated; the UI proposes a typed COLLECT instead (CUR-009), which keeps the work inside the Smart Action model.
7. **Warehouse sees the minimum.** Name and delivery address only, delivered through a separate sync projection so that a leak test can prove no email, phone or GSTIN reaches those devices (CUR-029).
8. **Duplicates warn, not block.** Real companies share names and GSTINs across branches; blocking would force workarounds. A warning with links is enough (CUR-003).

## Non-overlap detail

| Risk | Handling |
|---|---|
| CRM drift (stages, owners, notes, activity log) | None exist. Detail shows rentals, devices and contact versions only. |
| Contact history as conversation log | It lists verified-contact versions, not messages, calls or replies. |
| Email product drift | Outbound fixed system emails only (code, contact-changed). No compose, inbox, reply handling (scope-and-guardrails §2.1). |
| Task drift | "Collect first" is a typed COLLECT proposal; no to-do object. |
