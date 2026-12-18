-- phase: expand
-- requirements: GP-012, GP-072, GP-080, GP-OQ-10, STD-DB-20
-- The accessory answers of a handover and the waivers of a required accessory, insert-only. An answer is "packed" or "missing" per required item of the unit's model
-- (catalog.model.required_accessories). The latest answer per line and item counts, and only when it was recorded after the line's latest accepted scan (GP-080).
-- Both sides of that comparison use the device time when there is one (client_created_at, else the server time), so an answer or scan that syncs late keeps its true order (CMD-022).
-- A waiver names the item and carries a reason of 10 to 200 characters; operations waive online only (GP-OQ-10). Both tables name the action, so a line's history reads as one list.

CREATE TABLE rental.handover_accessory (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  item_name text NOT NULL CHECK (char_length(item_name) BETWEEN 1 AND 60),
  answer text NOT NULL CHECK (answer IN ('packed', 'missing')),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  client_created_at timestamptz,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id, item_name),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_line_id) REFERENCES rental.rental_line (org_id, id)
);

CREATE INDEX handover_accessory_line_idx ON rental.handover_accessory (org_id, rental_line_id, seq);

ALTER TABLE rental.handover_accessory ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.handover_accessory FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.handover_accessory
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.handover_accessory TO app_user;

CREATE TABLE rental.handover_waiver (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  item_name text NOT NULL CHECK (char_length(item_name) BETWEEN 1 AND 60),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 200),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  waived_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_line_id) REFERENCES rental.rental_line (org_id, id)
);

CREATE INDEX handover_waiver_line_idx ON rental.handover_waiver (org_id, rental_line_id, seq);

ALTER TABLE rental.handover_waiver ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.handover_waiver FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.handover_waiver
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.handover_waiver TO app_user;
