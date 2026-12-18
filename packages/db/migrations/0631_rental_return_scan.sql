-- phase: expand
-- requirements: GP-022, GP-024, GP-081, GP-OQ-24, GP-OQ-25, STD-DB-20
-- One accepted return scan per line, insert-only (PRD section 5.1 #3, #9): app_user gets SELECT and INSERT only. A wrong return is corrected by a new record (GP-OQ-26), never by an edit.
-- UNIQUE (org_id, rental_line_id) is what makes two devices that race on one line leave exactly one custody movement: the second insert fails with 23505 and the handler answers as for any repeat.
-- returned_at is the return time of GP-081: the device scan time corrected by the clock offset, never later than committed_at, the server commit time kept beside it (GP-OQ-25).
-- returned_on is its calendar date in the organization timezone; the same value is written to rental_line.returned_on in the same transaction.
-- manual_reason holds the single fixed value of GP-OQ-24.

CREATE TABLE rental.return_scan (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  movement_id uuid NOT NULL,
  serial_entered text NOT NULL CHECK (char_length(serial_entered) BETWEEN 1 AND 128),
  method text NOT NULL CHECK (method IN ('scan', 'manual')),
  manual_reason text CHECK (manual_reason IN ('label unreadable')),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  returned_at timestamptz NOT NULL,
  returned_on date NOT NULL,
  committed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id),
  UNIQUE (org_id, rental_line_id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  FOREIGN KEY (org_id, movement_id) REFERENCES catalog.movement (org_id, id),
  CHECK ((method = 'manual') = (manual_reason IS NOT NULL)),
  CHECK (returned_at <= committed_at)
);

CREATE INDEX return_scan_rental_idx ON rental.return_scan (org_id, rental_id, seq);

ALTER TABLE rental.return_scan ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.return_scan FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.return_scan
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.return_scan TO app_user;
