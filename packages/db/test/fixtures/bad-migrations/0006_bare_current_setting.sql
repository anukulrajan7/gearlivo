-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.bare (org_id uuid NOT NULL);
ALTER TABLE platform.bare ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.bare FORCE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.bare
  USING (org_id = current_setting('app.org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.org_id')::uuid);
