# Slice 2 proof: the rental golden path on the web (S2-T20)

- **Date:** 2026-12-18
- **Status:** Working document for the founder. It changes no spec status and accepts no ADR.
- **Branch:** `s2-t20-proof`, from `origin/phase-2-build` at `86af178`. Not pushed.
- **Inputs:** [wave-2 approval packet](2026-12-18-wave-2-approval-packet.md) section 4 (task rows S2-T1 to S2-T19), `tests/e2e-web/README.md`, the rental-golden-path spec sections 1 and 6.

## 1. What slice 2 merged (PRs #20 to #38)

| PR | Task | What |
|---|---|---|
| #20 | S2-T5 | smart-actions core (propose, assign, start, block, observe; interim complete, now a stub) |
| #21 | S2-T2 | rental-finance core (price policies, pricing preview, ledger posting primitives) |
| #22 | S2-T4 | evidence photo upload server (presigned PUT, worker verify, expiry sweep) |
| #23 | S2-T1 | customers, recipients and verified contact versions |
| #24 | S2-T3 | secure-links mechanism (token hash, OTP step-up, sealed outbox secrets) |
| #25 | S2-T10 | contract PDF (headless Chromium renderer, contract download) |
| #26 | S2-T6 | reservations (draft, reserve with exclusion constraint, cancel with approval point) |
| #27 | S2-T11 | fixed transactional notices via the outbox (GP-034) |
| #28 | S2-T7 | handover and custody (scan, accessories, waiver, acknowledge, one movement per laptop) |
| #29 | S2-T9 | deposits (record, release, adjust propose/approve/reject, pending read) |
| #30 | S2-T12 | slice-2 PowerSync streams, publication 0670 and leak tests |
| #31 | S2-T8 | return, inspection, markReady, discrepancies and the computed due list |
| #32 | S2-T13 | slice-2 ui-web composites (18 components, copy keys, stories) |
| #33 | S2-T14 | slice-2 SDK command wrappers, read hooks, selectors and server reads |
| #34 | S2-T18 | counter flows: handover, return and inspection screens with web photo upload |
| #35 | S2-T17 | smart-actions web screens (typed list, detail, propose, approvals, asset panel) |
| #36 | S2-T16 | rentals list, new-rental wizard, rental detail with deposits, and the rates screen |
| #37 | S2-T19 | recipient link pages (acknowledge by emailed link and code) |
| #38 | S2-T15 | customers web screens (list, detail, recipients, contact change and verify, deactivate) |

S2-T20 (this branch) adds the proof spec, the slice-2 traceability, the explainer sweep and one fix found by the proof (section 3).

## 2. What the proof covers

`tests/e2e-web/specs/slice-2-web-proof.e2e.ts` is one test on the real stack (Postgres, Valkey, PowerSync, Mailpit, RustFS, API, worker, Vite) with one owner session. Controls are found with `getByRole` only. Helpers come from `tests/e2e-web/src/`.

1. Catalogue: a model with a required accessory (Charger) and two units, made on the asset screens.
2. Customers screens (CUR-S03, S05, S07): create the customer, verify the billing email with the code read from Mailpit, add a recipient and verify the recipient email.
3. Rates screen: a daily rate and an expected deposit for the model (RF-063).
4. New-rental wizard for two laptops with the price preview, then reserve (GP-001, GP-004). The rental detail reads Reserved.
5. `/actions/propose?rentalId=...&type=DELIVER` for the first unit, assign, start (GP-009). The DELIVER is opened from the actions list card (SA-S05).
6. Counter handover of the first unit (GP-S12, GP-062): wrong serial refused, scan, accessory, photo uploaded through RustFS and marked `stored` by the worker (EVD-031), terms shown, typed signature, complete.
7. The second unit is acknowledged by the recipient in a separate browser context with no session: emailed link, emailed code, name, terms, "I received this" (GP-S10). The context has no cookies and nothing in storage.
8. Rental detail reads Active, with the contract state block.
9. Deposit: record on the rental detail (GP-029).
10. RETURN proposed, assigned, started (GP-021); counter return of both units; "Inspect now" opens the inspection queue; both units are inspected (checklist, grade A), saved and marked ready.
11. Rental detail reads Completed; the deposit is released per line (GP-030).
12. The actions list is empty (every action is completed; the list shows open actions only, SA-S05).
13. Tenant boundary: a second organization's owner opens `/rentals/<id>` and gets the "This rental is not on this device" page with no trace of the customer.

