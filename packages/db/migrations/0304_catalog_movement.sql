-- phase: expand
-- requirements: CAT-011, CAT-035, CAT-043, GP-019, STD-DB-20
-- Custody movements, insert-only (PRD section 5.1 #3): app_user gets SELECT and INSERT only. A correction is a new movement.
-- asset-catalog writes the first movement (method system, from nothing to a stock location) in asset.create (CAT-011).
-- rental-golden-path (GP-019) reuses this table for every later custody change and owns the custody projection.
-- A NULL to_custody_ref with to_custody_type stock_location means the organization's default stock location. No stock-location table exists yet (founder point 7 is open).
-- No coordinates, device id or trail (CAT-043).

CREATE TABLE catalog.movement (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  asset_id uuid NOT NULL,
  from_custody_type text CHECK (from_custody_type IN ('stock_location', 'staff', 'recipient', 'vendor')),
  from_custody_ref uuid,
  to_custody_type text NOT NULL CHECK (to_custody_type IN ('stock_location', 'staff', 'recipient', 'vendor')),
  to_custody_ref uuid,
  method text NOT NULL CHECK (method <> ''),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  client_created_at timestamptz,
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id, asset_id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id)
);

CREATE INDEX movement_asset_idx ON catalog.movement (org_id, asset_id, seq);

ALTER TABLE catalog.movement ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.movement FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.movement
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog.movement TO app_user;
