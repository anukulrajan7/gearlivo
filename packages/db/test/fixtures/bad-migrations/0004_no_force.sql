-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.no_force (org_id uuid NOT NULL);
ALTER TABLE platform.no_force ENABLE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.no_force
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