**Not made by a screen** (and why):

- The second unit's DELIVER (propose, start, scan, accessories) and the issue of its `handover_ack` link go through the staff API from the owner's session (`staffApi`, `readyForAcknowledgement`). No web screen issues a link (LNK-S06 and "Share link" are not built).
- That unit's one stored photo row is written as the superuser. The photo upload itself is proven in the UI for the first unit.
- The unit ids the API needs are read with one superuser `SELECT` (`rentalLinesOf`).
- Nothing else is seeded: customer, recipient, rate, rental, reserve, DELIVER of unit one, return, inspection and deposit are all typed or clicked.

**Skipped on purpose:** the approval path of a cancellation (gp-s01-s05 proves it), GP-S06 extend (no command), Android screens (parked), the contract PDF download (only its state block is asserted; the worker renders it, `contract-pdf.md`), two-person deposit deductions.

## 3. Findings of the proof

- **Fixed:** the inspection pager kept the component state of the first unit when "Next" opened the second (the "Inspection saved." flag, answers and grade carried over), so "Mark ready" on the second unit answered `not_passed`. `InspectionFlow` now has `key={assetId}` (`apps/web/src/routes/_app/assets/$assetId/inspection.tsx`).
- **No "Hand over now"** on the rental detail (GP-063): the proof proposes the DELIVER at `/actions/propose`.
- **Fixed:** `AccessoryChecklist` built its element ids from the accessory name only (`acc-Charger-present`). A return lists one checklist per unit and every unit asks about the same Charger, so the ids repeated, the second unit's "Came back" could not be answered and "Receive 2 laptops" stayed disabled. The ids now carry a `useId` prefix (`packages/ui-web/src/composites/accessory-checklist/accessory-checklist.tsx`). The handover screen had the same flaw for a handover of several units.
- **Replica lag:** the second unit's accessory question can appear some seconds after the scan on the return screen (the proof polls until "Receive" is enabled instead of reading the radio list once).
- **Actions list** shows open actions only, so "completed actions" are asserted as an empty list.

## 4. Traceability

`pnpm --filter @gearlivo/e2e-web-tests traceability`, summary of all In IDs (slice 1 and slice 2): `{"test":295,"design-review":3,"deferred":149,"missing":0}`.
Slice 2 adds 251 In IDs (CUR 43, LNK 46, SA 69, GP 63, EVD 11, RF 17, CAT-019 and CAT-021) copied from the packet section 4 task rows into `tests/e2e-web/traceability/in-ids.json`. The check now reads the test rows of the six slice-2 specs too (CUT, LNT, SAT, GPT, EVT, AIT, RFT).
Of the 251 slice-2 IDs: 143 have a web, SDK or e2e test, 0 a design-review row, 108 are deferred with a reason.

Output for the slice-2 IDs:

