-- phase: expand
-- requirements: CMD-001, CMD-003, CMD-008, CMD-010, CMD-011, CMD-012, CMD-013, STD-DB-24, STD-DB-20
-- Not published to devices, so there is no powersync_repl policy (STD-DB-37 applies only to replicated tables).
-- Append-only: app_user gets SELECT and INSERT. The retention job (LGL-021) will need its own grant in its own migration.

CREATE TABLE platform.command_log (
  org_id uuid NOT NULL,
  command_id uuid NOT NULL,
  seq bigint GENERATED ALWAYS AS IDENTITY,
  actor_id uuid NOT NULL,
  device_id text NOT NULL,
  type text NOT NULL,
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  payload_hash text NOT NULL,
  payload jsonb,
  client_created_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('synced', 'rejected')),
  result jsonb NOT NULL,
  error_code text,
  processed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, command_id),
  CHECK ((status = 'rejected') = (error_code IS NOT NULL))
);

ALTER TABLE platform.command_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.command_log FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.command_log
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON platform.command_log TO app_user;
