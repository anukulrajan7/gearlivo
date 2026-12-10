-- phase: expand
-- requirements: STD-TEST-11
-- Test-only: a correct tenant table used to prove two-org isolation.

CREATE TABLE platform.probe (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  label text NOT NULL,
  PRIMARY KEY (org_id, id)
);

ALTER TABLE platform.probe ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.probe FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.probe
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.probe TO app_user;
