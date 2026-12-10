-- phase: expand
-- requirements: CAT-015, CAT-037, STD-DB-22
-- Purchase cost lives in its own table so it can sync only to roles with asset.cost.read (CAT-037). The sync rule comes with the sync-streams task.
-- Money is bigint paise, 0 to 100,00,00,000 (CAT-015).

CREATE TABLE catalog.asset_financial (
  org_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  purchase_cost_paise bigint CHECK (purchase_cost_paise BETWEEN 0 AND 10000000000),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, asset_id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id)
);

ALTER TABLE catalog.asset_financial ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.asset_financial FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.asset_financial
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON catalog.asset_financial TO app_user;
