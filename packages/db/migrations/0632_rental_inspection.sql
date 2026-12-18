-- phase: expand
-- requirements: GP-026, GP-028, GP-054, CAT-018, STD-DB-20
-- An inspection of one unit on one INSPECT action, insert-only (PRD section 5.1 #3): app_user gets SELECT and INSERT only. One INSPECT action has one inspection.
-- The checklist is a closed list of check keys, each answered pass or fail; a finding names a failed check and one typed fault. There is no free text anywhere (GP-026).
-- Findings are stored as found; their later decision (confirmed or dismissed, GP-054) is a separate append-only record that no command writes yet (GP-OQ-33), so nothing here is updated.
-- Neither outcome changes the unit's state: ready and needs_repair both leave it in inspection, and only inspection.markReady moves it to available (GP-027, CAT-018). Adding a check key or a finding type is a vocabulary change.

CREATE TABLE rental.inspection (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  grade text NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D')),
  outcome text NOT NULL CHECK (outcome IN ('ready', 'needs_repair')),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id),
  UNIQUE (org_id, action_id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id)
);

CREATE INDEX inspection_asset_idx ON rental.inspection (org_id, asset_id, seq);

CREATE TABLE rental.inspection_check (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL,
  check_key text NOT NULL CHECK (check_key IN ('powers_on', 'display', 'keyboard_trackpad', 'ports', 'battery', 'body')),
  result text NOT NULL CHECK (result IN ('pass', 'fail')),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, inspection_id, check_key),
  FOREIGN KEY (org_id, inspection_id) REFERENCES rental.inspection (org_id, id)
);

CREATE TABLE rental.inspection_finding (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL,
  check_key text NOT NULL,
  finding_type text NOT NULL CHECK (finding_type IN ('screen_damage', 'keyboard_trackpad_fault', 'port_damage', 'battery_fault', 'body_damage', 'wont_power_on', 'liquid_damage')),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, inspection_id, check_key, finding_type),
  FOREIGN KEY (org_id, inspection_id, check_key) REFERENCES rental.inspection_check (org_id, inspection_id, check_key)
);

ALTER TABLE rental.inspection ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.inspection FORCE ROW LEVEL SECURITY;
ALTER TABLE rental.inspection_check ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.inspection_check FORCE ROW LEVEL SECURITY;
ALTER TABLE rental.inspection_finding ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.inspection_finding FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.inspection
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON rental.inspection_check
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON rental.inspection_finding
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.inspection TO app_user;
GRANT SELECT, INSERT ON rental.inspection_check TO app_user;
GRANT SELECT, INSERT ON rental.inspection_finding TO app_user;
