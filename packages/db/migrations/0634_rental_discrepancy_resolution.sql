-- phase: expand
-- requirements: GP-027, GP-030, GP-031, GP-054, CMD-022, STD-DB-20
-- Whether a discrepancy is open is not stored on rental.discrepancy, because that row never changes. A discrepancy with no row here is open (GP-030, GP-054).
-- resolution is the closed vocabulary discrepancy.resolution (found, charged_via_deposit, written_off, data_corrected). One resolution per discrepancy, insert-only.
-- Nothing writes this table in slice 2: the spec lists no resolve command yet (GP-OQ-33), so every discrepancy stays open until that command is specified.
-- Then the deposit link: finance.deposit_adjustment.discrepancy_id and finding_id become real composite foreign keys (S2-T9 follow-up). Added NOT VALID, then validated, so the
-- check does not hold a long lock while it scans existing rows.

CREATE TABLE rental.discrepancy_resolution (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  discrepancy_id uuid NOT NULL,
  resolution text NOT NULL CHECK (resolution IN ('found', 'charged_via_deposit', 'written_off', 'data_corrected')),
  resolved_by uuid NOT NULL,
  command_id uuid NOT NULL,
  resolved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, discrepancy_id),
  UNIQUE (org_id, command_id, discrepancy_id),
  FOREIGN KEY (org_id, discrepancy_id) REFERENCES rental.discrepancy (org_id, id)
);

ALTER TABLE rental.discrepancy_resolution ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.discrepancy_resolution FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.discrepancy_resolution
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.discrepancy_resolution TO app_user;

ALTER TABLE finance.deposit_adjustment
  ADD CONSTRAINT deposit_adjustment_discrepancy_fk FOREIGN KEY (org_id, discrepancy_id) REFERENCES rental.discrepancy (org_id, id) NOT VALID;
ALTER TABLE finance.deposit_adjustment
  ADD CONSTRAINT deposit_adjustment_finding_fk FOREIGN KEY (org_id, finding_id) REFERENCES rental.inspection_finding (org_id, id) NOT VALID;
ALTER TABLE finance.deposit_adjustment VALIDATE CONSTRAINT deposit_adjustment_discrepancy_fk;
ALTER TABLE finance.deposit_adjustment VALIDATE CONSTRAINT deposit_adjustment_finding_fk;
