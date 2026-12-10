-- phase: expand
-- requirements: CMD-008, CMD-009, STD-API-31, STD-API-32
-- Side effects are rows written in the business transaction (ADR-0010). The relay marks rows published, so UPDATE is granted.

CREATE TABLE platform.outbox (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  command_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  topic text NOT NULL CHECK (topic <> ''),
  payload jsonb NOT NULL,
  idempotency_key text NOT NULL CHECK (idempotency_key <> ''),
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  published_at timestamptz,
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, topic, idempotency_key)
);

ALTER TABLE platform.outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.outbox FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.outbox
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON platform.outbox TO app_user;
