-- phase: contract
-- requirements: WSP-012, WSP-014, WSP-046, CMD-027, SHL-042, STD-DB-37, ADR-0004, ADR-0006
-- FOUNDER REVIEW REQUIRED: security change to invites, SECURITY DEFINER functions and the sync surface.
-- Why: 0401 publishes identity.invite with a column list, but powersync_repl needs table-wide SELECT for its initial snapshot (SELECT *), and the
--   PowerSync storage database (current_data) kept the full snapshot row, token_hash included (the storage-scan leak test in tests/sync-leak found it).
-- Fix: the secret moves to its own table, identity.invite_token, which is not published and has no grant or policy for powersync_repl.
--   identity.invite no longer has any secret column, so the table-wide replication grant of 0401 no longer exposes a hash.
--   0401 keeps its text as applied history. Its remark that token_hash is only readable by the replication service is superseded by this file.
-- identity.invite_token: org_id first, one row per invite (PK org_id, invite_id), token_hash globally unique on purpose (the invite is found by
--   its token alone; SHA-256 of 32 random bytes, STD-DB-04 exception from 0201). ON DELETE CASCADE with the invite.
--   app_user: tenant_isolation, SELECT, INSERT, UPDATE (the invite and resend commands write it in the same transaction as the invite row).
--   migrator: SELECT only, through definer_invite_token_select, which opens for the org context or for the two definer scopes that look a token up.
-- Functions replaced (CREATE OR REPLACE, same signatures, owner migrator, pinned search_path, REVOKE PUBLIC, GRANT EXECUTE app_user only):
--   identity.accept_invite(text, uuid) from 0202 and identity.invite_preview(text) from 0203. They read invite_token instead of invite.token_hash.
-- Contract step: identity.invite.token_hash (with its unique constraint, check and index) is dropped here. Minimum supported mobile app version
--   that no longer uses the old shape: none. The column was never in the publication or in any sync stream, and no client has shipped.
-- The backfill copies existing hashes before the drop. It runs as the migration role, which owns the tables (tables are small at this stage; batch if this ever runs on a large table).
-- Forward fix if needed: add token_hash back as a nullable column on identity.invite, copy from invite_token, and swap the two functions again.

CREATE TABLE identity.invite_token (
  org_id uuid NOT NULL,
  invite_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'), -- the UNIQUE index is the lookup index for accept_invite and invite_preview
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, invite_id),
  FOREIGN KEY (org_id, invite_id) REFERENCES identity.invite (org_id, id) ON DELETE CASCADE
);

ALTER TABLE identity.invite_token ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.invite_token FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON identity.invite_token
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY definer_invite_token_select ON identity.invite_token
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') IN ('accept_invite', 'invite_preview'));

GRANT SELECT, INSERT, UPDATE ON identity.invite_token TO app_user;
GRANT SELECT ON identity.invite_token TO migrator;

INSERT INTO identity.invite_token (org_id, invite_id, token_hash, created_at)
SELECT org_id, id, token_hash, created_at FROM identity.invite;

CREATE OR REPLACE FUNCTION identity.accept_invite(p_token_hash text, p_user_id uuid)
RETURNS TABLE (result_outcome text, result_org_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'accept_invite'
SET app.auth_layer = 'on'
AS $$
DECLARE
  v_invite identity.invite%ROWTYPE;
  v_email text;
  v_name text;
BEGIN
  SELECT u.email, u.name INTO v_email, v_name FROM identity."user" u WHERE u.id = p_user_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid;
    RETURN;
  END IF;

  SELECT i.* INTO v_invite
    FROM identity.invite_token t
    JOIN identity.invite i ON i.org_id = t.org_id AND i.id = t.invite_id
   WHERE t.token_hash = p_token_hash
     FOR UPDATE OF i;
  IF NOT FOUND OR v_invite.accepted_at IS NOT NULL OR v_invite.revoked_at IS NOT NULL OR v_invite.expires_at <= now() THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_invite.email <> lower(v_email) THEN
    RETURN QUERY SELECT 'email_mismatch'::text, NULL::uuid;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM identity.member m WHERE m.org_id = v_invite.org_id AND m.user_id = p_user_id AND m.status = 'active') THEN
    RETURN QUERY SELECT 'already_member'::text, NULL::uuid;
    RETURN;
  END IF;

  INSERT INTO identity.member (org_id, user_id, email, display_name, role)
  VALUES (v_invite.org_id, p_user_id, lower(v_email), coalesce(nullif(btrim(v_name), ''), split_part(v_email, '@', 1)), v_invite.role);

  UPDATE identity.invite SET accepted_at = now(), accepted_by = p_user_id WHERE org_id = v_invite.org_id AND id = v_invite.id;

  RETURN QUERY SELECT 'accepted'::text, v_invite.org_id;
END;
$$;

CREATE OR REPLACE FUNCTION identity.invite_preview(p_token_hash text)
RETURNS TABLE (result_org_name text, result_role text, result_inviter_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'invite_preview'
AS $$
  SELECT o.name, i.role, m.display_name
    FROM identity.invite_token t
    JOIN identity.invite i ON i.org_id = t.org_id AND i.id = t.invite_id
    JOIN identity.organization o ON o.org_id = i.org_id
    LEFT JOIN identity.member m ON m.org_id = i.org_id AND m.user_id = i.invited_by AND m.status = 'active'
   WHERE t.token_hash = p_token_hash
     AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now();
$$;

ALTER TABLE identity.invite DROP COLUMN token_hash;
