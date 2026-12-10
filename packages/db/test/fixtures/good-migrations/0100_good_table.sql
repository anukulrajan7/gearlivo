-- phase: expand
-- requirements: STD-DB-02, CMD-010

CREATE TABLE platform.good_thing (
  org_id uuid NOT NULL,
  id uuid NOT NULL,
  PRIMARY KEY (org_id, id)
);

ALTER TABLE platform.good_thing ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.good_thing FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.good_thing
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY replication_read ON platform.good_thing
  FOR SELECT TO powersync_repl
  USING (true);
