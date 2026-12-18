-- phase: expand
-- requirements: GP-031, GP-OQ-22, GP-029, GP-032, STD-DB-22
-- Amendment A2 (GP-OQ-22): a pending deposit adjustment can be rejected or withdrawn, so its decision row needs the typed reason code.
-- reason_code is a closed list (agent-proposed, GP-OQ-30); a new value is a new migration.
-- A rejection never touches the ledger (ledger_entry_id stays NULL, see the 0530 CHECK). Both tables stay INSERT and SELECT only.
-- `detail` on the proposal holds facts that are not columns yet: S2-T9 records discrepancy_ref_unverified there while rental.discrepancy (S2-T8) does not exist.

ALTER TABLE finance.deposit_adjustment ADD COLUMN detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object');

ALTER TABLE finance.deposit_adjustment_decision ADD COLUMN reason_code text CHECK (reason_code IN ('wrong_amount', 'not_justified', 'duplicate', 'withdrawn'));
ALTER TABLE finance.deposit_adjustment_decision ADD CONSTRAINT deposit_decision_rejection_has_reason CHECK (decision <> 'rejected' OR reason_code IS NOT NULL);

CREATE INDEX deposit_adjustment_proposed_idx ON finance.deposit_adjustment (org_id, proposed_at);
