-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.open_policy (org_id uuid NOT NULL);
ALTER TABLE platform.open_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.open_policy FORCE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.open_policy FOR ALL TO app_user
  USING (true)
  WITH CHECK (true);
