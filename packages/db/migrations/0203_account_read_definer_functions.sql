-- phase: expand
-- requirements: WSP-012, WSP-056, WSP-063, ADR-0006
-- FOUNDER REVIEW REQUIRED: this file adds three read-only SECURITY DEFINER functions (ADR-0006 amended 2026-12-10), for the client slice (T4a).
--   identity.account_user(user_id): one row, the signed-in user's own id, email, name and verified flag.
--   identity.account_pending_invites(user_id): the pending invites whose email equals the user's VERIFIED email. A user with an
--     unverified email gets no rows. Invites for any other email are never returned (WSP-056). Returns no token and no token hash.
--   identity.invite_preview(token_hash): organization name, role and inviter name for one valid invite (not expired, revoked or used).
--     No row for any other case, so the caller answers identically for unknown, expired, revoked and used tokens (WSP-012).
-- All three are owned by migrator, pin search_path, are revoked from PUBLIC and granted EXECUTE to app_user only. They only SELECT.
-- account_user(p_user_id) and account_pending_invites(p_user_id) trust the caller-supplied user id, the same model as 0202
--   find_active_memberships: the API passes claims.sub. Later hardening could bind the id to current_setting('app.user_id').
-- Each of account_pending_invites and invite_preview opens its own narrow migrator policy through its own app.definer_scope value, set only in the function header. account_user needs no scope: it reads identity."user" only.
-- app_user policies are unchanged.

GRANT SELECT (email_verified) ON identity."user" TO migrator;

CREATE POLICY definer_account_invite_select ON identity.invite
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') IN ('account_read', 'invite_preview'));

CREATE POLICY definer_account_organization_select ON identity.organization
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') IN ('account_read', 'invite_preview'));

CREATE POLICY definer_account_member_select ON identity.member
  FOR SELECT TO migrator
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid OR nullif(current_setting('app.definer_scope', true), '') IN ('account_read', 'invite_preview'));

CREATE FUNCTION identity.account_user(p_user_id uuid)
RETURNS TABLE (result_id uuid, result_email text, result_name text, result_email_verified boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.auth_layer = 'on'
AS $$
  SELECT u.id, u.email, u.name, u.email_verified FROM identity."user" u WHERE u.id = p_user_id;
$$;

CREATE FUNCTION identity.account_pending_invites(p_user_id uuid)
RETURNS TABLE (result_invite_id uuid, result_org_name text, result_role text, result_inviter_name text, result_expires_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'account_read'
SET app.auth_layer = 'on'
AS $$
  SELECT i.id, o.name, i.role, m.display_name, i.expires_at
    FROM identity."user" u
    JOIN identity.invite i ON i.email = lower(u.email)
    JOIN identity.organization o ON o.org_id = i.org_id
    LEFT JOIN identity.member m ON m.org_id = i.org_id AND m.user_id = i.invited_by AND m.status = 'active'
   WHERE u.id = p_user_id
     AND u.email_verified
     AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
   ORDER BY i.created_at, i.id;
$$;

CREATE FUNCTION identity.invite_preview(p_token_hash text)
RETURNS TABLE (result_org_name text, result_role text, result_inviter_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET app.definer_scope = 'invite_preview'
AS $$
  SELECT o.name, i.role, m.display_name
    FROM identity.invite i
    JOIN identity.organization o ON o.org_id = i.org_id
    LEFT JOIN identity.member m ON m.org_id = i.org_id AND m.user_id = i.invited_by AND m.status = 'active'
   WHERE i.token_hash = p_token_hash
     AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now();
$$;

ALTER FUNCTION identity.account_user(uuid) OWNER TO migrator;
ALTER FUNCTION identity.account_pending_invites(uuid) OWNER TO migrator;
ALTER FUNCTION identity.invite_preview(text) OWNER TO migrator;

REVOKE ALL ON FUNCTION identity.account_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.account_pending_invites(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.invite_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.account_user(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION identity.account_pending_invites(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION identity.invite_preview(text) TO app_user;
