-- phase: expand
-- requirements: CAT-001, CAT-002, CAT-003, CAT-004, CAT-005, CAT-006, CAT-040, STD-DB-02, STD-DB-04
-- Not published to devices yet: the sync publication and the powersync_repl SELECT policy come with the sync-streams task (STD-DB-37).
-- No DELETE grant: no command deletes a model (CAT-006). A model is archived with archived_at.
-- name_key is make|name after trim, case-fold and space collapse, built in packages/domain (CAT-002); it is unique per org and category, archived models included.

CREATE TABLE catalog.model (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('laptop', 'desktop', 'monitor', 'accessory')),
  make text NOT NULL CHECK (char_length(make) BETWEEN 1 AND 60),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  name_key text NOT NULL CHECK (name_key <> ''),
  specs jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(specs) = 'object'),
  extra_specs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(extra_specs) = 'array' AND jsonb_array_length(extra_specs) <= 10),
  required_accessories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(required_accessories) = 'array' AND jsonb_array_length(required_accessories) <= 12),
  archived_at timestamptz,
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, category, name_key)
);

ALTER TABLE catalog.model ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.model FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.model
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON catalog.model TO app_user;