```
CAT-019	packages/db/test/catalog-tables.test.ts
CAT-021	DEFERRED: proven by server test only: apps/api/test/catalog.test.ts, apps/api/test/rentals.test.ts.
CUR-001	apps/web/test/customers-list-form.test.tsx, packages/domain/test/customer-rules.test.ts
CUR-002	apps/web/test/customers-list-form.test.tsx, packages/db/test/slice2-tables.test.ts, packages/domain/test/customer-rules.test.ts
CUR-003	apps/web/test/customers-list-form.test.tsx, packages/domain/test/customer-rules.test.ts, packages/sdk/test/core/customers.test.ts
CUR-004	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-005	apps/web/test/customers-list-form.test.tsx
CUR-006	packages/db/test/slice2-tables.test.ts
CUR-007	apps/web/test/customers-detail.test.tsx, packages/db/test/slice2-tables.test.ts
CUR-008	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-009	apps/web/test/customers-detail.test.tsx, packages/sdk/test/core/customers.test.ts
CUR-010	apps/web/test/customers-detail.test.tsx
CUR-011	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
CUR-012	packages/sdk/test/core/customers.test.ts
CUR-013	packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/customers.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts
CUR-014	packages/sdk/test/core/customers.test.ts
CUR-015	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-016	apps/web/test/customers-detail.test.tsx, packages/db/test/customers-verification.test.ts, packages/domain/test/customer-rules.test.ts
CUR-017	apps/web/test/customers-detail.test.tsx, packages/db/test/customers-verification.test.ts, packages/domain/test/customer-rules.test.ts
CUR-018	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-019	apps/web/test/customers-detail.test.tsx, packages/sdk/test/core/customers.test.ts
CUR-020	apps/web/test/customers-detail.test.tsx
CUR-021	apps/web/test/customers-detail.test.tsx
CUR-022	DEFERRED: proven by server test only: apps/api/test/customers.test.ts, apps/worker/test/customers-notifications.test.ts.
CUR-023	apps/web/test/customers-detail.test.tsx, packages/sdk/test/core/customers.test.ts
CUR-024	DEFERRED: proven by server test only: apps/api/test/customers.test.ts, apps/api/test/notices.test.ts.
CUR-025	packages/sdk/test/core/customers.test.ts
CUR-026	packages/sdk/test/core/customers.test.ts
CUR-027	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
CUR-028	packages/db/test/customers-verification.test.ts
CUR-029	apps/web/test/customers-detail.test.tsx, packages/db/test/sync-config.test.ts, packages/sdk/test/core/customers.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts, packages/sdk/test/core/slice2-selectors.test.ts, tests/client-sync/test/slice2-hooks.test.ts
CUR-030	packages/db/test/sync-config.test.ts
CUR-031	apps/web/test/customers-detail.test.tsx
CUR-032	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-033	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-034	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-035	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-036	apps/web/test/customers-list-form.test.tsx, packages/sdk/test/core/customers.test.ts
CUR-037	apps/web/test/customers-detail.test.tsx
CUR-038	apps/web/test/customers-detail.test.tsx
CUR-039	apps/web/test/customers-detail.test.tsx, apps/web/test/customers-list-form.test.tsx, packages/sdk/test/core/customers.test.ts
CUR-040	apps/web/test/customers-detail.test.tsx, apps/web/test/customers-list-form.test.tsx
CUR-044	DEFERRED: proven by server test only: apps/api/test/customers.test.ts.
CUR-048	apps/web/test/customers-list-form.test.tsx, packages/db/test/slice2-tables.test.ts, packages/domain/test/customer-rules.test.ts
CUR-049	DEFERRED: Not built: the 3-year retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle.
LNK-001	apps/web/test/link-pages.test.tsx, packages/db/test/slice2-tables.test.ts
LNK-002	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-003	packages/db/test/links-resolve.test.ts, packages/domain/test/link.test.ts
LNK-004	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-005	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-007	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-008	packages/db/test/slice2-tables.test.ts
LNK-009	DEFERRED: proven by server test only: apps/api/test/app.test.ts, apps/api/test/links-env.test.ts, apps/api/test/links/links-staff.test.ts.
LNK-010	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-011	packages/sdk/test/link/client.test.ts
LNK-012	packages/db/test/links-resolve.test.ts
LNK-013	packages/db/test/links-resolve.test.ts, packages/db/test/slice2-tables.test.ts, packages/domain/test/link.test.ts
LNK-014	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-015	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-016	apps/web/test/link-pages.test.tsx
LNK-017	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts, apps/api/test/links/links-limits.test.ts, apps/worker/test/link-emails.test.ts.
LNK-018	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-019	packages/db/test/links-resolve.test.ts
LNK-020	apps/web/test/link-pages.test.tsx
LNK-021	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-022	packages/db/test/sync-config.test.ts
LNK-023	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-024	packages/db/test/slice2-tables.test.ts
LNK-025	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-026	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-028	packages/sdk/test/link/client.test.ts
LNK-029	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-030	DEFERRED: proven by server test only: apps/api/test/links/links-staff.test.ts.
LNK-031	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-032	packages/db/test/links-resolve.test.ts
LNK-033	apps/web/test/link-pages.test.tsx
LNK-034	DEFERRED: proven by server test only: apps/api/test/links/links-api.test.ts.
LNK-035	specs/gp-s10-link-acknowledge.e2e.ts
LNK-036	apps/web/test/link-pages.test.tsx
LNK-037	packages/db/test/links-resolve.test.ts
LNK-038	packages/db/test/links-resolve.test.ts, packages/domain/test/link.test.ts
LNK-045	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
LNK-046	DEFERRED: Not built: the web Links panel (LNK-S06) that lists a record's links. The proof issues the handover_ack link through the staff API.
LNK-047	DEFERRED: Not built: the issue-link dialog (LNK-S06). No web screen issues a link; the proof and gp-s10 issue it through the staff API.
LNK-048	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
LNK-049	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
LNK-050	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
LNK-051	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
LNK-053	DEFERRED: Not built: the retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle.
LNK-054	DEFERRED: Not built: the result step with Share link and Copy link (same dialog as LNK-047).
LNK-055	specs/gp-s10-link-acknowledge.e2e.ts
SA-001	packages/domain/test/action-transition.test.ts
SA-002	packages/domain/test/action-transition.test.ts
SA-003	DEFERRED: proven by server test only: apps/api/test/action-transition-parity.test.ts.
SA-004	packages/domain/test/action-transition.test.ts
SA-005	packages/db/test/slice2-tables.test.ts
SA-006	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-007	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-008	apps/web/test/action-detail.test.tsx, packages/domain/test/action-transition.test.ts
SA-009	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-010	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-011	DEFERRED: Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1).
SA-012	DEFERRED: Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1).
SA-013	apps/web/test/action-detail.test.tsx, apps/web/test/action-evidence.test.tsx, packages/domain/test/action-transition.test.ts, packages/sdk/test/core/action-screens.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
SA-014	DEFERRED: Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1).
SA-015	packages/db/test/slice2-tables.test.ts
SA-016	packages/db/test/slice2-tables.test.ts
SA-017	apps/web/test/action-propose.test.tsx, packages/domain/test/action-transition.test.ts
SA-018	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-019	apps/web/test/action-propose.test.tsx, apps/web/test/counter-return-inspection.test.tsx, packages/sdk/test/core/counter.test.ts
SA-020	DEFERRED: proven by server test only: apps/api/test/actions.test.ts, apps/api/test/handover.test.ts, apps/api/test/returns.test.ts.
SA-021	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-022	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-023	apps/web/test/action-propose.test.tsx, packages/domain/test/action-transition.test.ts
SA-024	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-025	apps/web/test/action-approvals.test.tsx
SA-026	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-027	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-028	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-029	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-030	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-031	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-032	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-033	apps/web/test/action-assign.test.tsx
SA-034	apps/web/test/action-assign.test.tsx, packages/domain/test/action-transition.test.ts, packages/sdk/test/core/action-screens.test.ts
SA-035	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-036	apps/web/test/action-assign.test.tsx
SA-037	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-038	apps/web/test/actions-list.test.tsx, packages/domain/test/action-transition.test.ts, packages/sdk/test/core/action-screens.test.ts
SA-039	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-040	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-041	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-042	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-043	packages/db/test/slice2-tables.test.ts
SA-044	apps/web/test/action-detail.test.tsx
SA-045	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-047	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-048	apps/web/test/actions-list.test.tsx
SA-049	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-050	packages/db/test/sync-config.test.ts, packages/domain/test/action-transition.test.ts, tests/client-sync/test/slice2-hooks.test.ts
SA-051	packages/db/test/sync-config.test.ts, tests/client-sync/test/slice2-hooks.test.ts
SA-052	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
SA-053	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-054	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-055	packages/domain/test/action-transition.test.ts
SA-056	apps/web/test/action-detail.test.tsx, packages/sdk/test/core/action-screens.test.ts
SA-057	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-058	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-059	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-060	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-063	DEFERRED: proven by server test only: apps/api/test/actions.test.ts, apps/api/test/handover.test.ts.
SA-065	DEFERRED: Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions.
SA-066	DEFERRED: Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them.
SA-067	apps/web/test/actions-list.test.tsx, packages/sdk/test/core/action-screens.test.ts
SA-068	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
SA-069	DEFERRED: Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions.
SA-070	apps/web/test/counter-return-inspection.test.tsx
SA-071	DEFERRED: Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions.
SA-072	apps/web/test/action-detail.test.tsx, packages/sdk/test/core/action-screens.test.ts
SA-073	DEFERRED: proven by server test only: apps/api/test/actions.test.ts.
GP-001	specs/slice-2-web-proof.e2e.ts
GP-002	DEFERRED: proven by server test only: apps/api/test/rentals.test.ts.
GP-003	DEFERRED: proven by server test only: apps/api/test/rentals.test.ts.
GP-004	specs/slice-2-web-proof.e2e.ts
GP-005	packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/rental-wizard-selectors.test.ts
GP-006	DEFERRED: proven by server test only: apps/api/test/rentals.test.ts.
GP-007	apps/web/test/rentals.test.tsx, packages/domain/test/rental-rules.test.ts, packages/sdk/test/core/read-api.test.ts, packages/sdk/test/core/rental-wizard-selectors.test.ts
GP-008	packages/domain/test/rental-rules.test.ts, packages/sdk/test/core/slice2-selectors.test.ts, tests/client-sync/test/slice2-hooks.test.ts
GP-009	specs/slice-2-web-proof.e2e.ts
GP-010	apps/web/test/counter-handover.test.tsx, packages/sdk/test/core/slice2-commands.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
GP-011	packages/db/test/slice2-tables.test.ts, packages/ui-web/test/handover.test.tsx
GP-012	apps/web/test/counter-handover.test.tsx, packages/sdk/test/core/counter.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
GP-013	apps/web/test/counter-handover.test.tsx, specs/gp-s12-s14-s09-counter.e2e.ts
GP-014	packages/sdk/test/core/slice2-selectors.test.ts, tests/client-sync/test/slice2-hooks.test.ts
GP-015	DEFERRED: proven by server test only: apps/api/test/handover.test.ts.
GP-016	apps/web/test/counter-handover.test.tsx, packages/db/test/sync-config.test.ts, packages/sdk/test/core/counter.test.ts, packages/sdk/test/core/slice2-selectors.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
GP-017	DEFERRED: proven by server test only: apps/api/test/handover.test.ts.
GP-018	apps/web/test/link-pages.test.tsx
GP-019	DEFERRED: proven by server test only: apps/api/test/handover.test.ts, apps/api/test/returns.test.ts.
GP-020	packages/sdk/test/core/slice2-return-selectors.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-021	specs/slice-2-web-proof.e2e.ts
GP-022	apps/web/test/counter-return-inspection.test.tsx, packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts, packages/sdk/test/react/slice2-hooks.test.ts, tests/client-sync/test/slice2-hooks.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
GP-023	apps/web/test/counter-return-inspection.test.tsx, packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts, packages/ui-web/test/actions.test.tsx, packages/ui-web/test/handover.test.tsx, packages/ui-web/test/vocabulary.test.tsx
GP-024	DEFERRED: proven by server test only: apps/api/test/returns.test.ts.
GP-025	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
GP-026	apps/web/test/counter-return-inspection.test.tsx, packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts, packages/sdk/test/react/slice2-hooks.test.ts, packages/ui-web/test/counter.test.tsx, packages/ui-web/test/vocabulary.test.tsx, tests/client-sync/test/slice2-hooks.test.ts
GP-027	apps/web/test/counter-return-inspection.test.tsx, packages/sdk/test/core/slice2-return-selectors.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
GP-028	DEFERRED: proven by server test only: apps/api/test/returns.test.ts.
GP-029	specs/slice-2-web-proof.e2e.ts, packages/db/test/slice2-tables.test.ts, packages/domain/test/deposit.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-030	specs/slice-2-web-proof.e2e.ts, packages/db/test/slice2-tables.test.ts, packages/domain/test/deposit.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-031	apps/web/test/rentals.test.tsx, packages/db/test/slice2-tables.test.ts, packages/domain/test/deposit.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-032	packages/domain/test/deposit.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-033	packages/domain/test/deposit.test.ts, packages/sdk/test/core/slice2-selectors.test.ts
GP-034	DEFERRED: proven by server test only: apps/api/test/handover.test.ts, apps/api/test/notices.test.ts, apps/api/test/returns.test.ts.
GP-035	packages/domain/test/terms.test.ts, packages/sdk/test/core/read-api.test.ts, packages/sdk/test/react/slice2-hooks.test.ts
GP-036	packages/domain/test/terms.test.ts
GP-037	DEFERRED: proven by server test only: apps/api/test/contract-download.test.ts, apps/worker/test/contract.test.ts, apps/worker/test/env.test.ts.
GP-038	DEFERRED: proven by server test only: apps/api/test/rentals-approval.test.ts.
GP-039	packages/sdk/test/core/rental-wizard-selectors.test.ts, packages/sdk/test/react/slice2-hooks.test.ts
GP-040	packages/sdk/test/react/slice2-hooks.test.ts
GP-041	packages/sdk/test/core/rental-wizard-selectors.test.ts
GP-042	packages/domain/test/rental-rules.test.ts
GP-043	packages/db/test/slice2-tables.test.ts
GP-045	DEFERRED: proven by server test only: apps/api/test/handover.test.ts.
GP-049	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
GP-051	packages/db/test/sync-config.test.ts, packages/sdk/test/core/slice2-return-selectors.test.ts, packages/sdk/test/core/slice2-selectors.test.ts, packages/sdk/test/react/slice2-hooks.test.ts
GP-054	apps/web/test/counter-return-inspection.test.tsx
GP-055	DEFERRED: No test cites this ID yet (found by the S2-T20 sweep: no web, SDK or server test title or spec test row reaches it). The behaviour may exist; close it by citing an existing test or adding one before wave 3.
GP-056	apps/web/test/rentals.test.tsx, packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/rental-wizard-selectors.test.ts
GP-059	DEFERRED: proven by server test only: apps/api/test/returns.test.ts.
GP-061	DEFERRED: proven by server test only: apps/api/test/rentals.test.ts.
GP-062	specs/slice-2-web-proof.e2e.ts
GP-063	DEFERRED: Not built: "Hand over now" on the rental detail (GP-S05). The proof proposes the DELIVER at /actions/propose and opens it from the actions list.
GP-064	apps/web/test/counter-handover.test.tsx, apps/web/test/counter-return-inspection.test.tsx, packages/sdk/test/core/counter.test.ts
GP-065	apps/web/test/counter-handover.test.tsx
GP-071	apps/web/test/counter-return-inspection.test.tsx
GP-072	apps/web/test/counter-handover.test.tsx, apps/web/test/counter-return-inspection.test.tsx, packages/ui-web/test/handover.test.tsx
GP-073	apps/web/test/counter-handover.test.tsx
GP-074	DEFERRED: Not built: "Share link" and "Copy link" in the acknowledgement step (needs the issue-link UI of LNK-047).
GP-078	apps/web/test/counter-handover.test.tsx, packages/db/test/slice2-tables.test.ts
GP-079	apps/web/test/action-approvals.test.tsx, packages/sdk/test/core/read-api.test.ts, packages/sdk/test/core/slice2-selectors.test.ts, packages/sdk/test/react/slice2-hooks.test.ts, tests/client-sync/test/slice2-hooks.test.ts
GP-080	apps/web/test/counter-handover.test.tsx, apps/web/test/counter-state.test.ts
GP-081	packages/db/test/slice2-tables.test.ts, packages/domain/test/return-rules.test.ts
EVD-004	apps/web/test/action-evidence.test.tsx, packages/sdk/test/core/counter.test.ts
EVD-005	apps/web/test/action-evidence.test.tsx
EVD-009	apps/web/test/action-evidence.test.tsx
EVD-010	packages/db/test/slice2-tables.test.ts
EVD-011	packages/db/test/evidence-expired-refs.test.ts
EVD-012	packages/db/test/slice2-tables.test.ts, packages/db/test/sync-config.test.ts
EVD-013	packages/db/test/slice2-tables.test.ts
EVD-015	DEFERRED: proven by server test only: apps/worker/test/evidence.test.ts.
EVD-016	apps/web/test/action-evidence.test.tsx, packages/db/test/slice2-tables.test.ts
EVD-017	DEFERRED: Not built: the evidence retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle.
EVD-031	specs/slice-2-web-proof.e2e.ts, apps/web/test/counter-handover.test.tsx, apps/web/test/counter-return-inspection.test.tsx, apps/web/test/counter-state.test.ts, packages/sdk/test/core/counter.test.ts, specs/gp-s12-s14-s09-counter.e2e.ts
RF-001	packages/db/test/slice2-tables.test.ts, packages/sdk/test/core/slice2-commands.test.ts
RF-002	DEFERRED: proven by server test only: apps/api/test/finance-pricing.test.ts.
RF-003	packages/db/test/slice2-tables.test.ts, packages/domain/test/pricing.test.ts
RF-004	packages/sdk/test/core/slice2-commands.test.ts
RF-005	packages/db/test/slice2-tables.test.ts
RF-006	packages/domain/test/pricing.test.ts, packages/sdk/test/core/slice2-commands.test.ts
RF-007	packages/sdk/test/core/read-api.test.ts
RF-008	packages/domain/test/pricing.test.ts
RF-009	packages/domain/test/pricing.test.ts
RF-010	packages/db/test/finance-posting.test.ts, packages/domain/test/pricing.test.ts
RF-011	packages/domain/test/pricing.test.ts, packages/sdk/test/core/read-api.test.ts
RF-015	packages/domain/test/pricing.test.ts
RF-016	packages/domain/test/pricing.test.ts
RF-017	packages/db/test/slice2-tables.test.ts, packages/domain/test/deposit.test.ts, packages/domain/test/ledger.test.ts
RF-018	packages/db/test/finance-posting.test.ts, packages/domain/test/ledger.test.ts
RF-019	DEFERRED: proven by server test only: apps/api/test/finance-pricing.test.ts.
RF-056	packages/domain/test/ledger.test.ts
```

