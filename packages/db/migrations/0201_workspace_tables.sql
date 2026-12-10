-- phase: expand
-- requirements: WSP-006, WSP-007, WSP-009, WSP-010, WSP-011, WSP-012, WSP-013, WSP-015, WSP-016, WSP-017, WSP-020, WSP-023, WSP-025, WSP-026, WSP-030, WSP-038, WSP-039, WSP-057, WSP-058, WSP-064, ADR-0006
-- Our own org-scoped tables for organizations, members and invites (ADR-0006 amended 2026-12-10), not the Better Auth organization plugin.
-- organization.org_id is the organization's own id and acts as the tenant key (WSP-007).
-- Not published to devices in this slice: the team list syncs with the sync streams of task T6, which adds the powersync_repl policy then (STD-DB-37).
-- Append-only: approval_policy and org_lifecycle_event give app_user SELECT and INSERT only.
-- invite.token_hash is globally unique on purpose: the invite is found by its token alone, and a SHA-256 of 32 random bytes reveals nothing (STD-DB-04 exception).

CREATE TABLE identity.organization (
  org_id uuid PRIMARY KEY,
  name text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) <= 120),
  kind text NOT NULL DEFAULT 'real' CHECK (kind IN ('real', 'demo')),
  lifecycle_state text CHECK (lifecycle_state IN ('trial', 'active', 'past_due', 'custody_safe', 'closed')),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  timezone text NOT NULL CHECK (btrim(timezone) <> ''),
  business_contact_email text NOT NULL CHECK (btrim(business_contact_email) <> ''),
  business_phone text,
  fleet_size_band text CHECK (fleet_size_band IN ('up_to_50', '51_150', '151_250', '251_500', 'over_500')),
  start_choice text NOT NULL DEFAULT 'my_file' CHECK (start_choice IN ('my_file', 'one_laptop')),
  working_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  operations_can_set_rates boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'demo') = (lifecycle_state IS NULL))
);

CREATE TABLE identity.member (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL CHECK (email = lower(email)),
  display_name text NOT NULL CHECK (btrim(display_name) <> ''),
  preferred_locale text NOT NULL DEFAULT 'en-IN' CHECK (preferred_locale IN ('en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN')),
  role text NOT NULL CHECK (role IN ('owner', 'operations', 'warehouse', 'technician')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  PRIMARY KEY (org_id, id),
  CHECK ((status = 'removed') = (removed_at IS NOT NULL))
);

CREATE UNIQUE INDEX member_one_active_per_user ON identity.member (org_id, user_id) WHERE status = 'active';
CREATE INDEX member_user_active_idx ON identity.member (user_id) WHERE status = 'active';

CREATE TABLE identity.invite (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  role text NOT NULL CHECK (role IN ('owner', 'operations', 'warehouse', 'technician')),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  resend_count integer NOT NULL DEFAULT 0 CHECK (resend_count BETWEEN 0 AND 3),
  revoked_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, id),
  CHECK (NOT (revoked_at IS NOT NULL AND accepted_at IS NOT NULL))
);

CREATE INDEX invite_pending_email_idx ON identity.invite (org_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE identity.approval_policy (
  org_id uuid NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  points jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, version)
);

CREATE TABLE identity.org_lifecycle_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  old_state text CHECK (old_state IN ('trial', 'active', 'past_due', 'custody_safe', 'closed')),
  new_state text NOT NULL CHECK (new_state IN ('trial', 'active', 'past_due', 'custody_safe', 'closed')),
  reason_code text NOT NULL CHECK (reason_code IN ('trial_started', 'trial_converted', 'trial_expired', 'payment_failed', 'payment_recovered', 'owner_closed', 'owner_reopened', 'abandoned')),
  requested_by text NOT NULL CHECK (requested_by IN ('SUB', 'LGL', 'system')),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id)
);

CREATE TABLE identity.session_org (
  org_id uuid NOT NULL,
  session_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id)
);

CREATE INDEX session_org_member_idx ON identity.session_org (org_id, user_id);

ALTER TABLE platform.audit_log ADD COLUMN detail jsonb;

ALTER TABLE identity.organization ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.organization FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.member ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.member FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.invite ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.invite FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.approval_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.approval_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.org_lifecycle_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.org_lifecycle_event FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.session_org ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.session_org FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON identity.organization
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON identity.member
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON identity.invite
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON identity.approval_policy
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON identity.org_lifecycle_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON identity.session_org
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON identity.organization, identity.member, identity.invite TO app_user;
GRANT SELECT, INSERT ON identity.approval_policy, identity.org_lifecycle_event TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON identity.session_org TO app_user;
