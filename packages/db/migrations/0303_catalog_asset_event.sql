-- phase: expand
-- requirements: CAT-036, CAT-041, STD-DB-20
-- Append-only history for models and units: app_user gets SELECT and INSERT only (CAT-041).
-- subject_type says whether subject_id is a model or an asset; before and after hold the changed values.

CREATE TABLE catalog.asset_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  subject_type text NOT NULL CHECK (subject_type IN ('model', 'asset')),
  subject_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind <> ''),
  actor_id uuid NOT NULL,
  command_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  before jsonb,
  after jsonb,
  PRIMARY KEY (org_id, id)
);

CREATE INDEX asset_event_subject_idx ON catalog.asset_event (org_id, subject_id, seq);

ALTER TABLE catalog.asset_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.asset_event FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.asset_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON catalog.asset_event TO app_user;
