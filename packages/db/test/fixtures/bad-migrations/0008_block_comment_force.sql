-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.hidden_force (org_id uuid NOT NULL);
ALTER TABLE platform.hidden_force ENABLE ROW LEVEL SECURITY;
/* ALTER TABLE platform.hidden_force FORCE ROW LEVEL SECURITY; */
CREATE POLICY p ON platform.hidden_force FOR ALL
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
