-- phase: expand
-- requirements: GP-023, GP-043, CMD-022, STD-DB-20
-- A typed discrepancy (vocabulary discrepancy.type), insert-only: app_user gets SELECT and INSERT only. It has a kind, a rental, a line and a unit, and no text: no note, no thread (GP section 2.1).
-- accessory_missing: a required accessory did not come back (GP-023); item_name says which. No charge is made.
-- custody_fact_rejected: a second command for a line with different facts was rejected (GP-043, CMD-022); source_command_type names the command.
-- wrong_unit_returned and serial_mismatch_override are in the closed list for the courier and vendor specs; nothing writes them in slice 2.
-- Open or resolved is not stored here, because the row never changes. The resolution (found, charged_via_deposit, written_off, data_corrected) is a later append-only record
-- that points at (org_id, id) (rental.discrepancy_resolution, migration 0634). A discrepancy with no such record is open.
-- finance.deposit_adjustment.discrepancy_id refers to id here.

CREATE TABLE rental.discrepancy (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  kind text NOT NULL CHECK (kind IN ('accessory_missing', 'custody_fact_rejected', 'wrong_unit_returned', 'serial_mismatch_override')),
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  action_id uuid,
  item_name text CHECK (item_name IS NULL OR char_length(item_name) BETWEEN 1 AND 60),
  source_command_type text NOT NULL CHECK (char_length(source_command_type) BETWEEN 1 AND 64),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  CHECK ((kind = 'accessory_missing') = (item_name IS NOT NULL))
);

CREATE INDEX discrepancy_line_idx ON rental.discrepancy (org_id, rental_line_id, seq);
CREATE INDEX discrepancy_asset_idx ON rental.discrepancy (org_id, asset_id, seq);
CREATE UNIQUE INDEX discrepancy_command_key ON rental.discrepancy (org_id, command_id, kind, coalesce(item_name, ''));
CREATE UNIQUE INDEX discrepancy_missing_item_key ON rental.discrepancy (org_id, rental_line_id, item_name) WHERE kind = 'accessory_missing';

ALTER TABLE rental.discrepancy ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.discrepancy FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.discrepancy
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.discrepancy TO app_user;
