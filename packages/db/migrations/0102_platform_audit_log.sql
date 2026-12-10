-- phase: expand
-- requirements: CMD-021, CMD-026, STD-SEC-12, STD-DB-20
-- Append-only: app_user gets SELECT and INSERT only. Denied commands are written here in their own transaction.

CREATE TABLE platform.audit_log (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL,
  action text NOT NULL CHECK (action <> ''),
  command_id uuid,
  command_type text,
  permission text,
  reason text,
  request_id text NOT NULL,
  PRIMARY KEY (org_id, id)
);

ALTER TABLE platform.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.audit_log FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.audit_log
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON platform.audit_log TO app_user;
