-- phase: expand
-- requirements: LNK-032, LNK-016, LNK-037, STD-SEC-12, STD-DB-20
-- Append-only audit of link access (LNK-032): app_user has SELECT and INSERT only, so UPDATE and DELETE fail as app_user (STD-TEST-12).
-- A row holds the link id and reference, who acted (a staff user, the link itself, or the system), what happened, and when. It has no column that can
-- hold a token, a code, a grant, an address or a network: the kind list is closed by a CHECK and nothing free-form is stored (LNK-033).
-- Denials with no known link (unknown token, per-IP limit) have no organization, so they are counted by network in Valkey, not written here.
-- Denied staff attempts (a role without link.issue) are written to platform.audit_log by the command pipeline, as for every command.

CREATE TABLE links.link_audit (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  link_id uuid NOT NULL,
  link_ref text NOT NULL CHECK (link_ref <> ''),
  kind text NOT NULL CHECK (kind IN ('issued', 'reissue_revoked', 'revoked', 'resolved', 'otp_requested', 'otp_verified', 'otp_failed', 'otp_locked', 'use_consumed', 'forwarding_signal', 'rate_limited')),
  actor_kind text NOT NULL CHECK (actor_kind IN ('user', 'link', 'system')),
  actor_id uuid,
  command_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, link_id) REFERENCES links.secure_link (org_id, id),
  CHECK (actor_kind <> 'user' OR actor_id IS NOT NULL)
);

CREATE INDEX link_audit_link_idx ON links.link_audit (org_id, link_id, seq);

ALTER TABLE links.link_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE links.link_audit FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON links.link_audit
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON links.link_audit TO app_user;
