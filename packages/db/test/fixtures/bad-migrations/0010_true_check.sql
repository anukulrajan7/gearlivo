-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.open_check (org_id uuid NOT NULL);
ALTER TABLE platform.open_check ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.open_check FORCE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.open_check FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (true);
