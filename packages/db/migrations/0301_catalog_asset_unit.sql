-- phase: expand
-- requirements: CAT-007, CAT-008, CAT-009, CAT-010, CAT-011, CAT-012, CAT-013, CAT-014, CAT-017, CAT-019, CAT-020, CAT-022, CAT-051, STD-DB-04
-- Not published to devices yet: sync publication and the powersync_repl policy come with the sync-streams task (STD-DB-37).
-- No DELETE grant: a unit is retired, never deleted (CAT-020).
-- State is one of six stored values (CAT-017, H-6); reserved, returning and overdue are derived and never stored (CAT-019).
-- public_code is unique across all organizations by design (CAT-010, H-12), so this one unique index has no org_id.
-- Every other unique key includes org_id (STD-DB-04). Serial and tag keys are free again once the unit is retired (CAT-009, CAT-051).
-- Per-org business-ID counter: the UPDATE of one row serialises creates inside an org, so IDs are consecutive and never reused (CAT-008).

CREATE TABLE catalog.asset_counter (
  org_id uuid PRIMARY KEY,
  last_value bigint NOT NULL DEFAULT 0 CHECK (last_value >= 0)
);

ALTER TABLE catalog.asset_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.asset_counter FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.asset_counter
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON catalog.asset_counter TO app_user;

CREATE TABLE catalog.asset_unit (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL,
  business_id text NOT NULL CHECK (business_id ~ '^GL-[0-9]{6,}$'),
  public_code text NOT NULL CHECK (public_code ~ '^[0-9A-HJKMNP-TV-Z]{10}$'),
  serial text NOT NULL CHECK (char_length(serial) BETWEEN 1 AND 128),
  serial_key text NOT NULL CHECK (char_length(serial_key) BETWEEN 3 AND 64),
  asset_tag text CHECK (asset_tag IS NULL OR asset_tag ~ '^[A-Za-z0-9/-]{1,20}$'),
  asset_tag_key text CHECK ((asset_tag IS NULL) = (asset_tag_key IS NULL)),
  state text NOT NULL CHECK (state IN ('available', 'out', 'inspection', 'repair', 'retired', 'lost')),
  state_before_lost text CHECK (state_before_lost IN ('available', 'out', 'inspection', 'repair')),
  lost_note text CHECK (lost_note IS NULL OR char_length(lost_note) BETWEEN 10 AND 500),
  retire_reason text CHECK (retire_reason IN ('end_of_life', 'sold', 'written_off', 'unrepairable')),
  condition_grade text NOT NULL CHECK (condition_grade IN ('A', 'B', 'C', 'D')),
  grade_verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  grade_source text NOT NULL CHECK (grade_source IN ('catalog', 'handover', 'return', 'inspection')),
  purchase_date date,
  warranty_end date,
  specs jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(specs) = 'object'),
  extra_specs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(extra_specs) = 'array' AND jsonb_array_length(extra_specs) <= 10),
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, business_id),
  FOREIGN KEY (org_id, model_id) REFERENCES catalog.model (org_id, id),
  CHECK ((state = 'retired') = (retire_reason IS NOT NULL)),
  CHECK ((state = 'lost') = (state_before_lost IS NOT NULL))
);

CREATE UNIQUE INDEX asset_unit_public_code_key ON catalog.asset_unit (public_code);
CREATE UNIQUE INDEX asset_unit_serial_key_active ON catalog.asset_unit (org_id, serial_key) WHERE state <> 'retired';
CREATE UNIQUE INDEX asset_unit_tag_key_active ON catalog.asset_unit (org_id, asset_tag_key) WHERE asset_tag_key IS NOT NULL AND state <> 'retired';
CREATE INDEX asset_unit_model_idx ON catalog.asset_unit (org_id, model_id);

ALTER TABLE catalog.asset_unit ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.asset_unit FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON catalog.asset_unit
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON catalog.asset_unit TO app_user;