## 5. Deferred IDs

60 are proven by server tests only (the traceability check counts web proof; these have a test in `apps/api`, `apps/worker` or `packages/db`):

CAT-021, CUR-004, CUR-008, CUR-015, CUR-018, CUR-022, CUR-024, CUR-032, CUR-033, CUR-034, CUR-035, CUR-044, EVD-015, GP-002, GP-003, GP-006, GP-015, GP-017, GP-019, GP-024, GP-028, GP-034, GP-037, GP-038, GP-045, GP-059, GP-061, LNK-002, LNK-004, LNK-005, LNK-007, LNK-009, LNK-010, LNK-014, LNK-015, LNK-017, LNK-018, LNK-021, LNK-023, LNK-025, LNK-026, LNK-029, LNK-030, LNK-031, LNK-034, RF-002, RF-019, SA-003, SA-006, SA-007, SA-009, SA-010, SA-018, SA-020, SA-039, SA-041, SA-047, SA-052, SA-063, SA-073

22 are not built, not in slice 2, or parked:

| ID | Reason |
|---|---|
| CUR-049 | Not built: the 3-year retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle. |
| EVD-017 | Not built: the evidence retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle. |
| GP-063 | Not built: "Hand over now" on the rental detail (GP-S05). The proof proposes the DELIVER at /actions/propose and opens it from the actions list. |
| GP-074 | Not built: "Share link" and "Copy link" in the acknowledgement step (needs the issue-link UI of LNK-047). |
| LNK-046 | Not built: the web Links panel (LNK-S06) that lists a record's links. The proof issues the handover_ack link through the staff API. |
| LNK-047 | Not built: the issue-link dialog (LNK-S06). No web screen issues a link; the proof and gp-s10 issue it through the staff API. |
| LNK-053 | Not built: the retention job (retention.run, LGL-021) belongs to privacy-terms-and-data-lifecycle. |
| LNK-054 | Not built: the result step with Share link and Copy link (same dialog as LNK-047). |
| SA-011 | Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1). |
| SA-012 | Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1). |
| SA-014 | Not in slice 2: verification applies to vendor-executed REPAIR; REPAIR, REPLACE and EXTEND are disabled until wave 3 (packet section 1). |
| SA-026 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-027 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-028 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-029 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-030 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-031 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-059 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-065 | Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions. |
| SA-066 | Not built: action.approve, action.reject and action.amend (the four enabled types never need approval, docs/explainers/smart-actions.md section 3); the review side sheet and revision comparison come with them. |
| SA-069 | Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions. |
| SA-071 | Android only; the mobile app is parked by the founder (2026-12-17): mobile screen of smart-actions. |

