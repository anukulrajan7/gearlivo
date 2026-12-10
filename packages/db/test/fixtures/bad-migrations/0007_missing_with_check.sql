-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.no_check (org_id uuid NOT NULL);
ALTER TABLE platform.no_check ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.no_check FORCE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.no_check FOR ALL
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
