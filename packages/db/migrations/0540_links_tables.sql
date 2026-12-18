-- phase: expand
-- requirements: LNK-001, LNK-003, LNK-004, LNK-008, LNK-012, LNK-013, LNK-024, LNK-030, LNK-037, STD-DB-04
-- A secure link row stores only the SHA-256 hash of its token (LNK-001): the token itself is never stored, and the column cannot hold a token of the
-- usual length because it must be exactly 32 bytes. v1 purposes are handover_ack and preference_opt_out; the other purposes of the vocabulary are v1.x
-- or IP-gated, and the CHECK lists every non-IP-gated purpose so they need no migration later. 'conversation' (IP-gated, H-23) is left out on purpose.
-- There is NO stored state column (LNK-013): active, used, expired and revoked are derived from revoked_at, use_count, max_uses and expires_at.
-- token_hash is unique across all organizations by design: a link is resolved by its token before any organization is known (LNK-037). This is the
-- one unique key without org_id here, like catalog.asset_unit.public_code (STD-DB-04); a 256-bit random hash leaks nothing when probed.
-- Because that lookup happens before app.org_id can be set, S2-T3 adds a narrow SECURITY DEFINER lookup (hash -> org_id) for the link path. This migration adds none.
-- app_user may UPDATE only use_count, revoked_at and revoke_reason (LNK-024, LNK-030). Nothing else on a link changes, and nothing is deleted.
-- LNK-008: at most one live link per purpose and resource key, enforced by a partial unique index; a re-issue revokes the earlier link in the same transaction.
-- The OTP code and grant tables (LNK-017..019) are mutable and come with S2-T3.

CREATE TABLE links.secure_link (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  link_ref text NOT NULL CHECK (link_ref <> ''),
  token_hash bytea NOT NULL CHECK (octet_length(token_hash) = 32),
  purpose text NOT NULL CHECK (purpose IN ('handover_ack', 'recipient_device_page', 'issue_report', 'extension_request', 'vendor_assignment', 'vendor_upload', 'preference_opt_out')),
  resource_key text NOT NULL CHECK (resource_key <> ''),
  scope jsonb NOT NULL CHECK (jsonb_typeof(scope) = 'object'),
  contact_owner_kind text CHECK (contact_owner_kind IN ('customer', 'recipient')),
  contact_owner_id uuid,
  requires_otp boolean NOT NULL DEFAULT true,
  max_uses integer CHECK (max_uses > 0),
  use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoke_reason text CHECK (revoke_reason IN ('manual', 'reissued', 'resource_closed')),
  issued_by uuid NOT NULL,
  command_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, link_ref),
  UNIQUE (org_id, command_id),
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
  CHECK ((contact_owner_kind IS NULL) = (contact_owner_id IS NULL))
);

CREATE UNIQUE INDEX secure_link_token_hash_key ON links.secure_link (token_hash);
CREATE UNIQUE INDEX secure_link_live_per_resource_key ON links.secure_link (org_id, purpose, resource_key) WHERE revoked_at IS NULL;

ALTER TABLE links.secure_link ENABLE ROW LEVEL SECURITY;
ALTER TABLE links.secure_link FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON links.secure_link
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON links.secure_link TO app_user;

GRANT UPDATE (use_count, revoked_at, revoke_reason) ON links.secure_link TO app_user;