26 have no test that cites them (an honest gap, not a deferral of the feature). They need a citation of an existing test or a new test before wave 3:

CUR-011, CUR-027, GP-025, GP-049, GP-055, LNK-045, LNK-048, LNK-049, LNK-050, LNK-051, SA-021, SA-022, SA-024, SA-032, SA-035, SA-037, SA-040, SA-042, SA-045, SA-049, SA-053, SA-054, SA-057, SA-058, SA-060, SA-068

Screens named in the packet that have no numeric ID in the table: GP-S06 extend (no `rental.extend` command), GP-S07, GP-S08, GP-S13, SA-S01, CUR-S09 and CUR-S10 (Android, parked), LNK-S06 (issue-link dialog and Links panel, not built), the GP-OQ items below, monthly basis (RBS-S06, GP-082: wave 3).

## 6. Decisions for the founder

| # | Decision | Where | Default in the code today |
|---|---|---|---|
| 1 | **GP-OQ-29**: Make the `handover.*` warehouse cells `assigned` in Appendix A? | rental-golden-path 8.1 | Matrix unchanged; the check borrows the `action.start` assigned scope (GP-OQ-17) |
| 2 | **GP-OQ-30**: Rejection reason codes for `deposit.adjust.reject`: `wrong_amount`, `not_justified`, `duplicate`, `withdrawn` | rental-golden-path 8.1 | The four values (a CHECK on `finance.deposit_adjustment_decision.reason_code`) |
| 3 | **GP-OQ-31**: Closed lists for inspection checks and finding types | rental-golden-path 8.1 | Six checks and seven finding types (`_vocabulary` 9a) |
| 4 | **GP-OQ-32**: Does a return or an inspection need stored evidence to complete (SA-013)? | rental-golden-path 8.1 | No: `return.scanIn` and `inspection.record` complete without evidence |
| 5 | **GP-OQ-33**: Which command resolves a discrepancy and decides a finding? | rental-golden-path 8.1 | None: every discrepancy stays open and every finding blocks `markReady` and `deposit.release`. The proof passes because its units have none |
| 6 | **GP-OQ-34**: Which evidence kind stores a drawn signature on the web counter? | rental-golden-path 8.1 | Typed name only (`gp.counter.drawnNeedsUpload`); proposal: kind `signature` |
| 7 | **GP-OQ-35**: Pinned terms version `PLATFORM_TERMS_VERSION` (`platform-terms-2026-12-18`) differs from the only template key `terms-2026-12` (`TERMS_V1`) | rental-golden-path 8.1, `packages/domain/src/rental-rules.ts`, `terms.ts` | The terms page says the text is printed on the contract when the version is unknown. Key the template by the pinned version, or pin `TERMS_V1.version`, before the first real contract (also H-40, GP-OQ-27) |
| 8 | **CUR-OQ-13**: No cancel command for a started contact change; the dialog only offers Close | customers 8.1 | Close only |
| 9 | **Publication migrations**: 0670 (slice-2 publication) and 0672 (`rental.terms_version` column back into the publication) change what devices receive. They are security code and need the founder's read. `rental.handover_scan`, `handover_accessory`, `handover_ack`, `finance.deposit_adjustment*` and `return_scan` are not published yet | `packages/db/migrations` | Published as merged |
| 10 | **Env before deploy**: `DOMAIN_APP`, `LINK_SEAL_KEY` (32 bytes, base64; the API seals and the worker opens with the same key) and `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (and `S3_REGION`, `S3_FORCE_PATH_STYLE`) must be set for the API and the worker | `apps/api`, `apps/worker`, `infra/docker-compose.yml` | The e2e stack sets throwaway values (`tests/e2e-web/src/config.ts`); production needs real ones |
| 11 | **Interim `action.complete`**: Removed as a completion path: every enabled type completes through its owning command; `action.complete` only answers `VALIDATION_FAILED` naming it (SA-020, SA-063, SA-OQ-11). Done; no decision left, listed for the record | `apps/api/src/modules/actions/commands/complete.ts` | Done |
| 12 | **Evidence count per org (GP-068, EVD-030)**: the handover and inspection screens require one stored photo per laptop, matching the server check, because the per-org evidence policy (required photo count) does not exist yet. The founder decides the default count and whether the policy table ships in slice 3 | `apps/web/src/app/counter/handover-flow.tsx` (`requiredPhotos`), `apps/api/src/modules/handover/acknowledge.ts` | 1 photo per laptop |
| 13 | **Drawn signature kind**: Same as GP-OQ-34: until the founder picks the kind, a drawn signature is not stored | GP-OQ-34 | Typed name only |

## 7. Run results

- `rtk proxy pnpm turbo run build typecheck lint test --concurrency=2`: 58 of 58 tasks successful (44 from cache), about 2,384 tests across the workspace counting cached runs; `tests/e2e-web` vitest: 5 tests (traceability included).
- Proof spec: `slice-2-web-proof.e2e.ts` passed against the stack in 31.7 s (one test, two sign-ins: the first organization and the tenant-boundary organization). The full e2e suite was **not** run: the RB-04 limiter (30 verifies per IP per hour, shared Valkey) was mostly spent by the proof's own debugging runs, and a full run needs about 15 sign-ins.
- Runs that failed on the way and why (all fixed in the spec or the product, none retried blindly): a checkbox list read with `.all()` before both lines rendered, a radio list read before the second unit's accessories arrived, duplicate checklist ids, stale pager state, a heading role that is a paragraph, and two overlapping runs deleting each other's `test-results`. See "Flaky when the machine is busy" in `tests/e2e-web/README.md`.
