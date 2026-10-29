# Research: privacy, terms and data lifecycle

- **Spec:** [privacy-terms-and-data-lifecycle](../specs/privacy-terms-and-data-lifecycle/spec.md)
- **Date:** 2026-10-29 (Wave 7)
- **Non-overlap verdict:** **CLEAR.** This is account and compliance administration. A data-rights request is a typed form plus fixed outbound notices and an outcome code. There is no reply thread, no inbox, no ticket object, and no message field anywhere. No employer material was used.
- **Not legal advice.** Every legal point below is marked "lawyer to confirm". A lawyer and a CA must review before the spec can be Approved.

## Job to be done

Gearlivo has to be sellable to a stranger. That needs: Terms, Privacy and DPA acceptance on record; a clear answer to "who is responsible for my customers' data"; a way for a customer, staff member or lead to exercise their rights; account deletion that satisfies Google Play; and a safe end of life for a workspace that closes. All of it has to coexist with append-only money and custody history.

## Public sources consulted (all opened on 2026-10-29)

| Source | What it gave us | Primary or secondary |
|---|---|---|
| Digital Personal Data Protection Act, 2023: Gazette of India Extraordinary, 11 Aug 2023 (MeitY-hosted PDF, read from the text) | Definitions (s.2: Data Fiduciary, Data Processor). Notice and consent (s.5, s.6, incl. withdrawal "comparable ease" s.6(4), notice in English or an Eighth Schedule language s.5(3)). Legitimate uses (s.7(a): data voluntarily provided for a purpose). Fiduciary duties (s.8): responsible for processors (8(1)), processor only under a valid contract (8(2)), security safeguards (8(5)), breach intimation to the Board and each affected principal (8(6)), erase when consent is withdrawn or purpose is served unless law requires retention, and make the processor erase too (8(7)), publish a contact for questions (8(9)), grievance mechanism (8(10)). Rights (s.11 access, s.12 correction and erasure, s.13 grievance, s.14 nominate) | Primary |
| Google Play Console Help: "Understanding Google Play's app account deletion requirements" | Apps that allow account creation must give an in-app path **and** a web link to request deletion of the account and associated data. The web resource must work without reinstalling the app, reference the app or developer name as on the listing, make the deletion path prominent, and state clearly any extra steps (e.g. cancel a subscription). Data may be kept for security, fraud prevention or regulatory compliance if the retention is disclosed (e.g. in the privacy policy). Service providers should be asked to delete too. | Primary (platform policy) |
| Storyboard18, "Govt notifies final DPDP Rules" (the same page [cto-review §2.1](../strategy/cto-review.md) cited) | Summary of the DPDP Rules 2025: Rules 1, 2, 17–21 in force at once; Rules 3, 5–16, 22, 23 phased in after 18 months; Rule 3 standalone notice; Rule 6 safeguards incl. one-year log retention and processor contract clauses; Rule 7 breach notice (affected users with details and a contact person; the Board "immediately", detailed report within 72 hours); Rule 8 retention limits only for listed classes, with 48 hours' warning; Rule 9 publish a contact; Rule 14 publish how to exercise rights and a grievance system answering within 90 days | **Secondary.** Not the Gazette text of the Rules. Confirm every Rule number and period against the Gazette (lawyer to confirm) |

## Sources we did not open (so we do not rely on them)

- The Gazette text of the DPDP Rules 2025 itself, including the Third Schedule. We could not retrieve a primary copy. All Rule-level facts above come from the secondary summary.
- Indian tax-record retention rules (GST, Income-tax). The retention period for the financial archive is a **placeholder** (R = 8 years) that a CA must set.
- The Limitation Act (the 3-year default used for acceptance records and request records is a proposal, not a legal finding).
- Apple's account deletion rule (iOS is out of scope for v1; check before any iOS release, as the CTO review says).
- RBI or IT Act rules on breach reporting to CERT-In. Not opened. Lawyer to confirm whether CERT-In reporting applies on top of DPDP.

## Findings that shaped the spec

1. **Two roles, not one.** Under s.2 the operator decides purpose and means for its customers' and recipients' data, so it is the fiduciary and Gearlivo is the processor. For operator staff accounts and marketing leads Gearlivo decides purpose and means itself, so it is the fiduciary. The split drives who answers a rights request, who must notify a breach, and who decides what to erase. Lawyer to confirm, especially "joint" cases such as staff names inside an operator's own records.
2. **A processor needs a contract (s.8(2)) and must erase on the fiduciary's instruction (s.8(7)(b)).** Hence a versioned DPA that the owner accepts for the organization, and a close → export → purge timeline the owner triggers.
3. **Consent is not the basis for everything.** Staff and operators give data to use the service (s.7(a) "voluntarily provided for a specified purpose"; lawyer to confirm). Consent records are needed where we want to use data for something extra: marketing and the free-tool lead form. Those get unticked boxes per purpose, an English/Hindi notice, withdrawal as easy as giving (s.6(4)), and no bundling with Terms.
4. **Rights requests stay light.** The Act asks for "readily available means" and a grievance mechanism, not a case-management system. A typed form, email verification, one fixed acknowledgement, one fixed outcome notice and an owner-run procedure fit. This also keeps the employer non-overlap rule: no thread, no inbox, no ticket.
5. **Erasure cannot rewrite money and custody.** The existing answer (CUR-034) is to pseudonymise personal fields and keep the events. This spec extends the same idea to the whole workspace at end of life: delete personal data, media and free text; keep an anonymised archive of money and custody rows for a CA-set period; then delete it. Whether the archive is needed at all, and for how long, is the top open legal question.
6. **Google Play shapes account deletion.** Both an in-app path and a no-login-to-the-app web page are required, the page must name the app, and any prerequisite (here: a sole owner must transfer ownership or close the workspace first) must be stated plainly.
7. **Retention is currently scattered and inconsistent.** Fourteen conflicts or gaps were found by grep across the specs and ADRs (listed in the spec's Appendix A.2). Examples: voice audio is 30 days in one spec and 90 in another; reporter email is erased at 90 days while the same address sits in delivery logs for 24 months; nothing covers cancelled rentals, invites, sessions, backups or abandoned trials.
8. **Backups outlive deletes.** A restore from backup would bring deleted people back. An erasure ledger (ids only, no personal data) is replayed after any restore.
9. **Timing.** Per the secondary summary, the Rule-level duties (notices, safeguards, breach, retention, rights) start about 18 months after the Rules were published, which is after the planned January 2027 launch. The product should still be built to them now, because the Act's own duties (s.5, s.6, s.8) apply already and the Play deletion rule applies at listing.

## Reuse, not reinvention

Pseudonymisation (CUR-034), "Former member" labels (WSP-017), insert-only events (SRH-025), `OtpStep` and OTP rules (CUR-017, WSP-001..005), `ConfirmDangerous`, fixed system notices (NTF), `resource_closed` link revocation (vocabulary §8), 7-day export files (HOM-040), and the workspace export bundle (DXI-K01..K04).

## Open items for the lawyer and CA

Listed as LGL-OQ-01..LGL-OQ-16 in the spec. The ones that block Approved: archive period and basis (LGL-OQ-01), processor-or-fiduciary edge cases (LGL-OQ-02), the exact breach clocks (LGL-OQ-04), whether English alone satisfies the notice-language rule (LGL-OQ-05), and the consent basis for B2B cold outreach (LGL-OQ-12).
