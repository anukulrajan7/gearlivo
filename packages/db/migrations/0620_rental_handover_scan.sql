-- phase: expand
-- requirements: GP-010, GP-011, GP-044, GP-078, GP-080, GP-OQ-23, GP-OQ-24, STD-DB-20
-- Handover scans and their removals, insert-only (PRD section 5.1 #3, #9): app_user gets SELECT and INSERT only.
-- A scan records one unit checked against one line of a DELIVER. A wrongly accepted scan is undone by a removal row, never by an update or a delete (GP-078).
-- A line counts as scanned only while its latest scan (highest seq) is later than its latest removal; the removal names the scan it closes, and one scan has at most one removal.
-- manual_reason holds the single fixed value of GP-OQ-24; adding a value is a vocabulary change. A removal carries no reason code (GP-OQ-23).
-- Records made before a removed scan are ignored by the next acknowledgement (GP-080); the order is the identity column seq, so it does not depend on the clock.

CREATE TABLE rental.handover_scan (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  serial_entered text NOT NULL CHECK (char_length(serial_entered) BETWEEN 1 AND 128),
  method text NOT NULL CHECK (method IN ('scan', 'manual')),
  manual_reason text CHECK (manual_reason IN ('label unreadable')),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  scanned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_line_id) REFERENCES rental.rental_line (org_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  CHECK ((method = 'manual') = (manual_reason IS NOT NULL))
);

CREATE INDEX handover_scan_line_idx ON rental.handover_scan (org_id, rental_line_id, seq);

ALTER TABLE rental.handover_scan ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.handover_scan FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.handover_scan
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.handover_scan TO app_user;

CREATE TABLE rental.handover_scan_removal (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  scan_id uuid NOT NULL,
  action_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  removed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, scan_id),
  UNIQUE (org_id, command_id),
  FOREIGN KEY (org_id, scan_id) REFERENCES rental.handover_scan (org_id, id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_line_id) REFERENCES rental.rental_line (org_id, id)
);

CREATE INDEX handover_scan_removal_line_idx ON rental.handover_scan_removal (org_id, rental_line_id, seq);

ALTER TABLE rental.handover_scan_removal ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.handover_scan_removal FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.handover_scan_removal
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.handover_scan_removal TO app_user;
